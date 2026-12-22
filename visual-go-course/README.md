# Learn Go

An interactive, visual Go (Golang) course that runs completely in your browser—**code, memory & runtime diagrams, and output side by side**, plus **in-browser Go execution via WebAssembly (Yaegi)**.

Built with plain HTML, CSS, and native ES Modules (zero npm dependencies, zero React, no JS build step).

## Features

- **16 chapters · 60 lessons · 119 animated steps · 60 quizzes**
  - Chapters **01–06**: Basics & Types, Control Flow & Functions, Slices/Maps/Strings, Structs/Pointers/Interfaces, Errors & Defer, Concurrency & HTTP
  - Chapters **07–13**: Core Memory & Escape Analysis, Concurrency & Lifecycle, Project Layout & DI, Network Services & SQL, Observability (`slog`/OTel/`pprof`), Testing/Fuzzing/Benchmarks, Build & Runtime Tuning
  - Chapter **14**: Go Modules & Tooling (`go.mod`, `go.sum`, MVS, `go.work`, `go work sync`, `GOPRIVATE`, vendoring)
  - Chapter **15**: Go WebAssembly (`GOOS=js GOARCH=wasm`, `syscall/js`, async Workers, trimming size, `wasip1` WASI)
  - Chapter **16**: **5 Hands-On Multi-File Projects** with clickable file tabs, a `structure` tree tab, and per-file role descriptions (URL Shortener, Uptime & SSL Checker, Notes/Bookmark API, Log Analyzer CLI, File Upload & SHA-256 Service)
- **In-browser Go execution (`yaegi.wasm`)**: Edit and run Go snippets directly in a Web Worker with a 6-second timeout watchdog, Stop/Reset controls, and syntax highlighting.
- **Interactive mini-labs**: Live slice `append`/capacity reallocation, map comma-ok lookup, value-vs-pointer toggle, and `sync.WaitGroup` toggle.
- **Smooth UI & accessibility**: Animated folder accordions and drawer transitions, OS-aware light/dark themes, command palette search (`⌘K` / `/`), autoplay with speed selector, local progress tracking (`localStorage`), and `prefers-reduced-motion` support.

## Project Structure

```text
.
├── index.html                  # App shell & CSP policy
├── styles.css                  # Warm editorial light/dark design system
├── app.js                      # Routing, state, animations, search, WASM worker manager
├── renderer.js                 # Go syntax tokenizer, runtime diagram & output renderers
├── lessons-part1.js            # Chapters 01–02
├── lessons-part2.js            # Chapters 03–04
├── lessons-part3.js            # Chapters 05–06
├── lessons-prod-1.js           # Chapters 07–08
├── lessons-prod-2.js           # Chapters 09–10
├── lessons-prod-3.js           # Chapters 11–13
├── lessons-modules.js          # Chapter 14 (Go Modules & Workspaces)
├── lessons-wasm.js             # Chapter 15 (Go WebAssembly: js/wasm & wasip1)
├── lessons-projects.js         # Chapter 16 (5 multi-file projects)
├── wasm/
│   ├── wasm_exec.js            # Go JS/WASM runtime glue (matched to local Go version)
│   ├── worker.js               # Dedicated Web Worker with streaming loader & timeout
│   └── yaegi.wasm              # Trimmed Yaegi Go interpreter (~22 MB raw / ~5.25 MB gzip)
└── .nojekyll                   # Bypass Jekyll on GitHub Pages
```

## Run Locally

ES modules and Web Workers require HTTP (not `file://`):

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
| `⌘Enter` / `Ctrl+Enter` | Run current Go code in browser WASM |
| `P` | Toggle autoplay |
| `R` | Replay step animation |
| `[` | Toggle course sidebar drawer |
| `T` | Toggle light / dark theme |
| `Esc` | Close modal or mobile drawer |

## Rebuilding `wasm/yaegi.wasm` (Trimmed Build)

The WASM interpreter lives in `/Users/ajaykt/ATGSystems/Visual-Courses/yaegi-wasm-build/` and imports a trimmed `minstdlib` package containing **28 standard library packages** (cutting size from **37 MB → 22 MB raw**, **8.36 MB → 5.25 MB gzipped**).

### 1. Keep `wasm_exec.js` matched to your Go toolchain

Always copy `wasm_exec.js` from the exact Go version you use to build `yaegi.wasm`:

```bash
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ./wasm/wasm_exec.js
```

*(On Go versions older than 1.24, the file is located at `$(go env GOROOT)/misc/wasm/wasm_exec.js`.)*

### 2. Compile the stripped release WASM binary

```bash
cd /Users/ajaykt/ATGSystems/Visual-Courses/yaegi-wasm-build
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" \
  -o /Users/ajaykt/ATGSystems/Visual-Courses/visual-go-course/wasm/yaegi.wasm .
```

### 3. Verify output size

```bash
ls -lh /Users/ajaykt/ATGSystems/Visual-Courses/visual-go-course/wasm/yaegi.wasm
gzip -c /Users/ajaykt/ATGSystems/Visual-Courses/visual-go-course/wasm/yaegi.wasm | wc -c
```

Expected output with the current 28-package `minstdlib`: ~**22 MB raw** / ~**5.25 MB gzipped**.

### 4. Adding a standard library package to `minstdlib`

To expose another stdlib package inside browser WASM (for example, `csv` → `encoding/csv`):

1. Copy its generated symbol file from Yaegi’s module cache:
   ```bash
   cp "$(go env GOMODCACHE)/github.com/traefik/yaegi@v0.16.3/stdlib/go1_22_encoding_csv.go" \
     /Users/ajaykt/ATGSystems/Visual-Courses/yaegi-wasm-build/minstdlib/
   ```
2. Change `package stdlib` to `package minstdlib` on line 6 of the copied file.
3. Rebuild `yaegi.wasm` using Step 2 above.

### Current `minstdlib` packages (28)

`bufio`, `bytes`, `cmp`, `context`, `crypto/rand`, `crypto/sha256`, `encoding/base64`, `encoding/hex`, `encoding/json`, `errors`, `flag`, `fmt`, `io`, `log/slog`, `math`, `math/rand/v2`, `net/http`, `net/http/httptest`, `net/url`, `regexp`, `sort`, `strconv`, `strings`, `sync`, `sync/atomic`, `time`, `unicode`, `unicode/utf8`.

## Verification Before Release

```bash
node --check app.js renderer.js wasm/worker.js
```

## Deploy to GitHub Pages

Deployed from the repository root by `/.github/workflows/pages.yml` alongside the other courses under `/visual-go-course/`:

1. Push the root `/Users/ajaykt/ATGSystems/Visual-Courses` repository to GitHub (`main` branch). Do **not** use Git LFS for `yaegi.wasm`—GitHub Pages does not serve LFS pointers, and 22 MB is well under GitHub’s 100 MB file limit.
2. In your repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Pushing to `main` triggers the root `.github/workflows/pages.yml` and publishes the portal (`index.html`) and all courses automatically.

### Tagging a Release

```bash
git tag v1.0.0
git push origin main --tags
gh release create v1.0.0 --generate-notes
```
