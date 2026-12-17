# RECALL — Your Digital Memory

**Save anything. Find everything. Remember effortlessly.**

RECALL is a private, offline-first personal memory PWA. Send it a photo,
video, link, audio recording, document or note; it files it locally, and you
find it later by typing or speaking in Arabic, Iraqi dialect, or English.

## Highlights

- **Local-first:** memories live in IndexedDB on your device. Local search
  works fully offline and sends nothing anywhere.
- **Conversational AI (optional):** with a Gemini key, RECALL retrieves only
  the memories closest to your question locally, sends just that slice, and
  answers with the original sources shown. Follow-up questions keep context.
- **One-door capture:** note/link (auto-detected), photo/video, audio file or
  in-app recording, documents, paste, drag-and-drop, and Android share target.
- **Organized library:** type filters, collections, favorites, in-library
  search, sorting, list/grid/timeline views.
- **Reliable backups:** versioned v3 export/import with validation, duplicate
  detection, progress and a clear report. Legacy v2 backups still import.
- **Private by design:** API key sent in a header (never a URL), session-only
  key option, local-only mode, remove-key button, optional self-hosted proxy.

## Run locally

No build step and no dependencies. Serve the folder over HTTP(S):

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

Opening `index.html` as a `file://` URL works for a quick look, but PWA
install, offline mode and the share target need HTTPS (or localhost).

## Project structure

```
index.html                  App shell
app.css              Design system + components
recall-core.js       Testable core: hashing, retrieval, backup validation,
                            relationships, timeline (also used by sw.js)
app.js               UI, storage, AI provider, capture, sheets
sw.js                       Offline cache, update flow, Web Share Target
manifest.webmanifest        PWA manifest, shortcuts, share target
tests/recall-core.test.mjs  Node unit tests:  node --test "tests/*.test.mjs"
optional-proxy/             Optional Cloudflare Worker Gemini proxy
docs/                       Assessment + security/privacy notes
UPGRADE_REPORT.md           What changed, what was fixed, known limitations
DEPLOY.md                   Deployment instructions (Arabic + English)
```

## AI setup (optional)

1. Create a free key at <https://aistudio.google.com/apikey>.
2. In RECALL: **Settings → Artificial Intelligence**, paste the key, tap
   **Save and test**. RECALL verifies which models your key can use.
3. Restrict the key to the Gemini API in AI Studio. On the free tier Google
   may use submitted content to improve its products — do not analyze
   sensitive documents. See `docs/SECURITY_AND_PRIVACY.md`.

Without a key, everything except AI analysis/answers still works, including
local search, library, backup and offline use.
