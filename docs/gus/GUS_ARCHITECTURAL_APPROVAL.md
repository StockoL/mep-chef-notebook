# Gus — Architectural approval and reconstruction directive

**Status:** Approved architectural direction, subject to the amendments in this directive  
**Date:** 1 December 2026  
**Current authorisation:** Documentation reconciliation only

## 1. Purpose and authority

The product owner has completed and approved four architectural reviews of the Gus reconstruction proposal:

1. Culinary domain and knowledge architecture.
2. Technology, persistence and platform.
3. Migration, integrity and backward compatibility.
4. Implementation roadmap, milestones and release readiness.

The six proposal documents in `docs/gus/` are accepted as the basis of implementation, subject to the amendments and clarifications below.

This directive consolidates the outcome of those reviews. It supplements `docs/GUS.md` and the existing proposal documents rather than replacing their detailed requirements.

Where this directive explicitly changes a proposal, update the relevant documentation accordingly. Where an existing provision is consistent with this directive, retain it.

Do not reopen settled product decisions without a material reason supported by implementation evidence.

Do not begin implementation during this documentation reconciliation task.

---

# Part I — Product and development strategy

## 2. Product identity

Gus is a personal culinary knowledge and workflow system that helps chefs perform their work effectively, understand the craft behind that work, and develop their professional judgement throughout their careers.

Its principal activities remain Work, Understand and Reflect.

These activities should reinforce one another naturally through the chef's experience. They must not become compulsory stages of a formal learning process.

Gus is not primarily a recipe manager, restaurant-management platform, generic culinary chatbot or commercial analytics system.

The established product boundaries in GUS.md remain applicable.

Personal professional usefulness takes precedence over marketability.

## 3. Reconstruction strategy

Approve architectural reconstruction on a dedicated `gus` branch and separate Git worktree.

The reconstruction may change fundamental architecture, database structures, terminology, dependencies and interface implementation where justified.

Retain proven Mep functionality selectively. Do not mechanically preserve its implementation where doing so compromises the approved Gus architecture.

Equally, do not rewrite reliable domain logic merely for consistency with a new directory structure.

Mep remains the working application throughout reconstruction and receives maintenance fixes only after the baseline is established.

Gus is not to be adopted professionally until the agreed initial-release functionality has been completed and integrated verification permits a controlled professional trial.

Implementation slices are engineering and verification milestones, not separate product releases.

Order implementation according to technical dependencies, architectural coherence and engineering merit rather than the earliest possible professional adoption.

## 4. Initial-release scope

The first release must include:

- The culinary Library and its complete core domain.
- Formulations, immutable revisions, developing drafts and explicit adoption.
- Ingredients, products, suppliers, dishes and direct dish ingredients.
- Techniques, concepts, sources, reference notes, guidance and workplace practices.
- Global capture, original evidence, Inbox and structured consolidation.
- Unified search, subjects, collections and contextual knowledge navigation.
- Journal entries, investigations and deliberate knowledge integration.
- Today, preparation sheets, working recipes, advisory Plan, concurrent timers and production records.
- Kitchen administration, sections, menus, stock, orders, costing, allergens, labels, equipment, checklists and other agreed retained Mep capabilities.
- Literature consultation, retrievable passages, source locators and personal knowledge integration.
- Seamless, explicitly enabled, end-to-end encrypted cross-device continuity.
- Offline operation of core functionality.
- Backup, migration, recovery and long-term portability.
- The approved visual identity, responsive compositions, interaction patterns and accessibility requirements.

Operational parity with Mep is necessary where functionality is retained, but is not sufficient to establish Gus release readiness.

The initial release is not an MVP.

## 5. Subsequent development

Defer the following beyond the initial release:

- AI-assisted interpretation and reasoning.
- AI provider integrations, credentials, embedding infrastructure and provider-specific adapters.
- Advanced handwriting recognition beyond the reliable extraction capabilities established for literature.
- Curated knowledge collections.
- Menu, section or service-specific formulation-in-force contexts, unless implementation evidence establishes that these are necessary for the initial release.

Establish proportionate architectural boundaries for these capabilities now.

Do not implement speculative infrastructure merely because it might support a future feature.

Manual interpretation, ordinary text processing, structured editing, deterministic search and source consultation must remain fully useful without AI.

---

# Part II — Culinary domain and knowledge architecture

## 6. Culinary vocabulary

Approve the vocabulary established in GUS.md and GUS_ARCHITECTURE.md.

Use consistent culinary terminology across the interface, domain types, database tables and implementation documentation.

In particular:

- A Preparation is an enduring culinary entity.
- A Formulation is a particular specification of a preparation.
- A FormulationRevision is an immutable adopted specification.
- A FormulationDraft is developing work.
- A recipe is the practical presentation of a formulation.
- A component is a role within a dish, not a separate fundamental entity.

Do not assume that every formulation is a variation of an original formulation.

Derivation is an explicit relationship.

Preserve the distinction between a correction, revision, distinct formulation and related preparation.

## 7. Formulation dimensions — P-2

Approve separate formulation dimensions rather than a single source enumeration.

Distinguish:

- Ownership and disclosure restriction.
- Kitchen association and historical context.
- Source attribution and provenance.
- Derivation from another formulation or revision.
- Development or experimental state.
- Optional descriptive labels.

These dimensions must not imply one another.

A formulation associated with a workplace is not necessarily owned by that workplace. A personal formulation is not necessarily unrestricted. A published formulation may also be classical. A personal formulation may be experimental.

Do not use descriptive labels to determine disclosure permission or epistemic authority.

## 8. Immutable revisions and developing drafts

Approve embedded immutable formulation revisions with stable internal identities.

A revision should contain the culinary specification necessary to understand that revision independently of subsequent changes.

Preserve stable identities for ingredient lines, groups, method steps and other addressable elements where their identity genuinely continues across revisions.

Reordering or correcting an element must not unnecessarily change its identity.

A newly created or materially distinct element receives an appropriate new identity.

Keep developing drafts separate from adopted revisions.

Autosave must never adopt a formulation.

Adoption must be explicit, atomic and capable of detecting whether the draft's base revision has changed.

Restoring an earlier formulation creates a new adopted revision rather than modifying historical content.

Drafts must survive navigation, reload, interruption and application restart.

**Approved amendment:** Developing formulation drafts must also participate in cross-device continuity. The chef must be able to begin a draft on mobile, continue it on desktop and adopt it deliberately without synchronisation itself causing adoption.

## 9. Historical evidence and navigational references

Distinguish ordinary navigation from evidential reference.

An ordinary link to a preparation or formulation may follow its current state.

An evidential reference must retain the exact historical revision and, where applicable, internal element that it supports.

Evidence attached to a historical method step must not silently become evidence for a materially different current instruction.

Deleting an element from a new revision must not remove access to evidence attached to its historical occurrence.

Use typed reference semantics sufficient to distinguish these cases.

Preserve historical identity across backup, migration and synchronisation.

## 10. Formulation in force — P-3

Approve explicit formulation selection per kitchen.

Automatic fallback is permitted only when exactly one eligible candidate exists.

Where multiple eligible formulations exist, do not silently select one according to ownership, recency, display order or an arbitrary priority.

Distinguish kitchen association from ownership and disclosure restrictions.

A temporary formulation consulted by the chef must not automatically become the formulation in force.

Design the resolution boundary so that additional contexts could be supported later, without implementing a speculative hierarchy of menu, section and service overrides now.

Migration may suggest the formulation previously resolved by Mep, but this suggestion is not an adopted choice.

## 11. Nested preparations — P-4

Approve live preparation references with optional formulation pinning.

Ordinary preparation references should resolve through the applicable formulation-in-force rules.

A pinned formulation reference deliberately identifies a particular formulation. Historical evidence and production records may require exact revision identity.

Production records must preserve a resolution snapshot sufficient to identify the actual formulation revisions used.

Account for repeated occurrences of a preparation within different branches of a recipe. A resolution snapshot must distinguish occurrences where their resolution or working quantity differs.

Detect circular dependencies using the active traversal path rather than treating every repeated preparation as a cycle.

Apply consistent nested-resolution semantics to scaling, costing, allergens and production.

Unresolved references must remain visible as unresolved. They must not become zero quantities, zero costs or declarations of allergen absence.

## 12. Quantity model — P-5

Approve the quantity model based on original expression plus a small structured value representation.

Retain the original written expression independently of its computational interpretation.

Support:

- Exact numeric quantities.
- Fractions and mixed numeric expressions.
- Ranges.
- Approximate quantities and approximate ranges.
- Qualitative quantities.
- Unknown quantities.
- Counts and culinary units.
- Pack and purchasing quantities.
- Preparation state and before/after-preparation measurement basis.
- Expressions dependent on the quantity of another ingredient, where these can be represented reliably.

Do not attempt to create a universal culinary expression language.

Preserve expressions that cannot be interpreted reliably and expose the limitation.

Distinguish a numeric representation from physical measurement precision. Two pinches may have an exact recorded count without establishing an exact mass.

Distinguish recipe quantities from purchasing quantities. A pack size must not silently become a recipe amount.

Retain the established Mep policies concerning rough units, density conversions, yield loss, rounding and incomplete calculations.

Display rounding must not alter underlying computational values.

Write representative quantity fixtures before implementing the quantity model. Expand the proposed fixture set where necessary to cover the agreed semantics.

## 13. Scaling exceptions

**Approved amendment:** Permit individual ingredient lines to depart from proportional scaling where appropriate.

Do not require every ingredient line to be classified before a recipe can be used.

Ordinary proportional scaling remains the default for suitable quantities.

Support deliberate exceptions where the chef identifies a fixed amount, qualitative adjustment or other non-proportional requirement.

Do not automatically scale:

- Temperatures.
- Cooking durations.
- Storage periods.
- Readiness endpoints.
- Equipment requirements.
- Batch capacity constraints.

Temporary working quantities must remain distinct from permanent formulation changes.

The chef must be able to see where a quantity could not be scaled reliably.

## 14. Captures, evidence and journal entries

Approve separate Capture and JournalEntry entities.

Capture is the preservation of encountered material. Journal entries support reflection and the development of understanding.

Neither requires compulsory classification at the point of recording.

Preserve the approved capture workflow:

- Immediate multimodal capture.
- Optional removable context.
- Quiet Inbox.
- Association with relevant records.
- Original evidence alongside interpretation.
- Development into a draft.
- Review and explicit adoption where applicable.

Associating evidence with a formulation must not modify its adopted revision.

Capture and journal records may be related without duplicating the underlying material.

## 15. Original evidence

**Approved amendment:** Preserve original photographs, recordings and other evidence by default.

Use optimised derivatives for ordinary display, thumbnails and other appropriate purposes.

An optimised copy is not a substitute for the original evidence unless the chef deliberately chooses an appropriate storage or retention action.

Separate media-record identity from binary-content identity.

Content-addressed storage may deduplicate identical bytes, but must preserve the individual media records, their provenance, dates, restrictions, filenames where relevant and evidential relationships.

Garbage collection must account for historical revisions, drafts, captures, journal entries, legacy records, pending imports and synchronisation state.

## 16. Knowledge relationships and provenance

Approve typed structural relationships supplemented by limited, indexed associations.

Do not replace meaningful domain relationships with a generic graph of arbitrary links.

Distinguish:

- Direct relationships.
- Relationships derived through defined domain paths.
- Suggested relationships awaiting consideration.
- Evidence supporting a particular claim or revision.
- Ordinary related knowledge.

Suggested relationships must not be represented as adopted knowledge.

Use contextual record selection rather than requiring the chef to understand technical relationship types.

Keep source identity, accessible source material, source references, locators, interpretation and adopted knowledge distinct.

Do not imply that a source has been consulted merely because a bibliographic record exists.

Preserve the approved source-reference and locator semantics across documents, photographs, recordings, verbal attribution and other supported material.

## 17. Journal and investigations

Approve the journal and investigation architecture.

Journal kinds remain observation, hypothesis, finding and lesson, with unclassified available for historical material.

Preserve the distinction between an observation and an explanation.

Hypothesis status and investigation lifecycle are not equivalent to certainty.

Investigations remain enduring questions with revisable current understanding, associated evidence and optional further questions.

Open, paused and concluded are administrative lifecycle states.

Knowledge integration must be deliberate. It must not automatically promote a journal entry into established guidance or alter a workplace formulation.

---

# Part III — Technical architecture and platform

## 18. Technology stack

Approve retaining Preact, TypeScript, Vite, Dexie and the existing PWA approach where justified.

Retain proven dependencies and implementation patterns selectively.

Do not introduce a graph database, event-sourcing platform, microservice architecture, separate native application codebase or agent framework without a demonstrated requirement.

Dependency changes should be proportionate to the problem being solved.

## 19. Hosting and isolation — P-1

A separate web origin for Gus is mandatory.

A different path under `stockol.github.io` is not sufficient isolation from Mep.

Maintain distinct:

- Web origins.
- Database names.
- Storage-key namespaces.
- Service-worker scopes.
- Cache names.
- Deployment workflows.

Retain the proposed database names `gus`, `gus-test` and `gus-preview`, subject to any necessary refinement for safe import staging and testing.

Use automated guards against accidental access to Mep's database or unprefixed application storage.

Establish a stable testing origin suitable for repeated device testing and eventual controlled professional trial.

Ephemeral preview deployments must not be treated as durable notebook installations.

Do not allow ordinary branch previews to access or synchronise the authoritative notebook.

The hosting provider and final production domain remain open.

Evaluate viable hosting options during C0/S0 preparation and seek approval before establishing an external service or deployment.

A permanent product domain is not a prerequisite for investigating the foundations.

## 20. Code structure and dependency boundaries — P-6

Approve the proposed separation of:

- Pure domain logic.
- Persistence and data access.
- Shared application operations.
- Platform capabilities.
- Shared UI.
- Feature implementations.

Enforce dependency boundaries through automated checks.

Reusable UI primitives must not depend upon individual feature implementations.

Shared application operations should centralise consequential workflows such as adoption, evidence integration, production recording, import and restore where this prevents inconsistent behaviour.

Avoid duplicated business rules across screens.

Do not introduce abstraction layers solely to satisfy a directory diagram.

The architecture should remain understandable to a developer maintaining a personal application.

## 21. Persistence — P-7

Approve one primary Dexie database, repository conventions, integrity checking, derived indexes and a media-storage boundary.

Derived indexes must be rebuildable and must not become the sole source of canonical information.

Verify that incremental index maintenance and complete rebuilding produce equivalent results.

Keep domain calculations independently testable from persistence and interface concerns.

Evaluate OPFS, SQLite-WASM or other appropriate storage and indexing mechanisms for literature where evidence justifies them.

Do not introduce a second general-purpose database merely in anticipation of future requirements.

The requirement for one primary database does not prohibit justified temporary staging or recovery storage.

## 22. Sync-ready storage conventions — P-8

Approve establishing synchronisation-relevant storage conventions during S0.

These may include stable identifiers, device identity, change metadata, deletion tombstones, aggregate boundaries and content-addressed media.

The exact metadata and conflict semantics must be informed by the early synchronisation feasibility investigation.

Do not assume that a timestamp or per-device sequence alone establishes a globally reliable ordering of concurrent changes.

Ensure that adoption, deletion, restore, media references and restriction changes can participate safely in eventual reconciliation.

Avoid implementing a complete synchronisation engine before S9.

## 23. Backup format — P-9

Approve a documented, versioned Gus backup format with a manifest, integrity hashes and explicit complete and smaller backup kinds.

Preserve canonical records and necessary media.

Derived indexes should ordinarily be regenerated.

Smaller backups may omit deliberately selected, reacquirable large literature files. They must retain the source records, locators, personal annotations and associated knowledge needed to understand what is absent.

Test the actual streaming and memory behaviour of backup creation and restoration on representative devices.

A streaming compression library does not by itself establish that the complete browser download or restore path has bounded memory usage.

Document the format independently of the interface.

Distinguish application version, database schema version and backup-format version.

## 24. Search — P-10

Approve deterministic local search with ranked results and meaningful match reasons.

Retain the proposed in-house index as a reasonable starting point, subject to representative performance and retrieval tests.

Evaluate a specialist search library if justified by evidence.

Exact matches must outrank incidental contextual bias.

Current kitchen may inform ranking, but must not silently change the selected Library scope.

Keep structural relationships, source provenance and search-derived associations distinguishable.

Search must remain useful without AI, network access or a literature provider.

## 25. Test tooling — P-11

Approve Playwright and axe integration as development dependencies.

Retain Vitest and the existing relevant Mep test infrastructure.

Use browser journeys to verify integrated behaviour rather than merely checking that individual screens render.

Add further test dependencies only where justified.

Automated accessibility checks supplement rather than replace keyboard, screen-reader, responsive and real-device verification.

Do not claim WCAG conformance solely because axe reports no violations.

## 26. Cross-device continuity — P-12

**Approved amendment:** Seamless cross-device continuity is an initial-release requirement.

Once configured, ordinary synchronisation must not require routine export, import, manual file-picker management or explicit transfer of a notebook bundle.

Manual handover remains a recovery and continuity fallback.

Approve investigation of chef-held, end-to-end encrypted synchronisation using storage or services under the chef's control.

The proposed provider-based encrypted bundle approach is a candidate, not an established feasible implementation.

Investigate alternatives where necessary.

Do not assume that iCloud, Google Drive or OneDrive provides the required browser access, authentication, background behaviour or conflict handling.

### 26.1 Early feasibility investigation

Conduct a meaningful synchronisation feasibility investigation during S0.

Establish:

- Viable mechanisms for mobile and desktop.
- Authentication and authorisation requirements.
- Installed-PWA limitations.
- Encryption and key-management feasibility.
- Provider access and operational constraints.
- Offline change handling.
- Implications for record identity and conflict metadata.
- Implications for large media and selective literature transfer.
- Expected cost and maintenance burden.
- Unverified assumptions and outstanding risks.

Use prototypes and representative tests where possible.

Do not treat a desktop-only proof of concept as proof of the complete mobile experience.

Retain full implementation in S9.

If no viable mechanism can meet the approved continuity requirements, stop and present the evidence and alternatives. Do not silently substitute routine manual handover.

### 26.2 Synchronisation semantics

The completed system must support:

- Ordinary records and their relationships.
- Developing formulation drafts.
- Adopted immutable revisions.
- Evidence and associated media.
- Journal entries and investigations.
- Deletions and restriction changes.
- Explicit conflict handling.
- Selective large-document transfer.

Conflicting formulation adoptions must not be silently combined.

Concurrent offline editing must preserve both the relevant changes and their meaning until reconciliation is established.

Synchronisation must not become the only backup mechanism.

Test interrupted transfers, conflicting deletions, missing media, restored older backups and encryption-key recovery.

## 27. Private encrypted continuity and disclosure

**Approved amendment:** Explicitly enabled end-to-end encrypted synchronisation may include workplace material where the chef is authorised to retain and transfer it.

This permission is distinct from permission to:

- Share material with another person.
- Publish material.
- Send material to an external AI provider.
- Submit material for external OCR or transcription.
- Include material in development diagnostics.

Enabling encrypted continuity must not automatically enable any of those activities.

The restriction model must apply to the actual payload being disclosed, including embedded records, attachments, derived content and relevant metadata.

Evaluate the disclosure implications of filenames, manifests, identifiers, hashes and other information that might remain outside encrypted payloads.

Do not treat encryption as establishing legal or workplace authorisation.

## 28. Literature storage and selective transfer

**Approved amendment:** Large original literature documents may remain on one device while their source records, personal notes, locators and permitted associated knowledge are available on another.

The interface must distinguish locally available content from known but unavailable content.

An unavailable document must not make its associated personal knowledge inaccessible.

Investigate realistic literature sizes, extraction workloads, storage constraints and backup behaviour during S0.

Include representative mobile devices rather than relying solely on desktop browser capacity.

The complete literature feature remains in S8.

The initial release must support:

- Bibliographic sources without attached documents.
- Import of supported, permitted documents.
- Consultation of locally available documents.
- Text extraction and retrievable passages.
- Navigation from passages to available locators.
- Source references and personal annotations.
- Parallel consultation and developing knowledge.
- Deliberate integration into structured records.
- Offline consultation.
- Selective original-document retention.
- Complete and smaller backup behaviour.

Determine the precise supported formats and technical performance criteria from the feasibility investigations.

Do not build publication-specific importers or circumvent DRM.

The inability to import a particular protected Google Play Books purchase is not, by itself, a failure of Gus.

## 29. Platform — P-13

Approve retaining one PWA for mobile and desktop.

Reconsider a native wrapper only if real-device evidence establishes a compelling requirement that cannot reasonably be met through the PWA.

Distinguish reliable persistence of timer state from reliable delivery of background alerts.

A timer may retain its correct expiry time across suspension without being able to alert the chef while the application is closed.

Communicate platform limitations accurately and contextually.

Do not promise background behaviour that has not been verified.

Test installation, offline launch, updates, camera and microphone permissions, wake lock, storage persistence, suspension and recovery on representative devices.

## 30. Navigation and interface — P-14

Approve the established navigation architecture:

- Today, including advisory Plan.
- Library.
- Capture as a central action.
- Journal.
- Kitchen.
- Settings through the appropriate shell location.

Retain the approved mobile navigation and desktop sidebar.

Preserve meaningful navigation state and developing work independently.

Implement the four approved responsive compositions:

1. Focused content.
2. Collection and detail.
3. Content and context.
4. Parallel workspace.

Narrow-screen switching must preserve relevant selection, scroll position and unsaved work.

Do not introduce a universal tabbed workspace or docking system.

Retain the approved culinary reading, editing, capture, operational and reflective interaction patterns in GUS.md.

## 31. LooseLeaf and visual foundations — P-15

Approve LooseLeaf as the general CSS foundation.

Use its own token compiler and the approved Gus v0.4 token configuration.

Correct the action-hover distinction and verify contrast in both themes.

Self-host Instrument Serif and DM Sans, subject to verification of the actual font licences.

Retain required licence notices.

Verify that fonts and generated styles work offline and that the compiler does not introduce unintended network font imports.

Preserve the approved typography, spacing, density, colour, responsive and interaction principles.

Use restrained action colour and a clear primary-action hierarchy.

Do not turn this into an absolute rule that only one filled action may exist anywhere on a complex screen.

Evaluate each proposed LooseLeaf upstream improvement independently.

An improvement belongs upstream when it is genuinely useful to LooseLeaf beyond Gus. Otherwise, implement the Gus-specific behaviour locally.

Do not make upstream publication or unrelated framework improvements a prerequisite for completing Gus.

## 32. External processing boundaries — P-16

Approve proportionate extension boundaries for interpretation, text extraction, retrieval and disclosure.

Distinguish deterministic processing from assisted reasoning.

An interface for an external processor does not authorise external processing.

Do not add AI providers, API credentials, agent infrastructure or embedding stores during the initial reconstruction.

Preserve the established distinction between:

- Original source material.
- Extracted content.
- Retrieved passages.
- Interpretation.
- General explanation.
- Hypothesis.
- Adopted knowledge.

Future assisted reasoning must be able to distinguish these appropriately.

---

# Part IV — Migration, integrity and recovery

## 33. Migration strategy — P-19

Approve explicit import from Mep backups rather than in-place transformation of the existing Mep database.

The original Mep installation and its data must remain untouched.

Migration must preserve culinary meaning, provenance, restrictions, relationships and practical usefulness, not merely database row counts.

Retain the frozen Mep upgrade logic as an identifiable compatibility component.

Document its baseline commit and supported schema versions.

## 34. Historical backup compatibility

Exercise every claimed supported Mep backup schema version through automated tests.

If versions 1–14 are supported, include test coverage for all fourteen.

Use richer representative fixtures for versions containing important structural changes.

Distinguish original backup contents from their normalised representation.

Account for consequential transformations performed by historical Mep upgrade functions before Gus mapping.

Retain the original backup independently.

If a subsequent Mep maintenance fix changes its schema or backup semantics, update compatibility deliberately.

Do not silently accept an unfamiliar future schema.

## 35. Conservative historical reconstruction

**Approved amendment:** Preserve uncertainty rather than infer historical information that Mep did not establish.

In particular:

- Do not treat a current variation-level yield as a verified yield for every historical revision.
- Do not invent historical formulation-development states.
- Do not infer ownership from a legacy source category.
- Do not invent source identities, editions or attribution.
- Do not reconstruct evidential continuity from ambiguous element matching.
- Do not associate historical production with a current formulation merely because no historical resolution snapshot exists.

Preserve relevant legacy metadata and identify the limitations of its historical applicability.

Where possible, follow recorded version ancestry rather than chronological adjacency.

Use conservative element matching. Position alone is insufficient to establish the continuity of materially different method steps.

Preserve the original Mep identifiers and their mapping to Gus records and elements.

## 36. Formulation choices during migration

**Approved amendment:** Where several eligible formulations exist, migration may record Mep's previously resolved formulation as a suggested choice.

Do not silently adopt that suggestion.

Require explicit confirmation where an operationally relevant choice remains ambiguous.

Historical or rarely consulted preparations need not all be reviewed before release.

The migration review should prioritise choices affecting current operational work.

Retain legacy readiness information where useful, while recalculating suitability according to Gus's rules.

Report consequential differences between previous readiness and new operational suitability.

## 37. Quantity and ingredient migration

Preserve recorded numeric values, rough units, unknown quantities and available preparation-state information.

Identify generated display expressions as derived rather than original text.

Do not infer measurement precision that the legacy representation did not establish.

Report malformed ingredient identities such as `Salt to taste` as suggested corrections.

Do not automatically rename, merge or rewrite them.

A correction may belong to a particular formulation rather than to every record referencing the ingredient.

Preserve the original revision and its evidence.

## 38. Source migration

Create reusable Source records where supported by the original attribution.

Preserve original attribution text.

Do not invent bibliographic details.

Identical source strings do not necessarily establish identical source identity.

Deduplicate only where identity is sufficiently established. Otherwise retain separate records or possible-duplicate suggestions.

Distinguish public bibliographic identity from restricted workplace annotations, adaptations or extracts where the evidence permits.

Where identity or ownership is uncertain, apply conservative restriction.

## 39. Historical captures and media

Preserve historical attempt notes as unclassified journal entries.

Retain original epistemic classifications and status history where terminology is changed.

Preserve the best available historical evidence bytes.

Do not describe a previously resized Mep photograph as an original full-resolution capture.

Use content hashes for binary identity without collapsing distinct evidential media records.

Verify every retained media reference and its corresponding bytes.

## 40. Operational history

Preserve historical production, preparation sheets, timing observations, stock counts, orders, checklists and other retained operational records.

Do not invent historical formulation-resolution snapshots.

Distinguish imported preparation-level timing observations from new formulation-specific observations.

Historical active state must not automatically become current operational state.

In particular, importing an old backup must not restart expired timers, imply that historical stock counts are current or present old order drafts as instructions to order.

Preserve original dates and contexts.

## 41. Semantic migration verification

Verify representative migrated records against Mep's established behaviour.

Include:

- Scaling and supported unit conversions.
- Nested preparation resolution.
- Allergens and completeness.
- Costing and missing prices.
- Shelf-life and food-safety rules.
- Dish-line and section-assignment semantics.
- Workplace restrictions.
- Historical revision and evidence relationships.

Unknown must never become zero, allergen-free or operationally complete merely because a migration succeeded structurally.

Legitimate differences introduced by approved Gus rules must be explained and tested.

## 42. Workplace restriction invariants

Preserve the established Mep workplace-protection rules and extend them to Gus's additional record types.

Automatic operations may preserve or tighten restrictions, never loosen them.

Verify effective restrictions across every relevant output of one-to-many transformations.

Include formulations, revisions, sources, associations, media, captures, journal entries, reference notes, documents and legacy records where applicable.

Restriction checks must cover copies, derivations, imports, restores, synchronisation and actual disclosure payloads.

A chef's explicit reclassification is a recorded assertion, not automatic proof of permission.

## 43. Migration diagnostics and privacy

Migration reports may themselves contain restricted information.

Do not publish or submit real notebook contents, raw migration reports, workplace screenshots or private fixtures to external services merely because they are useful for debugging.

Provide synthetic or appropriately redacted diagnostics for development.

Keep real-data rehearsals local and outside ordinary public CI artefacts.

Do not commit real notebook backups or restricted media to Git.

## 44. Legacy preservation

**Approved amendment:** Retain information without a natural Gus equivalent in an inspectable, quiet From Mep area.

Distinguish:

- Fully mapped information.
- Information mapped with historical uncertainty.
- Information preserved as legacy.
- Intentionally omitted non-essential information.
- Blocking migration problems.

Preservation as raw legacy data is not equivalent to functional migration.

Essential culinary and operational records must be integrated into ordinary Gus functionality before release.

Temporary legacy preservation during reconstruction is acceptable when explicitly accounted for.

Clarify handling of unexpected tables within supported backup schemas, distinguishing them from unsupported or malformed inputs.

Do not silently discard unexpected information.

Resolved legacy information and deliberately permanently removed information are different states.

Apply retention, archive and deletion rules to legacy records and associated media.

## 45. Import integrity and recovery

Strengthen the proposed import lifecycle.

A failed import must not destroy the existing working notebook.

Prefer preparing and verifying a candidate state before making it authoritative, or another mechanism providing equivalent recovery guarantees.

The implementation may use staged records, temporary storage or another justified transactional design.

Account for available storage before beginning operations requiring substantial temporary space.

A browser download being initiated is not proof that a usable recovery backup exists.

Before destructive replacement, establish a verified recovery path or require the necessary explicit backup step.

Maintain durable import lifecycle information sufficient to distinguish preparation, commitment, verification and completion.

Recovery must be safe to repeat after another interruption.

Coordinate import and restore with other browser tabs, background operations and synchronisation.

Restoring or replacing a notebook must not accidentally propagate destructive changes to other devices.

## 46. Repeated imports

Do not introduce automatic merging of independent notebooks as an incidental migration feature.

Repeated import must not silently duplicate records or overwrite unrelated work.

Identify a backup by its complete logical contents, including media manifests and hashes, rather than only the structured data file.

Equivalent logical archives may differ in ZIP metadata or compression.

Make mapping deterministic where appropriate, including generated identities and relationships.

Run-specific information such as import timestamps may legitimately differ.

## 47. Reconciliation reports

Provide technical reconciliation information and a chef-oriented migration review.

The technical report should account for mappings, counts, media integrity, restrictions, uncertainty, legacy records and consequential transformations.

The chef-oriented review should distinguish:

- Blocking problems.
- Operational decisions requiring review.
- Historical uncertainty.
- Optional suggested corrections.
- Informational changes.

Do not present all differences as equally urgent.

Automate comparisons between successive migration rehearsals.

Ask the product owner to review meaningful differences rather than repeatedly inspect unchanged technical reports.

## 48. Migration rehearsals

Retain C3 migration rehearsals throughout reconstruction.

Exercise synthetic fixtures and, where authorised, a local copy of the real Mep backup.

Expectations must reflect the implemented scope of each slice.

Every source record must be accounted for. Every implemented mapping must be verified. Unimplemented mappings must be explicitly identified.

Do not claim complete functional migration before the relevant target functionality exists.

At release, essential mappings must be complete and all blocking issues resolved.

## 49. Long-term portability

**Approved amendment:** Maintain documented backup formats, historical compatibility fixtures and recoverable culinary records throughout Gus's future development.

The chef's accumulated knowledge must not depend upon the continued availability of a particular Gus build or hosted interface.

Retain explicit schema-upgrade paths as Gus evolves.

Keep application version, schema version and backup-format version distinct.

Provide appropriate readable exports and documented recovery mechanisms.

## 50. Professional trial and authoritative notebook

**Approved amendment:** Once the completed release candidate enters professional testing, Gus becomes the single authoritative notebook for newly recorded work.

Before that point, engineering rehearsals may use disposable copies of Mep data.

Before the professional trial:

1. Complete the agreed initial-release functionality.
2. Complete integrated and device verification sufficient to permit the trial.
3. Create and verify the latest complete Mep backup.
4. Import and reconcile that backup into the controlled Gus trial installation.
5. Establish the recovery path.

During the trial, preserve newly recorded Gus work.

Do not require the chef to maintain two independently authoritative notebooks.

Mep remains available as a fallback.

Production promotion must preserve the complete authoritative Gus notebook, including all trial-period captures, drafts, revisions, journal entries and operational records.

Do not overwrite that work by simply importing another Mep backup at S11.

## 51. Rollback

**Approved amendment:** Retain Mep and independent backups as a fallback without building a complete Gus-to-Mep reverse importer.

Distinguish:

- Application rollback.
- Gus data recovery.
- Product rollback to Mep.

Rolling back deployed application code does not necessarily establish database compatibility.

Verify the compatibility and recovery implications of application rollback.

If the chef temporarily returns to Mep, newly recorded Gus knowledge must remain recoverable and readable.

Do not imply that Mep can represent every Gus record.

Retain the proposed four-week rollback window as a provisional period of heightened recovery readiness, to be reviewed at S10.

The end of the window is not an automatic deletion or archive deadline.

---

# Part V — Implementation roadmap

## 52. Approved slice order — P-18

Retain the twelve-slice roadmap:

| Slice | Scope                                    |
| ----- | ---------------------------------------- |
| S0    | Foundations                              |
| S1    | Culinary core and Library reading        |
| S2    | Formulation development                  |
| S3    | Capture and evidence                     |
| S4    | Library knowledge and search             |
| S5    | Journal and investigations               |
| S6    | Today and production                     |
| S7    | Kitchen administration                   |
| S8    | Literature                               |
| S9    | Cross-device continuity                  |
| S10   | Integrated testing and release candidate |
| S11   | Production promotion and release         |

The following amendments refine the existing roadmap. They do not replace its detailed scope and acceptance criteria.

## 53. C0 — Baseline preparation

Before S0, review pending repository changes and commit them in deliberate, logical groups when authorised.

Review documentation, screenshots and fixtures for private and workplace material before committing or pushing them.

Run and record the existing test suite, type check and build.

Establish the recoverable Mep baseline tag.

Establish an independently verified Mep notebook backup.

The Git baseline and notebook backup are separate recovery assets.

Generate the required historical migration fixtures.

Create the dedicated Gus branch and worktree only after authorisation.

Keep Mep's deployment and working data isolated.

## 54. S0 — Foundations amendments

Organise foundation work around:

- Environment, isolation and deployment safeguards.
- Early technical feasibility investigations.
- Domain and persistence foundations.
- Interface foundations.

Add the approved synchronisation and literature feasibility investigations.

Verify backup streaming and restoration behaviour on representative devices.

Establish the quantity fixtures before implementation.

Retain the relevant Mep core tests.

Implement the essential shell, responsive compositions, tokens, fonts and shared primitives.

Do not overbuild specialised culinary UI abstractions before real culinary content is available in S1 and S2.

Record actual foundation measurements, limitations and outstanding assumptions.

Do not proceed beyond S0 with unresolved foundational defects that undermine later implementation.

## 55. S1 and S2 — Culinary core amendments

Use representative difficult culinary cases, not only simple numeric recipes.

Include cases exercising:

- Nested preparations.
- Qualitative quantities.
- Approximation and measurement basis.
- Non-proportional scaling.
- Incomplete workplace recipes.
- Alternative formulations.
- Historical revisions and evidence.
- Direct ingredients within dishes.
- Recursive scaling, costing and allergens.

Verify the desktop formulation-development experience as well as mobile reading and smaller corrections.

Resolve material domain-model weaknesses at the C2 checkpoint before subsequent features depend upon them.

Read-only real-data testing remains engineering validation, not early professional adoption.

## 56. S3–S5 — Knowledge-system amendments

Retain the existing sequence of capture, Library knowledge and journal implementation.

After S5, add an integrated knowledge-system checkpoint.

Verify complete journeys connecting:

- Captured evidence.
- Structured interpretation.
- Developing formulations.
- Source references.
- Techniques and concepts.
- Journal observations and hypotheses.
- Investigations.
- Deliberate integration into knowledge.

The workflow must support the chef's natural enquiry without requiring formal research stages or compulsory classification.

Use representative culinary troubleshooting journeys that preserve uncertainty rather than automatically establish explanations as findings.

## 57. S6 and S7 — Operational amendments

Retain the operational slice sequence.

Bring forward the minimal kitchen, section, food-safety and validation prerequisites required for S6.

Do not implement production labels against missing or speculative shelf-life rules.

Retain the full kitchen administration interfaces in S7.

Include the previously approved operational interaction budgets in acceptance testing.

Ordinary completion, undo, opening a linked working recipe, beginning quick add, opening Capture, opening Plan and accessing visible active timers should remain direct, low-friction interactions.

Preserve the distinction between task completion, actual yield, batch creation, labelling and reflection.

Rename C4 after S7 to **Core application completeness review**.

Do not describe Gus as fully feature-complete while literature and continuity remain outstanding.

## 58. S8 — Literature amendments

Use the S0 feasibility findings to inform the detailed literature investigation and implementation.

Retain the minimum product requirements established in this directive.

Determine the precise storage technology, extraction support, indexing mechanism and performance criteria through evidence.

Do not use the technical investigation to silently remove an agreed product capability.

If a material requirement proves infeasible, escalate it for a product decision.

## 59. S9 — Continuity amendments

Use the S0 feasibility findings to establish the final synchronisation design.

Obtain approval for the chosen external provider or service, where applicable.

Implement seamless, explicitly enabled, end-to-end encrypted continuity.

Verify mobile capture followed by desktop draft development and subsequent mobile consultation without routine manual transfer.

Verify offline changes, conflicts, deletion handling, evidence transfer, selective literature transfer, recovery and restrictions.

Retain manual handover as a fallback.

Do not introduce a temporary production handover workflow during earlier reconstruction slices merely to support premature adoption.

After S9, add a formal **Full feature-completeness review** against the agreed initial-release scope.

## 60. S10 — Integrated testing and professional trial

Divide S10 internally into four stages.

### S10a — Integrated verification

Complete regression testing, acceptance journeys, accessibility, performance, offline behaviour, integrity and final migration rehearsals.

### S10b — Device and recovery verification

Verify actual mobile and desktop installations, platform permissions, interruption, synchronisation, backup and recovery.

### S10c — Controlled professional trial

After explicit approval, establish the authoritative Gus trial notebook using the verified final Mep backup.

Use the completed release candidate in representative professional activities.

Preserve all newly recorded work.

### S10d — Release assessment

Resolve blocking defects, verify trial data and assess readiness for production promotion.

Do not prescribe an arbitrary trial duration before the relevant working conditions are known.

Completion depends upon representative evidence rather than elapsed time alone.

## 61. S11 — Production promotion

Promote the verified authoritative Gus notebook to its production installation.

Preserve all valuable work accumulated during the professional trial.

Verify production data, media, relationships, restrictions, backup and synchronisation.

Retain Mep independently as a fallback.

Resolve the final repository arrangement, domain, manifest identity and application icons before production deployment.

Do not allow a change to the default Git branch or deployment workflow to accidentally replace the existing Mep installation.

Production deployment requires explicit approval.

---

# Part VI — Verification and development governance

## 62. Claude Code autonomy

**Approved:** Claude Code may make routine engineering decisions autonomously within an authorised slice.

Auto Mode is acceptable within that scope.

Ordinary implementation work does not require approval for every file edit, utility extraction, test, refactor or debugging action.

Auto Mode does not expand the authorised scope of work.

Do not treat the ability to execute a command as permission to make a consequential product or architectural decision.

## 63. Mandatory milestone stops

**Approved:** Stop after every implementation slice.

Do not automatically begin the next slice.

At each stop:

- Summarise the implemented scope.
- Report actual verification results.
- Identify outstanding defects and limitations.
- Identify deviations from the approved architecture.
- Provide relevant manual verification instructions.
- Report repository and deployment state.
- Propose the next slice.
- Await explicit approval.

A slice is not complete merely because its planned files have been created.

Before beginning an authorised slice, identify its scope, dependencies, relevant requirements, acceptance criteria and unresolved decisions.

This preparation should be concise and proportionate.

## 64. Major checkpoints

Retain the existing checkpoint structure, with the following amendments:

| Point          | Review                                      |
| -------------- | ------------------------------------------- |
| C0             | Baseline and reconstruction preparation     |
| After S0 / C1  | Foundations and feasibility                 |
| After S1       | Ordinary slice review                       |
| After S2 / C2  | Culinary domain and formulation development |
| After S3       | Ordinary slice review                       |
| After S4       | Ordinary slice review                       |
| After S5       | Integrated knowledge-system review          |
| After S6       | Ordinary slice review                       |
| After S7 / C4  | Core application completeness               |
| After S8       | Literature slice review                     |
| After S9       | Full feature completeness                   |
| After S10 / C5 | Release readiness                           |
| S11 / C6       | Production release and rollback readiness   |

C3 migration verification remains applicable throughout the slices.

The major checkpoints warrant broader architectural or product assessment.

Ordinary slice reviews should remain proportionate and need not reproduce the original architectural review process.

Obtain explicit approval before the professional trial and before production promotion.

## 65. Immediate escalation

Stop and seek a decision before making a material change to:

- Approved product scope.
- Culinary domain semantics.
- Data-integrity guarantees.
- Historical evidence semantics.
- Disclosure or ownership rules.
- Storage or synchronisation architecture.
- Recovery guarantees.
- Approved interaction architecture.
- Significant external dependencies or services.
- Financial commitments.
- Production deployment.
- Destructive repository or data operations.

Escalate a demonstrated browser or platform limitation that prevents an agreed capability.

Do not silently weaken a requirement, remove a feature or change an acceptance test to make implementation appear complete.

Present the problem, evidence, alternatives, recommendation and consequences.

## 66. Standard slice completion report

Use a consistent completion report containing:

### Scope

What was authorised and what has actually been implemented.

### Verification

Tests executed, results, relevant counts and failures.

Distinguish tests written from tests executed.

Distinguish automated browser verification from actual device verification.

### Architecture

Approved architecture retained, material deviations and decisions requiring review.

### Data integrity and migration

Relevant integrity checks, backup round trips, migration rehearsal results and restriction checks.

### User experience

Relevant acceptance journeys, responsive behaviour, accessibility and manual verification.

### Outstanding work

Known defects, unverified assumptions, limitations, deferred work and blockers.

### Repository state

Branch, commits, working-tree state and testing deployment, where applicable.

### Next slice

Proposed scope and dependencies.

### Status

Implementation stopped pending approval.

## 67. Cross-cutting acceptance criteria

Retain and enforce the existing criteria for every applicable slice.

These include:

- Functional behaviour.
- Domain integrity.
- Accessibility.
- Responsive composition.
- Draft and record persistence.
- Backup and recovery.
- Offline operation.
- Workplace protection.
- Representative performance.
- Regression testing.
- Migration rehearsal.
- Documentation.

A criterion may be marked not applicable only with a meaningful explanation.

Verify actual user journeys, not merely the presence of individual screens.

Retain the approved WCAG 2.2 AA target, 320 CSS-pixel reflow, 200% text testing, light and dark themes, keyboard interaction and minimum touch-target requirements.

Verify real-device behaviour where browser emulation cannot establish the relevant guarantee.

## 68. Requirements traceability

Establish lightweight tracked requirements traceability.

Associate consequential product requirements with:

- Their canonical specification or decision.
- Implementing slice.
- Implementation status.
- Verification evidence.
- Any approved limitation or deferral.

Use the existing GUS.md section numbers and decision identifiers where practical.

Do not create an elaborate project-management system or duplicate the complete product specification.

The purpose is to prevent requirements from disappearing during reconstruction.

A feature must not be considered verified merely because a corresponding screen exists.

## 69. Release-blocking defects

Critical and major defects block release.

Examples include:

- Data loss or unrecoverable corruption.
- Unauthorised disclosure.
- Incorrect or misleading allergen and food-safety information.
- Loss of historical evidence.
- Unreliable formulation adoption.
- Broken core scaling or costing semantics.
- Unreliable continuity.
- Failure of essential recovery mechanisms.
- Unusable core professional workflows.

Moderate defects require individual assessment.

Minor cosmetic defects may be deferred where they do not undermine approved accessibility, usability or functional guarantees.

Do not reclassify a consequential defect merely to complete the roadmap.

## 70. Evidence-based release readiness

**Approved:** Release requires evidence that the complete agreed application works.

Include representative journeys for:

- Acquiring and adopting a formulation.
- Consulting culinary knowledge.
- Developing an investigation.
- Preparing for work.
- Producing a preparation.
- Maintaining section responsibilities.
- Consulting literature.
- Continuing developing work across devices.
- Recovering from failure.

Complete actual device verification and recovery drills.

Complete the controlled professional trial.

Obtain explicit release approval.

Writing all planned code is not equivalent to release readiness.

## 71. Development documentation overhead

Documentation must now support implementation rather than become a substitute for it.

Document consequential decisions; implement ordinary decisions.

Do not produce a new broad architectural proposal before every slice.

Use code, tests and ordinary commit history for routine engineering choices.

Update canonical documentation when implementation reveals a meaningful architectural or product change.

Avoid speculative estimates of total completion time before the foundation investigations establish the major technical constraints.

---

# Part VII — Decision-register reconciliation

## 72. Proposed decisions P-1–P-19

Reconcile the proposal register as follows.

| Proposal                    | Disposition                                                               |
| --------------------------- | ------------------------------------------------------------------------- |
| P-1 Hosting                 | Isolation requirements approved; specific provider and domain remain open |
| P-2 Formulation dimensions  | Approved with independent semantic dimensions                             |
| P-3 Formulation in force    | Approved with conservative migration suggestions                          |
| P-4 Nested references       | Approved with occurrence-aware historical resolution and cycle semantics  |
| P-5 Quantity model          | Approved with uncertainty, purchasing and scaling-exception amendments    |
| P-6 Code structure          | Approved                                                                  |
| P-7 Persistence             | Approved, subject to literature feasibility and recovery requirements     |
| P-8 Sync-ready conventions  | Approved in principle; validate through S0 feasibility                    |
| P-9 Backup format           | Approved with strengthened recovery and portability guarantees            |
| P-10 Search                 | Approved, subject to representative retrieval and performance tests       |
| P-11 Test tooling           | Approved                                                                  |
| P-12 Continuity             | Product requirements approved; mechanism and provider remain open         |
| P-13 Platform               | Approved; retain PWA                                                      |
| P-14 Navigation             | Approved                                                                  |
| P-15 LooseLeaf improvements | Evaluate individually; no blanket upstream implementation requirement     |
| P-16 Processing boundaries  | Approved without provider implementation                                  |
| P-17 Track GUS.md           | Approved subject to privacy review                                        |
| P-18 Slice order            | Approved with roadmap and governance amendments                           |
| P-19 Migration              | Approved with the migration, integrity and recovery amendments            |

Do not mark an unresolved implementation choice as settled merely because its product requirement has been approved.

## 73. Draft decisions D97–D112

Reconcile all sixteen draft decisions.

| Draft | Required disposition                                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| D97   | Approve local-first, not local-only; incorporate explicitly enabled encrypted continuity and separate disclosure permissions       |
| D98   | Approve Gus vocabulary on the reconstruction branch                                                                                |
| D99   | Approve culinary building blocks                                                                                                   |
| D100  | Approve explicit formulation-in-force selection and conservative migration suggestions                                             |
| D101  | Approve immutable adoption, separate drafts and cross-device draft continuity                                                      |
| D102  | Approve quantity semantics, uncertainty preservation and scaling exceptions                                                        |
| D103  | Approve visual identity; replace absolute one-filled-action wording with contextual action hierarchy                               |
| D104  | Approve navigation and consequential-action behaviour                                                                              |
| D105  | Approve advisory Plan, concurrent work and timer semantics                                                                         |
| D106  | Approve journal and investigations                                                                                                 |
| D107  | Approve processing boundaries; distinguish extraction, retrieval, interpretation and reasoning                                     |
| D108  | Approve reconstruction strategy, milestone stops and complete initial-release scope                                                |
| D109  | Approve separate-origin and namespace requirements                                                                                 |
| D110  | Amend: no temporary production handover requirement during reconstruction; retain manual handover as completed continuity fallback |
| D111  | Approve separate captures and associations, with exact historical evidence anchoring                                               |
| D112  | Approve extended restrictions, actual-payload disclosure checks and distinct encrypted-continuity permission                       |

These dispositions authorise reconciliation of the draft decision wording.

Retain the historical Mep decisions and identify supersession or amendment explicitly.

Do not rewrite historical decisions as though Mep already implements the Gus architecture.

Allocate additional decision identifiers where necessary to record approved requirements not adequately covered by D97–D112.

Do not force every amendment into an unrelated existing decision merely to avoid adding an identifier.

## 74. Open decisions and verification assumptions

Retain unresolved questions and assign them to the point at which they materially affect implementation.

In particular:

| Question                                     | Required decision point                                      |
| -------------------------------------------- | ------------------------------------------------------------ |
| Testing host and deployment isolation        | C0/S0                                                        |
| Final production domain and naming clearance | Before production deployment                                 |
| Synchronisation feasibility                  | S0                                                           |
| Final continuity mechanism and provider      | Before S9 implementation                                     |
| Literature storage feasibility               | S0                                                           |
| Detailed literature storage and indexing     | S8                                                           |
| Google Play Books permitted access           | Investigate during feasibility; resolve where possible by S8 |
| Formulation labels and preparation types     | S1                                                           |
| Additional guidance kinds                    | S2                                                           |
| Workplace practice applicability             | S4, with necessary earlier domain provisions                 |
| Starter culinary subject framework           | S4                                                           |
| Historical attempt classification interface  | S5                                                           |
| More granular formulation contexts           | Subsequent development unless demonstrated necessary         |
| Final repository arrangement                 | Before S11                                                   |
| Rollback-window duration                     | S10                                                          |

Retain the existing verification assumptions where applicable.

Revise their wording to avoid treating untested browser, storage, font, hosting or provider behaviour as established fact.

---

# Part VIII — Documentation reconciliation task

## 75. Canonical documentation responsibilities

Establish a clear documentation hierarchy.

| Document                            | Responsibility                                                       |
| ----------------------------------- | -------------------------------------------------------------------- |
| `CLAUDE.md`                         | Development instructions, authority boundaries and working practices |
| `docs/GUS.md`                       | Approved product requirements and design intent                      |
| `docs/gus/GUS_DECISIONS.md`         | Architectural decisions, status and supersession                     |
| `docs/gus/GUS_ARCHITECTURE.md`      | Approved technical architecture                                      |
| `docs/gus/GUS_MIGRATION.md`         | Migration, integrity and recovery contract                           |
| `docs/gus/GUS_ROADMAP.md`           | Implementation sequence, acceptance and checkpoints                  |
| `docs/gus/ARCHITECTURE_BASELINE.md` | Historical assessment of Mep                                         |
| `docs/gus/README.md`                | Documentation navigation, status and authority                       |
| Existing Mep documentation          | Historical reference and retained Mep behaviour                      |

Where active Gus documents conflict, identify and reconcile the contradiction.

Do not silently choose whichever instruction is easier to implement.

Keep the historical Mep baseline distinguishable from the approved target architecture.

## 76. Documents to update now

Reconcile the six proposal documents:

- `docs/gus/README.md`
- `docs/gus/ARCHITECTURE_BASELINE.md`
- `docs/gus/GUS_ARCHITECTURE.md`
- `docs/gus/GUS_MIGRATION.md`
- `docs/gus/GUS_ROADMAP.md`
- `docs/gus/GUS_DECISIONS.md`

Preserve the detailed provisions already consistent with this directive.

Update their status to reflect architectural approval and the remaining implementation-specific open decisions.

Do not alter historical baseline facts to make them appear consistent with the target architecture.

Prepare a concise reconciliation map identifying any necessary amendments to GUS.md, CLAUDE.md and the existing canonical documents.

If branch-specific changes are required to avoid imposing Gus rules upon the working Mep application, prepare those changes for application on the reconstruction branch after C0 authorisation.

Do not prematurely rewrite Mep's active development instructions on main.

## 77. Tracking and privacy — P-17

Tracking GUS.md is approved in principle.

Before committing it or related documentation, review the actual contents for private or workplace material.

Extend the review to screenshots, UI audit artefacts, fixtures and other pending changes.

Do not assume that permission to record information privately establishes permission to publish it in a repository.

Prepare the necessary tracking and ignore-rule changes, but do not commit or push them during this reconciliation task.

## 78. Current task boundaries

This task authorises documentation reconciliation only.

You may inspect repository files and update the six Gus proposal documents to incorporate the approved reviews.

You may identify and prepare necessary branch-specific canonical documentation changes.

You must not yet:

- Implement application functionality.
- Begin S0.
- Create or switch reconstruction branches.
- Create the reconstruction worktree.
- Commit or push changes.
- Create or push the baseline tag.
- Install new application or test dependencies.
- Configure external services.
- Deploy a testing or production application.
- Modify Mep's working database.
- Perform a destructive migration.
- Disclose real notebook or workplace material externally.
- Overwrite unrelated existing uncommitted work.

Preserve all unrelated pending changes.

If reconciliation reveals a material contradiction that cannot be resolved from the approved decisions, report it rather than inventing a product decision.

## 79. Required completion report

After completing documentation reconciliation, stop and provide:

1. The documents updated and their principal changes.
2. Confirmation that the four architectural reviews have been incorporated.
3. The reconciled status of P-1–P-19.
4. The revised D97–D112 decisions and any necessary additional decision identifiers.
5. Remaining open questions and when they must be settled.
6. Any contradictions, limitations or assumptions requiring product-owner attention.
7. The canonical documentation changes reserved for the reconstruction branch.
8. A privacy-review summary and any material that should not be committed.
9. The proposed C0 execution sequence.
10. The repository state, including confirmation of any existing unrelated uncommitted changes.
11. Confirmation that no implementation, branch creation, commits, external-service configuration or deployment has occurred.

Keep the report proportionate. Do not produce another broad architectural proposal.

Await explicit authorisation before beginning C0.

---

## Final direction

The architectural planning stage is approved.

The purpose of the next task is to reconcile the documentation so that implementation proceeds from one coherent set of product requirements, architectural decisions and acceptance criteria.

Once reconciliation has been reviewed, move into controlled implementation.

Build incrementally, verify continuously and release holistically.

Preserve the chef's knowledge, protect its provenance, respect its restrictions and prioritise practical professional usefulness throughout.
