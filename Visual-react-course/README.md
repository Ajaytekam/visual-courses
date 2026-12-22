# Learn React (`Visual-react-course`)

An interactive, visual React learning website—**JSX code, Fiber/Hooks/Effect diagrams, and live React 19 DOM output side by side**, powered by a **local bundled React 19 + Sucrase sandbox iframe** (zero external CDNs, zero `unsafe-eval`).

Built with plain HTML, CSS, and native ES Modules (no npm install or build step needed to serve).

## Features

- **16 chapters · 40 lessons · 45 animated steps · 40 quizzes**
  - Chapters **01–06**: JSX & Props, `useState` Snapshots & Lists/Keys, Render/Commit & `useEffect`, Refs/Reducers/Context, Custom Hooks/Memoization/Transitions, Error Boundaries/Portals/React 19 Actions
  - Chapters **07–13**: Fiber Reconciliation & StrictMode, Fetch Race Conditions & Server Cache, Feature Architecture & Slots, Routing & XSS Security, Accessibility & Design Tokens, Testing Library & CI Gates, Vite Bundling & Core Web Vitals
  - Chapter **14**: SSR, Hydration & React Server Components (`"use client"`)
  - Chapter **15**: Offloading Heavy Work to Web Workers & WebAssembly
  - Chapter **16**: **5 Hands-On Multi-File React Projects** with clickable file tabs, a `structure` tree tab first, and per-file role descriptions (Link Shortener UI, Uptime & SSL Monitor, Searchable Notes App, JSON Log Viewer, File SHA-256 Hasher)
- **Sandboxed live React 19 execution**: Click **Edit** (`E`) and **▶ Run** (`⌘Enter` / `Ctrl+Enter`) to compile JSX/TSX with **Sucrase** and render **real React 19** inside an isolated `<iframe sandbox="allow-scripts">` (`sandbox.html`)—zero `'unsafe-eval'`, zero parent DOM/storage access, automatic light/dark theme sync, and `console` capture.
- **Interactive mini-labs**: `useState` snapshot vs updater batching, `key={index}` vs stable IDs, and `useContext` updates.
- **Smooth UI & accessibility**: Animated folder accordions and drawer transitions, OS-aware light/dark themes, command palette search (`⌘K` / `/`), autoplay with speed selector, local progress tracking (`vreact:*`), and `prefers-reduced-motion` support.

## Project Structure

```text
.
├── index.html                  # App shell & CSP policy
├── styles.css                  # Warm editorial light/dark design system
├── app.js                      # Routing, state, animations, labs, sandbox controller
├── sandbox.html                # Isolated opaque-origin iframe for live React rendering
├── sandbox-runner.js           # Sucrase transpiler + React 19 ErrorBoundary mount
├── vendor/react-sandbox.js     # Local minified bundle: React 19 + ReactDOM + Sucrase (~419 KB / ~117 KB gz)
├── renderer.js                 # JSX syntax tokenizer, runtime diagram & output renderers
├── lessons-part1.js            # Chapters 01–03
├── lessons-part2.js            # Chapters 04–06
├── lessons-part3.js            # Chapters 07–08
├── lessons-prod.js             # Chapters 09–13
├── lessons-eco.js              # Chapters 14–15 (SSR/RSC & Web Workers/WASM)
├── lessons-projects.js         # Chapter 16 (5 multi-file projects)
└── .nojekyll                   # Bypass Jekyll on GitHub Pages
```

## Run Locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `⌘K` / `/` | Open lesson search palette |
| `←` / `→` | Previous / next step |
| `E` | Toggle Edit / View mode in code panel |
| `G` | Open full-page Playground dialog (Editor + Output only) |
| `⌘Enter` / `Ctrl+Enter` | Render current JSX live in sandboxed React 19 iframe |
| `P` | Toggle autoplay |
| `R` | Replay step animation |
| `[` | Toggle course sidebar drawer |
| `T` | Toggle light / dark theme |
| `Esc` | Close modal or mobile drawer |

## Deploy to GitHub Pages

Deployed from the repository root by `/.github/workflows/pages.yml` alongside the other courses under `/Visual-react-course/`:

1. Push the root `/Users/ajaykt/ATGSystems/Visual-Courses` repository to GitHub (`main` branch).
2. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Pushing to `main` triggers the root `.github/workflows/pages.yml` and publishes the portal (`index.html`) and all courses automatically.
