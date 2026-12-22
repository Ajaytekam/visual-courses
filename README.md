# Visual Courses

A unified portal of interactive, visual programming tutorials—**Learn Go**, **Learn Rust**, **Learn Go Backend**, **Learn Rust Backend**, **Learn React**, **Learn Bash**, **Learn Python**, **Learn Terraform**, **Learn Docker**, **Learn GitHub Actions**, and **Learn Kubernetes**—built with plain HTML, CSS, and native ES Modules (no frontend build step required).

Every course pairs **annotated source code**, **live runtime/memory diagrams**, and **program or UI output** side by side, includes a **full-page Playground** (`G`) for distraction-free editing and execution, and finishes with **5 multi-file hands-on projects**.

---

## Courses Included

| Course | Path | Curriculum | Live Code Execution | Key Topics |
|---|---|---|---|---|
| **Learn Go** | [`./visual-go-course/`](./visual-go-course/README.md) | 16 chapters · 60 lessons · 119 steps | In-browser **Yaegi WebAssembly** Web Worker (28 trimmed stdlib packages, 6s timeout) | Slices/maps/strings, escape analysis, interfaces/generics, errors, concurrency/`errgroup`, `net/http`/SQL, `slog`/OTel/`pprof`, testing/fuzzing, Go modules & `go.work`, Go WASM, 5 multi-file projects |
| **Learn Rust** | [`./visual-rust-course/`](./visual-rust-course/README.md) | 16 chapters · 40 lessons · 50 steps | Official **Rust Playground API** (`play.rust-lang.org`, stable channel, edition 2024, 15s timeout) | Ownership/borrowing/lifetimes, enums/traits, smart pointers, Tokio async concurrency, Cargo workspaces & supply chain, `axum`/`reqwest`/`sqlx`, `tracing`/OTel, Rust WASM, 5 multi-file projects |
| **Learn React** | [`./Visual-react-course/`](./Visual-react-course/README.md) | 16 chapters · 43 lessons · 51 steps | Bundled **React 19 + Sucrase** inside an isolated `<iframe sandbox="allow-scripts">` (no CDN, no `unsafe-eval`) | JSX/props, `useState` snapshots, `useEffect`/refs/reducers/context, Fiber reconciliation, fetch race safety, accessibility/XSS, SSR/RSC, Web Workers/WASM, 5 multi-file projects |
| **Learn Bash** | [`./visual-bash-course/`](./visual-bash-course/README.md) | 16 chapters · 42 lessons · 45 steps | In-browser **mvdan.cc/sh/v3** Go WebAssembly worker + virtual `/workspace` MemFS (~2.0 MB gz, 6s timeout) | Quoting & word splitting, exit codes, `[[ ]]`, parameter expansion, arrays, `2>&1` redirections, `grep`/`sed`/`awk`/`jq`, `set -euo pipefail`, `trap EXIT`, `getopts`, POSIX `sh`, 5 multi-file projects |
| **Learn Python** | [`./visual-python-course/`](./visual-python-course/README.md) | 16 chapters · 42 lessons · 43 steps | Self-hosted **Pyodide CPython 3.14** module Web Worker + virtual `/workspace` MEMFS (~6.4 MB compressed core, zero CDN) | Object references & mutability, comprehensions, `match`/`case`, mutable default trap, generators, `@dataclass`, `Protocol`, `asyncio.TaskGroup`, `sqlite3`, `unittest`, 5 multi-file projects |
| **Learn Terraform** | [`./visual-terraform-course/`](./visual-terraform-course/README.md) | 16 chapters · 40 lessons · 40 steps | In-browser **hashicorp/hcl/v2 + go-cty** Go WebAssembly worker (~2.0 MB gz, zero cloud calls) | Multi-cloud **AWS, GCP, Azure & OCI** providers, VPCs/Firewalls/Storage/IAM/Compute, `cidrsubnet()`, `for_each`, `tfstate` drift, `lifecycle`, `moved`/`import`, 5 multi-file cloud projects |
| **Learn Docker** | [`./visual-docker-course/`](./visual-docker-course/README.md) | 16 chapters · 38 lessons · 38 steps | In-browser **BuildKit Dockerfile parser + yaml.v3** Go WASM worker (~2.0 MB gz, zero daemon) | `overlay2` layer cache, `.dockerignore`, multi-stage `scratch`/`distroless`, `USER`, `--mount=type=secret`, PID 1 signals, cgroups, `compose.yaml` `service_healthy`, 5 container projects |
| **Learn GitHub Actions** | [`./visual-gha-course/`](./visual-gha-course/README.md) | 16 chapters · 37 lessons · 39 steps | In-browser **yaml.v3 + DAG/matrix + mvdan/sh** Go WASM simulator (7.2 MB raw, zero secrets needed) | Event triggers, `$GITHUB_OUTPUT`, DAG `needs:`, caching, `strategy.matrix`, composite & reusable workflows, OIDC auth, script injection defense, 5 CI/CD projects |
| **Learn Kubernetes** | [`./visual-kubernetes-course/`](./visual-kubernetes-course/README.md) | 16 chapters · 38 lessons · 38 steps | In-browser **yaml.v3 Multi-Doc Reconciler** Go WASM worker (3.7 MB raw, zero cluster needed) | Pods/Deployments, Service label matching, Ingress routing, QoS/OOMKilled, probes, HPA/PDB, RBAC, NetworkPolicies, Kustomize/GitOps, 5 cluster projects |
| **Learn Go Backend** | [`./visual-go-backend-course/`](./visual-go-backend-course/README.md) | 16 chapters · 36 lessons · 36 steps | Shared **Yaegi WebAssembly** worker (`net/http`, `httptest`, `slog`, `sync`, `context`) | ServeMux routing, middleware chains, `MaxBytesReader`, sentinel/typed errors, timeouts, token buckets, worker pools, `io.TeeReader` uploads, `/livez`/`/readyz`, 5 services |
| **Learn Rust Backend** | [`./visual-rust-backend-course/`](./visual-rust-backend-course/README.md) | 16 chapters · 36 lessons · 36 steps | Official **Rust Playground API** (`play.rust-lang.org`, edition 2024) | Newtypes, extractor auth gates, `?` error mapping, `Arc`/`RwLock` pools, `sync_channel` load shedding, RAII `Drop` rollbacks, circuit breakers, zero-copy routing, 5 services |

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
├── index.html                      # Root landing page linking to all 11 courses
├── README.md                       # Centralized documentation (this file)
├── .nojekyll                       # Disable Jekyll processing on GitHub Pages
├── .gitignore                      # Ignores OS/editor files, local staging, helper scripts
├── .github/
│   └── workflows/
│       └── pages.yml               # Single root GitHub Actions Pages deployment workflow
├── visual-go-course/               # Go tutorial + wasm/ (yaegi.wasm, worker.js, wasm_exec.js)
├── visual-rust-course/             # Rust tutorial (Rust Playground API runner)
├── visual-go-backend-course/       # Go Backend tutorial (reuses visual-go-course Yaegi WASM)
├── visual-rust-backend-course/     # Rust Backend tutorial (Rust Playground API runner)
├── Visual-react-course/            # React tutorial (sandbox.html + bundled vendor/react-sandbox.js)
├── visual-bash-course/             # Bash tutorial + wasm/ (bash.wasm, worker.js, wasm_exec.js)
├── visual-python-course/           # Python tutorial + wasm/ (self-hosted Pyodide CPython 3.14 core)
├── visual-terraform-course/        # Terraform tutorial + wasm/ (terraform.wasm HCL2 + cty planner)
├── visual-docker-course/           # Docker tutorial + wasm/ (docker.wasm BuildKit + Compose validator)
├── visual-gha-course/              # GitHub Actions tutorial + wasm/ (gha.wasm YAML + shell simulator)
├── visual-kubernetes-course/       # Kubernetes tutorial + wasm/ (k8s.wasm multi-doc reconciler)
├── bash-wasm-build/                # Go source (mvdan/sh + MemFS) used to build bash.wasm
├── docker-wasm-build/              # Go source (BuildKit parser + yaml.v3) used to build docker.wasm
├── gha-wasm-build/                 # Go source (yaml.v3 + mvdan/sh + linter) used to build gha.wasm
├── k8s-wasm-build/                 # Go source (yaml.v3 + endpoints/admission) used to build k8s.wasm
├── terraform-wasm-build/           # Go source (hcl/v2 + go-cty DAG planner) used to build terraform.wasm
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
- Bash course: `http://localhost:8080/visual-bash-course/`
- Python course: `http://localhost:8080/visual-python-course/`
- Terraform course: `http://localhost:8080/visual-terraform-course/`
- Docker course: `http://localhost:8080/visual-docker-course/`
- GitHub Actions course: `http://localhost:8080/visual-gha-course/`
- Kubernetes course: `http://localhost:8080/visual-kubernetes-course/`
- Go Backend course: `http://localhost:8080/visual-go-backend-course/`
- Rust Backend course: `http://localhost:8080/visual-rust-backend-course/`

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
  && node --check Visual-react-course/app.js Visual-react-course/renderer.js Visual-react-course/sandbox-runner.js \
  && node --check visual-bash-course/app.js visual-bash-course/renderer.js visual-bash-course/wasm/worker.js \
  && node --check visual-python-course/app.js visual-python-course/renderer.js visual-python-course/wasm/worker.js \
  && node --check visual-terraform-course/app.js visual-terraform-course/renderer.js visual-terraform-course/wasm/worker.js \
  && node --check visual-docker-course/app.js visual-docker-course/renderer.js visual-docker-course/wasm/worker.js \
  && node --check visual-gha-course/app.js visual-gha-course/renderer.js visual-gha-course/wasm/worker.js \
  && node --check visual-kubernetes-course/app.js visual-kubernetes-course/renderer.js visual-kubernetes-course/wasm/worker.js \
  && node --check visual-go-backend-course/app.js visual-go-backend-course/renderer.js \
  && node --check visual-rust-backend-course/app.js visual-rust-backend-course/renderer.js \
  && node --check shells/shared/shell-ui.js shells/bash/worker.js shells/bash/boot.js shells/python/worker.js shells/python/boot.js shells/docker/worker.js shells/docker/boot.js shells/terraform/worker.js shells/terraform/boot.js shells/kubernetes/worker.js shells/kubernetes/boot.js
```

---

## Deploy to GitHub Pages

A single root workflow at [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) builds and publishes the entire site:

1. Push this repository to GitHub (`main` branch). Do **not** track `visual-go-course/wasm/yaegi.wasm` with Git LFS (GitHub Pages serves raw files directly, not LFS pointers).
2. In your GitHub repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. On every push to `main` (or manual `workflow_dispatch`), the workflow stages `index.html`, `.nojekyll`, `visual-go-course/`, `visual-rust-course/`, `Visual-react-course/`, `visual-bash-course/`, `visual-python-course/`, `visual-terraform-course/`, `visual-docker-course/`, `visual-gha-course/`, `visual-kubernetes-course/`, `visual-go-backend-course/`, and `visual-rust-backend-course/` into `_site` (excluding build folders) and deploys:
   - `/` → Course Portal (`index.html`)
   - `/visual-go-course/` → Learn Go
   - `/visual-rust-course/` → Learn Rust
   - `/Visual-react-course/` → Learn React
   - `/visual-bash-course/` → Learn Bash
   - `/visual-python-course/` → Learn Python
   - `/visual-terraform-course/` → Learn Terraform
   - `/visual-docker-course/` → Learn Docker
   - `/visual-gha-course/` → Learn GitHub Actions
   - `/visual-kubernetes-course/` → Learn Kubernetes
   - `/visual-go-backend-course/` → Learn Go Backend
   - `/visual-rust-backend-course/` → Learn Rust Backend
   - `/shells/bash/` → Interactive Bash Shell (`vi` + `nano` + MemFS)
   - `/shells/python/` → Interactive Python Shell (`vi` + `nano` + CPython 3.14)
   - `/shells/docker/` → Interactive Docker Shell (`vi` + `nano` + BuildKit)
   - `/shells/terraform/` → Interactive Terraform Shell (`vi` + `nano` + HCL2)
   - `/shells/kubernetes/` → Interactive Kubernetes Shell (`vi` + `nano` + `kubectl`)
