# Learn Bash (`visual-bash-course`)

An interactive, visual Bash & POSIX shell scripting course—**annotated scripts, shell state & stream diagrams, and live in-browser execution side by side**, powered by `mvdan.cc/sh/v3` compiled to **Go WebAssembly** with an in-memory `/workspace` filesystem.

Built with plain HTML, CSS, and native ES Modules (zero npm dependencies, zero JS build step).

## Features

- **16 chapters · 42 lessons · 45 animated steps · 42 quizzes**
  - Chapters **01–06**: Shebang & Quoting, Exit Codes/Conditionals/Loops, Parameter Expansion/Arrays/Functions, Redirections & Pipelines (`2>&1`, subshell trap), `grep`/`sort`/`uniq`/`sed`/`awk`/`jq`, Globs & `find`/`xargs`
  - Chapters **07–13**: `set -euo pipefail`, `trap EXIT` + `mktemp`, `getopts`, `.env` Validation, Atomic Writes (`mktemp + mv`) & Idempotency, Background Jobs `&`/`wait`/Signals, `stderr` Logging & `set -x`, ShellCheck & Function Testing, Container Entrypoints (`exec "$@"`) & Checksums
  - Chapters **14–15**: POSIX `#!/bin/sh` Portability, Makefiles/CI Steps, and In-Browser Bash WebAssembly Architecture
  - Chapter **16**: **5 Hands-On Multi-File Projects** (`analyze.sh`, `check-env.sh`, `backup.sh`, `report.sh`, `release.sh`) with shared libraries, hooks, `structure` layout tabs, and live execution in browser WASM
- **In-browser Bash execution (`wasm/bash.wasm`)**: Edit and run scripts directly in a dedicated Web Worker (~7.2 MB raw / ~2.0 MB gzipped) with pre-seeded files (`/workspace/access.log`, `config.json`, `servers.txt`, `notes.csv`), live `stdin`/`stdout`/`stderr`, `$?` exit status, variable inspection, Stop button, and a full-page **Playground** (`G`).
- **Interactive mini-labs**: Unquoted vs. quoted `$file` splitting, `"${arr[@]}"` vs `"${arr[*]}"`, pipeline subshell variable loss vs. file redirection, and `set -o pipefail`.

## Project Structure

```text
.
├── index.html                  # App shell & CSP policy
├── styles.css                  # Warm editorial light/dark design system
├── app.js                      # Routing, state, animations, search, WASM runner, Playground
├── renderer.js                 # Bash syntax tokenizer, runtime diagram & output renderers
├── lessons-part1.js            # Chapters 01–03
├── lessons-part2.js            # Chapters 04–06
├── lessons-prod.js             # Chapters 07–13
├── lessons-posix.js            # Chapters 14–15
├── lessons-projects.js         # Chapter 16 (5 multi-file projects)
├── wasm/
│   ├── wasm_exec.js            # Go JS/WASM runtime glue
│   ├── worker.js               # Dedicated Web Worker with streaming progress loader
│   └── bash.wasm               # mvdan.cc/sh/v3 + MemFS Bash interpreter (~2.0 MB gz)
└── .nojekyll                   # Bypass Jekyll on GitHub Pages
```

## Run Locally

Serve from `/Users/ajaykt/ATGSystems/Visual-Courses`:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/visual-bash-course/`.

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `⌘K` / `/` | Open lesson search palette |
| `←` / `→` | Previous / next step |
| `E` | Toggle Edit / View mode in code panel |
| `G` | Open full-page Playground dialog (Editor + Output only) |
| `⌘Enter` / `Ctrl+Enter` | Run current Bash script in browser WASM |
| `P` | Toggle autoplay |
| `R` | Replay step animation |
| `[` | Toggle course sidebar drawer |
| `T` | Toggle light / dark theme |
| `Esc` | Close modal or mobile drawer |

## Rebuilding `wasm/bash.wasm`

```bash
cd /Users/ajaykt/ATGSystems/Visual-Courses/bash-wasm-build
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../visual-bash-course/wasm/wasm_exec.js
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" \
  -o ../visual-bash-course/wasm/bash.wasm .
```
