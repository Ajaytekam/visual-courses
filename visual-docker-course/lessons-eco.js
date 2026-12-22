export const chaptersEco = [
  {
    n: "14",
    title: "OCI Standards & Rootless Runtimes",
    lessons: [
      {
        id: "oci-rootless",
        title: "OCI Spec, containerd & Podman Compatibility",
        subtitle: "Images built from standard Dockerfiles run identically on Docker, containerd, and rootless Podman.",
        quiz: {
          q: "Why do containers built with standard Dockerfiles work across Docker, Kubernetes (containerd/CRI-O), and Podman?",
          options: [
            "All conform to the Open Container Initiative (OCI) image and runtime specifications",
            "Podman translates Dockerfiles into virtual machine ISOs",
            "containerd requires Docker Desktop"
          ],
          answer: 0,
          explain: "OCI standards decouple image format and runtime execution, ensuring vendor-neutral portability."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Standard OCI images need zero proprietary runtime lock-in",
            body: "Clean <code>Dockerfile</code> + <code>USER</code> + <code>ENTRYPOINT</code> conventions run identically in Docker, rootless Podman, Cloud Run, ECS, and Kubernetes.",
            file: "Dockerfile",
            code: `FROM alpine:3.20
LABEL org.opencontainers.image.title="portable-worker"
RUN adduser -D -u 10001 worker
USER 10001:10001
ENTRYPOINT ["sh", "-c", "echo running portable OCI container"]`,
            activeLines: [2, 4, 5],
            runtimeTitle: "OCI Compliance",
            runtimeBadge: "OCI 1.1",
            viz: [
              {
                type: "mem",
                title: "Compatible Runtimes",
                items: [
                  { name: "Docker / containerd", type: "OCI image", value: "runs natively ✓", state: "ok" },
                  { name: "Rootless Podman", type: "daemonless", value: "UID 10001 mapped ✓", state: "new" }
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
    n: "15",
    title: "In-Browser BuildKit & Compose WASM",
    lessons: [
      {
        id: "docker-wasm",
        title: "How This Browser Dockerfile + Compose WASM Works",
        subtitle: "Official moby/buildkit/frontend/dockerfile/parser + yaml.v3 compiled to Go WASM (~2 MB gz).",
        quiz: {
          q: "Which real parser validates your Dockerfile edits inside this course?",
          options: [
            "Docker's official moby/buildkit Dockerfile AST parser compiled to Go WebAssembly",
            "A naive string.split() regex in JavaScript",
            "A remote Docker daemon API"
          ],
          answer: 0,
          explain: "docker.wasm compiles BuildKit's official Go parser + gopkg.in/yaml.v3 so AST syntax checks and lint rules run offline in browser memory."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Edit any Dockerfile or compose.yaml and validate AST + cache + security rules live",
            body: "Click <b>▶ Build</b> to see BuildKit AST stages, non-root checks, cache ordering checks, and image size estimates computed right in your browser.",
            file: "Dockerfile",
            code: `FROM rust:1.83-alpine3.20 AS builder
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release

FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=builder /src/target/release/app /app
USER 65532:65532
ENTRYPOINT ["/app"]`,
            activeLines: [1, 7, 8, 9],
            runtimeTitle: "WASM Pipeline",
            runtimeBadge: "buildkit AST",
            viz: [
              {
                type: "flow",
                title: "In-Browser Validation",
                nodes: [
                  { label: "buildkit/parser", state: "done" },
                  { label: "cache & USER lint", state: "active" },
                  { label: "layer & size report", state: "done" }
                ]
              }
            ],
            stdout: "=> exporting layers (final image ~32 MB est, non-root=true)\nLint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
