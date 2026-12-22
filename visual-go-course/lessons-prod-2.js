export const chaptersProd2 = [
  {
    n: "09",
    title: "Project Layout & Architecture",
    lessons: [
      {
        id: "project-layout",
        title: "Module & Package Design",
        subtitle: "Use cmd/, internal/, and domain-focused packages instead of utils/ or helpers/ buckets.",
        keywords: ["layout", "go.mod", "go.sum", "cmd", "internal", "domain", "utils", "helpers", "package"],
        quiz: {
          q: "What special rule does the Go compiler enforce on packages inside `internal/`?",
          options: [
            "They cannot contain tests",
            "They can only be imported by code rooted in the parent directory of internal/",
            "They are excluded from go build",
            "They are automatically compiled to WebAssembly"
          ],
          answer: 1,
          explain: "The Go toolchain itself enforces internal/ privacy—external modules cannot import anything beneath your internal/ directory."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Small, boring, domain-driven layout",
            body: "Keep <code>go.mod</code>/<code>go.sum</code> clean, put executables under <code>cmd/&lt;service&gt;/main.go</code>, hide private code under <code>internal/</code>, and name packages after <strong>domains</strong> (<code>orders</code>, <code>billing</code>) instead of catch-all <code>utils/</code> or <code>helpers/</code>.",
            callout: { tone: "tip", title: "Keep main.go thin", text: "cmd/api/main.go should mostly read config, wire dependencies, start servers, and handle graceful shutdown—no business logic." },
            code: `// Recommended Go service layout:
//
// myapp/
// ├── go.mod            // pinned Go toolchain + deps
// ├── go.sum            // cryptographic checksums
// ├── cmd/
// │   └── api/
// │       └── main.go   // thin entrypoint: wire & run
// └── internal/
//     ├── config/       // typed env/flag parsing
//     ├── orders/       // domain logic, handler, repo
//     ├── billing/      // domain logic, client
//     └── platform/
//         └── postgres/ // shared infra pool setup`,
            activeLines: [6, 8, 9, 11, 12],
            runtimeBadge: "layout",
            viz: [
              {
                type: "flow",
                title: "Import boundary enforced by compiler",
                nodes: [
                  { label: "cmd/api/main.go", state: "active" },
                  { label: "internal/orders", state: "" },
                  { label: "internal/platform/postgres", state: "" }
                ]
              },
              {
                type: "mem",
                title: "Avoid vs Prefer",
                items: [
                  { name: "pkg/utils/", type: "anti-pattern", value: "becomes junk drawer", state: "err" },
                  { name: "internal/orders/", type: "cohesive", value: "clear ownership ✓", state: "new" }
                ]
              }
            ],
            status: { text: "architecture", tone: "ok" },
            card: { title: "Hygiene", text: "Run go mod tidy regularly and commit go.sum to version control so builds stay reproducible." }
          }
        ]
      },
      {
        id: "dependency-injection",
        title: "Explicit Dependency Injection",
        subtitle: "Wire config, pools, clients, and handlers plainly in main()—no magic DI frameworks needed.",
        keywords: ["dependency injection", "DI", "wiring", "main", "constructor", "testable", "fake"],
        quiz: {
          q: "Why do Go teams typically prefer explicit constructor wiring in `main()` over reflection-based DI containers?",
          options: [
            "Go forbids constructors",
            "Missing dependencies fail at compile time, and the full graph is easy to read and swap in tests",
            "It disables garbage collection",
            "It removes the need for interfaces"
          ],
          answer: 1,
          explain: "Explicit wiring keeps dependencies visible in one place with zero runtime reflection surprises—and swapping a real DB for a fake in tests is one line."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build your dependency graph top-down in main()",
            body: "No package-level global <code>var db *sql.DB</code>! Pass dependencies explicitly via constructors (<code>NewOrderService(repo, mailer)</code>) so tests can inject lightweight fakes cleanly.",
            callout: { tone: "tip", title: "Why explicit wiring wins", text: "A 40-line NewApp() function in main.go is faster to read, refactor, and type-check than reflection-based DI annotations." },
            card: { title: "Testing payoff", text: "Because OrderService accepts a small Repo interface, unit tests pass &MemRepo{} in 1 line with zero mocking libraries." },
            code: `package main

import "fmt"

type Repo interface{ Save(id string) error }

type MemRepo struct{ saved []string }
func (m *MemRepo) Save(id string) error {
    m.saved = append(m.saved, id)
    return nil
}

type OrderService struct{ repo Repo }
func NewOrderService(r Repo) *OrderService { return &OrderService{repo: r} }

func (s *OrderService) Place(id string) error { return s.repo.Save(id) }

func main() {
    // Explicit wiring in main:
    repo := &MemRepo{}
    svc := NewOrderService(repo)
    _ = svc.Place("ord-101")
    fmt.Println("saved:", repo.saved)
}`,
            activeLines: [14, 20, 21, 22],
            runtimeBadge: "constructor graph",
            viz: [
              {
                type: "flow",
                title: "Explicit graph in main()",
                nodes: [
                  { label: "Config", state: "" },
                  { label: "MemRepo", state: "active" },
                  { label: "OrderService", state: "active" },
                  { label: "HTTP Handler", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "saved: [ord-101]\n"
          }
        ]
      },
      {
        id: "config-management",
        title: "Typed Config & Fail-Fast Startup",
        subtitle: "Validate required env vars at boot time and keep secrets separate from static config.",
        keywords: ["config", "env", "flags", "fail fast", "secrets", "validation", "startup"],
        quiz: {
          q: "When should a Go service discover that `DATABASE_URL` is missing?",
          options: [
            "When the first user hits POST /orders",
            "Immediately during startup before opening the HTTP listener",
            "During midnight log rotation",
            "Never—default to localhost silently in production"
          ],
          answer: 1,
          explain: "Fail-fast validation during startup prevents deploying a broken pod that passes initial boot and crashes later under live traffic."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Parse once into a typed struct & validate immediately",
            body: "Read environment variables (or flags) into a single typed <code>Config</code> struct inside <code>main()</code>, validate every required field up front, and mark secrets clearly so loggers never print them.",
            callout: { tone: "warn", title: "Separate secrets from static config", text: "Load API keys, DB passwords, and signing secrets from a secret manager/env—never commit them to YAML files or dump the Config struct into startup logs." },
            card: { title: "Fail fast", text: "Validating all required fields with errors.Join reports every missing variable in one startup error instead of forcing 5 redeploy loops." },
            code: `package main

import (
    "errors"
    "fmt"
)

type Config struct {
    Addr   string
    DBURL  string // secret: load from secret manager, never log
}

func (c Config) Validate() error {
    var errs []error
    if c.Addr == "" {
        errs = append(errs, errors.New("ADDR is required"))
    }
    if c.DBURL == "" {
        errs = append(errs, errors.New("DATABASE_URL is required"))
    }
    return errors.Join(errs...)
}

func main() {
    cfg := Config{Addr: ":8080"} // missing DBURL
    if err := cfg.Validate(); err != nil {
        fmt.Println("startup aborted:", err)
        return
    }
    fmt.Println("ready on", cfg.Addr)
}`,
            activeLines: [13, 21, 26],
            runtimeBadge: "fail fast",
            viz: [
              {
                type: "mem",
                title: "Startup validation",
                tone: "err",
                items: [
                  { name: "Addr", type: "string", value: ":8080 ✓", state: "new" },
                  { name: "DBURL", type: "secret", value: "MISSING ✗", state: "err" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "startup aborted: DATABASE_URL is required\n"
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Network Services, APIs & Data",
    lessons: [
      {
        id: "hardened-http",
        title: "Hardened net/http & Middleware",
        subtitle: "Set all 4 server timeouts, cap request bodies, and layer clean middleware around ServeMux.",
        keywords: ["net/http", "ReadHeaderTimeout", "ReadTimeout", "WriteTimeout", "IdleTimeout", "MaxBytesReader", "middleware", "ServeMux"],
        quiz: {
          q: "Why is calling `http.ListenAndServe(\":8080\", mux)` unsafe on the public internet?",
          options: [
            "It only supports HTTP/0.9",
            "It uses zero timeouts by default, leaving you vulnerable to slowloris/hung connections",
            "It disables JSON encoding",
            "It forbids POST routes"
          ],
          answer: 1,
          explain: "The default http.Server has NO read/write/idle timeouts. Always construct &http.Server{...} with explicit timeouts and cap bodies with http.MaxBytesReader."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Explicit timeouts + MaxBytesReader + method/path routing",
            body: "Configure <code>ReadHeaderTimeout</code>, <code>ReadTimeout</code>, <code>WriteTimeout</code>, and <code>IdleTimeout</code> on <code>&amp;http.Server{}</code>, use Go 1.22+ <code>ServeMux</code> patterns (<code>POST /v1/orders/{id}</code>), and wrap bodies with <code>http.MaxBytesReader</code>.",
            callout: { tone: "warn", title: "Why all 4 timeouts matter", text: "ReadHeaderTimeout stops slowloris attacks. ReadTimeout caps full request reading. WriteTimeout caps response writing. IdleTimeout closes stale keep-alive sockets." },
            code: `package main

import (
    "net/http"
    "time"
)

func newServer(handler http.Handler) *http.Server {
    return &http.Server{
        Addr:              ":8080",
        Handler:           handler,
        ReadHeaderTimeout: 5 * time.Second,
        ReadTimeout:       10 * time.Second,
        WriteTimeout:      15 * time.Second,
        IdleTimeout:       60 * time.Second,
    }
}

func routes() http.Handler {
    mux := http.NewServeMux()
    mux.HandleFunc("POST /v1/orders", func(w http.ResponseWriter, r *http.Request) {
        r.Body = http.MaxBytesReader(w, r.Body, 1<<20) // 1 MiB cap
        w.WriteHeader(http.StatusCreated)
    })
    return mux
}`,
            activeLines: [12, 13, 14, 15, 21, 22],
            runtimeBadge: "hardened server",
            viz: [
              {
                type: "flow",
                title: "Middleware onion layers",
                nodes: [
                  { label: "RequestID", state: "" },
                  { label: "Recovery", state: "" },
                  { label: "Logging", state: "" },
                  { label: "Auth/RateLimit", state: "" },
                  { label: "Handler", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" },
            card: { title: "Why MaxBytesReader?", text: "Prevents a malicious client from sending a multi-GB JSON payload and OOM-killing your service." }
          }
        ]
      },
      {
        id: "outbound-clients",
        title: "Outbound HTTP, gRPC & Protobuf",
        subtitle: "Never use http.DefaultClient without timeouts; drain response bodies to reuse TCP connections.",
        keywords: ["http.Client", "keep-alive", "drain body", "DefaultClient", "grpc", "protobuf", "buf", "interceptor"],
        quiz: {
          q: "Why should you drain `resp.Body` before closing it on keep-alive HTTP requests?",
          options: [
            "Otherwise Go leaks the JSON struct type",
            "Go's Transport can only return the TCP/TLS connection to the pool for reuse after reading the body to EOF",
            "It increases DNS TTL",
            "It encrypts the response header"
          ],
          answer: 1,
          explain: "If you call resp.Body.Close() without draining unread bytes, Go discards the TCP socket instead of reusing it in the connection pool."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Reuse a configured http.Client & drain resp.Body",
            body: "<code>http.DefaultClient</code> has <strong>no timeout</strong>! Create one shared <code>*http.Client</code> with explicit timeouts and transport pool limits, and drain+close <code>resp.Body</code> so keep-alive connections recycle.",
            callout: { tone: "warn", title: "Check errors from Close & cap drain", text: "Always defer resp.Body.Close() AFTER checking `if err != nil` from client.Do(req). Use io.LimitReader when draining untrusted responses." },
            card: { title: "gRPC essentials", text: "Define Protobuf schemas with `buf` (lint + breaking-change checks), propagate deadlines on every RPC, map domain errors to proper gRPC status codes, and layer auth/logging/OTel via interceptors." },
            code: `package main

import (
    "context"
    "io"
    "net/http"
    "time"
)

var client = &http.Client{
    Timeout: 10 * time.Second,
    Transport: &http.Transport{
        MaxIdleConns:        100,
        MaxIdleConnsPerHost: 20,
        IdleConnTimeout:     90 * time.Second,
    },
}

func fetch(ctx context.Context, url string) error {
    req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
    if err != nil {
        return err
    }
    resp, err := client.Do(req)
    if err != nil {
        return err
    }
    defer func() {
        _, _ = io.Copy(io.Discard, resp.Body) // recycle TCP conn
        _ = resp.Body.Close()
    }()
    return nil
}`,
            activeLines: [11, 20, 29, 30],
            runtimeBadge: "keep-alive pool",
            viz: [
              {
                type: "flow",
                title: "Outbound call best practices",
                nodes: [
                  { label: "NewRequestWithContext", state: "" },
                  { label: "shared http.Client", state: "active" },
                  { label: "io.Copy(Discard)", state: "active" },
                  { label: "conn reused ✓", state: "active" }
                ]
              },
              {
                type: "mem",
                title: "gRPC & Protobuf checklist",
                items: [
                  { name: "buf", type: "contracts", value: "lint & breaking checks" },
                  { name: "deadlines", type: "context", value: "always set per RPC", state: "new" },
                  { name: "interceptors", type: "middleware", value: "auth, tracing, status codes" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "resilience-patterns",
        title: "Retries, Circuit Breakers & Idempotency",
        subtitle: "Retry only idempotent ops with bounded backoff+jitter, shed overload, and protect mutations with keys.",
        keywords: ["retry", "backoff", "jitter", "circuit breaker", "load shedding", "idempotency key", "resilience"],
        quiz: {
          q: "Which operation is unsafe to retry automatically without an idempotency key?",
          options: [
            "GET /v1/users/42",
            "POST /v1/charges (create a payment)",
            "PUT /v1/profile (replace full profile)",
            "DELETE /v1/sessions/abc"
          ],
          answer: 1,
          explain: "POST requests that mutate state (like charging a card) can double-charge on a network timeout unless guarded by an idempotency key."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Exponential backoff + jitter (bounded & ctx-aware)",
            body: "Without jitter, thousands of clients retry simultaneously (thundering herd). Always cap retries, respect <code>ctx.Done()</code>, and retry <strong>only</strong> idempotent operations or requests carrying an <code>Idempotency-Key</code>.",
            callout: { tone: "warn", title: "Idempotency & load shedding", text: "For non-idempotent POST writes (payments, orders), require an Idempotency-Key header stored transactionally. Under overload, reject excess requests fast (429/503) rather than queuing until OOM." },
            card: { title: "Retry budget", text: "Cap retries (e.g., max 3 attempts) and never retry 4xx client errors like 400 or 404—retry only transient 429/502/503/504 or network errors." },
            code: `package main

import (
    "fmt"
    "math/rand/v2"
    "time"
)

func backoff(attempt int, base time.Duration) time.Duration {
    delay := base << attempt // exponential: 1x, 2x, 4x…
    jitter := time.Duration(rand.Int64N(int64(delay / 2)))
    return delay + jitter
}

func main() {
    for a := 0; a < 4; a++ {
        fmt.Printf("attempt %d wait: %v\\n", a+1, backoff(a, 50*time.Millisecond).Round(time.Millisecond))
    }
}`,
            activeLines: [9, 10, 11],
            runtimeBadge: "backoff + jitter",
            viz: [
              {
                type: "flow",
                title: "Circuit breaker states",
                nodes: [
                  { label: "CLOSED (normal)", state: "active" },
                  { label: "OPEN (fail fast)", state: "err" },
                  { label: "HALF-OPEN (probe)", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "attempt 1 wait: ~60ms\nattempt 2 wait: ~125ms\nattempt 3 wait: ~240ms\nattempt 4 wait: ~490ms\n"
          }
        ]
      },
      {
        id: "sql-storage",
        title: "SQL Pools, Transactions & sqlc",
        subtitle: "Tune pool limits, parameterize queries, rollback on error, and version schema migrations.",
        keywords: ["sql", "postgres", "SetMaxOpenConns", "SetConnMaxLifetime", "transaction", "rollback", "sqlc", "pgx", "migrations"],
        quiz: {
          q: "What happens if you pass `fmt.Sprintf(\"SELECT * FROM users WHERE email = '%s'\", email)` to `db.Query`?",
          options: [
            "Postgres caches it faster",
            "SQL injection vulnerability",
            "Go automatically escapes it",
            "Compile error"
          ],
          answer: 1,
          explain: "Never interpolate user input into SQL strings. Always use parameterized queries ($1, $2) or type-safe generated code (sqlc + pgx)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Tune connection pools & wrap writes in explicit transactions",
            body: "Configure all four pool knobs on <code>*sql.DB</code> (or <code>pgxpool</code>), always use parameterized queries (<code>$1</code>), defer <code>tx.Rollback()</code> (safe no-op after <code>Commit()</code>), generate type-safe queries with <code>sqlc</code>, and ship versioned SQL migrations.",
            callout: { tone: "warn", title: "Watch pool exhaustion", text: "Leaving MaxOpenConns unlimited lets a slow query saturate Postgres with hundreds of connections. Keep pool size aligned with DB CPU/connection limits." },
            card: { title: "sqlc + migrations", text: "Generate type-safe Go code from plain SQL using sqlc + pgx, and manage schema changes with versioned migration tools (e.g., goose or golang-migrate) running forward-only safely." },
            code: `package main

import (
    "context"
    "database/sql"
    "time"
)

func tunePool(db *sql.DB) {
    db.SetMaxOpenConns(25)
    db.SetMaxIdleConns(10)
    db.SetConnMaxLifetime(30 * time.Minute)
    db.SetConnMaxIdleTime(5 * time.Minute)
}

func transfer(ctx context.Context, db *sql.DB, from, to int64, amt int64) error {
    tx, err := db.BeginTx(ctx, nil)
    if err != nil { return err }
    defer tx.Rollback() // safe no-op once committed

    if _, err := tx.ExecContext(ctx, "UPDATE accounts SET bal = bal - $1 WHERE id = $2", amt, from); err != nil {
        return err
    }
    if _, err := tx.ExecContext(ctx, "UPDATE accounts SET bal = bal + $1 WHERE id = $2", amt, to); err != nil {
        return err
    }
    return tx.Commit()
}`,
            activeLines: [10, 11, 12, 13, 19, 27],
            runtimeBadge: "pool + tx",
            viz: [
              {
                type: "mem",
                title: "Pool knobs",
                items: [
                  { name: "MaxOpenConns", type: "cap", value: "25", state: "new" },
                  { name: "MaxIdleConns", type: "warm", value: "10" },
                  { name: "ConnMaxLifetime", type: "rotate", value: "30m" },
                  { name: "ConnMaxIdleTime", type: "reclaim", value: "5m" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "graceful-shutdown",
        title: "Graceful Shutdown",
        subtitle: "Catch SIGINT/SIGTERM, stop new traffic, drain in-flight requests, and flush pools cleanly.",
        keywords: ["graceful shutdown", "SIGTERM", "SIGINT", "signal.NotifyContext", "drain", "Shutdown", "kubernetes"],
        quiz: {
          q: "In what order should graceful shutdown happen when SIGTERM arrives?",
          options: [
            "Close the DB pool first, then stop HTTP",
            "Stop accepting new requests → drain in-flight requests & workers within a deadline → flush telemetry & close DB pools",
            "os.Exit(0) immediately",
            "Restart all goroutines"
          ],
          answer: 1,
          explain: "Closing the DB before HTTP requests finish causes 500 errors during deploys. Drain HTTP/workers first, then close downstream resources."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "signal.NotifyContext + deadline drain",
            body: "<code>signal.NotifyContext</code> turns OS shutdown signals into normal Go context cancellation so your server drains cleanly during rolling deploys without dropping requests.",
            callout: { tone: "tip", title: "Drain within your orchestrator window", text: "Keep your shutdown timeout shorter than Kubernetes terminationGracePeriodSeconds (e.g., 10s–20s inside a 30s grace period) so pools & telemetry flush before SIGKILL." },
            card: { title: "Full drain checklist", text: "1) Mark /readyz unhealthy. 2) Stop accepting new HTTP/gRPC traffic. 3) Drain in-flight requests & background workers. 4) Flush OTel spans/metrics. 5) Close DB pools." },
            code: `package main

import (
    "context"
    "net/http"
    "os"
    "os/signal"
    "syscall"
    "time"
)

func serve(srv *http.Server) error {
    ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
    defer stop()

    go func() { _ = srv.ListenAndServe() }()
    <-ctx.Done() // wait for SIGINT/SIGTERM

    shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
    defer cancel()
    return srv.Shutdown(shutdownCtx) // drain in-flight requests
}`,
            activeLines: [13, 17, 19, 21],
            runtimeBadge: "drain 10s",
            viz: [
              {
                type: "flow",
                title: "Shutdown sequence",
                nodes: [
                  { label: "SIGTERM", state: "err" },
                  { label: "stop new traffic", state: "" },
                  { label: "srv.Shutdown(10s)", state: "active" },
                  { label: "close DB/OTel", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      }
    ]
  }
];
