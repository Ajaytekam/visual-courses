export const chaptersProd = [
  {
    n: "09",
    title: "Project Layout & Architecture",
    lessons: [
      {
        id: "module-layout",
        title: "Module System & Crate Layout",
        subtitle: "Split thin src/main.rs binaries from testable src/lib.rs domain modules with pub(crate) visibility.",
        keywords: ["mod", "pub", "pub(crate)", "lib.rs", "main.rs", "bin", "layout"],
        quiz: {
          q: "Why do Rust services typically put core logic in `src/lib.rs` and keep `src/main.rs` thin?",
          options: [
            "main.rs cannot import crates",
            "Integration tests under tests/ can only import your crate’s public library target (lib.rs)",
            "lib.rs skips the borrow checker",
            "cargo build requires lib.rs"
          ],
          answer: 1,
          explain: "Putting domain logic in lib.rs lets both src/main.rs and tests/*.rs share and test your API cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Domain-grouped modules & pub(crate)",
            body: "Keep items private by default, expose internal helpers with <code>pub(crate)</code>, and group modules by domain (<code>orders</code>, <code>billing</code>) instead of generic <code>utils/</code> buckets.",
            callout: { tone: "tip", title: "Thin main.rs", text: "main.rs should load config, wire dependencies, bind sockets, and handle graceful shutdown—no business logic." },
            code: `// Recommended Rust service layout:
// myapp/
// ├── Cargo.toml
// ├── Cargo.lock          // commit for binaries!
// ├── src/
// │   ├── main.rs         // thin entrypoint: wire & run
// │   ├── lib.rs          // exports modules for tests/
// │   ├── config.rs       // typed env parsing + validation
// │   ├── orders/         // domain: handler, repo, model
// │   └── platform/db.rs  // shared pool setup
// └── tests/              // integration tests against lib.rs`,
            activeLines: [6, 7, 9, 11],
            runtimeBadge: "layout",
            viz: [
              {
                type: "flow",
                title: "Crate boundary",
                nodes: [
                  { label: "src/main.rs", state: "active" },
                  { label: "src/lib.rs", state: "active" },
                  { label: "tests/*.rs", state: "" }
                ]
              }
            ],
            status: { text: "architecture", tone: "ok" }
          }
        ]
      },
      {
        id: "explicit-di",
        title: "Explicit DI & Typed Config",
        subtitle: "Pass AppState/traits explicitly via constructors and fail fast validating env config at startup.",
        keywords: ["DI", "AppState", "config", "fail fast", "secrecy", "validation"],
        quiz: {
          q: "What crate pattern helps ensure secrets (like DB passwords) are never accidentally printed by `{:?}` Debug logs?",
          options: ["Wrap them in secrecy::SecretString (redacted Debug)", "Store them in static mut", "Uppercase the field name", "Use String directly"],
          answer: 0,
          explain: "Wrapping credentials in a type whose Debug prints [REDACTED] (like the secrecy crate) prevents accidental secret leaks in logs."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Wire dependencies explicitly & validate config at boot",
            body: "No global mutable singletons! Build a typed <code>Config</code>, validate required fields before binding any port, and inject <code>Arc&lt;dyn Repo&gt;</code> or concrete state into handlers.",
            callout: { tone: "warn", title: "Fail fast", text: "Abort startup immediately if DATABASE_URL or signing keys are missing—never default to localhost in production." },
            code: `struct Config { addr: String, db_url: String }

impl Config {
    fn validate(&self) -> Result<(), String> {
        if self.addr.is_empty() { return Err("ADDR required".into()); }
        if self.db_url.is_empty() { return Err("DATABASE_URL required".into()); }
        Ok(())
    }
}

fn main() {
    let cfg = Config { addr: ":8080".into(), db_url: "".into() };
    if let Err(e) = cfg.validate() {
        eprintln!("startup aborted: {e}");
    }
}`,
            activeLines: [4, 5, 6, 13],
            runtimeBadge: "fail fast",
            viz: [
              {
                type: "mem",
                title: "Startup validation",
                tone: "err",
                items: [
                  { name: "addr", type: "String", value: ":8080 ✓", state: "new" },
                  { name: "db_url", type: "secret", value: "MISSING ✗", state: "err" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "",
            stderr: "startup aborted: DATABASE_URL required\n"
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
        id: "axum-http",
        title: "Hardened axum Servers & Middleware",
        subtitle: "Layer tower middleware for timeouts, body size limits, request IDs, tracing, and rate limiting.",
        keywords: ["axum", "hyper", "tower", "middleware", "DefaultBodyLimit", "timeout", "rate limit"],
        quiz: {
          q: "Why should every production `axum` service add `TimeoutLayer` and `DefaultBodyLimit`?",
          options: [
            "To enable JSON serialization",
            "To bound slow requests and prevent oversized payloads from OOM-killing the server",
            "To disable TLS",
            "Because axum won’t compile without them"
          ],
          answer: 1,
          explain: "Explicit timeouts and body caps protect memory and worker availability against slow clients and abusive payloads."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Tower middleware onion around axum::Router",
            body: "Compose <code>RequestId</code>, <code>CatchPanicLayer</code>, <code>TraceLayer</code>, <code>TimeoutLayer</code>, and <code>DefaultBodyLimit</code> cleanly using <code>tower::ServiceBuilder</code>.",
            callout: { tone: "tip", title: "Order matters", text: "Put RequestId outermost so TraceLayer and CatchPanicLayer include the correlation ID on every log line." },
            code: `// Cargo.toml: axum = "0.8", tower = "0.5", tower-http = "0.6"
// let app = Router::new()
//     .route("/v1/orders", post(create_order))
//     .layer(DefaultBodyLimit::max(1024 * 1024)) // 1 MiB cap
//     .layer(TimeoutLayer::new(Duration::from_secs(10)))
//     .layer(CatchPanicLayer::new())
//     .layer(TraceLayer::new_for_http());`,
            activeLines: [4, 5, 6, 7],
            runtimeBadge: "axum + tower",
            viz: [
              {
                type: "flow",
                title: "Middleware layers",
                nodes: [
                  { label: "RequestId", state: "" },
                  { label: "CatchPanic", state: "" },
                  { label: "Timeout/Limit", state: "active" },
                  { label: "Handler", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "clients-resilience",
        title: "reqwest, tonic gRPC & Resilience",
        subtitle: "Reuse reqwest::Client with timeouts, enforce gRPC deadlines, and retry idempotent calls with jitter.",
        keywords: ["reqwest", "tonic", "grpc", "protobuf", "retry", "backoff", "jitter", "idempotency", "circuit breaker"],
        quiz: {
          q: "Which request is unsafe to retry automatically on a timeout without an idempotency key?",
          options: [
            "GET /v1/users/42",
            "POST /v1/charges (creating a payment)",
            "PUT /v1/settings (full replace)",
            "DELETE /v1/tokens/abc"
          ],
          answer: 1,
          explain: "Retrying non-idempotent POST writes can double-charge customers unless protected by a transactional Idempotency-Key."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bounded exponential backoff + jitter",
            body: "Reuse a single configured <code>reqwest::Client</code> (connection pool inside!) with strict timeouts. Add jitter to retries so clients don’t storm recovering backends simultaneously.",
            callout: { tone: "warn", title: "gRPC & tonic", text: "Always set per-RPC deadlines, map domain errors to proper tonic::Code statuses, and wire auth/tracing in interceptors." },
            code: `use std::time::Duration;

fn backoff(attempt: u32, base_ms: u64, jitter_ms: u64) -> Duration {
    let exp = base_ms.saturating_mul(1u64 << attempt.min(6));
    Duration::from_millis(exp + jitter_ms)
}

fn main() {
    for a in 0..4 {
        println!("attempt {} wait: {:?}", a + 1, backoff(a, 50, a as u64 * 17));
    }
}`,
            activeLines: [3, 4, 5],
            runtimeBadge: "backoff + jitter",
            viz: [
              {
                type: "flow",
                title: "Circuit breaker states",
                nodes: [
                  { label: "CLOSED", state: "active" },
                  { label: "OPEN (fail fast)", state: "err" },
                  { label: "HALF-OPEN", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "attempt 1 wait: 50ms\nattempt 2 wait: 117ms\nattempt 3 wait: 234ms\nattempt 4 wait: 451ms\n"
          }
        ]
      },
      {
        id: "sqlx-shutdown",
        title: "sqlx Pools, Transactions & Graceful Shutdown",
        subtitle: "Tune PgPool limits, use parameterized/checked queries, and drain cleanly on SIGINT/SIGTERM.",
        keywords: ["sqlx", "postgres", "pool", "transaction", "rollback", "graceful shutdown", "SIGTERM"],
        quiz: {
          q: "In what order should graceful shutdown run when SIGTERM arrives?",
          options: [
            "Close DB pool immediately, then stop HTTP",
            "Flip /readyz unhealthy → stop new requests & drain in-flight → flush telemetry & close DB pool",
            "Call std::process::exit(0) immediately",
            "Drop Tokio runtime while requests are running"
          ],
          answer: 1,
          explain: "Draining HTTP requests before closing DB pools prevents avoidable 500 errors during rolling deploys."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "sqlx pool tuning + auto-rollback transactions",
            body: "With <code>sqlx</code>, dropping an uncommitted <code>Transaction</code> rolls back automatically! Pair tuned <code>PgPoolOptions</code> with <code>axum::serve(...).with_graceful_shutdown(shutdown_signal())</code>.",
            callout: { tone: "tip", title: "Compile-time SQL checks", text: "sqlx::query! validates your SQL syntax and column types against Postgres at compile time (or offline via .sqlx/ cache)." },
            code: `// let pool = PgPoolOptions::new()
//     .max_connections(25)
//     .acquire_timeout(Duration::from_secs(5))
//     .idle_timeout(Duration::from_secs(300))
//     .connect(&cfg.db_url).await?;
//
// let mut tx = pool.begin().await?;
// sqlx::query!("UPDATE accounts SET bal = bal - $1 WHERE id = $2", amt, from)
//     .execute(&mut *tx).await?;
// tx.commit().await?; // drops => auto-rollback if error returned early!`,
            activeLines: [2, 7, 8, 10],
            runtimeBadge: "sqlx + shutdown",
            viz: [
              {
                type: "flow",
                title: "Shutdown sequence",
                nodes: [
                  { label: "SIGTERM", state: "err" },
                  { label: "drain HTTP", state: "active" },
                  { label: "flush OTel", state: "" },
                  { label: "pool.close()", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Observability & Diagnostics",
    lessons: [
      {
        id: "tracing-otel",
        title: "Structured Logging (tracing) & OTel",
        subtitle: "Emit JSON spans/events with correlation IDs, redact secrets, and propagate OpenTelemetry context.",
        keywords: ["tracing", "json", "span", "opentelemetry", "otel", "RED", "metrics", "redaction"],
        quiz: {
          q: "Why should metric labels use route templates (`/orders/:id`) instead of raw paths (`/orders/84920`)?",
          options: [
            "Raw paths fail to compile",
            "High-cardinality IDs in labels cause memory explosion in Prometheus",
            "Templates compress JSON faster",
            "IDs break HTTP/2"
          ],
          answer: 1,
          explain: "Every unique label combination creates a new time series. Keep cardinality bounded with route templates."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "tracing spans + RED metrics + traceparent",
            body: "Use <code>tracing</code> + <code>tracing-subscriber</code> (JSON mode) so every log inherits active <code>span</code> fields (<code>req_id</code>, <code>trace_id</code>). Export RED metrics (Rate, Errors, Duration) plus saturation gauges on an internal port.",
            callout: { tone: "warn", title: "Strict redaction", text: "Use #[instrument(skip(token, password))] so sensitive parameters are never recorded into tracing spans." },
            code: `// #[tracing::instrument(skip(token), fields(req_id = %req_id))]
// async fn handle_order(req_id: &str, token: &str) {
//     tracing::info!(status = 200, "order handled");
// }
//
// Key metrics:
//   http_requests_total{method,route,status}    // Rate + Errors
//   http_request_duration_seconds_bucket{...}   // Duration p95/p99
//   db_pool_in_use_connections                  // Saturation`,
            activeLines: [1, 3, 7, 8, 9],
            runtimeBadge: "tracing + RED",
            viz: [
              {
                type: "flow",
                title: "Distributed trace propagation",
                nodes: [
                  { label: "Client", state: "" },
                  { label: "axum span", state: "active" },
                  { label: "tonic span", state: "active" },
                  { label: "sqlx span", state: "" }
                ]
              }
            ],
            status: { text: "observability", tone: "ok" }
          }
        ]
      },
      {
        id: "probes-profiling",
        title: "Health Probes & Profiling",
        subtitle: "Keep /livez dependency-free, check DB in /readyz, and profile with flamegraph & tokio-console.",
        keywords: ["livez", "readyz", "health", "probe", "flamegraph", "tokio-console", "profiling"],
        quiz: {
          q: "What happens if `/livez` pings Postgres and Postgres has a brief 10-second blip?",
          options: [
            "Requests pause gently",
            "Kubernetes needlessly restart-loops healthy pods, worsening the outage",
            "Postgres scales automatically",
            "Nothing happens"
          ],
          answer: 1,
          explain: "Dependency checks belong in /readyz (readiness) so load balancers stop routing traffic without killing healthy pods."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate probes + profile off-port",
            body: "Expose <code>/livez</code> (process alive) and <code>/readyz</code> (DB reachable with short timeout). Profile CPU hotspots with <code>cargo flamegraph</code>, memory leaks with <code>heaptrack</code>/<code>jemalloc</code>, and async stalls with <code>tokio-console</code>.",
            callout: { tone: "tip", title: "Debug symbols in release", text: "Enable `[profile.profiling] inherits = \"release\"; debug = true` so flamegraphs show crisp function names." },
            code: `// /livez  -> always 200 OK (no DB/cache pings!)
// /readyz -> ping DB with 1-2s timeout; 503 if unreachable
//
// Diagnostics commands:
//   cargo flamegraph --bin myapp
//   tokio-console              # inspect stuck/starved async tasks`,
            activeLines: [1, 2, 5, 6],
            runtimeBadge: "probes + profile",
            viz: [
              {
                type: "mem",
                title: "Probe behavior",
                items: [
                  { name: "/livez fails", type: "liveness", value: "RESTARTS pod", state: "err" },
                  { name: "/readyz fails", type: "readiness", value: "drains LB traffic ✓", state: "new" }
                ]
              }
            ],
            status: { text: "diagnostics", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Testing & Code Quality",
    lessons: [
      {
        id: "testing-ci",
        title: "Tests, Fuzzing, Benchmarks & CI",
        subtitle: "Unit/integration/doc tests, cargo-fuzz, criterion benchmarks, clippy, and cargo-audit.",
        keywords: ["test", "cfg(test)", "doc test", "criterion", "fuzz", "clippy", "rustfmt", "testcontainers"],
        quiz: {
          q: "Which command enforces strict Rust lint checks and fails CI on any warning?",
          options: [
            "cargo check --fast",
            "cargo clippy --all-targets -- -D warnings",
            "cargo clean",
            "cargo doc --open"
          ],
          answer: 1,
          explain: "-D warnings turns every Clippy lint warning into a CI failure so regressions never pile up."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Idiomatic tests + strict CI gates",
            body: "Rust compiles <code>#[cfg(test)]</code> unit tests right beside your code, runs integration tests from <code>tests/</code>, and even executes code examples inside <code>///</code> doc comments! Pair with <code>testcontainers</code>, <code>cargo-fuzz</code>, and <code>criterion</code> benchmarks.",
            callout: { tone: "tip", title: "Fast test runner", text: "Try `cargo nextest run` for dramatically faster parallel test execution and cleaner failure output." },
            code: `fn add(a: i32, b: i32) -> i32 { a + b }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_numbers() {
        for (a, b, want) in [(2, 3, 5), (-1, -2, -3), (0, 7, 7)] {
            assert_eq!(add(a, b), want);
        }
    }
}

fn main() {
    println!("add(2, 3) = {}", add(2, 3));
}
// CI gates:
//   cargo fmt --check
//   cargo clippy --all-targets -- -D warnings
//   cargo test
//   cargo audit && cargo deny check`,
            activeLines: [3, 7, 9, 20],
            runtimeBadge: "CI gates",
            viz: [
              {
                type: "flow",
                title: "Automated CI pipeline",
                nodes: [
                  { label: "fmt --check", state: "" },
                  { label: "clippy -D warnings", state: "active" },
                  { label: "cargo test", state: "active" },
                  { label: "cargo audit", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "add(2, 3) = 5\n"
          }
        ]
      }
    ]
  },
  {
    n: "13",
    title: "Build, Packaging & Runtime",
    lessons: [
      {
        id: "release-containers",
        title: "Release Builds, LTO & musl Containers",
        subtitle: "Ship tiny static binaries with --release, LTO, strip, and distroless/scratch images.",
        keywords: ["release", "LTO", "musl", "strip", "distroless", "scratch", "docker", "jemalloc"],
        quiz: {
          q: "What does compiling with target `x86_64-unknown-linux-musl` produce?",
          options: [
            "A WebAssembly module",
            "A statically linked Linux binary with no dynamic glibc dependency, ideal for scratch/distroless images",
            "A debug-only binary",
            "A Windows executable"
          ],
          answer: 1,
          explain: "musl statically links C runtime needs into a single self-contained executable that runs inside minimal FROM scratch or distroless containers."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Optimized release profile + minimal image",
            body: "Enable <code>lto = true</code>, <code>codegen-units = 1</code>, and <code>strip = \"symbols\"</code> in <code>Cargo.toml</code> for smaller, faster production binaries—and always run containers as <code>nonroot</code>.",
            callout: { tone: "warn", title: "HTTPS & timezones", text: "Inside FROM scratch, copy CA certificates (or use rustls + webpki-roots) and bundle tzdata if formatting named timezones." },
            code: `# Cargo.toml
# [profile.release]
# lto = true
# codegen-units = 1
# strip = "symbols"

# Build static Linux binary:
# cargo build --release --target x86_64-unknown-linux-musl

# Multi-stage Dockerfile -> ~10 MB image!
# FROM gcr.io/distroless/static-debian12:nonroot
# COPY --from=build /src/target/x86_64-unknown-linux-musl/release/api /api
# USER nonroot:nonroot
# ENTRYPOINT ["/api"]`,
            activeLines: [3, 4, 5, 8, 11],
            runtimeBadge: "static musl",
            viz: [
              {
                type: "flow",
                title: "Image shrinks dramatically",
                nodes: [
                  { label: "rust builder (~1.5GB)", state: "" },
                  { label: "release + musl + strip", state: "active" },
                  { label: "distroless (~10MB)", state: "active" }
                ]
              }
            ],
            status: { text: "Dockerfile", tone: "ok" }
          }
        ]
      }
    ]
  }
];
