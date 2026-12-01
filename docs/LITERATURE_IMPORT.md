# Importing culinary literature (Topic 4)

30 Nov 2026. Approved product principles are in DECISIONS 92–95 and SPEC → Culinary knowledge → Literature. This document holds the assessment behind them and the technical options still open. No literature-importing implementation is authorised.

Labels: **Built**, **Approved** (agreed direction, not built), **Option** (a technical possibility, not chosen), **Open**.

## Outcome (30 Nov 2026)

- Literature importing is a major capability. References only is the foundation, not the limit (92).
- Three content boundaries: the distributed app; the chef's private library; Gus's curated collections. Private material never becomes part of the other two by default. Gus gives general tools for material the chef is permitted to use, copyrighted or not; the chef is responsible for permission; no DRM circumvention (92).
- Four layers kept distinguishable: source identity and documents; retrievable document content; integrated culinary knowledge; personal interpretation. Retrieval doesn't wait for integration (93).
- Priorities: C progressive integration (default), B assisted integration of a chosen scope, A manual integration (permanent). One architecture, interchangeable (93).
- Discovery generous, adoption conservative; duplication, variation and contradiction kept visible; layered understanding; complete chef control (94).
- Storage and backups: complete backups keep their meaning; a separately named smaller backup may leave out replaceable documents and indexes, never irreplaceable material (95).
- Topic 5 (DECISION 96): AI is deferred. Everything here that doesn't need generative AI continues: document import and rendering, PDF and EPUB extraction, structure and locators, local full-text indexing, alias matching, discovered associations, duplicate detection, manual and rules-based integration, printed-text OCR, comparison and annotation. Automated processing isn't generative AI. AI-dependent parts of assisted integration (B) are deferred; handwriting recognition may be assessed on its own, with no technology chosen.
- Open: source inventory and formats; storage and index representation; locators and reconnection; recognition technology; review and reversal; conflicting contributions; backup implementation; sequencing.

## 1. What exists today

- **Backup import** (`importData.ts`): a whole-notebook `.zip` that replaces everything. Not a route for outside material. **Built**
- **Seed loader** (`testing.ts → loadSeed`): development only. **Built**
- **Shorthand reader** (`core/ingredients/shorthand.ts`, `saveLines`): pasted or typed ingredient lines ("200g banana shallots, sliced") become lines matched to components and ingredients. **Built**
- **Step reader** (`core/parser/`): method text becomes steps with times, settings, holds, equipment and @refs, with draft/ready status. Tested against real kitchen phrasing. **Built**
- **Paper-sheet reader** (`sheets.ts`): typed lines from chef's sheet. **Built**
- **Photos**: capture, technique and dish photos, shrunk to a 2000 px JPEG. The sheet photo is workplace by definition. **Built**
- **Journal and notes**: free text, linkable to records. **Built**
- **Sources with locators, concepts, reference notes, evidence links, subjects.** **Approved**, not built.

Nothing reads PDF, EPUB or text files, and there's no OCR. In practice "import" today means typing or pasting into two good readers. That's a sound base: whatever extracts text later can hand it to the same readers rather than invent new ones.

## 2. The material, and what it's like to work with

| Material | Typical examples | What can be got out of it on a phone, offline | Main problems |
|---|---|---|---|
| Printed books | Bocuse, Larousse, McGee | Nothing automatically. The chef cites a page and writes their own notes; can photograph a page | Most of a working chef's references. Photos of pages are the only route in without retyping |
| Born-digital PDF | supplier specs, house documents, some cookbooks sold as PDF | Text layer via pdf.js (in the browser, ~1 MB) | Reading order across columns, tables of quantities, fractions, hyphenation, headers and footers mixed into the text. Recipe structure isn't marked up |
| Scanned PDF or page photos | a scanned book, a kitchen's recipe folder, handwritten notebooks | Only with OCR. Tesseract.js runs offline in the browser (several MB of language data, slow on a phone, weak on handwriting and unusual layouts). iPhone Live Text works well but can't be called from a web app: the chef selects text in Photos and pastes it | Accuracy; quantities misread (½ as 1/2 or 12); handwriting mostly beyond on-device OCR |
| DRM-free EPUB | some publishers, self-published books | Very good: EPUB is zipped XHTML with chapters, headings and lists intact | Uncommon for mainstream cookbooks |
| Protected ebooks | Kindle, Apple Books | Only what the store lets you copy: highlights and short copied passages, within publisher limits | The files can't be opened, and Gus never gets round the protection |
| Personal notes | Apple Notes, Google Docs, phone photos of a notebook | Paste or plain text through the existing readers | Mixed content: a recipe, a prep list and a reminder in one note |

The Dumbleton recipe collection's arrangement and format haven't been established, so nothing here assumes it.


## 3. Boundaries and permissions

- **The distributed app** (code, the culinary framework, foundational vocabulary, tools) contains only Gus's own or properly licensed material. Established facts, principles, terms and techniques can inform the framework and Gus's own foundational knowledge; protected expression and distinctive substantial arrangements of other works can't be reproduced in it without a legal basis.
- **The chef's private library** holds whatever the chef imports and everything derived from it. Gus treats a copyrighted book like any other document: no page limits, no public-domain-only rule, no rights paperwork for ordinary importing. The chef is responsible for whether acquiring, copying, processing and using it is permitted; private use isn't a blanket exception. Gus never circumvents DRM.
- **Curated collections** (Topic 8) contain original, public-domain or licensed material only.
- Keeping something on the device, sending it for outside processing, syncing it and publishing it are four separate questions. Agreeing to one doesn't agree to the others. Private material never enters the app, a public dataset or a shared collection by default.
- Workplace marks (76) apply to imported material exactly as to captures: a kitchen's recipe folder is workplace or not known, whatever route it came in by.

## 4. Four layers

1. **Source identity and documents.** The source record (77) and, where the chef has one, the original document: file or page images, unedited. A source with no document still works through its bibliographic record, locators and notes.
2. **Retrievable document content.** Extracted text, its structure (chapters, headings, entries, lists, tables) and locators back to the original. Searchable as soon as it exists. Correctable (recognition errors) without touching the original. Not a knowledge graph and not one record per claim: a document's content can be stored as structured text with locators.
3. **Integrated culinary knowledge.** Preparations, variations, techniques, ingredients, concepts and reference notes that the chef has adopted, each crediting its source and locator.
4. **Personal interpretation.** Journal entries, investigations, findings, house variations, preferred working knowledge.

AI-assisted suggestions (Topic 5) sit outside all four until the chef adopts them, and stay labelled as AI-assisted where kept.

## 5. Different kinds of literature

- **McGee, *On Food and Cooking***: few recipes, dense explanation. Its value is in concepts (emulsions, gelatinisation, the Maillard reaction) and in why things fail. Its passages surface on concept and technique pages; what's integrated is mostly reference notes and links to concepts and investigations. Extracting "recipes" from it would miss the point.
- **Larousse Gastronomique**: an A–Z encyclopaedia of entries and cross-references. Useful for subjects, ingredient and technique enrichment, and aliases (classical names, French terms). Imported whole, it's mostly looked up: its entries surface in search and on pages, and few become records.
- **Bocuse**: classical recipes with a clear structure. Here recipe extraction pays off: a chosen recipe becomes a variation credited to Bocuse with page numbers, beside the house and personal versions (DECISION 84).

Three sources, three different shapes. Any import design that only extracts recipes serves one of them.

The same holds inside one book: Larousse has formulations, history and terminology side by side; a notebook has a recipe, a supplier and a reminder on one page. So the importer keeps each document's own structure (layer 2) and lets any part of it be integrated as whatever it is: a variation, a concept note, a technique variant, an ingredient fact, an alias, or nothing at all. No per-author importers. Material that fits no recipe structure (history, illustrations, explanations) stays retrievable in layer 2 and can be linked or noted.

## 6. How the three priorities share one architecture

- **C, progressive integration (default).** Import once; Gus extracts and indexes what it can; the document becomes searchable and starts appearing in context (see 7). Nothing has to be reviewed first. The chef integrates passages when they become relevant: from a search hit, a "from your literature" panel on a page, or while reading.
- **B, assisted integration.** The chef chooses a scope (a passage, chapter, subject, notebook or whole suitable document) and asks for structured proposals: records, classifications, relationships. Proposals are reviewed and accepted, edited or rejected; until then they're suggestions, not knowledge. Likely most valuable for personal notebooks and existing recipe collections. Assistance may be rules-based (the existing shorthand and step readers) or AI-assisted (Topic 5).
- **A, manual integration (permanent).** Type, paste, cite, classify and link by hand. The same records and credits as C and B.

All three write the same layer-3 records with the same source credits, so a chef can move between them per passage. The priority order is a product priority, not a build order.

## 7. Discovery and adoption

What a page (ingredient, preparation, technique, concept) shows from imported literature, from most to least tentative:

1. **Potentially relevant passages**: search hits from layer 2, matched on the page's name, aliases and linked concepts. Generated when shown, not stored. Labelled as passages from a source.
2. **Suggested relationships**: "this passage seems to be about this technique", stored only if the chef keeps it.
3. **Integrated reference knowledge**: what the chef has adopted (layer 3).
4. **Reviewed formulations and explanations**: adopted and checked for use.
5. **Personal findings**: layer 4.

Importing a large document creates a source, its document and its content, and nothing else: no thousands of draft recipes, no review queue. Search (87) gains document content as a separate kind of result ("in a source: Larousse, *beurre blanc*, p. 112"), ranked with the same explanations and never confused with a record.

Full-text retrieval covers documents Gus can legitimately read (text PDFs, DRM-free EPUB, recognised scans, notes). **Option** for the index: in-memory search over stored text for a modest library; a persisted inverted index (regenerable, so excluded from smaller backups) once collections grow. Measured on real documents before choosing.

## 8. Duplication, variation and contradiction

| Case | What Gus does | Uses what exists |
|---|---|---|
| The same document imported twice | Detect by file hash; offer to link to the existing source instead | **Option**, new |
| Same culinary identity, different names (sauce mousseline / Chantilly hollandaise) | Suggest an alias or a merge of identities; never merge content silently | Aliases, merge (**Built**) |
| The same explanation in several sources | Show each source's account; don't collapse them | Evidence links (**Approved** 77) |
| Complementary knowledge | Both attached to the concept or technique | Reference notes (**Approved**) |
| Alternative formulations and methods | Separate variations, each credited | Variations (**Built**) |
| Apparent contradiction from context (batch size, equipment, outcome, era) | Show side by side with the context fields that differ | Compare (**Built** for variations) |
| Genuine disagreement | Show both, attributed; offer to start an investigation | Investigations (**Approved** 89) |

Existing sources, concepts, reference notes, variations and compare cover most of this. Typed relationships (supports, elaborates, qualifies, contrasts, contradicts) stay exploratory until real material shows plain links aren't enough.

## 9. Layered understanding and control

A page leads with concise working knowledge, with deeper explanation, source accounts, differences, uncertainties and personal findings a tap away. Within one page, not separate tabs or modes. Each piece shows whose it is: Gus's own foundational writing, an attributed published account, the chef's synthesis, or an AI-assisted synthesis. The chef can mark preferred working knowledge without hiding the alternatives. When understanding changes, earlier conclusions keep their evidence (versions **Built**; journal **Built**). Imported literature or generated text never replaces a house instruction or operational formulation; food-safety rules (HouseRule, shelf life, targets) stay authoritative.

Control the chef keeps: correcting bibliography and locators; choosing scope and automation; correcting extracted text; amending classifications and relations; rejecting suggestions; reconciling or separating identities; keeping alternatives; setting preferred knowledge; removing documents and derived material selectively; working with no AI at all.

**Reversal.** What exists: `snapshot.ts` (multi-table undo held in memory for the Undo bar, seconds long) and per-variation version history (copy-on-write, restorable). Neither covers undoing a large import a week later. **Option**: an import batch record, with each created row carrying its batch id, so a batch can be listed and reversed. Reversal removes only what's untouched: anything since edited, used on a sheet or menu, linked to other knowledge or adopted is kept and listed for the chef to decide. Proposed for assessment, not approved.

**Removal is three different things**: removing the document (keep the source, its content and everything integrated, with a note that the file is gone and a way to reconnect it); removing the extracted content (keep integrated knowledge with its locators); removing integrated knowledge (ordinary deletes with Undo).

## 10. Personal notebooks and recognition

The stages, each separable: capture (photo or scan) → OCR of print → handwriting recognition → layout analysis (columns, tables, which lines belong together) → interpretation (this is a recipe, these are quantities) → structured extraction (lines, steps) → review.

| Stage | Conventional, local | AI-assisted (Topic 5) |
|---|---|---|
| Print OCR | Tesseract (WASM) in the browser; slower on a phone, fine on a laptop | Better on poor scans |
| Handwriting | Weak | The main reason to consider AI here |
| Layout | Rules for simple pages | Better on mixed pages |
| Interpretation and extraction | The existing shorthand and step readers, which already flag what they're unsure of | Proposals for review |

Rules whatever the method: the original image is kept as evidence; uncertain readings are kept as uncertain and shown, not guessed; missing quantities, units, yields, times, methods and safety instructions are never invented; anything extracted is a draft until the chef reviews it for use. Retyping stays possible but isn't the intended answer for a substantial handwritten collection. Recognition technology and accuracy are open.

## 11. Storage, retention and backups

Assessment for a phone PWA (Dexie on IndexedDB, persistent storage already requested, **Built**):

- **Storage limits.** Browsers give a site a share of free disk, and iOS can evict a site's data under pressure unless persistence is granted. A few hundred megabytes of PDFs and page images is plausible for a working library; how far that goes on an iPhone has to be measured with real files. Desktop browsers are more generous.
- **Memory and processing.** Extracting a 400-page PDF or recognising a notebook on a phone is slow and can be killed when the app goes to the background. Heavy processing suits the desktop (Phase 14 desk use, DECISIONS 71–72), with results reaching the phone by backup or a future sync. Mobile keeps reading, searching and light integration.
- **Rendering.** Showing an original page on a phone (zoom, pages) is real work for PDFs; page images are simpler. **Option**: show the original page image beside extracted text.
- **What kinds of data there are:** irreplaceable (the chef's notes, notebook photos, integrated knowledge, journal); reacquirable published documents; bibliographic records and locators (small, always kept); regenerable indexes (never need backing up).
- **Backups.** A complete backup keeps its meaning: everything (76). **Option**: a separately named smaller backup that leaves out chosen reacquirable documents and all regenerable indexes. It always keeps sources, locators, annotations, relationships and every irreplaceable item, and says plainly what it left out. A left-out document can be reconnected later by choosing the file again, matched by hash or by the chef.
- Workplace marks apply throughout: import, storage, search, deletion and any future disclosure.

## 12. Staged approach (provisional)

| Stage | What | Depends on | Where it runs |
|---|---|---|---|
| 1 | Sources, locators, reference notes (77) | Schema | Phone and desktop |
| 2 | Importing suitable documents (text PDF, EPUB, page images, notes) and viewing the original | 1; storage measurements | Both; large imports on desktop |
| 3 | Local extraction, indexing and retrieval, in search and on pages | 2; search work from Topic 3 (87) | Extraction on desktop preferred; search on both |
| 4 | Selective integration from passages (manual and rules-based) | 3 | Both |
| 5 | Scanned and handwritten material | 2, 3; recognition choice | Desktop preferred |
| 6 | Assisted integration of a chosen scope (rules-based now; AI-assisted proposals deferred, DECISION 96) | 4 | Desktop preferred |
| 7 | Literature-grounded culinary reasoning (deferred, DECISION 96) | 3, 6 | Open |

Stages 1–4 need no AI and no network. Nothing here selects an OCR dependency, AI provider, embedding model, vector store or sync design. Test material must be original, public-domain or licensed: Louis's own notebooks and notes, public-domain books (Escoffier's own French text of *Le Guide culinaire*; he died in 1935, so it's out of copyright in the UK; a translation needs checking separately), and synthetic pages written for the purpose.

## 13. Data (Option, not authorised)

- `Source` (approved) gains an optional rights note and a workplace mark.
- A **document**: belongs to a source; file or page images, format, page count, hash, whether held on this device. Private.
- **Document content**: extracted text with structure and locators, per document; correctable, with corrections kept apart from the raw extraction.
- **Excerpt** (optional): a chosen passage with its locator and the chef's note, for linking and evidence.
- **Import batch** (for assessment): created rows carry its id.
- Integrated knowledge uses existing records with source credit (77, 80). No parallel "imported recipe" type.
- Export: documents and content round-trip in complete backups; the export format marks them as private library material.

## 14. Open

Actual source inventory and accessible formats; document storage and index representation; locators and document reconnection; recognition technology and accuracy; import review and reversal; how conflicting source contributions are represented; backup and retention implementation; final sequencing.
