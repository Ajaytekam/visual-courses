# Learn GitHub Actions · Visual Course

An interactive visual course covering GitHub Actions from first workflow triggers to production OIDC deployments, reusable pipelines, supply-chain hardening, and real-world CI/CD projects—paired with an **in-browser Actions Simulator WASM worker** (`gopkg.in/yaml.v3` + `${{ }}` expression & matrix/DAG evaluator + `mvdan.cc/sh/v3` shell step runner).

## Features

- **In-browser Workflow & Action Simulator**: Edit any `.yml` workflow or `action.yml` metadata, toggle event triggers (`push`, `pull_request`, `workflow_dispatch`), and click **▶ Simulate** (`⌘Enter`) or open the **⛶ Playground** (`G`).
- **DAG Wave Scheduling & Shell Steps**: Evaluates `needs:` waves, `strategy.matrix` expansions, `$GITHUB_OUTPUT` / `$GITHUB_ENV` propagation, `if:` conditions, and `mvdan.cc/sh/v3` bash steps locally.
- **Security & Lint Audits**: Flags missing `permissions:`, missing `timeout-minutes`, direct `${{ github.event.* }}` script injection in `run:`, `pull_request_target` traps, and unpinned action tags.
- **16 Chapters · 37 Lessons**: Covers triggers, contexts, caching, matrices, composite actions, reusable workflows, OIDC federation, SLSA provenance, monorepo dynamic fan-out, and 5 multi-file CI/CD projects.

## Rebuilding the GHA WASM Worker

```bash
cd ../gha-wasm-build
go mod tidy
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o ../visual-gha-course/wasm/gha.wasm .
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../visual-gha-course/wasm/wasm_exec.js
```

## Running Locally

```bash
python3 -m http.server 8080
```
Open <http://localhost:8080>.
