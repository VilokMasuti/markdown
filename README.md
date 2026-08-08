# Markdown Viewer

A browser-only Markdown viewer built for the Frontend Developer take-home assignment. Upload a `.md` file, get a polished, accurately rendered document, and copy it out as rich HTML, plain text, or Markdown — formatting intact, even when pasted into Word or Google Docs.

**Live app:** _https://markdown-gold.vercel.app_
**Repo:** _https://github.com/VilokMasuti/markdown_

---

## 1. Setup instructions

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Upload a `.md` or `.markdown` file, or click "Try a sample document." Everything runs client-side — the document lives in React state only, nothing is sent anywhere, nothing persists after a refresh.

---

## 2. Why Next.js instead of plain React

The assignment explicitly allows either. Being honest about the tradeoff: this app has no routing, no server data, and no backend, so a plain Vite + React setup would have worked equally well and with less framework overhead. Next.js was chosen for three practical reasons, not because the app strictly needed it:

- **Familiarity under a time constraint.** This assignment has a hard 4-6 hour budget. Working in a framework I already had recent, deep experience with (Next.js App Router, from other project work) meant zero setup-decision overhead and more time spent on the actual requirements — clipboard handling, malformed-input resilience, visual polish.
- **Deployment is genuinely zero-config.** The assignment names Vercel as a suggested host. Next.js and Vercel are a first-party pairing — push to GitHub, import the repo, done. No build configuration to debug, which removes one entire category of risk from a short deadline.
- **Headroom, not necessity.** If this viewer ever grew — multiple saved documents, a history view, server-side rendering for large files — Next.js already has the file-based routing and API-route surface to support that without a framework migration. Not used today, but not a wrong bet either.

None of this means React/Vite would have been the wrong choice — it's arguably the more minimal, more "honest" choice for an app with zero backend needs. This was a pragmatic call, not a technical requirement.

## 3. Why React at all

Required by the assignment. Beyond that: the core problem — take a markdown string, transform it into a live, interactive, re-renderable UI tree — is exactly what a component model with declarative state (`useState`) is good at. No shared/global state, no server data, so no state management library was added; `useState` and `useRef` are sufficient and easier for a reviewer to trace than Redux/Zustand would be for a problem this size.

---

## 4. Project structure

```
├── 📁 app
│   ├── 📄 favicon.ico
│   ├── 🎨 globals.css        — Tailwind theme tokens + markdown typography styles
│   ├── 📄 layout.js          — root layout, font/theme setup
│   └── 📄 page.js            — renders the MarkdownReader component
├── 📁 components
│   ├── 📁 lens
│   │   └── 📄 LenisProvider.jsx  — wraps the app in Lenis for smooth scrolling
│   └── 📄 MarkDownRender.jsx     — the entire application: upload, render, copy
├── 📁 public                 — static assets (icons, logos)
├── ⚙️ .gitignore
├── 📝 README.md
├── 📄 eslint.config.mjs
├── ⚙️ jsconfig.json
├── 📄 next.config.mjs
├── ⚙️ package-lock.json
├── ⚙️ package.json
└── 📄 postcss.config.mjs
```

Almost all application logic lives in one component, `MarkdownReader` (in `MarkDownRender.jsx`), deliberately. This app has one screen and one job — splitting it into many small files would add indirection without adding clarity for a reviewer trying to understand the whole flow quickly. The three responsibilities inside it (file ingestion, rendering, clipboard export) are kept as clearly separated function groups within the file rather than separate files, since they share the same state and are read together far more often than in isolation.

---

## 5. What each function does

### File ingestion
- **`loadFile(file)`** — validates the file extension (`.md` / `.markdown` only) before touching its contents, reads it asynchronously, and updates state to trigger a render. Resets the file input afterward so the same filename can be re-selected if a previous attempt failed.
- **`handleDrop(event)`** — handles drag-and-drop. Prevents the browser's default "open this file as a new page" behavior, then routes the dropped file through the same `loadFile` validation path used by the Upload button — no duplicated logic.
- **`loadSample()`** — loads a hardcoded example document so rendering and the copy flow can be demoed without a real file on hand.
- **`clearDocument()`** — resets all state back to the empty upload screen.

### Rendering
No custom parser — `ReactMarkdown` converts the raw string into React elements, extended with two plugins: `remark-gfm` (adds GitHub-flavored tables, strikethrough, autolinks — not in the base Markdown spec) and `rehype-highlight` (adds syntax coloring inside fenced code blocks).

### Clipboard export — the core hard requirement
- **`getInlinedHtml(root)`** — clones the rendered document and writes each element's *actual computed* CSS values directly onto it as inline styles. This exists because Word and Google Docs never load this app's Tailwind stylesheet — copying raw class-named HTML into them would silently lose all formatting. Inlining the real computed values makes the copied HTML self-contained.
- **`fallbackCopy(text)`** — a legacy copy path using a hidden, off-screen `<textarea>` and `document.execCommand('copy')`, used only when the modern Clipboard API isn't available in the current browser or embedding context.
- **`selectDocumentText()`** — last-resort UX. If every programmatic copy method fails (e.g. an iframe blocking clipboard permissions), this highlights the entire rendered document on screen so the user can manually press Ctrl/Cmd+C.
- **`copyContent()`** — the orchestrator, tried in order: (1) `ClipboardItem` carrying `text/html` + `text/plain` + `text/markdown` together, so the paste target picks whichever format it supports best, retrying without the Markdown MIME type if a browser rejects it; (2) plain `writeText`; (3) `fallbackCopy`; (4) `selectDocumentText` plus an on-screen instruction if all else fails. Also drives the temporary "Copied" button state via `setTimeout`.

### Display helpers (non-essential, kept for polish)
- **`formatBytes(bytes)`** — converts a raw byte count into a readable `B` / `KB` / `MB` label under the filename.
- **`getDocumentStats(markdown)`** — estimates word count and reading time, shown next to the file size.

---

## 6. Key design decisions

- **Dark, Vercel-inspired visual system.** Near-black background, warm off-white text, muted card surfaces, a single accent color reserved for interactive states. Chosen for long technical documents — the target content described in the brief (AI-generated docs, code-heavy) reads more comfortably on a quiet, low-contrast surface than a bright white page.
- **Graceful degradation everywhere.** Malformed input never crashes the app — bad extensions are rejected before reaching the renderer, file reads are wrapped in try/catch, and clipboard access has four fallback tiers so there is always a usable path forward, even in restrictive browser contexts.
- **No premature abstraction.** No state library, no custom hooks, no component splitting beyond what the UI actually needs. For an app this size, that overhead would cost more in review-time clarity than it would save.

---

## 7. Use of AI coding assistants

Codex | Claude was used throughout as a coding assistant — for implementation ideas, reviewing edge cases (especially around clipboard API fallbacks and malformed-input handling), and CSS/design decisions. Every function was reviewed line by line afterward specifically to be able to explain and defend it in an interview setting, not just to ship working code.

## 8. What I'd improve with more time

- Automated tests around malformed-markdown edge cases (unclosed code fences, broken tables) and the clipboard fallback chain.
- Support for multiple open documents / tabs instead of one at a time.
- A raw-Markdown / rendered-preview toggle.
- A deeper accessibility pass — skip links, more refined live-region announcements, table captions for screen readers.
