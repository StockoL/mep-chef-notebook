# Backup streaming and restore: S0 feasibility

**Status**: feasibility outcome, S0, 1 Dec 2026. **Desk measurements only. The device measurements (V-9) haven't been run yet.**

**Question (V-9)**: do streaming backup and restore keep memory bounded, and finish in reasonable time, across the whole browser path, at sizes a real notebook reaches?

## 1. How the code bounds memory

| Path | Held at once | Code |
| --- | --- | --- |
| Backup, streamed to a file (desk with File System Access) | One file's bytes (the largest photo, recording or document), plus fflate's buffers; chunks written as produced | `writeBackup` with a file sink |
| Backup, download (iOS, others) | As above while writing, but the chunks are collected into one Blob. The browser keeps that Blob in its blob storage until the download is handed over | `backupToBlob` |
| Check or restore | The zip read in 1 MB chunks. One entry's bytes at a time while it's hashed, then written to IndexedDB | `restoreBackup` |

The download path can't stream on iOS: Safari has no File System Access (LITERATURE.md §2.5). Whether iOS keeps a large Blob out of process memory has to be measured on the device.

## 2. Desk measurements

Measured with `npm run measure` (`scripts/measure.mjs`; raw figures in `measurements-desk.json`):
- Windows desktop, Chrome 158.0.8127.37;
- synthetic random media in throwaway `gus-measure-*` databases;
- **heap** = the JavaScript heap sampled every 50 ms through the DevTools protocol.

**Limitation**: V8's heap figure doesn't include ArrayBuffer or Blob backing memory, which is where media bytes live. So the heap figures show that the code doesn't accumulate JavaScript objects as the backup grows; they **don't** measure total process memory.

| Media | Step | Time | Heap rise |
| --- | --- | --- | --- |
| 25 × 1 MB | Backup, streamed | 0.10 s | 0.3 MB |
| | Backup, into one Blob | 0.10 s | 0.2 MB |
| | Check and restore into staging | 0.38 s | 1.2 MB |
| 100 × 1 MB | Backup, streamed | 0.38 s | 0.8 MB |
| | Backup, into one Blob | 0.40 s | 0.7 MB |
| | Check and restore into staging | 1.45 s | 38 MB |
| 20 × 10 MB | Backup, streamed | 0.51 s | 0.5 MB |
| | Backup, into one Blob | 0.52 s | 0.4 MB |
| | Check and restore into staging | 2.46 s | 26 MB |

**Reading**:
- Writing a backup grows the JavaScript heap by under 1 MB, whatever the backup's size. Time grows linearly: about 2.5 s per GB on this desk.
- Restoring is about 4–5 times slower than writing, because every blob is hashed and written to IndexedDB.
- The restore's heap rise (26–38 MB) comes from per-entry chunk arrays and their concatenation. It doesn't grow with the number of files. **Possible improvement**: hash and hand chunks to the Blob without concatenating. Only worth doing if device figures call for it.
- On this evidence, the desk side of V-9 is plausible.

## 3. What's still needed on devices (V-9)

These are on `DEVICE_CHECKS.md`. They run on the testing origin (Cloudflare Pages), with synthetic data only.
1. **iPhone, installed PWA.** Back up a notebook holding 100 MB, then 1 GB, of synthetic media through the download path. Record:
   - time;
   - whether the share sheet or download completes;
   - memory, from Safari Web Inspector's memory timeline with the phone connected to a Mac (if available);
   - whether the app is killed.
2. **iPhone.** Check (restore into staging) those backups. Record time, completion, and whether `storage.estimate()` returns to its earlier figure after the staging database is deleted.
3. **Desktop Chrome and Edge.** Stream a 1 GB backup to a file. Record time and the browser's task-manager memory for the tab.
4. **Interruption.** Lock the phone during a backup and during a check. Record what happens. A backup must never be reported as saved if it wasn't.

## 4. Outcome

- **Desk**: the format and code stream as designed. Memory held by the code is bounded by the largest single file, and time is linear.
- **Devices**: unverified. The iOS download path, which collects the whole backup into one Blob, is the main risk.
- If it fails at realistic sizes, the alternatives are:
  - smaller backups (LITERATURE.md §2.5);
  - backing up from the desk;
  - writing the zip into OPFS first, then sharing the file.

  Any of these would be escalated before being adopted.
