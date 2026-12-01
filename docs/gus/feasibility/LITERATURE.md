# Literature feasibility (desk)

Feasibility outcome (desk), S0, 1 Dec 2026. Device measurements not yet run.

> **About the sources** (added at review, 1 Dec 2026): the findings and links below come from one desk research pass. Each claim carries its label, but the individual links haven't all been re-checked. Before any decision rests on a particular source (provider, mechanism, storage choice), that source is opened and confirmed again.


Scope: the literature capability in D115 and GUS_ARCHITECTURE §6.6, the open storage question O-8, the Play Books question O-2, and the verification items V-2 and V-9 as they touch literature. Evidence, not decisions.

Labels used on every finding:
- **Established**: stated by an official or primary source, cited.
- **Desk-measured**: measured on a Windows desktop in Node 24 in a scratch folder outside the repository. Not device evidence.
- **Unverified**: an estimate, inference or secondary report that needs a device test or a better source.

---

## 1. Questions

1. How large are the documents and libraries, realistically?
2. What does extraction cost (pdf.js, EPUB), how good is the text, and what locators are available?
3. How much can an installed iOS PWA (and desktop Chrome/Edge) store, and how safely?
4. SQLite-WASM with OPFS and FTS5, or an in-house inverted index in IndexedDB?
5. What do hundreds of megabytes of documents do to backups?
6. What can be got out of Google Play Books (O-2), and other stores, without circumventing DRM?

---

## 2. Findings

### 2.1 Document and library sizes

- **Established**: Google Play Books accepts publisher ebook files up to 2 GB each, so very large files exist in the market ([Partner quick-start](https://support.google.com/books/partner/answer/9261355?hl=en)).
- **Established**: DRM-enabled Play Books titles larger than 128 MB can't be downloaded at all ([Play Books DRM options](https://support.google.com/books/partner/answer/3309439?hl=en)). That limit exists because some titles exceed it.
- **Established (secondary listing)**: a long, lightly illustrated public-domain cookery book (Project Gutenberg #10136) is listed at roughly 1–3.4 MB across its EPUB and HTML-with-images formats; the two listings disagree on which figure belongs to which format ([Gutenberg #10136](https://www.gutenberg.org/ebooks/10136), [mobile listing](https://m.gutenberg.org/ebooks/10136)).
- **Unverified (estimate)**: modern photo-led cookbooks. A full-page photo stored at reading resolution (about 1500×2000 px JPEG) is roughly 0.3–1 MB. A 250–350 page cookbook with 100–200 photos is therefore about 50–200 MB as a print-derived PDF, and about 20–80 MB as an EPUB with downsampled images. Text-only or lightly illustrated books are 1–10 MB. Page counts for reference works range from about 250 (typical cookbook) to over 1,000 (encyclopaedic references). No authoritative survey of cookbook file sizes was found.

Implied library sizes (Unverified, from the estimate above):

| Library | Mostly text (≈5 MB each) | Mixed (≈40 MB each) | Photo-heavy (≈120 MB each) |
|---|---|---|---|
| 20 books | 0.1 GB | 0.8 GB | 2.4 GB |
| 100 books | 0.5 GB | 4 GB | 12 GB |
| 300 books | 1.5 GB | 12 GB | 36 GB |

Extracted text is small by comparison: a 300-page book is about 1 MB of text (Desk-measured: the synthetic 300-page PDF below gave 0.96 M characters). Passages, index and locators for 300 books are therefore tens to low hundreds of MB, not GB (Unverified until the index format is chosen).

**Reading**: the originals, not the extracted content, drive storage and backup size. Photo-heavy libraries of 100+ books are multi-gigabyte on any device.

### 2.2 Extraction workloads

**PDF (pdf.js / pdfjs-dist)**
- **Desk-measured** (pdfjs-dist 6.5.438, legacy build, Node 24.15, Windows desktop, synthetic text-only A4 pages with a heading, a 12-line ingredient table and two columns of method; generated with pdf-lib):

| File | Size | Pages | Text items | Time | ms/page | Peak RSS | Peak JS heap |
|---|---|---|---|---|---|---|---|
| synthetic-300 | 0.92 MB | 300 | 35,100 | 0.95 s | 3.2 | 154 MB | 64 MB |
| synthetic-1000 | 3.08 MB | 1,000 | 117,000 | 2.85 s | 2.9 | 268 MB | 137 MB |

  Node's own baseline RSS was about 32 MB, and about 54 MB after loading pdf.js. Pages were processed one at a time with `page.cleanup()`. Time and memory scale roughly linearly with pages. A phone will be several times slower (Unverified; measure). These files contain no images; image-heavy PDFs of 100+ MB were not measured, and the whole file is held in memory when passed as `data` (Unverified for the browser path: measure, and test pdf.js range loading from a Blob).
- **Desk-measured**: text items come out in drawing order with x/y coordinates (sample: `"25 g" @ (50,750)`, `"shallot reduce" @ (100,750)`). Quantity and ingredient fall into separate items on the same baseline, so table rows and column order must be rebuilt from coordinates.
- **Established (secondary)**: `getTextContent()` returns items in paint order, not reading order; whether that matches reading order on multi-column pages depends on how the PDF was produced ([write-up](https://dev.to/bonzai2carn/the-three-tier-pdf-extraction-model-demystifying-pdfjs-52bc)); the API gives text for a single page with no further semantic information ([pdf.js #10073](https://www.github.com/mozilla/pdf.js/issues/10073)).
- **Consequence (Unverified)**: cookbook layouts (two columns, ingredient tables, sidebars, fractions as glyphs, hyphenation, running heads) need a layout pass: sort by column then baseline, join hyphenated lines, drop repeated headers and footers, and keep each passage's page number and bounding box. Quantities, units, temperatures and times must never be silently "repaired" (GUS §65); low-confidence text stays marked.
- **Locators for PDF**: page index (1-based, plus the printed page label where the PDF has one) and a rectangle in PDF user-space coordinates. Both survive re-extraction of the same file. Desk-measured: coordinates are available per text item.
- **Desk-measured bundle cost** (pdfjs-dist 6.5.438): `pdf.min.mjs` 474 KB (136 KB gzip); `pdf.worker.min.mjs` 1.27 MB (379 KB gzip). Character maps and standard fonts are extra and only needed for some files. Loaded lazily, only on the literature route and in the extraction worker, so it doesn't weigh on the shift screens.
- **Scanned PDFs**: no text layer, so nothing to extract. OCR is out of scope now. Later option only: Tesseract.js runs offline in the browser; its English data is about 2 MB with the "fast" model and about 10 MB for the default ([Tesseract.js performance notes](https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/docs/performance.md), [v6 notes](https://unpkg.com/tesseract.js@6.0.1/docs/performance.md)). Gus should detect "no text layer" and say so plainly, keeping the PDF for consultation only.

**EPUB**
- **Established**: EPUB is a zip of XHTML with a package document; locations are addressed with EPUB Canonical Fragment Identifiers (`epubcfi(...)`), a W3C/IDPF specification also published as ISO/IEC 23736-6 ([EPUB CFI, W3C](https://w3c.github.io/epub-specs/epub33/epubcfi/), [IDPF CFI 1.1](https://idpf.org/epub/linking/cfi), [ISO/IEC 23736-6](https://www.iso.org/standard/76797.html)).
- **Established**: foliate-js renders EPUB (and MOBI/KF8, FB2, CBZ; PDF experimentally via pdf.js), includes CFI utilities and navigates by CFI; its author says it isn't stable, has no formal releases, and recommends pinning a commit ([foliate-js](https://github.com/johnfactotum/foliate-js)). A CFI-only utility also exists ([readium EPUBCFI](https://github.com/readium/EPUBCFI)).
- **Unverified (inference)**: EPUB extraction is cheap: unzip (fflate, already planned for backups), parse each XHTML with `DOMParser`, keep headings and lists. Structure is far better than PDF. A passage locator is the spine item plus a CFI, with the chapter heading kept as a human-readable label.
- Extraction should run in a dedicated worker in the foreground with honest progress and resumable state per page or spine item (GUS_ARCHITECTURE §13). iOS suspends backgrounded PWAs (Unverified: measure how an interrupted extraction resumes).

### 2.3 Storage on iOS and desktop

- **Established**: from Safari 17 / iOS 17 / macOS Sonoma, a browser app's origin may use up to 60% of total disk, other WebKit apps 15%; all origins together up to 80% (browser) or 20% (other apps); a Home Screen web app has the same quotas as in the browser; exceeding the origin quota fails with `QuotaExceededError` ([WebKit, Updates to Storage Policy, Aug 2023](https://webkit.org/blog/14403/updates-to-storage-policy/)).
- **Established**: the quota counts localStorage, Cache API, IndexedDB, service worker and File System (OPFS) data; quota is an upper limit, not a guarantee, and may vary with usage ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/), [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).
- **Established**: eviction is per origin, least-recently-used, under overall-quota or storage pressure, or after a period unused; an origin in persistent mode or with an active page may be protected. `persist()` is granted by heuristics, one being whether the site is opened as a Home Screen web app ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)).
- **Established**: Safari deletes script-writable storage after seven days of Safari use without interaction; "web applications added to the home screen are not part of Safari and thus have their own counter of days of use" ([WebKit, March 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). MDN describes the 7-day rule but doesn't state a home-screen exemption ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). Treat the exemption as "own counter", not immunity (Unverified on current iOS).
- **Established**: Chrome/Edge allow an origin up to 60% of total disk in both best-effort and persistent modes, with all origins up to 80%; `persist()` is granted or denied automatically from engagement ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)).
- **Established**: `createSyncAccessHandle()` (OPFS synchronous handles, worker only) is supported on iOS Safari from 15.2 and `flush()` from 16.4; the `readwrite-unsafe` mode (needed for multiple writers on one file) isn't supported on iOS ([caniuse, createSyncAccessHandle](https://caniuse.com/mdn-api_filesystemfilehandle_createsyncaccesshandle), [caniuse, mode](https://caniuse.com/mdn-api_filesystemfilehandle_createsyncaccesshandle_mode), [WebKit OPFS post](https://webkit.org/?p=12257), [WebKit bug 283959](https://bugs.webkit.org/show_bug.cgi?id=283959)).
- **Established**: IndexedDB Blob storage on iOS has had regressions: reading stored blobs terminated the networking process on iOS 18.4.x (fixed July 2025) ([WebKit bug 292142](https://bugs.webkit.org/show_bug.cgi?id=292142)); "Error preparing Blob/File data" on some iOS versions and in private mode ([bug 188438](https://bugs.webkit.org/show_bug.cgi?id=188438), [bug 268037](https://bugs.webkit.org/show_bug.cgi?id=268037)). No documented per-blob size limit was found.
- **Unverified**: OPFS write and read throughput on iPhone for 100+ MB files, and whether IndexedDB copies a large Blob into memory on write. No primary benchmark found; measure.
- **Reading**: on a 128 GB iPhone the quota is not the binding limit; free disk, eviction under pressure and blob reliability are. A few GB of literature is plausible on the phone; tens of GB is a desk-only library.

### 2.4 Passage search: SQLite-WASM + FTS5 vs in-house index

- **Established**: the official SQLite WASM build's default `opfs` VFS needs `SharedArrayBuffer`, so COOP/COEP headers; without them it won't load. `opfs-sahpool` needs no COOP/COEP, is the fastest OPFS option, but allows no concurrent connections across tabs without pause/unpause (from 3.50). Safari before 17 can't run the default `opfs` VFS; `opfs-sahpool` works from Safari 16.4 ([SQLite WASM persistence](https://sqlite.org/wasm/doc/trunk/persistence.md)).
- **Established (secondary)**: wa-sqlite offers several VFSs; reports disagree on Safari multi-tab behaviour (one guide says OPFSCoopSyncVFS works on Safari; one issue reports deadlocks in Chrome and Safari) ([PowerSync docs PR](https://github.com/powersync-ja/powersync-docs/pull/66/files), [PowerSync issue 785](https://github.com/powersync-ja/powersync-js/issues/785)).
- **Unverified (inference)**: COOP/COEP are HTTP response headers; static hosts that can't set custom headers (GitHub Pages is one, per common practice; check against HOSTING_OPTIONS.md) can't enable `SharedArrayBuffer`. `opfs-sahpool` sidesteps this. COEP would also block cross-origin resources without CORP headers.
- **Desk-measured** (`@sqlite.org/sqlite-wasm` 3.54.1, Node, in-memory): FTS5 is compiled in; `sqlite3.wasm` is 879 KB (408 KB gzip) plus JS glue; inserting 60,000 passages of 60 words (≈3.6 M words, about the size of 15–20 books) took 0.83 s; a two-term `MATCH` with `unicode61 remove_diacritics 2` took 8 ms (`veloute` matched `velouté`). RSS 89 MB. Not OPFS, not a phone.
- **In-house inverted index in IndexedDB** (GUS_ARCHITECTURE §9): no new dependency, same Dexie transactions, same backup and rebuild path, works in every tab. Costs: many small IndexedDB writes per passage (posting lists), ranking and phrase queries written by hand. Performance at 300-book scale is unknown (V-8; Unverified).

| | In-house index (IndexedDB) | SQLite FTS5 (OPFS, sahpool) |
|---|---|---|
| New dependency | None | ≈0.4 MB gzip WASM + glue |
| Headers | None | None with sahpool; COOP/COEP for default VFS |
| Multi-tab | Yes (IndexedDB) | One tab holds the database; others must wait or pause |
| Phrase, prefix, BM25 ranking | Write ourselves | Built in |
| Second persistent store | No | Yes (a second database to back up, restore and keep consistent) |
| iOS maturity | IndexedDB is the existing path, with its blob caveats | OPFS sync handles supported; SQLite on iOS needs device proof |
| Rebuildable | Yes | Yes (derived) |

### 2.5 Backups

- **Established**: fflate streams zip creation (`Zip`, `ZipPassThrough` for no compression, `AsyncZipDeflate`), about 12.5 KB gzip at most ([fflate](https://github.com/101arrowz/fflate)).
- **Established**: the File System Access API (`showSaveFilePicker`, writable streams) is supported in desktop Chrome and Edge from 105, and not in Safari (macOS or iOS), Firefox or Chrome on Android ([caniuse](https://caniuse.com/native-filesystem-api)).
- **Established**: Web Share with files is available on Safari (`canShare` from 14); the specification lets the browser refuse based on size but sets no figure ([web.dev](https://web.dev/articles/web-share), [W3C Web Share](https://www.w3.org/TR/web-share/)).
- **Unverified (inference)**: on iOS there is no streaming file write. A backup must be assembled as a Blob (or in OPFS) and then shared or downloaded, so the peak is at least the size of the zip in storage or memory. Already-compressed PDFs, EPUBs and JPEGs gain nothing from deflate; `ZipPassThrough` (store) keeps CPU low. Whether iOS assembles a multi-GB Blob from parts without copying into memory is unknown; measure (V-9).
- **Unverified**: iOS share-sheet and download behaviour for files of 500 MB to several GB (Save to Files, AirDrop) is undocumented; measure.

Argument:
- A **complete** backup with a 4–12 GB literature library is impractical to produce on an iPhone and slow on a desktop. It must stay possible (directive §23, D118), and is best made on the desk through File System Access with true streaming.
- A **smaller** backup (chosen reacquirable originals left out; sources, locators, annotations, knowledge and irreplaceable media kept) stays in the low-MB to tens-of-MB range and is the routine phone backup. Passages and indexes are regenerable and need not be in either kind.
- Only reacquirable originals may be omitted. The manifest lists each omitted document by SHA-256, size and source, so a re-chosen file is reconnected by hash.
- Documents the chef can't reacquire (personal scans, a kitchen's folder, a file whose store download has since been withdrawn) must be marked non-omittable.

### 2.6 Google Play Books and other stores (O-2)

- **Established**: Play Books lets a buyer export a purchased book as EPUB or PDF from Library and devices, but "some publishers don't allow file exports" and rented books can't be exported; exported files often arrive as an Adobe ACSM licence needing Adobe Digital Editions; Google currently notes that the ADE export service is unavailable for previously downloaded EPUBs ([Play Books help, export](https://support.google.com/googleplay/answer/179863?hl=en-GB)).
- **Established**: publishers choose whether DRM applies per book. With DRM, downloads are Adobe Content Server 4 encrypted EPUB/PDF; DRM-enabled books over 128 MB can't be downloaded; without DRM buyers get "more flexibility in how they use the content file" ([Play Books DRM options](https://support.google.com/books/partner/answer/3309439?hl=en)).
- **Established**: users can upload their own PDF and EPUB files to Play Books and read them on any signed-in device ([Play Books uploads](https://support.google.com/googleplay/answer/11012086?hl=en-GB)). Whether an uploaded file can be downloaded again as a file, and whether Google Takeout includes Play Books files, could not be established from official sources ([Takeout help](https://support.google.com/accounts/answer/3024190?hl=en), [data portability schema](https://developers.google.com/data-portability/schema-reference/play)).
- **Established**: Amazon removed Kindle "Download & Transfer via USB" on 26 February 2025 ([Windows Central](https://www.windowscentral.com/hardware/amazon-kindle-download-pc-ban), [heise](https://heise.de/-10281763)).
- **Established (partial)**: Apple Books publishers manage DRM settings per book ([Apple Books partner](https://itunespartner.apple.com/books/support/33-copyright-digital-rights-management)); store purchases protected with FairPlay don't open outside Apple Books (secondary reports only).
- **Established (UK law)**: circumventing effective technological measures, and supplying tools or services primarily designed to do so, give rise to rights against the person doing it ([CDPA 1988 s.296ZA](https://www.legislation.gov.uk/ukpga/1988/48/section/296ZA), [s.296ZD](https://www.legislation.gov.uk/ukpga/1988/48/section/296ZD)).

**Outcome for O-2**:
- **Gus must not circumvent DRM**, read ACSM licences, integrate with Adobe/Readium LCP or any DRM scheme, or link to removal tools.
- Importable from Play Books: **DRM-free exports only** (where the publisher disabled DRM and allowed export). An ACSM file, or an EPUB/PDF that is encrypted, is detected and refused with a plain message; the chef can still create the bibliographic source and cite pages.
- Uploaded personal files: the chef's own originals should be kept outside Play Books and imported directly; re-download from Play Books isn't relied on.
- Kindle and Apple Books purchases: generally not importable; references and notes only.
- DRM-free sources: public-domain texts (Project Gutenberg, the chef's own scans), publishers' DRM-free editions, self-published and direct-sale PDFs, the chef's own notebooks and documents.
- Detection (Unverified, to build and test): EPUB `META-INF/encryption.xml` or `rights.xml` with encrypted resources; PDF encryption dictionary; `.acsm` extension or MIME type.

---

## 3. Proposed limits and formats for the initial release (to confirm on devices)

| Item | Proposal |
|---|---|
| Formats | PDF with a text layer; DRM-free EPUB 2/3. Scanned PDFs stored and viewable, marked "no text layer", not extracted |
| Refused | DRM-protected files (ACSM, encrypted EPUB/PDF), password-protected PDFs; plain message, source record still created |
| Max document size to test | 25, 100, 250 and 500 MB on iPhone; up to 2 GB on desktop |
| Page counts to test | 300 and 1,200 pages |
| Library sizes to test | 20 books (≈1 GB), 100 books (≈4 GB) on iPhone; 300 books (≈12 GB) on desktop |
| Extraction | Dedicated worker, one page/spine item at a time, resumable, progress shown; phone allowed, desk recommended for >100 MB |
| Locators | PDF: page index + page label + rectangle; EPUB: spine item + CFI + heading |
| Default retention | Originals local on the device that imported them; source records, locators, passages-derived knowledge and notes everywhere |
| Backup | Smaller backup routine on the phone; complete backup on the desk via File System Access |

---

## 4. Storage evidence for O-8 (not a decision)

Original documents:
- **IndexedDB Blobs** (through `MediaStore`): one store, one transaction model, already in Mep; content-addressed by SHA-256. Risk: iOS blob regressions (§2.3) and unknown memory behaviour for very large blobs.
- **OPFS files** (keyed by the same SHA-256, referenced from `MediaStore`): files sit outside IndexedDB and can be read in slices, which helps pdf.js range loading and backups. Same quota and eviction rules. Risk: a second place to keep consistent with records; garbage collection must cover both.
- A hybrid is possible behind `MediaStore` without touching callers: small media in IndexedDB, documents above a threshold in OPFS. Evidence needed: write/read time and peak memory for 100 MB and 500 MB on iPhone in both stores.

Passage search:
- The in-house index fits the architecture (§9) and avoids a second database and multi-tab locking. FTS5 is mature, fast on the desk and needs no COOP/COEP with `opfs-sahpool`, but brings a second persistent store and single-tab ownership.
- Evidence needed (V-8): query and build time of the in-house index on 20 and 100 books on an iPhone. Adopt FTS5 only if that fails the targets.

---

## 5. Backup implications

- Backup size is dominated by originals; passages and indexes are regenerable and excluded.
- Smaller backups are the practical everyday backup once a library exists; complete backups are a desk operation in practice, though still offered on the phone with an honest size estimate first.
- Compression: store originals (no deflate). Hash once at import and reuse the hash in the manifest.
- Restore of a smaller backup leaves documents "on your desk" (known, unavailable) until the file is chosen again and matched by hash.
- V-9 must include a backup with at least 1 GB of documents on iPhone.

---

## 6. Device measurements still needed

**iPhone (installed Home Screen PWA, latest iOS, test origin only)**
1. Fresh install; call `navigator.storage.persist()` and `persisted()`; record `estimate()` quota and usage.
2. Import test PDFs of 25, 100, 250 and 500 MB (synthetic or public-domain) into IndexedDB Blobs; record time, failures and memory (Web Inspector over cable); repeat with OPFS through a worker sync handle.
3. Quit, relaunch, reboot; confirm every blob reads back and hashes match. Repeat after 8+ days without opening the app and after filling the device close to full.
4. Extract a 300-page and a 1,200-page text PDF in a worker; record time, peak memory, and behaviour when the app is backgrounded mid-extraction and resumed.
5. Import and extract a DRM-free EPUB; navigate to a stored CFI after relaunch.
6. Build the in-house passage index for 20 books; record build time, index size and query latency.
7. Optional: run `opfs-sahpool` SQLite with FTS5 on the same corpus for comparison.
8. Produce a smaller and a complete backup with about 1 GB of documents; record peak memory, time and what the share sheet and Save to Files do; restore both into a staging database.
9. Confirm the refusal message for an ACSM file and an encrypted EPUB.

**Desktop (installed Chrome and Edge)**
1. Record `estimate()` and `persist()` results.
2. Import a 300-book synthetic library (≈12 GB); record time and quota use.
3. Extract a 1,200-page PDF and a 500 MB image-heavy PDF; record time and memory.
4. Complete backup through `showSaveFilePicker` with streaming fflate; confirm bounded memory and a verified re-read.

---

## 7. Desk measurement method

Scratch folder outside the repository; pdf-lib generated 300- and 1,000-page synthetic A4 PDFs with Times Roman text only (heading, 12-line ingredient table, two method columns, page number). Extraction used `getDocument({ data })`, `getPage`, `getTextContent`, `page.cleanup()` in sequence; memory sampled every 20 ms with `process.memoryUsage()`. SQLite FTS5 ran in memory with a seeded random 22-word culinary vocabulary. No copyrighted material was used. These are desktop Node figures and say nothing direct about iPhone performance.

---

## 8. Sources

- WebKit, Updates to Storage Policy (Aug 2023): https://webkit.org/blog/14403/updates-to-storage-policy/
- WebKit, Full Third-Party Cookie Blocking and More (Mar 2020): https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- WebKit, The File System API with Origin Private File System: https://webkit.org/?p=12257
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- caniuse, createSyncAccessHandle: https://caniuse.com/mdn-api_filesystemfilehandle_createsyncaccesshandle
- caniuse, createSyncAccessHandle mode: https://caniuse.com/mdn-api_filesystemfilehandle_createsyncaccesshandle_mode
- caniuse, File System Access API: https://caniuse.com/native-filesystem-api
- WebKit bugs 292142, 188438, 268037, 283959: https://bugs.webkit.org/show_bug.cgi?id=292142, https://bugs.webkit.org/show_bug.cgi?id=188438, https://bugs.webkit.org/show_bug.cgi?id=268037, https://bugs.webkit.org/show_bug.cgi?id=283959
- SQLite WASM persistence: https://sqlite.org/wasm/doc/trunk/persistence.md
- PowerSync docs and issue on wa-sqlite VFSs: https://github.com/powersync-ja/powersync-docs/pull/66/files, https://github.com/powersync-ja/powersync-js/issues/785
- fflate: https://github.com/101arrowz/fflate
- web.dev, Web Share: https://web.dev/articles/web-share; W3C Web Share: https://www.w3.org/TR/web-share/
- pdf.js issue 10073: https://www.github.com/mozilla/pdf.js/issues/10073; text extraction write-up: https://dev.to/bonzai2carn/the-three-tier-pdf-extraction-model-demystifying-pdfjs-52bc
- Tesseract.js performance notes: https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/docs/performance.md, https://unpkg.com/tesseract.js@6.0.1/docs/performance.md
- EPUB CFI: https://w3c.github.io/epub-specs/epub33/epubcfi/, https://idpf.org/epub/linking/cfi, https://www.iso.org/standard/76797.html
- foliate-js: https://github.com/johnfactotum/foliate-js; readium EPUBCFI: https://github.com/readium/EPUBCFI
- Google Play Books, export: https://support.google.com/googleplay/answer/179863?hl=en-GB
- Google Play Books, uploads: https://support.google.com/googleplay/answer/11012086?hl=en-GB
- Google Play Books partner, DRM options: https://support.google.com/books/partner/answer/3309439?hl=en
- Google Play Books partner, quick-start (2 GB): https://support.google.com/books/partner/answer/9261355?hl=en
- Google Takeout help: https://support.google.com/accounts/answer/3024190?hl=en; Play data portability schema: https://developers.google.com/data-portability/schema-reference/play
- Project Gutenberg #10136: https://www.gutenberg.org/ebooks/10136, https://m.gutenberg.org/ebooks/10136
- Kindle USB download removal: https://www.windowscentral.com/hardware/amazon-kindle-download-pc-ban, https://heise.de/-10281763
- Apple Books partner, DRM: https://itunespartner.apple.com/books/support/33-copyright-digital-rights-management
- CDPA 1988 s.296ZA and s.296ZD: https://www.legislation.gov.uk/ukpga/1988/48/section/296ZA, https://www.legislation.gov.uk/ukpga/1988/48/section/296ZD
