/**
 * Restriction verification for an import (GUS_MIGRATION §6; blocking).
 * 1. Each Mep record's EFFECTIVE restriction, with Mep's v14 rules: its own
 *    mark, and for media the strictest of everything using it, with label and
 *    sheet photos always workplace.
 * 2. Each Gus output's restriction, for every output of a one-to-many mapping:
 *    a variation becomes a formulation, a source and maybe legacy rows.
 * 3. Every output must be equal or stricter. Anything looser blocks the import.
 * 4. Tightenings are listed.
 * Pure.
 */

import { fromMepMark, isAtLeastAsStrict, strictest, type Restriction } from '../../domain/restriction/restriction';
import type { MepBackup } from './legacy/readMepExport';
import type { MappingResult } from './map';

export interface RestrictionCheck {
  looser: { what: string; mep: Restriction; gus: Restriction }[];
  tightened: { what: string; mep: Restriction; gus: Restriction }[];
}

export function verifyRestrictions(backup: MepBackup, mapping: MappingResult): RestrictionCheck {
  const result: RestrictionCheck = { looser: [], tightened: [] };
  const compare = (what: string, mep: Restriction, gus: Restriction) => {
    if (!isAtLeastAsStrict(gus, mep)) result.looser.push({ what, mep, gus });
    else if (gus !== mep) result.tightened.push({ what, mep, gus });
  };
  const t = backup.tables;

  // Variations → formulations, their sources and legacy rows.
  const formulations = new Map(mapping.records.formulations.map((f) => [f.id, f]));
  const sources = new Map(mapping.records.sources.map((s) => [s.id, s]));
  for (const v of t.variations ?? []) {
    const mep = fromMepMark(v.workplace as boolean | null);
    const f = formulations.get(String(v.id));
    if (!f) continue;
    compare(`formulation ${f.id}`, mep, f.restriction);
    for (const ref of f.sourceRefs) {
      const source = sources.get(ref.sourceId);
      if (source) compare(`source of formulation ${f.id}`, mep, source.restriction);
    }
    for (const l of mapping.legacy.filter((l) => l.related?.kind === 'formulation' && l.related.id === f.id)) compare(`legacy ${l.sourceTable} for formulation ${f.id}`, mep, l.restriction);
  }

  // Dishes.
  const dishes = new Map(mapping.records.dishes.map((d) => [d.id, d]));
  for (const d of t.dishes ?? []) {
    const gus = dishes.get(String(d.id));
    if (gus) compare(`dish ${gus.id}`, fromMepMark(d.workplace as boolean | null), gus.restriction);
  }

  // Media: Mep's effective restriction (own mark, notes, plating photo of its dish, label and sheet photos).
  const inherent = new Set([...(t.products ?? []).map((p) => p.labelPhotoId), ...(t.sheets ?? []).map((s) => s.photoId)].filter(Boolean) as string[]);
  const gusMedia = new Map(mapping.media.map((m) => [m.id, m]));
  const legacyBySource = new Map(mapping.legacy.map((l) => [`${l.sourceTable}:${l.sourceId}`, l]));
  for (const m of backup.media) {
    const marks: Restriction[] = [fromMepMark(m.workplace)];
    const gusMarks: Restriction[] = [];
    for (const n of (t.notes ?? []).filter((n) => Array.isArray(n.mediaIds) && (n.mediaIds as string[]).includes(m.id))) {
      marks.push(fromMepMark(n.workplace as boolean | null));
      const kept = legacyBySource.get(`notes:${String(n.id)}`);
      if (kept) gusMarks.push(kept.restriction);
    }
    for (const d of (t.dishes ?? []).filter((d) => d.platingPhotoId === m.id)) {
      marks.push(fromMepMark(d.workplace as boolean | null));
      const gus = dishes.get(String(d.id));
      if (gus) gusMarks.push(gus.restriction);
    }
    if (inherent.has(m.id)) marks.push('workplace');
    const record = gusMedia.get(m.id);
    if (!record) continue;
    const gusEffective = strictest(record.restriction, ...gusMarks, ...(record.inherentlyWorkplace ? (['workplace'] as const) : []));
    compare(`media ${m.id}`, strictest(...marks), gusEffective);
  }

  // Legacy rows carrying a Mep mark of their own (notes, menus).
  for (const l of mapping.legacy) {
    const data = l.data as Record<string, unknown> | null;
    if (data && typeof data === 'object' && 'workplace' in data) compare(`legacy ${l.sourceTable} ${l.sourceId}`, fromMepMark(data.workplace as boolean | null), l.restriction);
  }
  return result;
}
