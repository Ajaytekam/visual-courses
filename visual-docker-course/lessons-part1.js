export const chaptersPart1 = [
  {
    n: "01",
    title: "Images, Containers & Lifecycle",
    lessons: [
      {
        id: "hello",
        title: "First Dockerfile & Container Anatomy",
        subtitle: "How FROM, WORKDIR, COPY, and CMD assemble a reproducible OCI image from read-only layers.",
        quiz: {
          q: "Why should a Dockerfile set WORKDIR /app instead of running `RUN cd /app`?",
          options: [
            "Each RUN runs in a subshell whose cd resets; WORKDIR sets the persistent directory for subsequent instructions and container startup",
            "cd is unavailable in Linux containers",
            "WORKDIR compresses COPY layers automatically"
          ],
          answer: 0,
          explain: "Every Dockerfile instruction commits a new layer cleanly; WORKDIR updates image metadata persistently across layers."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Build an image layer by layer from a pinned base image",
            body: "Each instruction adds an immutable filesystem or metadata layer. Press <b>▶ Build</b> to parse the <code>Dockerfile</code> AST with BuildKit in browser WASM.",
            file: "Dockerfile",
            code: `FROM node:22-alpine3.20

WORKDIR /app
COPY package.json ./
COPY server.js ./
USER node
EXPOSE 8080
CMD ["node", "server.js"]`,
            activeLines: [1, 3, 6, 8],
            runtimeTitle: "Image Layers",
            runtimeBadge: "overlay2",
            viz: [
              {
                type: "stack",
                title: "Read-Only Layers → Container",
                items: [
                  { label: "Container R/W upperdir", meta: "ephemeral runtime writes", state: "new" },
                  { label: "CMD [\"node\", \"server.js\"]", meta: "metadata + USER node", state: "ok" },
                  { label: "COPY server.js ./", meta: "app layer", state: "ok" },
                  { label: "FROM node:22-alpine3.20", meta: "base OS + Node 22", state: "ok" }
                ]
              }
            ],
            stdout: "=> exporting layers (non-root=true)\nLint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "overlay2",
        title: "Images vs Containers & overlay2 Copy-on-Write",
        subtitle: "Why 10 containers from the same 100 MB image consume almost zero extra disk.",
        quiz: {
          q: "What happens when a running container modifies a file baked into its read-only image layer?",
          options: [
            "overlay2 copies the file up into that container's writable upperdir (leaving the shared image untouched)",
            "The base image layer changes for all containers",
            "Containers refuse all writes outside volumes"
          ],
          answer: 0,
          explain: "UnionFS copy-on-write isolates per-container changes in an ephemeral upperdir that vanishes when the container is removed."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Shared read-only lowerdir layers + per-container writable upperdir",
            body: "All containers share the immutable <code>lowerdir</code> layers in memory/disk; only newly written or modified files consume space in each container's <code>upperdir</code>.",
            file: "Dockerfile",
            code: `FROM debian:bookworm-slim
WORKDIR /srv
COPY defaults.conf /etc/app/defaults.conf
USER 10001:10001
CMD ["./app"]`,
            activeLines: [1, 3],
            runtimeTitle: "UnionFS Mount",
            runtimeBadge: "CoW",
            viz: [
              {
                type: "lanes",
                title: "Two Containers Sharing 1 Image",
                lanes: [
                  { name: "shared lowerdir", blocks: [{ label: "debian:bookworm-slim + app", tone: "b" }] },
                  { name: "container A", blocks: [{ label: "upperdir: tmp/a.log", tone: "a" }] },
                  { name: "container B", blocks: [{ label: "upperdir: tmp/b.log", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "entrypoint-cmd",
        title: "ENTRYPOINT vs CMD (Exec vs Shell Form)",
        subtitle: "Use JSON exec form [\"./app\"] so your binary runs as PID 1 instead of /bin/sh -c.",
        lab: { kind: "pid1" },
        quiz: {
          q: "What happens if you write `CMD ./server` (shell form) instead of `CMD [\"./server\"]` (exec form)?",
          options: [
            "Docker wraps it in `/bin/sh -c './server'`, so sh becomes PID 1 and often swallows SIGTERM during container stop",
            "Shell form fails to start",
            "Exec form prevents environment variable lookup inside the app"
          ],
          answer: 0,
          explain: "Always use JSON array exec form for CMD and ENTRYPOINT so SIGTERM reaches your application directly."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Prefer JSON array exec form [\"./app\"] for graceful shutdown",
            body: "Click the Live Lab toggle below to compare PID 1 signal delivery in <b>Exec Form</b> vs <b>Shell Form</b>!",
            callout: {
              tone: "warn",
              title: "10-second docker stop hang",
              text: "When sh is PID 1, `docker stop` waits 10s before sending uncatchable SIGKILL because sh ignores SIGTERM for child processes."
            },
            file: "Dockerfile",
            code: `FROM alpine:3.20
WORKDIR /app
COPY --chmod=755 server /app/server
USER 10001:10001
ENTRYPOINT ["/app/server"]
CMD ["--port=8080"]`,
            activeLines: [5, 6],
            okLines: [5, 6],
            runtimeTitle: "PID 1 Process Tree",
            runtimeBadge: "exec form",
            viz: [
              {
                type: "ptr",
                title: "Exec Form Signal Routing",
                from: { name: "docker stop", type: "SIGTERM (15)", value: "PID 1" },
                to: { name: "/app/server", type: "graceful drain", value: "SIGTERM delivered ✓", changed: true }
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
    n: "02",
    title: "Layer Caching & Build Context",
    lessons: [
      {
        id: "layer-cache",
        title: "Layer Ordering & Cache Invalidation",
        subtitle: "Copy dependency manifests before source code so editing one .go or .py file doesn't re-download packages.",
        lab: { kind: "layerCache" },
        quiz: {
          q: "When one Dockerfile layer misses cache (e.g. a copied file changed), what happens to all layers AFTER it?",
          options: [
            "Every subsequent layer is invalidated and must rebuild cleanly",
            "Only that single line rebuilds while later layers stay cached",
            "Docker deletes the base image"
          ],
          answer: 0,
          explain: "Docker layer caching is sequential: changing a layer invalidates the cache key for every instruction below it."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Order instructions from least-frequently changed to most-frequently changed",
            body: "Copy <code>go.mod</code> / <code>go.sum</code> (or <code>package-lock.json</code>) and install dependencies <b>before</b> <code>COPY . .</code>. Try moving <code>COPY . .</code> above <code>RUN go mod download</code> and notice our WASM linter catches it!",
            file: "Dockerfile",
            code: `FROM golang:1.25-alpine3.20 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/api ./cmd/api
USER 65532:65532
CMD ["/out/api"]`,
            activeLines: [3, 4, 5],
            okLines: [3, 4],
            runtimeTitle: "Layer Cache Graph",
            runtimeBadge: "cache hit ✓",
            viz: [
              {
                type: "slice",
                title: "BuildKit Cache Sequence",
                headers: [{ name: "builder", kind: "layer order", ptr: "top→down", len: "4 steps", cap: "HIT ✓", tone: "ok" }],
                arrayLabel: "cached on source edits",
                cells: [
                  { idx: 1, val: "FROM (HIT)", state: "ok" },
                  { idx: 2, val: "go.mod (HIT)", state: "ok" },
                  { idx: 3, val: "mod download (HIT)", state: "ok" },
                  { idx: 4, val: "COPY . (MISS)", state: "changed" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "dockerignore",
        title: ".dockerignore Context Hygiene",
        subtitle: "Exclude .git, node_modules, .env secrets, and logs from the Docker build context.",
        quiz: {
          q: "What two bugs does a clean .dockerignore prevent?",
          options: [
            "Sending gigabytes of .git/node_modules over IPC and leaking .env secrets via COPY . .",
            "Skipping FROM image verification",
            "Slowing down container DNS lookups"
          ],
          answer: 0,
          explain: "Docker sends the entire build context before running step 1, and COPY . . pulls in anything not excluded by .dockerignore."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use a whitelist or explicit ignore list in .dockerignore",
            body: "Inspect both <code>Dockerfile</code> and <code>.dockerignore</code> tabs—our WASM validator confirms <code>.dockerignore</code> is present!",
            file: ".dockerignore",
            runtimeTitle: "Context Filter",
            runtimeBadge: ".dockerignore",
            viz: [
              {
                type: "mem",
                title: "Build Context Transfer",
                items: [
                  { name: "Without .dockerignore", type: "850 MB", value: "includes .git + node_modules + .env", state: "err" },
                  { name: "With .dockerignore", type: "1.4 MB", value: "source files only ✓", state: "ok" }
                ]
              }
            ],
            stdout: "=> context trimmed via .dockerignore ✓\n",
            status: { text: "build ok", tone: "ok" },
            files: [
              {
                name: "Dockerfile",
                role: "build",
                desc: "Uses COPY . . safely because .dockerignore trims context first.",
                code: `FROM node:22-alpine3.20
WORKDIR /app
COPY package.json ./
RUN npm ci --omit=dev
COPY . .
USER node
CMD ["node", "index.js"]`
              },
              {
                name: ".dockerignore",
                role: "context filter",
                desc: "Keeps local secrets, git history, and host dependencies out of the image.",
                code: `.git
.env
.env.*
node_modules
dist
*.log`
              }
            ]
          }
        ]
      },
      {
        id: "run-cache-mounts",
        title: "RUN Consolidation & BuildKit Cache Mounts",
        subtitle: "Clean apt lists in the same RUN layer and speed up compiles with --mount=type=cache.",
        quiz: {
          q: "If you run `RUN apt-get update && apt-get install -y curl` and then `RUN rm -rf /var/lib/apt/lists/*` in a SEPARATE instruction, why stays the image bloated?",
          options: [
            "Deleting files in a later layer only writes a whiteout mask—the previous layer still contains all those megabytes!",
            "rm -rf skips /var/lib/apt/lists",
            "apt-get compresses lists automatically"
          ],
          answer: 0,
          explain: "Image layers are append-only snapshots; temporary caches must be removed in the exact same RUN layer (or mounted via --mount=type=cache)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use --mount=type=cache or clean caches in the exact same RUN layer",
            body: "BuildKit cache mounts persist package caches across rebuilds on the host without ever committing cache files into the final image layer!",
            file: "Dockerfile",
            code: `# syntax=docker/dockerfile:1
FROM golang:1.25-bookworm
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod \
    go mod download
COPY . .
USER 65532:65532
CMD ["go", "version"]`,
            activeLines: [5, 6],
            okLines: [5],
            runtimeTitle: "BuildKit Cache Mount",
            runtimeBadge: "--mount=cache",
            viz: [
              {
                type: "mem",
                title: "Layer Footprint",
                items: [
                  { name: "--mount=type=cache", type: "host only", value: "0 bytes added to image ✓", state: "ok" },
                  { name: "apt-get clean in same RUN", type: "single layer", value: "no orphan files", state: "new" }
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
    n: "03",
    title: "Multi-Stage Builds & Minimal Images",
    lessons: [
      {
        id: "multistage",
        title: "Multi-Stage Builds (Builder → Runtime)",
        subtitle: "Compile inside a heavy SDK stage, copy only the artifact into a tiny runtime stage.",
        quiz: {
          q: "In a multi-stage Dockerfile, what ends up inside the final pushed image?",
          options: [
            "Only the final FROM stage (plus whatever artifacts you explicitly COPY --from=... into it)",
            "All stages concatenated together",
            "Only the first AS builder stage"
          ],
          answer: 0,
          explain: "Earlier stages stay behind in build cache, leaving compilers, SDK headers, and source code completely out of production images."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Drop 750+ MB of build toolchains with AS builder → COPY --from=builder",
            body: "Click <b>▶ Build</b> to watch our WASM analyzer trace Stage 1 (`golang:1.25-alpine`) shrinking down to Stage 2 (`distroless`, ~32 MB est).",
            file: "Dockerfile",
            code: `FROM golang:1.25-alpine3.20 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/server .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /out/server /server
USER 65532:65532
ENTRYPOINT ["/server"]`,
            activeLines: [1, 8, 9],
            okLines: [8, 9],
            runtimeTitle: "Multi-Stage Slimming",
            runtimeBadge: "780 MB → 32 MB",
            viz: [
              {
                type: "flow",
                title: "Artifact Hand-Off",
                nodes: [
                  { label: "Stage 1: builder (~800 MB)", state: "done" },
                  { label: "COPY --from=builder /out/server", state: "active" },
                  { label: "Stage 2: distroless (~32 MB ✓)", state: "done" }
                ]
              }
            ],
            stdout: "=> exporting layers (final image ~32 MB est, non-root=true)\nLint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "base-images",
        title: "Slim vs Alpine vs Distroless vs scratch",
        subtitle: "Pick the smallest safe base matching your language runtime (glibc vs musl vs static binary).",
        quiz: {
          q: "When copying a static Go/Rust binary into `FROM scratch` that calls HTTPS APIs, what two files often go missing unless copied?",
          options: [
            "CA TLS certificates (/etc/ssl/certs/ca-certificates.crt) and timezone data (tzdata)",
            "bash and curl",
            "apt-get and sudo"
          ],
          answer: 0,
          explain: "scratch is literally 0 bytes empty! Without CA roots, TLS verification fails against HTTPS endpoints."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Distroless omits shells & package managers—dramatically reducing CVEs",
            body: "No `/bin/sh`, no `curl`, no `apt` means attackers gaining RCE cannot even spawn an interactive shell.",
            file: "Dockerfile",
            code: `FROM scratch
COPY --from=gcr.io/distroless/static-debian12:nonroot /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY server /server
USER 65532:65532
ENTRYPOINT ["/server"]`,
            activeLines: [1, 2],
            runtimeTitle: "Base Image Trade-Offs",
            runtimeBadge: "scratch",
            viz: [
              {
                type: "map",
                title: "Base Image Matrix",
                entries: [
                  { k: "scratch", v: "0 MB base (static binaries only)", state: "ok" },
                  { k: "distroless", v: "~20 MB (CA certs, no shell ✓)", state: "ok" },
                  { k: "alpine (musl)", v: "~8 MB (tiny shell + apk)", state: "new" },
                  { k: "debian-slim", v: "~75 MB (glibc for Python/Node)", state: "changed" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      },
      {
        id: "pinning-digests",
        title: "Digest Pinning (@sha256) & ARG vs ENV",
        subtitle: "Understand build-time ARG scope vs runtime ENV persistence, and immutable @sha256 base images.",
        quiz: {
          q: "What is the key scope difference between ARG and ENV in a Dockerfile?",
          options: [
            "ARG exists only during `docker build` (and resets after each FROM unless redeclared); ENV persists into the running container",
            "ARG is encrypted while ENV is plaintext",
            "ENV resets on every RUN instruction"
          ],
          answer: 0,
          explain: "Use ARG for build-time knobs like VERSION, and ENV for runtime defaults needed when containers boot."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pin base tags + @sha256 digests for supply-chain reproducibility",
            body: "Even minor tags like <code>python:3.12-slim</code> mutate over time as OS packages patch. Pinning <code>@sha256:...</code> guarantees bit-identical bases.",
            file: "Dockerfile",
            code: `ARG PY_VERSION=3.12-slim
FROM python:\${PY_VERSION}
ENV PYTHONUNBUFFERED=1
WORKDIR /app
COPY main.py ./
USER 10001:10001
CMD ["python3", "main.py"]`,
            activeLines: [1, 2, 3],
            runtimeTitle: "ARG vs ENV Lifetime",
            runtimeBadge: "reproducible",
            viz: [
              {
                type: "mem",
                title: "Variable Scopes",
                items: [
                  { name: "ARG PY_VERSION", type: "build-time", value: "consumed at FROM", state: "new" },
                  { name: "ENV PYTHONUNBUFFERED", type: "image metadata", value: "available at runtime ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
