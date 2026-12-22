export const chaptersProd3 = [
  {
    n: "11",
    title: "Observability & Diagnostics",
    lessons: [
      {
        id: "structured-logging",
        title: "Structured Logging with log/slog",
        subtitle: "Emit machine-readable JSON logs with correlation IDs and strict secret/PII redaction.",
        keywords: ["slog", "log/slog", "json", "structured logging", "redaction", "LogValuer", "trace id", "pii"],
        quiz: {
          q: "How do you guarantee a sensitive struct field like `APIToken` is never accidentally printed by `log/slog`?",
          options: [
            "Store it in uppercase",
            "Implement the slog.LogValuer interface returning \"[REDACTED]\"",
            "Use fmt.Println instead",
            "Put it in a slice"
          ],
          answer: 1,
          explain: "Implementing LogValue() slog.Value lets types redact themselves automatically whenever passed to slog."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "JSON handler + LogValuer redaction",
            body: "Go’s stdlib <code>log/slog</code> outputs fast structured JSON with zero third-party deps. Implement <code>LogValue()</code> on secret types so tokens and PII are automatically redacted everywhere.",
            callout: { tone: "warn", title: "Never log raw requests or tokens", text: "Attach request_id/trace_id consistently via slog.With(...), log at clear levels (DEBUG/INFO/WARN/ERROR), and redact Authorization headers, cookies, emails, and secrets." },
            card: { title: "In native Go", text: "With standard compiled Go, simply pass `token` directly to logger.Info(\"msg\", \"token\", token)—slog automatically invokes LogValue() on Secret!" },
            code: `package main

import (
    "bytes"
    "fmt"
    "log/slog"
)

type Secret string
func (Secret) LogValue() slog.Value {
    return slog.StringValue("[REDACTED]")
}

func main() {
    var buf bytes.Buffer
    logger := slog.New(slog.NewJSONHandler(&buf, &slog.HandlerOptions{
        Level: slog.LevelInfo,
    }))
    token := Secret("sk_live_987654321")
    logger.Info("request handled",
        "req_id", "req-42",
        "status", 200,
        "token", token.LogValue(),
    )
    fmt.Print(buf.String())
}`,
            activeLines: [9, 14, 18, 21],
            runtimeBadge: "JSON + redact",
            viz: [
              {
                type: "mem",
                title: "Consistent log schema",
                items: [
                  { name: "req_id", type: "correlation", value: "req-42", state: "new" },
                  { name: "status", type: "int", value: "200" },
                  { name: "token", type: "LogValuer", value: "[REDACTED] ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: `{"time":"...","level":"INFO","msg":"request handled","req_id":"req-42","status":200,"token":"[REDACTED]"}\n`
          }
        ]
      },
      {
        id: "metrics-tracing",
        title: "RED Metrics & OpenTelemetry",
        subtitle: "Track Rate, Errors, Duration, saturation, and propagate trace spans across HTTP & gRPC.",
        keywords: ["metrics", "RED", "prometheus", "opentelemetry", "otel", "tracing", "span", "saturation"],
        quiz: {
          q: "What do the letters in RED metrics stand for?",
          options: [
            "Reads, Edits, Deletes",
            "Rate, Errors, Duration",
            "Retries, Exceptions, Deadlocks",
            "RAM, Ethernet, Disk"
          ],
          answer: 1,
          explain: "RED metrics monitor request Rate, Error count/ratio, and latency Duration—paired with saturation gauges and runtime metrics (GC, goroutines, heap)."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Three pillars wired together",
            body: "Measure <strong>Rate</strong> (req/s), <strong>Errors</strong> (5xx rate), and <strong>Duration</strong> (p50/p95/p99 histograms), plus saturation gauges (in-flight requests, DB pool in-use) and Go runtime stats. Propagate W3C <code>traceparent</code> headers with OpenTelemetry so every HTTP/gRPC hop links into one trace.",
            callout: { tone: "tip", title: "Avoid high-cardinality labels", text: "Never put user IDs, order IDs, or raw URL paths with IDs into Prometheus metric labels—use route templates (/v1/orders/{id}) so memory doesn’t explode." },
            card: { title: "Connect logs ↔ traces", text: "Include trace_id and span_id inside every slog JSON line so jumping from an alert → latency trace → exact error log takes one click." },
            code: `// HTTP/gRPC OpenTelemetry trace propagation flow:
//
// Client --[traceparent: 00-4bf9...-01]--> API Service
//                                              |
//                                     span: handleOrder
//                                              |
//                                    --[traceparent]--> Postgres / gRPC
//
// Key metrics to export (/metrics on admin port):
//   http_requests_total{method,route,status}       (Rate + Errors)
//   http_request_duration_seconds_bucket{...}      (Duration p95/p99)
//   db_pool_in_use_connections                     (Saturation)
//   go_goroutines / go_gc_duration_seconds         (Runtime)`,
            activeLines: [10, 11, 12, 13],
            runtimeBadge: "RED + OTel",
            viz: [
              {
                type: "flow",
                title: "Distributed trace propagation",
                nodes: [
                  { label: "Client", state: "" },
                  { label: "API span", state: "active" },
                  { label: "gRPC span", state: "active" },
                  { label: "DB span", state: "" }
                ]
              }
            ],
            status: { text: "observability", tone: "ok" }
          }
        ]
      },
      {
        id: "health-probes",
        title: "Liveness vs Readiness Probes",
        subtitle: "Keep /livez lightweight and independent; check real dependencies only in /readyz.",
        keywords: ["health", "livez", "readyz", "liveness", "readiness", "kubernetes", "probe"],
        quiz: {
          q: "What happens if your `/livez` liveness probe pings the database and the DB blips for 10 seconds?",
          options: [
            "Traffic pauses safely until DB recovers",
            "Kubernetes needlessly restarts ALL your healthy pods, making the outage worse!",
            "The DB automatically scales up",
            "Nothing happens"
          ],
          answer: 1,
          explain: "Failed liveness kills and restarts the pod. Database/dependency checks belong in /readyz (readiness) so Kubernetes stops routing traffic without restart-looping pods."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate /livez from /readyz",
            body: "<code>/livez</code> only answers: “is this process alive and not deadlocked?” <code>/readyz</code> pings critical dependencies (DB, cache) with a short timeout so load balancers drain traffic gracefully during outages.",
            callout: { tone: "warn", title: "Keep /livez dead-simple", text: "If /livez checks Redis, Postgres, or upstream APIs, a single downstream blip can trigger a cascading restart storm across your entire fleet." },
            card: { title: "Short timeout on /readyz", text: "Give dependency pings a 1–2s context timeout so /readyz fails fast instead of hanging behind a stalled socket." },
            code: `package main

import (
    "net/http"
)

func registerProbes(mux *http.ServeMux, pingDB func() error) {
    // Liveness: NO external dependencies!
    mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) {
        w.WriteHeader(http.StatusOK)
    })

    // Readiness: check dependencies needed to serve traffic
    mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
        if err := pingDB(); err != nil {
            http.Error(w, "not ready", http.StatusServiceUnavailable)
            return
        }
        w.WriteHeader(http.StatusOK)
    })
}`,
            activeLines: [9, 14, 15, 16],
            runtimeBadge: "k8s probes",
            viz: [
              {
                type: "mem",
                title: "Probe behavior on failure",
                items: [
                  { name: "/livez fails", type: "liveness", value: "RESTARTS container", state: "err" },
                  { name: "/readyz fails", type: "readiness", value: "removes from LB ✓", state: "new" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "profiling-tracing",
        title: "Profiling (pprof) & go tool trace",
        subtitle: "Expose pprof only on an internal admin port and inspect CPU, heap, goroutine, block & mutex profiles.",
        keywords: ["pprof", "profiling", "cpu", "heap", "goroutine", "block", "mutex", "go tool trace"],
        quiz: {
          q: "Where should `net/http/pprof` endpoints be exposed in production?",
          options: [
            "On the public internet router under /debug/pprof",
            "Only on an internal localhost/admin port (never publicly exposed)",
            "Inside a cookie header",
            "In robots.txt"
          ],
          answer: 1,
          explain: "pprof exposes internal memory/stack details and can be abused to trigger expensive CPU captures—bind it strictly to an internal admin listener."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bind pprof to an internal admin listener",
            body: "Do <strong>not</strong> mount <code>net/http/pprof</code> on your public server. Run a dedicated mux bound to <code>127.0.0.1:6060</code> and capture profiles when diagnosing spikes, leaks, or scheduler stalls.",
            callout: { tone: "warn", title: "Security warning", text: "Never import `_ \"net/http/pprof\"` blindly if your app uses http.DefaultServeMux—it silently exposes /debug/pprof/ on your public port!" },
            card: { title: "Always capture baseline + spike", text: "Compare a normal heap profile against a spike profile with `go tool pprof -diff_base=base.pb.gz spike.pb.gz` to spot leaks immediately." },
            code: `// Internal admin server (never public!):
//   mux := http.NewServeMux()
//   mux.HandleFunc("GET /debug/pprof/", pprof.Index)
//   mux.HandleFunc("GET /debug/pprof/profile", pprof.Profile)
//   go http.ListenAndServe("127.0.0.1:6060", mux)
//
// Common diagnostic commands:
//   go tool pprof http://127.0.0.1:6060/debug/pprof/profile?seconds=30
//   go tool pprof http://127.0.0.1:6060/debug/pprof/heap
//   go tool pprof http://127.0.0.1:6060/debug/pprof/goroutine
//   go tool pprof http://127.0.0.1:6060/debug/pprof/mutex
//   go tool trace trace.out`,
            activeLines: [5, 8, 9, 12],
            runtimeBadge: "admin :6060",
            viz: [
              {
                type: "mem",
                title: "Profile guide",
                items: [
                  { name: "CPU / heap", type: "hot paths", value: "slow funcs & allocs", state: "new" },
                  { name: "goroutine", type: "leaks", value: "stuck stacks", state: "changed" },
                  { name: "block / mutex", type: "contention", value: "lock wait time" },
                  { name: "trace", type: "scheduler", value: "GC & P stalls" }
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
        id: "idiomatic-tests",
        title: "Table-Driven Tests & Fakes",
        subtitle: "Write clean, parallel Go tests with t.Run, t.Parallel(), t.Cleanup(), t.TempDir(), and minimal fakes.",
        keywords: ["test", "table-driven", "t.Run", "t.Parallel", "t.Cleanup", "t.TempDir", "golden file", "fake"],
        quiz: {
          q: "What is the benefit of `t.TempDir()` over creating a temp folder manually in a test?",
          options: [
            "It stores files in RAM permanently",
            "Go automatically deletes the directory and its contents when the test ends",
            "It speeds up JSON parsing",
            "It skips the race detector"
          ],
          answer: 1,
          explain: "t.TempDir() creates a unique isolated folder and registers automatic cleanup via t.Cleanup(), keeping parallel tests flake-free."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Table-driven subtests run safely in parallel",
            body: "Group cases in a slice of structs, run each with <code>t.Run</code>, mark independent tests with <code>t.Parallel()</code>, use <code>t.TempDir()</code> / <code>t.Cleanup()</code> for automatic teardown, and prefer tiny hand-written fakes over giant mocking frameworks.",
            callout: { tone: "tip", title: "Golden files & minimal fakes", text: "For large JSON/text outputs, compare against testdata/*.golden files (with an `-update` flag). Prefer small hand-written fakes over fragile generated mocks." },
            card: { title: "Useful flag", text: "Run `go test -race -count=1 ./...` locally to bypass the test cache and verify tests don’t share mutable global state." },
            code: `// File: calc_test.go (run: go test -race ./...)
package calc

import "testing"

func TestAdd(t *testing.T) {
    t.Parallel()
    cases := []struct {
        name     string
        a, b     int
        expected int
    }{
        {"positives", 2, 3, 5},
        {"negatives", -1, -2, -3},
        {"zero", 0, 7, 7},
    }
    for _, tc := range cases {
        t.Run(tc.name, func(t *testing.T) {
            t.Parallel()
            dir := t.TempDir() // auto-cleaned when subtest finishes
            _ = dir
            if got := tc.a + tc.b; got != tc.expected {
                t.Fatalf("got %d, want %d", got, tc.expected)
            }
        })
    }
}`,
            activeLines: [7, 17, 18, 19, 20],
            runtimeBadge: "go test -race",
            viz: [
              {
                type: "lanes",
                title: "Parallel subtests",
                lanes: [
                  { name: "positives", blocks: [{ label: "2+3=5 ✓", tone: "ok" }] },
                  { name: "negatives", blocks: [{ label: "-1+-2=-3 ✓", tone: "ok" }] },
                  { name: "zero", blocks: [{ label: "0+7=7 ✓", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "PASS", tone: "ok" }
          }
        ]
      },
      {
        id: "integration-fuzz",
        title: "Integration, httptest & Fuzzing",
        subtitle: "Test HTTP handlers with httptest, real DBs via Testcontainers, and parsers via native fuzzing.",
        keywords: ["httptest", "NewRecorder", "Testcontainers", "fuzz", "FuzzX", "integration test", "parser"],
        quiz: {
          q: "What signature does a native Go fuzz test function require?",
          options: [
            "func TestFuzz(t *testing.T)",
            "func FuzzXxx(f *testing.F)",
            "func BenchFuzz(b *testing.B)",
            "func Check(c *testing.C)"
          ],
          answer: 1,
          explain: "Native fuzzing uses func FuzzX(f *testing.F), seeds inputs via f.Add(...), and runs mutated inputs inside f.Fuzz(func(t *testing.T, ...) { ... })."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Test handlers right inside WASM with httptest.NewRecorder()",
            body: "<code>net/http/httptest</code> exercises your real HTTP handlers in-memory with zero open ports—try clicking <strong>Edit</strong> and <strong>Run</strong> on this snippet!",
            callout: { tone: "tip", title: "Use httptest.NewServer for client tests", text: "Pair httptest.NewRecorder() for handler unit tests with httptest.NewServer() when testing outbound http.Client retries, headers, and timeouts." },
            card: { title: "Live WASM demo", text: "Click Edit and change the status code or JSON payload, then press ⌘Enter to run this handler test directly in your browser." },
            code: `package main

import (
    "fmt"
    "net/http"
    "net/http/httptest"
)

func helloHandler(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(http.StatusOK)
    fmt.Fprint(w, "{\\"ok\\":true}")
}

func main() {
    req := httptest.NewRequest(http.MethodGet, "/hello", nil)
    rec := httptest.NewRecorder()
    helloHandler(rec, req)
    fmt.Println(rec.Code, rec.Body.String())
}`,
            activeLines: [16, 17, 18],
            runtimeBadge: "httptest",
            viz: [
              {
                type: "flow",
                title: "In-memory HTTP test",
                nodes: [
                  { label: "NewRequest", state: "" },
                  { label: "helloHandler", state: "active" },
                  { label: "NewRecorder (200)", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "200 {\"ok\":true}\n"
          },
          {
            tag: "PATTERN",
            title: "Native fuzzing & Testcontainers",
            body: "Use <strong>Testcontainers</strong> to spin up real Postgres/Redis in integration tests (no brittle SQL mocks!). For parsers and validators, add <code>func FuzzParse(f *testing.F)</code> and run <code>go test -fuzz=FuzzParse</code>.",
            callout: { tone: "tip", title: "Commit crash inputs as regressions", text: "When go test -fuzz discovers a failing input, Go saves it under testdata/fuzz/—commit that file so it runs forever as a standard unit test." },
            card: { title: "Testcontainers payoff", text: "Running real Postgres/Redis in integration tests catches SQL syntax bugs, constraint violations, and migrations that mocks completely miss." },
            code: `// Run: go test -fuzz=FuzzParse -fuzztime=30s
package parse

import "testing"

func FuzzParse(f *testing.F) {
    f.Add("hello")
    f.Add("")
    f.Fuzz(func(t *testing.T, s string) {
        if len(s) > 1<<20 {
            return
        }
        // Assert parser never panics & round-trips cleanly!
    })
}`,
            activeLines: [6, 7, 9],
            runtimeBadge: "fuzzing",
            viz: [
              {
                type: "flow",
                title: "Coverage-guided fuzz loop",
                nodes: [
                  { label: "f.Add(seed)", state: "" },
                  { label: "mutate inputs", state: "active" },
                  { label: "crash → corpus", state: "err" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "benchmarks-ci",
        title: "Benchmarks (b.Loop()) & Static Checks",
        subtitle: "Measure allocations with -benchmem and gate CI with go vet, golangci-lint, and govulncheck.",
        keywords: ["benchmark", "benchmem", "b.Loop", "go vet", "golangci-lint", "govulncheck", "ci"],
        quiz: {
          q: "Which flag tells `go test -bench=.` to report heap allocations per operation?",
          options: ["-alloc", "-benchmem", "-heap", "-gc"],
          answer: 1,
          explain: "-benchmem prints B/op and allocs/op alongside ns/op so you can catch allocation regressions immediately."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Modern benchmarks with b.Loop() + CI checks",
            body: "Go 1.24+ introduces <code>for b.Loop()</code>, which prevents accidental compiler dead-code elimination and handles timer setup cleanly. Pair with <code>go vet</code>, <code>golangci-lint</code>, and <code>govulncheck</code> in CI.",
            callout: { tone: "tip", title: "Compare benchmarks statistically", text: "Save `before.txt` and `after.txt` with `-count=10` and compare them using `benchstat before.txt after.txt` before claiming a speedup." },
            card: { title: "Why b.Loop() replaces for i := 0; i < b.N", text: "b.Loop() keeps setup/teardown outside timing automatically and prevents the compiler from optimizing away the benchmarked call." },
            code: `// Run: go test -bench=. -benchmem
package fmtbench

import (
    "strings"
    "testing"
)

func BenchmarkJoin(b *testing.B) {
    parts := []string{"well", "typed", "go"}
    for b.Loop() {
        _ = strings.Join(parts, "-")
    }
}

// CI pipeline essentials:
//   go vet ./...
//   golangci-lint run
//   go test -race ./...
//   govulncheck ./...`,
            activeLines: [11, 17, 18, 19, 20],
            runtimeBadge: "CI gates",
            viz: [
              {
                type: "flow",
                title: "Automated CI quality gate",
                nodes: [
                  { label: "go vet", state: "" },
                  { label: "golangci-lint", state: "" },
                  { label: "go test -race", state: "active" },
                  { label: "govulncheck", state: "active" }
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
    n: "13",
    title: "Build, Packaging & Runtime",
    lessons: [
      {
        id: "reproducible-builds",
        title: "Static Builds & Minimal Containers",
        subtitle: "Build reproducible static binaries with CGO_ENABLED=0, -trimpath, and -ldflags into distroless/scratch.",
        keywords: ["build", "CGO_ENABLED=0", "trimpath", "ldflags", "distroless", "scratch", "docker", "ca-certificates", "tzdata"],
        quiz: {
          q: "What extra files do `FROM scratch` Go containers usually need when calling HTTPS APIs or formatting named timezones?",
          options: [
            "Full bash and python3",
            "CA certificates (ca-certificates) and timezone data (tzdata)",
            "The full Go compiler",
            "node_modules"
          ],
          answer: 1,
          explain: "scratch contains zero OS files—without CA roots TLS requests fail, and without tzdata time.LoadLocation fails (or import _ \"time/tzdata\")."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Multi-stage static binary → distroless / scratch",
            body: "<code>CGO_ENABLED=0</code> removes libc dependency, <code>-trimpath</code> makes builds reproducible across machines, and <code>-ldflags</code> strips debug symbols while injecting version metadata.",
            callout: { tone: "warn", title: "Non-root + TLS roots + timezones", text: "Always run containers as nonroot. If using `FROM scratch`, copy `/etc/ssl/certs/ca-certificates.crt` or import `_ \"time/tzdata\"` so HTTPS and timezones work." },
            card: { title: "Version metadata", text: "Inject git commit/tag at build time (`-X main.version=v1.4.0`) and expose it on logs, metrics, and a `/version` admin endpoint." },
            code: `# Reproducible multi-stage Dockerfile
FROM golang:1.25-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
ARG VERSION=dev
RUN CGO_ENABLED=0 GOOS=linux go build \\
    -trimpath \\
    -ldflags="-s -w -X main.version=\${VERSION}" \\
    -o /out/api ./cmd/api

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/api /api
USER nonroot:nonroot
ENTRYPOINT ["/api"]`,
            activeLines: [8, 9, 10, 13, 15],
            runtimeBadge: "static binary",
            viz: [
              {
                type: "flow",
                title: "Image size shrinks dramatically",
                nodes: [
                  { label: "golang builder (~800MB)", state: "" },
                  { label: "CGO_ENABLED=0 -trimpath", state: "active" },
                  { label: "distroless nonroot (~15MB)", state: "active" }
                ]
              }
            ],
            status: { text: "Dockerfile", tone: "ok" }
          }
        ]
      },
      {
        id: "runtime-tuning",
        title: "GOMEMLIMIT, GOMAXPROCS & GOGC",
        subtitle: "Prevent container OOM kills during GC spikes and size CPU threads for container quotas.",
        keywords: ["GOMEMLIMIT", "GOMAXPROCS", "GOGC", "oom", "container", "gc", "tuning", "kubernetes"],
        quiz: {
          q: "If a Kubernetes pod has a 512 MiB memory limit, where should `GOMEMLIMIT` typically be set?",
          options: [
            "1024 MiB (double the limit)",
            "Around 450–460 MiB (~85–90% of the limit) to leave headroom for non-Go overhead",
            "0 MiB",
            "10 MiB"
          ],
          answer: 1,
          explain: "Setting GOMEMLIMIT slightly below the container memory limit tells Go's GC to collect aggressively before the kernel OOM-killer terminates the pod."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Container-aware Go GC & scheduler settings",
            body: "<strong>GOMEMLIMIT</strong> sets a soft memory ceiling (~85–90% of container RAM) so GC runs earlier instead of getting OOM-killed. <strong>GOMAXPROCS</strong> should match container CPU quota (Go 1.25 auto-detects Linux cgroup limits!). <strong>GOGC</strong> trades CPU overhead (lower value) vs memory headroom (higher value).",
            callout: { tone: "amber", title: "Don’t set GOMEMLIMIT blindly", text: "Setting GOMEMLIMIT too low causes GC thrashing (high CPU, constant collections). Start around 85–90% of container memory limit and monitor `go_gc_duration_seconds`." },
            card: { title: "Check actual heap usage", text: "Remember: container RSS also includes goroutine stacks, runtime metadata, and any cgo allocations—not just Go's heap." },
            code: `# Example container environment settings (512Mi RAM, 2 CPU quota):
GOMEMLIMIT=460MiB     # soft cap ~90% of 512MiB container limit
GOGC=100              # default: GC when live heap doubles (+100%)
# Note: Go 1.25 natively adjusts GOMAXPROCS for container CPU quotas!
#
# Quick mental model:
#   Lower GOGC (e.g. 50)  -> less RAM, more GC CPU cycles
#   Higher GOGC (e.g. 200)-> more RAM, fewer GC pauses
#   GOMEMLIMIT            -> safety rail preventing OOM kills`,
            activeLines: [2, 3, 4],
            runtimeBadge: "GC tuning",
            viz: [
              {
                type: "mem",
                title: "Container runtime limits",
                items: [
                  { name: "Pod limit", type: "cgroup RAM", value: "512 MiB" },
                  { name: "GOMEMLIMIT", type: "soft GC cap", value: "460 MiB (~90%) ✓", state: "new" },
                  { name: "GOMAXPROCS", type: "Go 1.25", value: "cgroup-aware ✓", state: "new" }
                ]
              }
            ],
            status: { text: "runtime", tone: "ok" }
          }
        ]
      },
      {
        id: "supply-chain",
        title: "Supply-Chain Hygiene",
        subtitle: "Pin Go toolchains in go.mod, verify checksums, and automate vulnerability scanning on every PR.",
        keywords: ["supply chain", "go.mod", "toolchain", "go mod verify", "govulncheck", "checksum", "security"],
        quiz: {
          q: "What does `govulncheck ./...` do that makes it lower-noise than generic dependency scanners?",
          options: [
            "It only checks the standard library",
            "It performs call-graph analysis to flag only vulnerabilities your code actually reaches",
            "It deletes unused comments",
            "It rewrites go.mod automatically"
          ],
          answer: 1,
          explain: "govulncheck reports whether vulnerable symbols are actually called by your code path, dramatically reducing false positives."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Verify every dependency & pin your toolchain",
            body: "Pin both <code>go</code> and <code>toolchain</code> versions in <code>go.mod</code>, verify downloaded module integrity with <code>go mod verify</code>, and run <code>govulncheck ./...</code> on every pull request.",
            callout: { tone: "tip", title: "Automate on every PR", text: "Combine Dependabot/Renovate updates with `go mod verify`, `go mod tidy -diff`, and `govulncheck ./...` so vulnerable or tampered modules never merge unnoticed." },
            card: { title: "Reproducible toolchains", text: "With `go 1.25.1` and `toolchain go1.25.1` pinned in go.mod, every developer and CI runner builds with the exact same Go compiler version." },
            code: `// go.mod
module github.com/acme/orders

go 1.25.1
toolchain go1.25.1

// CI supply-chain checks on every PR:
//   go mod verify           // confirms local cache matches go.sum
//   go mod tidy -diff       // fails if go.mod/go.sum drifted
//   govulncheck ./...       // reachable CVEs in deps & stdlib`,
            activeLines: [4, 5, 8, 9, 10],
            runtimeBadge: "verified",
            viz: [
              {
                type: "flow",
                title: "PR supply-chain checklist",
                nodes: [
                  { label: "pinned toolchain", state: "" },
                  { label: "go mod verify", state: "active" },
                  { label: "govulncheck ./...", state: "active" }
                ]
              }
            ],
            status: { text: "verified", tone: "ok" }
          }
        ]
      }
    ]
  }
];
