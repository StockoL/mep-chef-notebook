# AI integration (Topic 5): assessment and deferral

30 Nov 2026. **Outcome: AI is deferred by choice (DECISION 96).** Gus is built and used without AI, and AI is reconsidered when real professional use shows a case worth its cost and risk. DECISION 1 stands unchanged. No AI implementation is authorised and none is in the build order.

What's approved is the set of future principles in DECISION 96 and section 4 below (as amended there). Everything else in this document is a record of alternatives considered in November 2026, not a selection: sections 3, 5 and 6 describe options, and the platform facts in section 3 will date. Labels: **Built**, **Approved**, **Option**.

Approved future principles (96), in short: Gus stays valuable without AI; AI assists acquisition, organisation, understanding, comparison, investigation and judgement; its output stays distinguishable; it never silently changes operational formulations, sets food-safety requirements or settles culinary disagreements; it's grounded in identifiable evidence; no unnecessary dependence on one provider, model or environment; local processing preferred; outside processing would need explicit thought about permissions, privacy, credentials and cost; core capabilities never need a subscription. Promising but unselected: contextual assistance, open culinary enquiry, provider-independent task definitions, selectively proactive processing.

Reassessment comes from friction met in use (notebook transcription, retrieval, organisation, source comparison, diagnosis), not telemetry or readiness metrics.

## 1. Where things stand

- **DECISION 1**: local-first PWA, the chef owns their data, no central server or accounts. CLAUDE.md: no network calls in core features; everything works in airplane mode. **Built**
- **DECISION 65**: 1 is under review for optional sync and AI-assisted import, not changed. Core functionality stays local and offline whatever is decided.
- **DECISIONS 63, 76**: nothing marked workplace, or not known, goes to an outside service, AI included, unless the chef chooses to and the employer has given permission.
- **DECISION 85**: diagnosis and investigation grounded in the journal and held references; retrieval over training or fine-tuning; observations, house instructions, retrieved references, possible explanations, missing evidence and confirmed findings kept apart.
- **DECISIONS 92–95**: AI-assisted synthesis is labelled as such; assisted integration proposes, the chef decides; outside processing is a separate question from keeping material; the chef can always work without AI.
- **SPEC → Future directions**: AI never becomes a prerequisite, never overwrites knowledge silently, never establishes unverified claims or safety information, and doesn't replace the rules-based step reader.

The principle for this topic: AI assists the chef's judgement; it doesn't establish culinary truth.

## 2. What AI could help with

| Kind of help | Example in Gus | What it needs to see | Works without AI today? | Main risk |
|---|---|---|---|---|
| Acquisition | Turn a pasted page or a photo of a recipe into lines and steps for review | The capture | Partly: shorthand and step readers (**Built**) | Invented quantities or steps |
| Recognition | Read a handwritten notebook page | The image | Print OCR is possible locally; handwriting barely | Confident misreadings |
| Organisation | Suggest subjects, concepts, links, duplicates | Titles and text of records | Rules and aliases | Clutter; wrong links accepted in bulk |
| Retrieval | Find passages by meaning ("why does custard go grainy?") rather than words | Library and document text, or an index of it | Deterministic search (87) | Plausible but irrelevant results |
| Explanation | Explain a concept from the chef's own sources | Relevant passages and notes | Reference notes, written by the chef | Explanations not grounded in what was retrieved |
| Diagnosis | Possible causes of a split beurre blanc, from the journal and references | Journal entries, recipe, passages | Investigations (89), by hand | Presenting a guess as the cause |
| Comparison | What differs between Bocuse's and the house version, and why it might matter | Two variations and their sources | Compare (**Built**) shows the differences, not reasons | Inventing context |
| Investigation | Suggest what to test next and what evidence is missing | The investigation and its entries | By hand | Steering the chef's thinking |
| Professional development | Questions on today's menu; what to read next for a technique | Menu, library | Menu study view (88) | Turning study into homework (88 forbids metrics) |

Workplace sensitivity varies by row: recognition of a personal notebook touches nothing restricted; diagnosis of a house recipe touches workplace material by definition.

## 3. Where processing could run

**Deterministic, on the device (no AI).** The readers, search, scheduler. Always the foundation. **Built**

**On-device AI in the browser.**
- *Built into the browser*: Chrome's Prompt API gives web pages a small local model (Gemini Nano), stable from Chrome 148 on desktop only. It needs a capable machine (lots of free disk; a GPU with more than 4 GB of memory or 16 GB of RAM) and isn't available in Chrome on iPhone or Android. Free, private and offline once downloaded; small-model quality; Chrome-only.
- *A model shipped with the app*, run on the GPU through WebGPU (WebLLM and similar), now possible in Safari 26 on iPhone as well as desktop browsers. Small models only; mobile memory limits are tight; downloads of hundreds of megabytes or more. Realistic on a laptop, marginal on a phone.
- *Small specialised models*: OCR (Tesseract, WASM) and text embeddings for meaning-based search are small enough for a laptop and possibly a phone.

**On-device AI through a native iPhone wrapper.** Apple's Foundation Models framework gives native apps the on-device model behind Apple Intelligence, with Vision OCR available as a tool, and small developers can use Apple's larger cloud model on Private Cloud Compute at no API cost. It's a Swift API, so only reachable if Gus is wrapped as a native app: the App Store wrapper is an open item, "only if the app is shared widely".

**The chef's own key, direct to a provider.** The chef pastes an API key for a provider of their choice; Gus calls it from the browser only when the chef asks. No Gus server, no Gus account; the chef pays per use and the data goes to that provider under their terms. Doesn't work offline. Key storage on the device needs care.

**A local model on the chef's own computer.** A desktop app such as Ollama serving a model, with Gus on the same machine calling it. Private and free after setup; quality depends on the computer; awkward for a phone to reach, and browsers restrict secure pages calling local addresses, which needs testing.

**A Gus-run server.** Accounts, hosting costs, a privacy policy, a service that can go away. The opposite of DECISION 1. Not recommended for AI alone.

## 4. Rules that hold whatever is chosen

1. **Optional and additive.** Every feature works without AI; AI features are absent offline or when unconfigured, with no degraded core.
2. **Proposals, not changes.** AI output is a suggestion until the chef accepts it, and accepted material keeps an "AI-assisted" mark with the date, the method and what it was given (DECISION 94).
3. **Grounded and cited.** Explanations, diagnoses and comparisons cite the passages and records they used; anything not supported by retrieved material is labelled as the model's own suggestion. "I don't know" and "missing evidence" are acceptable answers.
4. **Never authoritative on safety.** No allergen, temperature, shelf-life or HACCP output; food-safety mechanisms stay authoritative.
5. **Never invents in extraction.** Uncertain readings stay uncertain; missing quantities stay missing (94).
6. **Workplace boundary.** Restricted and not-known material never leaves the device without the chef's choice and the employer's permission (63, 76). On-device AI can use it; outside AI can't by default. The interface shows what would be sent before sending.
7. **Source permission is the chef's call, per destination.** Keeping a book and sending its text to an outside provider are separate questions (92). Gus asks once per source and destination, not per request.
8. **Provider-independent when it comes.** Task definitions should outlive any one provider. Amended by 96: no interface, adapter or prompt infrastructure is built until a real requirement exists.
9. **Tested.** Each AI task gets fixtures from original or public-domain material, scored like the step reader (`npm run parser:score`), so changing a provider is measured, not guessed.

## 5. Architectural alternatives

- **A. No AI.** Deterministic tools plus small local helpers (OCR, possibly embeddings). The floor under every other option, and enough for Topic 3 and Topic 4 stages 1–4.
- **B. The chef's own key.** Opt-in, per task, with a preview of what's sent and workplace material blocked. Smallest change to DECISION 1: no Gus server or account, but a network call in an optional feature. Best quality available now; costs money; online only.
- **C. On-device where the device allows.** Chrome's built-in model on a capable desktop, or a WebGPU model, for organisation, extraction and short explanations, with B available for harder tasks. Private, free, offline; patchy support and modest quality.
- **D. Desktop as the processing station.** Heavy work (recognising notebooks, extracting a book, building an index, assisted integration) on the laptop, through C or B or a local model; the phone reads the results. Fits Topic 4's preference for heavy processing on desktop and the desk work in Phase 14; depends on getting results to the phone (backup today, sync later).
- **E. Native wrapper on iPhone.** Apple's on-device model and Vision OCR. Strongest phone story, but turns Gus into an App Store app: a much bigger decision than AI.
- **F. Gus server.** Not recommended.

These combine. A plausible shape: A always; D for heavy processing, using C where the laptop supports it and B where it doesn't; B on the phone for occasional questions; E only if a native app is wanted for other reasons.

## 6. What DECISION 1 would have needed (not adopted)

Recorded for a future reassessment; DECISION 96 keeps 1 unchanged. If B or D-with-a-provider were accepted: amend 1 to allow optional, chef-configured network calls to services the chef chooses, for non-core features only, with no Gus server or accounts. Core features (capture, library, sheets, plan, prep, food safety, backups) stay local and offline. Sync remains a separate decision (Topic 7).

## 7. Sources consulted (30 Nov 2026)

- Chrome for Developers, *The Prompt API* (developer.chrome.com/docs/ai/prompt-api) and *Language Model* guide: Chrome 148 desktop; hardware requirements; not on Chrome for Android or iOS.
- web.dev, *WebGPU is now supported in major browsers*: Safari 26 on iOS.
- WebKit bug 275958 (WebLLM buffer size on iOS) and Pinggy, *Run an LLM inside a browser tab* (Sept 2026).
- Apple Developer, *Foundation Models framework* and WWDC26 machine learning guide: native Swift API, Vision OCR tools, Private Cloud Compute for small developers.
