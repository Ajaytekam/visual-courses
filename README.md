# Visual Courses

A unified portal of interactive, visual programming tutorials—**Learn Go**, **Learn Rust**, and **Learn React**—built with plain HTML, CSS, and native ES Modules (no frontend build step required).

Every course pairs **annotated source code**, **live runtime/memory diagrams**, and **program or UI output** side by side, includes a **full-page Playground** (`G`) for distraction-free editing and execution, and finishes with **5 multi-file hands-on projects**.

---

## Courses Included

| Course | Path | Curriculum | Live Code Execution | Key Topics |
|---|---|---|---|---|
| **Learn Go** | [`./visual-go-course/`](./visual-go-course/README.md) | 16 chapters · 60 lessons · 119 steps | In-browser **Yaegi WebAssembly** Web Worker (28 trimmed stdlib packages, 6s timeout) | Slices/maps/strings, escape analysis, interfaces/generics, errors, concurrency/`errgroup`, `net/http`/SQL, `slog`/OTel/`pprof`, testing/fuzzing, Go modules & `go.work`, Go WASM, 5 multi-file projects |
| **Learn Rust** | [`./visual-rust-course/`](./visual-rust-course/README.md) | 16 chapters · 40 lessons · 50 steps | Official **Rust Playground API** (`play.rust-lang.org`, stable channel, edition 2024, 15s timeout) | Ownership/borrowing/lifetimes, enums/traits, smart pointers, Tokio async concurrency, Cargo workspaces & supply chain, `axum`/`reqwest`/`sqlx`, `tracing`/OTel, Rust WASM, 5 multi-file projects |
| **Learn React** | [`./Visual-react-course/`](./Visual-react-course/README.md) | 16 chapters · 43 lessons · 51 steps | Bundled **React 19 + Sucrase** inside an isolated `<iframe sandbox="allow-scripts">` (no CDN, no `unsafe-eval`) | JSX/props, `useState` snapshots, `useEffect`/refs/reducers/context, Fiber reconciliation, fetch race safety, accessibility/XSS, SSR/RSC, Web Workers/WASM, 5 multi-file projects |

---

## Shared Features

- **Side-by-side 3-pane learning stage**: Code, Runtime/Memory visualization, and Live Output update step by step with replayable animations and autoplay controls.
- **Full-page Playground (`⛶ Playground` / `G`)**: Opens a split **Editor + Output** modal synced directly with the active lesson snippet, with `Reset`, `Copy`, `Stop`, and `⌘Enter` / `Ctrl+Enter` execution.
- **Interactive mini-labs**: Hands-on controls built into core lessons (e.g., Go slice `append`/capacity & `sync.WaitGroup`, Rust ownership move/clone & NLL borrow checker, React state batching & list `key` reconciliation).
- **Multi-file project walkthroughs (Chapter 16)**: Each course ends with 5 structured projects featuring a `structure` file tree tab first, clickable file tabs, and per-file role descriptions.
- **Fast navigation & themes**: Fuzzy command palette (`⌘K` / `/`), smooth collapsible chapter folders, OS-aware light/dark themes (`T`), and persistent `localStorage` progress tracking.

---

## Repository Structure

```text
.
├── index.html                      # Root landing page linking to all 3 courses
├── README.md                       # Centralized documentation (this file)
├── .nojekyll                       # Disable Jekyll processing on GitHub Pages
├── .github/
│   └── workflows/
│       └── pages.yml               # Single root GitHub Actions Pages deployment workflow
├── visual-go-course/               # Go tutorial + wasm/ (yaegi.wasm, worker.js, wasm_exec.js)
├── visual-rust-course/             # Rust tutorial (Rust Playground API runner)
├── Visual-react-course/            # React tutorial (sandbox.html + bundled vendor/react-sandbox.js)
└── yaegi-wasm-build/               # Go source & 28-package minstdlib used to build yaegi.wasm
    ├── go.mod
    ├── go.sum
    ├── main.go
    └── minstdlib/
```

---

## Run Locally

Because ES Modules, Web Workers, and `yaegi.wasm` require HTTP (not `file://`), serve from the repository root:

```bash
python3 -m http.server 8080
```

Then open:

- Portal: `http://localhost:8080/`
- Go course: `http://localhost:8080/visual-go-course/`
- Rust course: `http://localhost:8080/visual-rust-course/`
- React course: `http://localhost:8080/Visual-react-course/`

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `⌘K` / `/` | Open lesson search palette (inside any course) |
| `←` / `→` | Previous / next step |
| `E` | Toggle Edit / View mode in code panel |
| `G` | Open full-page Playground dialog (Editor + Output only) |
| `⌘Enter` / `Ctrl+Enter` | Run current Go, Rust, or React code |
| `P` | Toggle step autoplay |
| `R` | Replay step animation |
| `[` | Toggle course sidebar drawer |
| `T` | Toggle light / dark theme |
| `Esc` | Close Playground, search palette, or mobile drawer |

---

## Rebuilding Go WASM (`visual-go-course`)

The in-browser Go interpreter lives in [`yaegi-wasm-build/`](./yaegi-wasm-build/) and builds a trimmed WebAssembly binary (~22 MB raw / ~5.25 MB gzipped):

```bash
# 1. Sync wasm_exec.js with your installed Go version
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ./visual-go-course/wasm/wasm_exec.js

# 2. Build stripped release WASM binary
cd yaegi-wasm-build
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" \
  -o ../visual-go-course/wasm/yaegi.wasm .
```

See [`visual-go-course/README.md`](./visual-go-course/README.md) for instructions on adding more stdlib packages to `minstdlib/`.

---

## Verification

Syntax-check all application, renderer, worker, and sandbox scripts from the repository root:

```bash
node --check visual-go-course/app.js visual-go-course/renderer.js visual-go-course/wasm/worker.js \
  && node --check visual-rust-course/app.js visual-rust-course/renderer.js \
  && node --check Visual-react-course/app.js Visual-react-course/renderer.js Visual-react-course/sandbox-runner.js
```

---

## Deploy to GitHub Pages

A single root workflow at [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) builds and publishes the entire site:

1. Push this repository to GitHub (`main` branch). Do **not** track `visual-go-course/wasm/yaegi.wasm` with Git LFS (GitHub Pages serves raw files directly, not LFS pointers).
2. In your GitHub repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. On every push to `main` (or manual `workflow_dispatch`), the workflow stages `index.html`, `.nojekyll`, `visual-go-course/`, `visual-rust-course/`, and `Visual-react-course/` into `_site` (excluding `yaegi-wasm-build/`) and deploys:
   - `/` → Course Portal (`index.html`)
   - `/visual-go-course/` → Learn Go
   - `/visual-rust-course/` → Learn Rust
   - `/Visual-react-course/` → Learn React
