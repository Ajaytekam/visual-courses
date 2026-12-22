# Learn Docker (`visual-docker-course`)

An interactive, visual **Docker & Container Engineering** course—pairing **`Dockerfile` & `compose.yaml` code, layer/PID-1/network architecture diagrams, and live in-browser BuildKit AST + Compose YAML validation** side by side.

Built with plain HTML, CSS, and native ES Modules (zero npm dependencies, zero JS build step).

## Features

- **16 chapters · 38 lessons · 38 steps · 38 quizzes**
  - Chapters **01–06**: Images/`overlay2`/PID 1 Exec vs Shell form, Layer Caching & `.dockerignore`, Multi-Stage Builds (`scratch`, `distroless`, `alpine`), Container DNS & Port Binding, Volumes & `--read-only` Rootfs, Compose `service_healthy` & Profiles
  - Chapters **07–13**: Non-Root `USER` & Capabilities, `--mount=type=secret`, SBOMs & Scanning, PID 1 & `tini`/`STOPSIGNAL`, Cgroups & `GOMEMLIMIT`, JSON Logs & `HEALTHCHECK`, Buildx Multi-Arch & CI Remote Cache, `docker history` Audits, Immutable Digests & Rollbacks
  - Chapters **14–15**: OCI Spec / Rootless Podman & In-Browser BuildKit WASM Engine
  - Chapter **16**: **5 Real-World Container Projects** (Go `scratch`, Python `slim` non-root, React + unprivileged Nginx, Rust `distroless`, and 3-service Full-Stack Compose stack) with `structure` tabs
- **In-browser BuildKit + Compose WASM validator (`wasm/docker.wasm`)**: Uses `moby/buildkit/frontend/dockerfile/parser` + `gopkg.in/yaml.v3` (~7.8 MB raw / ~2.0 MB gzipped) in a dedicated Web Worker to validate Dockerfile syntax, cache ordering, secret hygiene, `USER`, exec/shell CMD form, and Compose dependency waves offline.

## Run Locally

Serve from `/Users/ajaykt/ATGSystems/Visual-Courses`:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/visual-docker-course/`.

## Rebuilding `wasm/docker.wasm`

```bash
cd /Users/ajaykt/ATGSystems/Visual-Courses/docker-wasm-build
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../visual-docker-course/wasm/wasm_exec.js
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" \
  -o ../visual-docker-course/wasm/docker.wasm .
```
