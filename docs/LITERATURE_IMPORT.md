# Importing culinary literature (Topic 4): assessment

Exploratory assessment, 30 Nov 2026. Nothing here is approved or authorised. Labels: **Built**, **Approved** (DECISIONS 77–91), **Option** (an alternative for discussion).

The aim isn't to store documents or pull out recipes for their own sake. Whatever comes in should serve direct retrieval, menu-centred discovery, ingredient, technique and concept enrichment, source pages, personal annotations, investigations and, later, grounded AI help.

## 1. What exists today for getting material in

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
| Printed books | Bocuse, Larousse, McGee | Nothing automatically. The chef cites a page and writes their own notes; can photograph a page | Most of a working chef's references. Photographing a book isn't permission to digitise it |
| Born-digital PDF | supplier specs, house documents, some cookbooks sold as PDF | Text layer via pdf.js (in the browser, ~1 MB) | Reading order across columns, tables of quantities, fractions, hyphenation, headers and footers mixed into the text. Recipe structure isn't marked up |
| Scanned PDF or page photos | a scanned book, a kitchen's recipe folder, handwritten notebooks | Only with OCR. Tesseract.js runs offline in the browser (several MB of language data, slow on a phone, weak on handwriting and unusual layouts). iPhone Live Text works well but can't be called from a web app: the chef selects text in Photos and pastes it | Accuracy; quantities misread (½ as 1/2 or 12); handwriting mostly beyond on-device OCR |
| DRM-free EPUB | some publishers, self-published books | Very good: EPUB is zipped XHTML with chapters, headings and lists intact | Uncommon for mainstream cookbooks |
| Protected ebooks | Kindle, Apple Books | Only what the store lets you copy: highlights and short copied passages, within publisher limits | The files can't be opened, and getting round the protection isn't an option (SPEC → Future directions; it's also unlawful in the UK) |
| Personal notes | Apple Notes, Google Docs, phone photos of a notebook | Paste or plain text through the existing readers | Mixed content: a recipe, a prep list and a reminder in one note |

The Dumbleton recipe collection's arrangement and format haven't been established, so nothing here assumes it.

## 3. Rights: what the app can and can't assume

I'm not a lawyer; this is the working position I'd design to.

- UK copyright hasn't changed for this. The government's March 2026 report on copyright and AI recommended no immediate reform and dropped its earlier preferred text-and-data-mining exception. The existing exception (CDPA s29A) covers computational analysis for non-commercial research by someone with lawful access; it isn't a general permission to digitise books.
- There's no general private-copying exception in the UK (the 2014 one was quashed in 2015). Owning a book doesn't make a scan of it the owner's to process.
- So the app shouldn't encourage bulk digitising and shouldn't assume any source's contents are available to it. What it can always do: hold a reference, a locator and the chef's own words. Anything held from a source (a page photo, a file, a selected passage) is the chef's private reference material. Like workplace material, it never leaves the device except in their own backups, and it's never part of a shared or curated export.
- Different sources carry different terms: a book the chef owns, a house document (workplace, DECISION 76), a supplier spec, a licensed collection (Topic 8). The source record should be able to say which applies, as a plain note, not a rights engine.

## 4. Four kinds of content to keep apart

The approved model (77) already separates sources from knowledge. Importing adds a layer underneath and one on top:

1. **Original source material**: the file, page photo or copied passage exactly as held, with its locator. Never edited.
2. **Extracted structure**: what was taken from it: ingredient lines, steps, an entry heading, a table of ratios. Each piece credits the source and locator (77, 80), and the chef can correct it.
3. **Personal interpretation**: reference notes, journal entries, house variations, investigations. The chef's own words.
4. **AI suggestions** (later, DECISIONS 65, 85): always labelled as such, never applied or credited automatically, and never mistaken for 1 or 2.

Search, source pages and future AI grounding all depend on being able to tell these apart, so the distinction belongs in the data, not just the screens.

## 5. How the representative sources would actually be used

- **McGee, *On Food and Cooking***: few recipes, dense explanation. Its value is in concepts (emulsions, gelatinisation, the Maillard reaction) and in why things fail. Import here means a source page with locators and the chef's reference notes, linked to concepts and investigations. Extracting "recipes" from it would miss the point.
- **Larousse Gastronomique**: an A–Z encyclopaedia of entries and cross-references. Useful for subjects, ingredient and technique enrichment, and aliases (classical names, French terms). It suits "look this up and note what matters", not wholesale import.
- **Bocuse**: classical recipes with a clear structure. Here recipe extraction pays off: a chosen recipe becomes a variation credited to Bocuse with page numbers, beside the house and personal versions (DECISION 84).

Three sources, three different shapes. Any import design that only extracts recipes serves one of them.

## 6. Architectural alternatives

**A. References only.** Sources, locators and the chef's own notes; page photos as ordinary captures attached to a source. No files, no extraction.
Cheap, clear on rights, already approved in principle. Search never reaches the book's words, only the chef's. Works fully offline.

**B. A personal document shelf, on the device.** The chef adds files they lawfully hold (PDF, DRM-free EPUB, page photos) to a source. Gus extracts text on the device (pdf.js; EPUB unzipped; OCR optional and later). The chef **selects passages**; each selection becomes an excerpt with its locator, and a selected recipe can be sent through the existing shorthand and step readers into a variation, credited. Search covers excerpts and anything extracted, labelled as source text.
More useful, more work. Costs: files make backups much larger (backups are complete by rule, 76); browser storage limits and eviction on iPhone need testing with real files; a reader view for PDFs and EPUBs on a phone is real effort.

**C. Off-device processing.** OCR, layout analysis or AI extraction through the chef's own API key or a small server. Best quality, especially for scans and handwriting. Blocked for now by the DECISION 1 review, and by the rights position in section 3 for anything the chef doesn't hold the rights to process. Revisit with Topic 5.

**D. Licensed structured collections.** Material from rights holders, already structured and credited. That's Topic 8; it may turn out to be the only way well-known books arrive as more than references.

These aren't exclusive. A is the floor under all of them, and B can be built in thin stages: selection and excerpts before extraction; extraction before OCR; full-text search of held files last, if at all.

## 7. What it would ask of the data (nothing authorised)

- `Source` (approved) gains an optional rights note and a workplace mark (house documents).
- A **source document**: a file or set of page images held for a source, with format and page count. Private, never in a shared export.
- An **excerpt**: source, document (optional), locator, the selected text or image region, the chef's note. The unit that search, source pages, investigations and evidence links point at.
- Extracted lines and steps go into ordinary variations with source and locator credit (77, 80). No parallel "imported recipe" type.
- Export: documents and excerpts round-trip in backups; the export format documents them as private reference material.

## 8. Questions

1. What do you actually hold digitally now? Which books exist as PDF or DRM-free EPUB rather than print, Kindle or Apple Books?
2. Is A enough for the first version, with page photos as captures? Or does B's passage selection matter soon?
3. Should search ever reach the full text of a held file, or only passages you've chosen? The second is easier to defend and keeps results meaningful.
4. Large files in backups: always included, as the rules say now, or an option to leave documents out with a clear warning?
5. Handwritten notebooks (yours and kitchens'): wait for Topic 5 (AI), or is careful retyping through the existing readers acceptable in the meantime?
