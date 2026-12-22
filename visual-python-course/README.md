# Learn Python (`visual-python-course`)

An interactive, visual Python 3 learning website—**Python source code, object references & runtime frames, and live CPython 3.14 output side by side**, powered by **self-hosted core Pyodide WebAssembly** inside a module Web Worker (zero external CDNs).

Built with plain HTML, CSS, and native ES Modules (zero npm dependencies, zero JS build step).

## Features

- **16 chapters · 42 lessons · 43 animated steps · 42 quizzes**
  - Chapters **01–06**: Objects/Names & Mutability, Control Flow/Comprehensions/`match`, Functions/Defaults/Decorators/Generators, Lists/Dicts/Sets/Slicing, Classes/`@dataclass`/Dunders, Exceptions/`with` Contexts/`pathlib`/JSON
  - Chapters **07–13**: Type Hints/`Protocol`/`[T]`, Typed Config & DI, `asyncio.TaskGroup` & Semaphores, Boundary Validation & Parameterized `sqlite3`, Structured JSON Logging & `contextvars`/`tracemalloc`, `unittest` Table Tests & CI (`ruff`/`mypy`), Packaging & Container Tuning
  - Chapters **14–15**: Virtualenvs/`argparse` CLIs, and In-Browser Pyodide CPython WebAssembly
  - Chapter **16**: **5 Hands-On Multi-File Projects** (`shortener`, `uptime-checker`, `sqlite-notes`, `jsonl-log-analyzer`, `sha256-upload-store`) with `structure` layout tabs, module imports inside `/workspace`, and live execution
- **In-browser CPython 3.14 execution (`wasm/pyodide.asm.wasm`)**: Edit and run scripts directly in a module Web Worker (~6.45 MB compressed Pyodide core) with `sqlite3`, `asyncio`, `tracemalloc`, virtual `/workspace` files, live `locals` inspection, Stop button, and full-page **Playground** (`G`).
- **Interactive mini-labs**: List aliasing vs `.copy()`, mutable default argument trap (`items=[]` vs `None`), and CPython `PyListObject` geometric resize growth.

## Run Locally

Serve from `/Users/ajaykt/ATGSystems/Visual-Courses`:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/visual-python-course/`.

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `⌘K` / `/` | Open lesson search palette |
| `←` / `→` | Previous / next step |
| `E` | Toggle Edit / View mode in code panel |
| `G` | Open full-page Playground dialog (Editor + Output only) |
| `⌘Enter` / `Ctrl+Enter` | Run current Python code in CPython WASM |
| `P` | Toggle autoplay |
| `R` | Replay step animation |
| `[` | Toggle course sidebar drawer |
| `T` | Toggle light / dark theme |
| `Esc` | Close modal or mobile drawer |
