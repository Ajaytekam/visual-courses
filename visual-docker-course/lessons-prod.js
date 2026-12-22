export const chaptersProd = [
  {
    n: "07",
    title: "Container Security & Secrets",
    lessons: [
      {
        id: "nonroot-user",
        title: "Non-Root Users & Capability Drops",
        subtitle: "Drop root privileges with USER and strip Linux capabilities so container breakouts are blocked.",
        quiz: {
          q: "Why run containers with `USER 10001:10001` instead of default UID 0 (root)?",
          options: [
            "Reduces kernel/filesystem blast radius if an app vulnerability or volume mount escapes",
            "Containers fail to bind port 8080 as non-root",
            "Non-root disables TLS"
          ],
          answer: 0,
          explain: "UID 10001 has no root privileges inside or outside namespaces, and works smoothly with high ports like 8080."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Create or specify numeric non-root UID before CMD/ENTRYPOINT",
            body: "Numeric UIDs (<code>USER 10001:10001</code>) also work seamlessly with Kubernetes <code>runAsNonRoot: true</code> admission checks!",
            file: "Dockerfile",
            code: `FROM python:3.12-slim-bookworm
WORKDIR /app
RUN addgroup --system --gid 10001 app && adduser --system --uid 10001 --gid 10001 app
COPY --chown=10001:10001 app.py ./
USER 10001:10001
CMD ["python3", "app.py"]`,
            activeLines: [3, 4, 5],
            okLines: [5],
            runtimeTitle: "Privilege Boundary",
            runtimeBadge: "UID 10001",
            viz: [
              {
                type: "mem",
                title: "Runtime Security",
                items: [
                  { name: "USER", type: "numeric UID", value: "10001:10001 (non-root ✓)", state: "ok" },
                  { name: "K8s check", type: "runAsNonRoot", value: "allowed ✓", state: "new" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "build-secrets",
        title: "BuildKit Secrets (--mount=type=secret)",
        subtitle: "Mount private registry/PyPI/npm tokens cleanly without baking them into image layers.",
        quiz: {
          q: "Why is `ARG NPM_TOKEN` + `RUN npm ci` dangerous in a Dockerfile?",
          options: [
            "ARG values remain permanently visible in `docker history` metadata for anyone who pulls the image",
            "ARG cannot pass strings containing dashes",
            "ARG causes infinite rebuild loops"
          ],
          answer: 0,
          explain: "Never pass secrets via ARG or ENV! Use BuildKit `--mount=type=secret,id=...` so credentials exist only during that RUN step."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Use --mount=type=secret instead of ARG or ENV for private tokens",
            body: "Notice how our WASM linter checks <code>ENV</code> and <code>ARG</code> lines for secret names too!",
            file: "Dockerfile",
            code: `# syntax=docker/dockerfile:1
FROM node:22-alpine3.20
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    npm ci --omit=dev
COPY . .
USER node
CMD ["node", "index.js"]`,
            activeLines: [5, 6],
            okLines: [5],
            runtimeTitle: "Ephemeral Secret Mount",
            runtimeBadge: "no leak ✓",
            viz: [
              {
                type: "mem",
                title: "Layer History",
                items: [
                  { name: "During RUN", type: "/root/.npmrc", value: "mounted in tmpfs only", state: "new" },
                  { name: "Final Image Layers", type: "docker history", value: "0 secret bytes stored ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "sbom-scan",
        title: "Vulnerability Scanning & SBOMs",
        subtitle: "Generate SBOMs at build time and gate deploys with Trivy / Docker Scout.",
        quiz: {
          q: "Why attach SBOMs (`--sbom=true`) and scan built images before pushing to prod?",
          options: [
            "Enables instant CVE tracking across running containers without re-scanning source repositories",
            "Shrinks image sizes by 50%",
            "Replaces Dockerfile USER instructions"
          ],
          answer: 0,
          explain: "Attaching SBOMs and provenance lets registries report newly disclosed CVEs immediately against every deployed digest."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep runtime surface tiny so scanners find zero critical OS CVEs",
            body: "Distroless and static Go/Rust images contain only a handful of files—cutting scan noise drastically.",
            file: "Dockerfile",
            code: `FROM gcr.io/distroless/static-debian12:nonroot
LABEL org.opencontainers.image.source="https://github.com/acme/service"
COPY server /server
USER 65532:65532
ENTRYPOINT ["/server"]`,
            activeLines: [1, 2],
            runtimeTitle: "OCI Metadata",
            runtimeBadge: "SBOM ready",
            viz: [
              {
                type: "mem",
                title: "Scan Surface",
                items: [
                  { name: "Ubuntu full", type: "~400 packages", value: "dozens of CVEs", state: "warn" },
                  { name: "Distroless static", type: "minimal base", value: "tiny attack surface ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "PID 1, Signals & Shutdown",
    lessons: [
      {
        id: "pid1-init",
        title: "PID 1 Responsibilities & tini / --init",
        subtitle: "Handle SIGTERM forwarding and zombie process reaping properly inside containers.",
        quiz: {
          q: "When should a container add `--init` (or tini) as PID 1?",
          options: [
            "When an app spawns subprocesses (e.g. Chrome/ffmpeg/worker shells) that might become orphaned zombies or ignore signals",
            "Always on Go static binaries that already trap SIGTERM",
            "Only on Windows containers"
          ],
          answer: 0,
          explain: "Linux PID 1 must reap orphaned zombie children and forward signals; tini handles both automatically in ~40 KB."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Run static servers as direct PID 1 or wrap subprocess-spawners with tini",
            body: "<code>tini -- python worker.py</code> forwards <code>SIGTERM</code> cleanly and reaps dead child PIDs.",
            file: "compose.yaml",
            code: `services:
  worker:
    image: acme/worker:1.4.0
    init: true
    stop_grace_period: 30s`,
            activeLines: [4, 5],
            runtimeTitle: "PID 1 Init",
            runtimeBadge: "tini / --init",
            viz: [
              {
                type: "flow",
                title: "Signal Flow",
                nodes: [
                  { label: "SIGTERM", state: "done" },
                  { label: "PID 1 (tini)", state: "active" },
                  { label: "worker.py drains 30s ✓", state: "done" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "graceful-drain",
        title: "STOPSIGNAL & Zero-Downtime Draining",
        subtitle: "Configure STOPSIGNAL and stop_grace_period so in-flight HTTP requests complete before kill.",
        quiz: {
          q: "Which signal does Nginx use for graceful worker drain vs immediate fast stop?",
          options: [
            "SIGQUIT for graceful connection drain (whereas SIGTERM stops fast)",
            "SIGKILL for graceful drain",
            "SIGHUP to delete logs"
          ],
          answer: 0,
          explain: "Images like Nginx configure STOPSIGNAL SIGQUIT so container orchestrators trigger clean worker draining."
        },
        steps: [
          {
            tag: "CODE",
            title: "Set STOPSIGNAL when an app expects a custom shutdown signal",
            body: "Explicit <code>STOPSIGNAL SIGQUIT</code> tells Docker/Kubernetes what signal cleanly drains requests.",
            file: "Dockerfile",
            code: `FROM nginx:1.27-alpine
STOPSIGNAL SIGQUIT
USER nginx
CMD ["nginx", "-g", "daemon off;"]`,
            activeLines: [2, 4],
            runtimeTitle: "Graceful Signal",
            runtimeBadge: "SIGQUIT",
            viz: [
              {
                type: "mem",
                title: "Shutdown Sequence",
                items: [
                  { name: "STOPSIGNAL", type: "metadata", value: "SIGQUIT", state: "ok" },
                  { name: "nginx -g", type: "foreground", value: "daemon off ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "09",
    title: "Resource Limits & Cgroups",
    lessons: [
      {
        id: "cgroups-limits",
        title: "Memory, CPU & PIDs Limits",
        subtitle: "Prevent one runaway container from exhausting host RAM or fork-bombing the node.",
        lab: { kind: "resources" },
        quiz: {
          q: "What happens inside a Linux container when a process exceeds its cgroup `mem_limit`?",
          options: [
            "The Linux kernel OOM-killer terminates the offending process (exit code 137) without crashing neighboring services",
            "The process slows down cleanly forever",
            "Docker doubles mem_limit automatically"
          ],
          answer: 0,
          explain: "Exit code 137 (128 + SIGKILL 9) indicates a cgroup OOM kill or external SIGKILL."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Set explicit CPU, memory, and pids_limit on production containers",
            body: "Click the Live Lab below to inspect how memory limits protect the host node.",
            file: "compose.yaml",
            code: `services:
  api:
    image: acme/api:1.4.0
    deploy:
      resources:
        limits:
          cpus: "1.0"
          memory: 512M`,
            activeLines: [4, 5, 6, 7, 8],
            runtimeTitle: "Cgroup Quotas",
            runtimeBadge: "512M / 1 CPU",
            viz: [
              {
                type: "mem",
                title: "Enforced Quotas",
                items: [
                  { name: "memory.max", type: "cgroup v2", value: "512 MiB", state: "ok" },
                  { name: "cpu.max", type: "cgroup v2", value: "1.0 vCPU quota", state: "new" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "runtime-awareness",
        title: "Language Runtime Tuning Inside Containers",
        subtitle: "Align Go GOMEMLIMIT/GOMAXPROCS, Node heap, and JVM memory with container limits.",
        quiz: {
          q: "Why set `GOMEMLIMIT` slightly below a container's cgroup memory limit (e.g. 420MiB inside 512MiB)?",
          options: [
            "Triggers Go GC cleanly before hitting the hard cgroup ceiling so spikes don't OOM-kill with exit 137",
            "Allows Go to exceed container RAM",
            "Disables garbage collection"
          ],
          answer: 0,
          explain: "Soft GC targets (~80–85% of container RAM) leave headroom for runtime stacks and sudden allocation spikes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pair cgroup limits with runtime soft caps (GOMEMLIMIT, --max-old-space-size)",
            body: "Baking sensible defaults into runtime images prevents host-wide assumptions from causing container OOMs.",
            file: "Dockerfile",
            code: `FROM gcr.io/distroless/static-debian12:nonroot
ENV GOMEMLIMIT=420MiB
COPY server /server
USER 65532:65532
ENTRYPOINT ["/server"]`,
            activeLines: [2],
            runtimeTitle: "Headroom Budget",
            runtimeBadge: "GOMEMLIMIT",
            viz: [
              {
                type: "mem",
                title: "512 MiB Container Budget",
                items: [
                  { name: "GOMEMLIMIT", type: "Go GC target", value: "420 MiB", state: "ok" },
                  { name: "Safety Headroom", type: "non-heap + spikes", value: "92 MiB ✓", state: "new" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Logging & Health Probes",
    lessons: [
      {
        id: "logging-drivers",
        title: "stdout/stderr Logging & Disk Rotation",
        subtitle: "Never write rotating files inside containers—stream JSON logs to stdout with max-size caps.",
        quiz: {
          q: "Why configure `max-size` and `max-file` on Docker's json-file logging driver?",
          options: [
            "Prevents verbose container logs from filling the entire host root disk",
            "Compresses source code",
            "Forwards stderr to exit code 1"
          ],
          answer: 0,
          explain: "Default json-file logging is unbounded! Capping max-size + max-file avoids disk exhaustion outages."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Configure bounded log rotation directly in Compose or daemon.json",
            body: "Emit structured JSON lines to stdout and let the container runtime rotate and forward them.",
            file: "compose.yaml",
            code: `services:
  api:
    image: acme/api:1.4.0
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"`,
            activeLines: [4, 5, 7, 8],
            runtimeTitle: "Log Rotation",
            runtimeBadge: "30 MB max",
            viz: [
              {
                type: "mem",
                title: "Bounded Logs",
                items: [
                  { name: "max-size", type: "per file", value: "10 MB", state: "ok" },
                  { name: "max-file", type: "retained", value: "3 files (30 MB cap ✓)", state: "new" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "healthcheck",
        title: "HEALTHCHECK Instructions & Start Periods",
        subtitle: "Let Docker distinguish a slow cold start from a wedged process.",
        quiz: {
          q: "What does `--start-period=15s` in `HEALTHCHECK` prevent?",
          options: [
            "Failures during the initial 15-second startup warm-up won't count toward the unhealthy retry limit",
            "Delays container boot by 15 seconds",
            "Kills the container if startup finishes early"
          ],
          answer: 0,
          explain: "Give slow-starting apps (JVM, migrations, ML weights) a start-period grace window before failing probes."
        },
        steps: [
          {
            tag: "CODE",
            title: "Embed lightweight readiness checks cleanly",
            body: "Note: minimal `scratch`/`distroless` images without `curl` can compile a tiny `--healthcheck` subcommand into the app binary itself!",
            file: "Dockerfile",
            code: `FROM python:3.12-slim-bookworm
WORKDIR /app
COPY app.py ./
USER 10001:10001
HEALTHCHECK --interval=10s --timeout=2s --start-period=10s --retries=3 \
  CMD ["python3", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health')"]
CMD ["python3", "app.py"]`,
            activeLines: [5, 6],
            runtimeTitle: "Health States",
            runtimeBadge: "starting → healthy",
            viz: [
              {
                type: "flow",
                title: "Probe Lifecycle",
                nodes: [
                  { label: "starting (10s grace)", state: "done" },
                  { label: "3x probe OK", state: "active" },
                  { label: "healthy ✓", state: "done" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "BuildKit, Multi-Arch & CI",
    lessons: [
      {
        id: "multiarch",
        title: "Multi-Arch Builds (amd64 & arm64)",
        subtitle: "Cross-compile fast with BuildKit $BUILDPLATFORM and $TARGETARCH instead of slow QEMU emulation.",
        quiz: {
          q: "Why run `FROM --platform=$BUILDPLATFORM golang:1.25 AS builder` for multi-arch Go/Rust images?",
          options: [
            "Runs the compiler natively at full host CPU speed while cross-compiling output for $TARGETARCH",
            "Skips building linux/arm64 manifests",
            "Forces QEMU emulation on every instruction"
          ],
          answer: 0,
          explain: "Native cross-compilation (`GOOS=$TARGETOS GOARCH=$TARGETARCH`) builds multi-arch images 5–10x faster than QEMU."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use BUILDPLATFORM for fast native cross-compiles into arm64/amd64 targets",
            body: "BuildKit injects <code>TARGETOS</code> and <code>TARGETARCH</code> automatically when building with <code>docker buildx build --platform linux/amd64,linux/arm64</code>.",
            file: "Dockerfile",
            code: `FROM --platform=$BUILDPLATFORM golang:1.25-alpine3.20 AS builder
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -o /out/app .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /out/app /app
USER 65532:65532
ENTRYPOINT ["/app"]`,
            activeLines: [1, 2, 7],
            runtimeTitle: "Manifest Index",
            runtimeBadge: "amd64 + arm64",
            viz: [
              {
                type: "mem",
                title: "Multi-Arch Manifest List",
                items: [
                  { name: "linux/amd64", type: "x86 servers", value: "compiled natively ✓", state: "ok" },
                  { name: "linux/arm64", type: "Graviton / Mac", value: "cross-compiled natively ✓", state: "new" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "ci-caching",
        title: "CI Remote Caching (GHA & Registry)",
        subtitle: "Avoid cold builds on ephemeral GitHub Actions runners via --cache-from / --cache-to.",
        quiz: {
          q: "Why do CI pipelines pass `--cache-from type=gha` and `--cache-to type=gha,mode=max`?",
          options: [
            "Persists intermediate builder stage layers across ephemeral CI runners so builds finish in seconds",
            "Skips running tests in CI",
            "Pushes unpinned :latest images to prod"
          ],
          answer: 0,
          explain: "`mode=max` exports all builder stage layers (not just the final stage) so multi-stage builds hit cache cleanly."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Use mode=max so multi-stage builder layers stay cached in CI",
            body: "Without <code>mode=max</code>, remote caches only save the final runtime stage—losing Go/Node/Rust build stage cache hits.",
            file: "Dockerfile",
            code: `FROM node:22-alpine3.20 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine3.20
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
USER node
CMD ["node", "server.js"]`,
            activeLines: [1, 4, 8],
            runtimeTitle: "Remote Layer Cache",
            runtimeBadge: "mode=max",
            viz: [
              {
                type: "flow",
                title: "CI Runner Reuse",
                nodes: [
                  { label: "pull deps cache", state: "done" },
                  { label: "cache hit on npm ci ✓", state: "active" },
                  { label: "export final image", state: "done" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Debugging & Inspection",
    lessons: [
      {
        id: "debug-containers",
        title: "Inspecting Containers & Ephemeral Debuggers",
        subtitle: "Troubleshoot minimal distroless containers using docker logs, diff, inspect, and docker debug.",
        quiz: {
          q: "If a production image uses `distroless` or `scratch` with zero `/bin/sh`, how do you debug networking or files cleanly?",
          options: [
            "Attach an ephemeral debug container (`docker debug` or `kubectl debug --target=...` sharing PID/network namespaces)",
            "Install curl inside prod Dockerfile",
            "Disable namespaces"
          ],
          answer: 0,
          explain: "Sidecar/ephemeral debug containers attach tools dynamically on demand without bloating every production container."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep production images shell-less; inspect via logs & ephemeral namespaces",
            body: "<code>docker diff</code> shows every modified container file in the writable upperdir; <code>docker inspect</code> reveals exit codes (like <code>137</code> OOM) and healthcheck logs.",
            file: "Dockerfile",
            code: `FROM gcr.io/distroless/static-debian12:nonroot
COPY server /server
USER 65532:65532
ENTRYPOINT ["/server"]`,
            activeLines: [1, 4],
            runtimeTitle: "Namespace Attachment",
            runtimeBadge: "debug",
            viz: [
              {
                type: "mem",
                title: "Diagnostic Signals",
                items: [
                  { name: "Exit 137", type: "SIGKILL", value: "OOMKilled or stop timeout", state: "err" },
                  { name: "Exit 143", type: "SIGTERM", value: "clean container stop ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "image-bloat",
        title: "Auditing Image Bloat (docker history)",
        subtitle: "Spot huge layers from dev dependencies, uncleaned apt caches, or copied .git directories.",
        quiz: {
          q: "Which command shows the byte size contributed by every individual layer in an image?",
          options: [
            "docker history <image> (or dive)",
            "docker ps -a",
            "docker network ls"
          ],
          answer: 0,
          explain: "docker history pinpoints the exact COPY or RUN instruction responsible for oversized layers."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Watch how missing cleanup or unpinned images trigger linter warnings",
            body: "Click <b>▶ Build</b>: notice our WASM analyzer warns about both <code>:latest</code> and uncleaned <code>apt-get install</code> lists!",
            file: "Dockerfile",
            code: `FROM ubuntu:latest
RUN apt-get update && apt-get install -y curl
COPY app /app
CMD ["/app"]`,
            activeLines: [1, 2],
            errLines: [1, 2],
            runtimeTitle: "Layer Audit",
            runtimeBadge: "warnings",
            viz: [
              {
                type: "mem",
                title: "Detected Issues",
                items: [
                  { name: "ubuntu:latest", type: "tag", value: "mutable tag warning", state: "err" },
                  { name: "apt-get install", type: "no cleanup", value: "/var/lib/apt/lists retained", state: "err" },
                  { name: "USER root", type: "default", value: "no non-root USER set", state: "changed" }
                ]
              }
            ],
            stdout: "Best-Practice Findings: warnings detected\n",
            status: { text: "warnings", tone: "wait" }
          }
        ]
      }
    ]
  },
  {
    n: "13",
    title: "Registries, Tagging & Delivery",
    lessons: [
      {
        id: "immutable-tags",
        title: "Immutable Tagging & Signed Digests",
        subtitle: "Tag releases by Git SHA + Semver and verify signatures with cosign.",
        quiz: {
          q: "Why should production deployments reference immutable tags (v1.4.2 or @sha256:...) instead of `:latest`?",
          options: [
            "Ensures every replica pulls the exact same verified image and makes rollbacks deterministic",
            ":latest pulls slower over TLS",
            "Registries disallow :latest on HTTPS"
          ],
          answer: 0,
          explain: "Mutable tags like :latest can cause rolling updates or node autoscaling to boot inconsistent code versions."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pin exact version tags + digests in Compose and Kubernetes manifests",
            body: "Using explicit release versions makes audits and instant rollbacks reliable.",
            file: "compose.yaml",
            code: `services:
  api:
    image: ghcr.io/acme/api:v1.4.2
    restart: unless-stopped
  redis:
    image: redis:7.4.1-alpine`,
            activeLines: [3, 6],
            okLines: [3, 6],
            runtimeTitle: "Immutable Artifacts",
            runtimeBadge: "semver",
            viz: [
              {
                type: "mem",
                title: "Pinned Deploy",
                items: [
                  { name: "api", type: "semver", value: "ghcr.io/acme/api:v1.4.2 ✓", state: "ok" },
                  { name: "redis", type: "patch pinned", value: "redis:7.4.1-alpine ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Compose Config Valid (2 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "rollbacks",
        title: "Rollbacks & Recreate Safety",
        subtitle: "Ensure schema migrations stay backward-compatible so container rollbacks succeed cleanly.",
        quiz: {
          q: "What breaks container rollbacks most often in real deployments?",
          options: [
            "Destructive DB schema migrations (like dropping a column still read by v1.4.1) before draining old containers",
            "Using read_only root filesystems",
            "Pinning base digests"
          ],
          answer: 0,
          explain: "Always use expand-and-contract migrations so both old and new container versions work cleanly during rollouts and rollbacks."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Zero-downtime rolling updates require N-1 backward compatibility",
            body: "Keep new and previous image revisions compatible with shared databases and caches while rolling traffic.",
            file: "compose.yaml",
            code: `services:
  api:
    image: ghcr.io/acme/api:v1.4.2
    healthcheck:
      test: ["CMD", "/api", "--health"]
      interval: 5s
      retries: 3`,
            activeLines: [3, 4],
            runtimeTitle: "Safe Rollout",
            runtimeBadge: "N-1 compat",
            viz: [
              {
                type: "flow",
                title: "Expand & Contract",
                nodes: [
                  { label: "add column (v1 safe)", state: "done" },
                  { label: "rollout v2", state: "active" },
                  { label: "health OK → drain v1", state: "done" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
