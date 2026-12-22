export const chaptersProjects = [
  {
    n: "16",
    title: "5 Real-World Container Projects",
    lessons: [
      {
        id: "proj-go-scratch",
        title: "Project 1 (Go API): Multi-Stage scratch Image",
        subtitle: "Static CGO_ENABLED=0 binary + CA certificates + non-root user + .dockerignore.",
        quiz: {
          q: "Why copy /etc/ssl/certs/ca-certificates.crt into `FROM scratch` for Go APIs?",
          options: [
            "Without root CA certificates, outbound HTTPS calls fail TLS verification inside scratch",
            "Go binaries fail to start without OpenSSL",
            "scratch compresses certs automatically"
          ],
          answer: 0,
          explain: "scratch contains zero files; copying ca-certificates.crt from builder enables outbound HTTPS cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build a ~20 MB static Go container with .dockerignore and compose.yaml",
            body: "Click through <code>Dockerfile</code>, <code>.dockerignore</code>, <code>compose.yaml</code>, and <code>structure</code>, and press <b>▶ Build</b> on any tab!",
            runtimeTitle: "Go Multi-Stage",
            runtimeBadge: "scratch",
            viz: [
              {
                type: "flow",
                title: "Build Pipeline",
                nodes: [
                  { label: "golang:1.25-alpine builder", state: "done" },
                  { label: "CGO_ENABLED=0 -ldflags=-s -w", state: "active" },
                  { label: "scratch (~12 MB ✓)", state: "done" }
                ]
              }
            ],
            stdout: "=> exporting layers (final image ~24 MB est, non-root=true)\nLint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" },
            files: [
              {
                name: "Dockerfile",
                role: "multi-stage",
                desc: "Compiles static Go binary in Stage 1 and copies only CA certs + binary into scratch.",
                code: `FROM golang:1.25-alpine3.20 AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

FROM scratch
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
COPY --from=builder /out/api /api
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/api"]`
              },
              {
                name: ".dockerignore",
                role: "context",
                desc: "Excludes git history, env secrets, and local test artifacts.",
                code: `.git
.env
bin/
*.test`
              },
              {
                name: "compose.yaml",
                role: "runtime",
                desc: "Runs the API read-only with bounded logs and memory limits.",
                code: `services:
  api:
    build: .
    ports:
      - "127.0.0.1:8080:8080"
    read_only: true
    deploy:
      resources:
        limits:
          memory: 128M`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 1 layout.",
                code: `# Project 1 — Go API Static Container
go-api-container/
├── Dockerfile       # Multi-stage golang-alpine -> scratch
├── .dockerignore    # Keeps .git & local secrets out
└── compose.yaml     # Local run with read_only + 128M cap`
              }
            ]
          }
        ]
      },
      {
        id: "proj-py-slim",
        title: "Project 2 (Python Service): Slim Non-Root + Healthcheck",
        subtitle: "PYTHONUNBUFFERED=1, cached pip wheels, UID 10001 user, and readiness probe.",
        quiz: {
          q: "Why copy requirements.txt before `COPY . .` in the Python Dockerfile?",
          options: [
            "So Docker reuses the installed dependency layer whenever application .py files change",
            "Python refuses to import packages installed after COPY . .",
            "requirements.txt sets PYTHONUNBUFFERED automatically"
          ],
          answer: 0,
          explain: "Installing packages before copying app code keeps rebuilds fast during iteration."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Production Python slim container with unbuffered stdout & non-root UID",
            body: "Inspect <code>Dockerfile</code>, <code>.dockerignore</code>, and <code>compose.yaml</code>, then click <b>▶ Build</b>.",
            runtimeTitle: "Python Runtime",
            runtimeBadge: "slim-bookworm",
            viz: [
              {
                type: "mem",
                title: "Image Configuration",
                items: [
                  { name: "PYTHONUNBUFFERED", type: "env", value: "1 (immediate logs)", state: "ok" },
                  { name: "USER", type: "non-root", value: "10001:10001 ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Lint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" },
            files: [
              {
                name: "Dockerfile",
                role: "dockerfile",
                desc: "Installs requirements with --no-cache-dir before copying source, drops to UID 10001, and defines HEALTHCHECK.",
                code: `FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s CMD ["python3", "-c", "print('ok')"]
CMD ["python3", "-m", "app"]`
              },
              {
                name: ".dockerignore",
                role: "context",
                desc: "Prevents copying local .venv, __pycache__, and .env into image.",
                code: `.venv
__pycache__
*.pyc
.env
.git`
              },
              {
                name: "compose.yaml",
                role: "runtime",
                desc: "Runs service with tmpfs /tmp and read-only rootfs.",
                code: `services:
  service:
    build: .
    ports: ["127.0.0.1:8000:8000"]
    read_only: true
    tmpfs: ["/tmp"]`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 2 layout.",
                code: `# Project 2 — Python Slim Non-Root Service
python-service/
├── Dockerfile       # python:3.12-slim + UID 10001 + HEALTHCHECK
├── .dockerignore    # Excludes .venv & __pycache__
└── compose.yaml     # read_only + tmpfs /tmp`
              }
            ]
          }
        ]
      },
      {
        id: "proj-react-nginx",
        title: "Project 3 (React SPA): Node Builder → Unprivileged Nginx",
        subtitle: "Compile Vite/React static assets in Node and serve with non-root nginxinc/nginx-unprivileged.",
        quiz: {
          q: "Why serve built React assets with nginxinc/nginx-unprivileged instead of running `vite dev` or root `nginx` in prod?",
          options: [
            "Serves pre-compressed static files with minimal RAM as non-root UID 101 and strips Node.js completely from prod",
            "Nginx compiles JSX at request time",
            "vite dev uses less memory than Nginx"
          ],
          answer: 0,
          explain: "Multi-stage static builds ship zero Node runtime/devDependencies and run safely without root privileges."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Strip Node toolchain completely; serve SPA routes on port 8080 unprivileged",
            body: "Browse <code>Dockerfile</code>, <code>nginx.conf</code>, <code>.dockerignore</code>, and <code>structure</code>.",
            runtimeTitle: "SPA Build & Serve",
            runtimeBadge: "nginx:8080",
            viz: [
              {
                type: "flow",
                title: "Stage Hand-Off",
                nodes: [
                  { label: "node:22-alpine npm run build", state: "done" },
                  { label: "COPY --from=build /app/dist", state: "active" },
                  { label: "nginx-unprivileged (:8080 ✓)", state: "done" }
                ]
              }
            ],
            stdout: "=> exporting layers (non-root=true)\nLint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" },
            files: [
              {
                name: "Dockerfile",
                role: "multi-stage",
                desc: "Builds static dist bundle in Node 22 and serves it via unprivileged Nginx.",
                code: `FROM node:22-alpine3.20 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
USER 101:101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]`
              },
              {
                name: "nginx.conf",
                role: "config",
                desc: "SPA fallback routing (`try_files`) + asset caching headers.",
                code: `server {
  listen 8080;
  root /usr/share/nginx/html;
  location / {
    try_files $uri $uri/ /index.html;
  }
}`
              },
              {
                name: ".dockerignore",
                role: "context",
                desc: "Prevents local node_modules from overwriting Linux container deps.",
                code: `node_modules
dist
.git
.env`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 3 layout.",
                code: `# Project 3 — React SPA on Unprivileged Nginx
react-nginx/
├── Dockerfile       # Node builder -> nginx-unprivileged
├── nginx.conf       # Port 8080 SPA fallback routing
└── .dockerignore    # Ignores host node_modules & dist`
              }
            ]
          }
        ]
      },
      {
        id: "proj-rust-distroless",
        title: "Project 4 (Rust Service): Musl Static → Distroless",
        subtitle: "Strip Cargo release binary and run inside distroless static with zero glibc bloat.",
        quiz: {
          q: "Why copy Cargo.toml + Cargo.lock first and build dependencies before copying real src/ in Rust Dockerfiles?",
          options: [
            "Caches compiled crate dependencies so editing main.rs doesn't recompile 100 crates",
            "Rust refuses to compile if src/ is copied first",
            "Distroless runs cargo test automatically"
          ],
          answer: 0,
          explain: "Pre-building dependencies (or using cargo-chef + BuildKit cache mounts) cuts incremental Rust Docker builds from minutes to seconds."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Compile static x86_64-unknown-linux-musl release binary → distroless",
            body: "Click <b>▶ Build</b> to inspect the multi-stage Rust build plan and security checks.",
            runtimeTitle: "Rust Static Image",
            runtimeBadge: "musl → distroless",
            viz: [
              {
                type: "flow",
                title: "Build Pipeline",
                nodes: [
                  { label: "rust:1.83-alpine builder", state: "done" },
                  { label: "cargo build --release", state: "active" },
                  { label: "distroless static (~32 MB ✓)", state: "done" }
                ]
              }
            ],
            stdout: "=> exporting layers (final image ~32 MB est, non-root=true)\nLint: 0 errors, 0 warnings ✓\n",
            status: { text: "build ok", tone: "ok" },
            files: [
              {
                name: "Dockerfile",
                role: "multi-stage",
                desc: "Compiles release Rust binary with cache mount and runs in distroless static nonroot.",
                code: `FROM rust:1.83-alpine3.20 AS builder
WORKDIR /src
RUN apk add --no-cache musl-dev
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    cargo build --release --locked

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /src/target/release/svc /svc
USER 65532:65532
ENTRYPOINT ["/svc"]`
              },
              {
                name: ".dockerignore",
                role: "context",
                desc: "Excludes local macOS target/ directory to keep context tiny.",
                code: `target
.git
.env`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 4 layout.",
                code: `# Project 4 — Rust Static Service
rust-distroless/
├── Dockerfile       # rust-alpine builder -> distroless/static:nonroot
└── .dockerignore    # Excludes target/ and .git`
              }
            ]
          }
        ]
      },
      {
        id: "proj-fullstack-compose",
        title: "Project 5 (Full-Stack Stack): API + Postgres + Redis",
        subtitle: "Production Compose stack with healthchecks, startup waves, networks, named volumes, and memory limits.",
        quiz: {
          q: "In Project 5, what order do Compose startup waves boot?",
          options: [
            "Wave 1 starts postgres and redis concurrently; Wave 2 starts api once both pass healthchecks",
            "api starts before postgres",
            "All 3 start and api crashes if postgres isn't ready"
          ],
          answer: 0,
          explain: "Independent dependencies (postgres + redis) start in Wave 1 concurrently; api waits in Wave 2 via service_healthy."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Run ▶ Build on compose.yaml to see Wave 1 (db + redis) → Wave 2 (api) scheduling",
            body: "Try introducing an unknown service name in <code>depends_on</code> or removing a <code>healthcheck</code> and re-running Build!",
            runtimeTitle: "Multi-Service DAG",
            runtimeBadge: "3 services",
            viz: [
              {
                type: "lanes",
                title: "Compose Startup Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "postgres (pg_isready)", tone: "a" }, { label: "redis (redis-cli ping)", tone: "b" }] },
                  { name: "Wave 2", blocks: [{ label: "api (waits postgres+redis ✓)", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Compose Config Valid (3 service(s), 2 startup wave(s))\n",
            status: { text: "compose ok", tone: "ok" },
            files: [
              {
                name: "compose.yaml",
                role: "orchestration",
                desc: "3-service stack with healthchecks, service_healthy dependencies, isolated backend network, named volume, and limits.",
                code: `services:
  postgres:
    image: postgres:16.4-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app"]
      interval: 5s
      retries: 5
    networks: [backend]

  redis:
    image: redis:7.4.1-alpine
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 5
    networks: [backend]

  api:
    image: ghcr.io/acme/api:v1.4.2
    user: "10001:10001"
    read_only: true
    tmpfs: ["/tmp"]
    ports: ["127.0.0.1:8080:8080"]
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    deploy:
      resources:
        limits:
          memory: 512M
    networks: [backend]

volumes:
  pgdata: {}

networks:
  backend: {}`
              },
              {
                name: ".env.example",
                role: "config template",
                desc: "Safe non-secret env template checked into Git.",
                code: `APP_ENV=local
POSTGRES_USER=app
POSTGRES_DB=appdb`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 5 layout.",
                code: `# Project 5 — Full-Stack Compose Stack
fullstack-compose/
├── compose.yaml     # api + postgres + redis with healthchecks & limits
└── .env.example     # Non-secret environment template`
              }
            ]
          }
        ]
      }
    ]
  }
];
