# Knowledge

A Japanese-language document library app for Pi Roam. Keep immutable originals in named workspace libraries, filter by category, preview text, download originals, and restore items from the trash. No external storage or model account is required.

## Try it locally

Use Node.js matching the root `package.json`. From the repository root, run `npm ci --ignore-scripts`, then `npm run demo --workspace plugins/knowledge` on a trusted development machine. Each run starts a new loopback-only Roam server with its own temporary home. For a specific port, set `PORT`. Open the private owner link printed in your terminal, then use **Ctrl/Cmd+K → Switch app → Knowledge** or open `/?app=reta.knowledge.app` on the same origin. Create a library and upload a sample document.

Stop with Ctrl+C. The temporary directory printed at startup contains private data and is left in place. Do not share the owner link or expose the port. A separate home is not OS isolation: this is a full Roam server running as the current user. Use synthetic data only.

## Access and storage

- A library is a Roam thing. By default Viewer can see active entries and download originals; Editor can also create libraries, upload, move documents to trash and restore. Creation and the two library ticks are for people only. Workspace inheritance, owners, trusted plugins and access to the server filesystem still matter. Categories are labels, not permission boundaries.
- The app lists libraries local to the current place. Choose the intended workspace before creating a library. All documents in one library share access. Trash is visible to managers only. Each download chunk must belong to an active item in the requested library. Previously downloaded copies cannot be revoked.
- Metadata lives in a Roam thing value. Original bytes live under `<dataDir>/reta.knowledge/originals/<uuid>`. A backup needs both. The index is published only after the complete file is written. Failed commits or removed libraries can leave unreferenced files. There is no garbage collection or permanent deletion.
- The prototype accepts nonempty files up to 10 MiB and 100 entries per library including trash. A new upload replaces the pending one on the same held library; unfinished transfers expire after two minutes. Search matches filenames, categories and short excerpts (up to 240 characters from the first 2 KiB of UTF-8 TXT, Markdown, CSV or TSV). Text previews show up to 192 KiB as plain text. Other formats are download-only. No OCR, full-text indexing, AI access, sync or editing is included.

## Checks

From the repository root, run `npm run check` and `npm test`. For the end-to-end test, run `CHROMIUM=/path/to/chromium npm run browser --workspace plugins/knowledge`. It uses a disposable local Roam instance with synthetic documents, verifies the app switcher, checks the library across a restart and saves screenshots under `test-results/`. Set `ROAM_TEST_CLI` to a local Roam CLI JavaScript entry point to test a different host version.

The development host override selects a patched semver release for GHSA-rfgr-cjwv-66j6. The plugin itself uses the host API and has no bundled runtime dependencies.
