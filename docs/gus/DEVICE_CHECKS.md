# Gus: device checks

**Status**: created in S0 (1 Dec 2026), as GUS_ROADMAP §6 requires. **No device check has been run yet.** Browser automation (Playwright) isn't device evidence. These checks are run by hand on real devices.

**When**:
- at C1;
- at C4;
- after S9;
- at S10b;
- whenever a slice touches the platform.

**Where**: the testing origin on Cloudflare Pages (`gus-test`, disposable data). Never Mep's address, and never with real notebook or workplace material.

**How to record**: copy the checklist for the checkpoint into §3 with:
- the date;
- device and OS version;
- browser;
- build version (Settings → About this build);
- pass / fail / not possible, with a note.

## 1. The checklist

### 1.1 iOS installed PWA (Safari → Share → Add to Home Screen; launch from the icon)

| # | Check | Covers |
| --- | --- | --- |
| I-1 | Installs; opens from the icon in standalone mode; Settings shows build `test`, database `gus-test` | §2 isolation |
| I-2 | Opens offline (airplane mode) after the first visit; every destination opens | Offline |
| I-3 | A new build arrives on next open without losing anything; nothing reloads mid-task | Updates |
| I-4 | Settings → Storage: whether storage is kept (`persist()`); "Ask to keep storage" result | V-2, V-11 |
| I-5 | Largest text size (Settings → Accessibility → Larger Text): every screen reflows; nothing cut off; navigation usable | §98–103 |
| I-6 | VoiceOver: destinations, Capture, Settings announced; each new screen's heading announced | Accessibility |
| I-7 | Back up now (download path) → saved to Files; Check a saved backup → "complete and can be restored" | Backup |
| I-8 | V-9: backup and check with 100 MB and 1 GB of synthetic media (BACKUP_STREAMING.md §3) | V-9 |
| I-9 | Lock the phone during a backup and during a check; reopen | Interruption |
| I-10 | "Clear website data" for the testing origin: what's lost (expected: everything; Mep unaffected) | §2 isolation |
| I-11 | Web Locks available (Settings → About this build) | V-11 |
| I-12 | Camera and microphone permissions, wake lock, suspension and timers | From S3 and S6 |
| I-13 | Continuity sign-in and sync after opening | From S9 (CONTINUITY.md P1–P3 before then) |
| I-14 | Large documents | From S8 (LITERATURE.md §6) |

### 1.2 Android Chrome installed PWA

Same as 1.1 (A-1 to A-14), installing through Chrome's "Install app".

### 1.3 Desktop Chrome or Edge (installed)

Same as 1.1, plus:
- D-15: keyboard-only use of every screen;
- D-16: streaming a backup to a file (File System Access), 1 GB;
- D-17: the evidence workspace (from S3);
- D-18: literature consultation (from S8).

### 1.4 Kitchen conditions (on the phone, during or after a real shift)

| # | Check |
| --- | --- |
| K-1 | One-handed use of the navigation and Capture |
| K-2 | Wet or gloved hands: targets hit reliably (48 px minimum) |
| K-3 | Low light and bright light, light and dark themes |
| K-4 | No accidental taps next to completion actions (from S6) |
| K-5 | Interrupted mid-edit: nothing lost on return (from S2) |

## 2. What S0 asks for at C1

| Check | Needs |
| --- | --- |
| I-1 to I-11, on an iPhone | The testing origin live: Louis creates the Cloudflare account and token (HOSTING_OPTIONS.md) |
| A-1 to A-11, if an Android phone is available | As above |
| D-1 to D-16, on the desk | As above, or `npm run build && npm run preview` locally for everything except installation from the real origin |
| CONTINUITY.md P1 (iOS crypto and storage, no account needed) | A small prototype page on the testing origin. Not built in S0; proposed for the next step |

## 3. Results

*None yet.*
