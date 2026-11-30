# Product direction (discussion document)

**Status: for discussion, not a specification.** Written outside this repository on 30 Nov 2026 and kept here for reference. `SPEC.md`, `DECISIONS.md` and `CLAUDE.md` remain authoritative unless they are explicitly amended. Where this document and those files disagree, those files win.

## Louis's responses (30 Nov 2026)

What was adopted is recorded in DECISIONS 59–65, BUILD_ORDER and SPEC. In short:

- Kept as they are: costing, GP, the Money screen, stock counts, pars and draft orders (DECISION 60). Section 6 below is read as "don't expand into restaurant-wide commercial management or duplicate EPOS", not "remove what exists".
- Priorities, in order: finish the feel pass; direct ingredients in dishes (Phase 13); desktop editing and library management (Phase 14); a lightweight culinary journal (Phase 15).
- Local-first and offline core functionality stay. DECISION 1's ban on optional servers, accounts and network services is under review for sync and AI import; nothing is built until the options are evaluated and a decision is agreed (DECISION 65 and Open questions).
- Workplace material must be distinguishable from personal knowledge, with care over confidentiality and external AI (DECISION 63).
- Navigation stays as it is, subject to the feel pass. The Library / Workspace / Journal / Development structure in section 4 is not adopted.
- The name stays Mep (DECISION 22); open to revisiting later, no renaming work.
- Curated knowledge collections stay a future direction; commercialisation and marketplaces aren't priorities.
- Section 10's request for a full audit and gap analysis is not being run; the existing docs already describe the build.

---

## Original text

Mep — Product direction
Status: Product direction for architectural review, not an implementation mandate.
Audience: Claude Code and the project owner.
1. Purpose
Mep is a personal culinary knowledge and workflow application for a working chef. Its immediate purpose is to help its owner become a knowledgeable, organised, reliable and efficient commis chef. Over time, it should support the transition towards independent section ownership as a chef de partie (CDP).

Success means improved practical competence, preparation and culinary judgement, not engagement metrics or commercial adoption. The owner's real working experience should guide development. Mep remains a working name; naming and commercialisation are not current priorities.
2. Product principles
- Personal-first, not enterprise-first: complement existing kitchen systems rather than replace them.
- Knowledge and workflow are the immediate priorities; professional development should emerge naturally from their use.
- Zero required interactions during active service. The busier the chef, the less attention Mep should demand.
- Capture quickly when safe and permitted; organise and reflect later.
- Develop judgement rather than dependence on automated instructions.
- Respect kitchen hierarchy, employer policies, confidentiality and food hygiene.
- Keep mobile and desktop first-class, with shared data and deliberately different interaction patterns.
- Prefer incremental improvement of the existing application to speculative rewrites.
3. Immediate product scope
Culinary library
Build an excellent interconnected library of dishes, recipes, reusable components, ingredients, techniques, equipment, reference knowledge and sources. Support search, editing, scaling, yields, preparation notes, units, cross-references and source attribution. Users should be able to navigate from a practical preparation to the principles behind it.

Support hybrid importing: deterministic extraction where practical, AI-assisted interpretation where useful, and human review before committing uncertain structured information. Preserve provenance and distinguish imported source material from user edits and AI suggestions. Do not assume protected ebooks can be exported or circumvent access controls.
Dish composition — agreed correction
A dish may contain both prepared components and ingredients used directly. Do not require artificial components for watercress, butter, lemon juice or finishing salt. A direct ingredient can have a preparation note without becoming a component.

A proposed conceptual model is a DishElement with a dish reference, discriminated ingredient/component reference, quantity, unit, preparation note and ordering. This is not a prescribed database schema. Inspect the existing model, integrity constraints, nesting, units, scaling and migration requirements before selecting an implementation. Preserve existing records and prevent invalid references or recursive cycles where applicable.
Personal workflow
Support receiving instructions and translating them into an actionable prep plan: quantities, priorities, deadlines, dependencies, recipe links, estimated durations and completion. Allow ad hoc tasks without requiring a recipe. Reusable prep templates should reduce repetitive administration.

Production targets should initially come from the chef or authorised instructions, not speculative sales forecasting. Recipe scaling should distinguish portions, batch yields, usable stock and actual production; incompatible units must not be silently combined.
Quick capture and inbox
Proposed shared intake mechanism for notes, photos, documents and optional voice notes. Capture without mandatory categorisation; later review, edit, link or discard. AI may suggest classifications and relationships but must not silently overwrite existing knowledge. Voice recording and workplace photography require appropriate permission. Offline capture should be considered where feasible.
Culinary journal
Start lightweight: record experiences, feedback, successes, mistakes and lessons, optionally linked to library entries or tasks. Distinguish observations, hypotheses, confirmed explanations and proposed future experiments. For example, curled mackerel with soggy skin suggests loss of surface contact; equipment temperature may be relevant but is not established without evidence. Avoid requiring exhaustive shift records.
4. Interaction and navigation
Context	Intended interaction
Before work	Study, plan, scale and organise
Preparation	Consult recipes, check tasks, capture when convenient
Active service	No required interaction; optional essential reference only when safe
After work	Review, organise imports and reflect


Mobile should favour rapid access and capture; desktop should favour editing, importing, comparison and library administration. Both should support core functionality. Proposed friction targets: one tap to complete a prep task, one or two taps to reach relevant recipes from a workspace, no mandatory service logging. Validate these against actual use rather than treating them as rigid acceptance thresholds.

Investigate the existing top bar (previously displaying Dumbleton Hall) as a potential context switcher. Distinguish kitchen/workplace context from cookbook, source or collection, and from operational section. A possible navigation structure is Library, Workspace, Journal and eventually Development. These are design proposals, not settled screens. Review current UI before redesigning.
5. Future CDP capabilities
The transition is from executing instructions to organising personal work, anticipating section needs and taking responsibility for readiness and standards. Responsibilities vary by employer.
Capability	Intended benefit
Section readiness	Reusable checklists, dish/component requirements and outstanding preparation
Production planning	Combine shared component requirements across dishes, scale batches, deduct usable stock and account for yields
Stock and par levels	Anticipate replenishment within delegated responsibilities
Quality standards	Approved plating references, portion sizes, sensory checks and section-specific specifications
Handover	Communicate outstanding jobs, shortages and relevant issues
Delegation	Optional task assignment where the chef has authority and colleagues agree to use the system
Professional development	Record practice, feedback and increasing independence; never imply formal certification


These are future candidates, not current implementation requirements. Avoid introducing team accounts, permissions infrastructure or forecasting engines solely to anticipate them.
6. Service intelligence — deliberately constrained
Existing EPOS and kitchen display systems may already collect order volumes, timings and sales. A personal app should not duplicate them or require a commis or CDP to gather commercial data outside their responsibilities.
- No live order tracking or mandatory service input in current scope.
- No independent restaurant commercial analytics, menu profitability or kitchen-wide management dashboards.
- Historical order analysis is optional and conditional on authorised access and a demonstrated personal or section-level need.
- EPOS integration is deferred; do not assume API access or employer approval.
- Prefer useful retrospective observations (shortages, surplus, preparation bottlenecks, lessons) to comprehensive order capture.
- Never infer actual production, wastage or leftovers from sales counts alone. Mark estimates as estimates.
A future authorised import might help section planning, but the application must remain valuable without it.
7. Data ownership and portability
Distinguish personal culinary knowledge from workplace-specific material and restricted business information. A kitchen context is not itself a security boundary or permission to retain employer data. Avoid collecting customer information; minimise sensitive content. Consider export, deletion, backup and separation of workplace material. Do not send confidential material to external AI services without appropriate authorisation.

Future Mep-produced curated knowledge packages could reduce empty-library friction. Consider portable structured collections with stable identifiers, relationships, provenance, licensing and versioning. Do not build a marketplace now. Use original or appropriately licensed content; do not reproduce protected cookbook text or imagery without permission.
8. Architecture direction and review boundaries
Earlier discussions suggested Preact, TypeScript, Vite and Dexie/IndexedDB with a local-first approach and optional synchronisation. These are unverified here: inspect the repository before treating them as facts. Evaluate the current persistence model, migrations, offline behaviour, backup/export and cross-device synchronisation. IndexedDB on separate devices does not automatically synchronise. Supabase is a possible option, not an agreed dependency.

Prefer a shared culinary domain model over disconnected modules. For example, stock may be a library component, a dependency of a dish, a production requirement and the subject of a journal entry. Preserve historical meaning when recipes or specifications change; investigate whether snapshots or version references are needed for completed tasks and future production records.

Keep deterministic calculations separate from AI interpretation. Validate quantities, units and references; show uncertainty and require review for consequential changes. Food safety guidance should be sourced and must not override workplace procedures.
9. Proposed sequencing
1. Audit existing application, schema, navigation and data integrity. Identify what already works.
2. Correct foundational composition issues and strengthen library search, editing, relationships and import workflows.
3. Improve desktop/mobile usability, persistence and portability; resolve sync needs before relying on multi-device workflows.
4. Develop personal prep lists, scaling, reusable templates and practical sequencing.
5. Introduce lightweight capture/inbox and journal, integrating with existing import mechanisms where sensible.
6. Validate through real shifts; prioritise observed friction and usefulness over speculative features.
7. Explore CDP section readiness, production planning and standards when responsibilities justify them.
This ordering is provisional. Claude should identify dependencies and opportunities to deliver smaller useful increments. Desktop usability is a cross-cutting priority from the beginning, not a late-stage port.
10. Request to Claude Code
Review this document against the actual repository. For this initial review, do not implement features, migrate data, install dependencies or rewrite the application. Return:
1. A concise inventory of current capabilities, architecture and relevant files, with concrete repository references.
2. A gap analysis against immediate scope, distinguishing implemented, partial, absent and uncertain capabilities.
3. An assessment of the DishElement correction, including existing schema, migration and backwards compatibility risks.
4. Recommendations for mobile/desktop navigation, library/workspace boundaries and cross-device persistence, grounded in current code.
5. A prioritised incremental implementation plan with dependencies, testing and migration safeguards, and the smallest useful first milestone.
6. Decisions requiring the owner's input, alternatives and trade-offs. Explicitly flag assumptions and avoid treating future ideas as approved requirements.
For subsequent approved implementation, preserve existing user data, test migration and rollback/backup paths, and validate core flows on mobile and desktop. Prefer reversible changes and document consequential decisions. Do not build enterprise or service-tracking infrastructure in anticipation of hypothetical demand.
11. Decision summary
Agreed: personal culinary library and workflow first; support progression to CDP later; direct ingredients and components in dishes; desktop and mobile as first-class targets; hybrid AI importing; curated collections as future direction; commercialisation deferred; minimal service interaction; respect role boundaries.

Proposed for review: exact domain schema, inbox, journal structure, navigation/context switcher, synchronisation strategy, prep sequencing and CDP feature order.

Open: product name, current repository capabilities, employer-specific permissions and workflows, exact implementation milestones.