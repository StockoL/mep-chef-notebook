/**
 * Gus's database (GUS_ARCHITECTURE §8). One IndexedDB database per deployment
 * kind (src/config/deployment.ts), through Dexie 4, plus staging databases
 * for import and restore candidates.
 *
 * S0 holds only the foundations every later table builds on:
 *   meta          this notebook and this device (singletons, by key)
 *   settings      the chef's settings that travel with the notebook
 *   mediaRecords  a photo, recording or file as a record: restriction, type, which blob
 *   blobs         the bytes, stored once per SHA-256 (§8.3); not records themselves
 *   runs          import and restore runs, for recovery and garbage-collection safety (§8.6)
 * Culinary tables arrive with S1.
 *
 * Schema changes are new versions with an upgrade; a released version is never edited.
 */

import Dexie, { type EntityTable } from 'dexie';
import type { Restriction } from '../domain/restriction/restriction';

/** The current schema version. Separate from the app version and the backup-format version (§8.5). */
export const SCHEMA_VERSION = 1;

/** A change by one device: its id and its counter at that change (CONTINUITY.md §4). */
export interface Dot {
  deviceId: string;
  counter: number;
}

/**
 * Fields every syncable record has (§8.2, settled by the S0 continuity
 * investigation). Each S0 record is its own aggregate, so it carries its own
 * version vector; later aggregates keep the vector on their root.
 */
export interface RecordBase {
  id: string;
  /** The sync unit it belongs to; equals `id` for a single-record aggregate. */
  aggregateId: string;
  createdAt: string;
  updatedAt: string;
  /** Tombstone: deletion is a change, kept until every device has seen it. */
  deletedAt: string | null;
  deletedBy: Dot | null;
  /** The notebook epoch (a UUID) the record was written in. A restore starts a new epoch. */
  epoch: string;
  /** Version vector of the aggregate: device id → that device's counter at its latest change. */
  vv: Record<string, number>;
  /** The change that produced this state. */
  dot: Dot;
}

export interface MetaRow {
  key: 'notebook' | 'device';
  value: NotebookMeta | DeviceMeta;
}

export interface NotebookMeta {
  notebookId: string;
  /** Changes when the notebook is replaced by a restore (§8.6). */
  epoch: string;
  createdAt: string;
}

export interface DeviceMeta {
  /** Random per installation; never reused after a restore. */
  deviceId: string;
  /** Monotonic: one more for every change this device makes. */
  counter: number;
}

export interface Setting extends RecordBase {
  /** The setting's name; also its id. */
  key: string;
  value: unknown;
}

export interface MediaRecord extends RecordBase {
  /** SHA-256 of the bytes, hex: the key into `blobs`. Several records may share one blob. */
  blobHash: string;
  type: string;
  size: number;
  /** Its own restriction; the effective one also counts whatever uses it (§7.4). */
  restriction: Restriction;
  /** Label and sheet photos are always workplace material. */
  inherentlyWorkplace: boolean;
  /** As captured: originals are kept (D114). */
  original: boolean;
}

export interface BlobRow {
  hash: string;
  blob: Blob;
  size: number;
  type: string;
  createdAt: string;
}

export type RunKind = 'import' | 'restore';
/** §8.6 lifecycle. Anything not `complete` or `failed` is unfinished and recovered at start-up. */
export type RunState = 'preparing' | 'staged' | 'verified' | 'committing' | 'committed' | 'verified-after' | 'complete' | 'failed';

export interface Run {
  id: string;
  kind: RunKind;
  state: RunState;
  startedAt: string;
  updatedAt: string;
  /** Blobs the run's candidate refers to: kept from garbage collection until the run ends. */
  blobHashes: string[];
  error: string | null;
}

export const TERMINAL_RUN_STATES: readonly RunState[] = ['complete', 'failed'];

/** Tables whose rows are records (RecordBase), in backup order. */
export const RECORD_TABLES = ['settings', 'mediaRecords'] as const;
export type RecordTableName = (typeof RECORD_TABLES)[number];

export class GusDatabase extends Dexie {
  declare meta: EntityTable<MetaRow, 'key'>;
  declare settings: EntityTable<Setting, 'id'>;
  declare mediaRecords: EntityTable<MediaRecord, 'id'>;
  declare blobs: EntityTable<BlobRow, 'hash'>;
  declare runs: EntityTable<Run, 'id'>;

  constructor(name: string) {
    // The only place a database is opened. Never Mep's (tests/guards check).
    if (!name.startsWith('gus')) throw new Error(`Gus only opens its own databases (gus…), not "${name}"`);
    super(name);
    this.version(1).stores({
      meta: 'key',
      settings: 'id, aggregateId, updatedAt',
      mediaRecords: 'id, aggregateId, blobHash, updatedAt',
      blobs: 'hash',
      runs: 'id, state',
    });
  }
}
