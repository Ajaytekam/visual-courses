export const chaptersProjects = [
  {
    n: "16",
    title: "Hands-On Go Projects",
    lessons: [
      {
        id: "proj-url-shortener",
        title: "1. URL Shortener with Click Stats",
        subtitle: "Build a REST API using net/http, log/slog, crypto/rand, SQLite/Postgres, and httptest.",
        keywords: ["project", "url shortener", "302", "crypto/rand", "MaxBytesReader", "httptest", "click stats", "errors.Is"],
        quiz: {
          q: "Why should the `POST /links` handler wrap `r.Body` with `http.MaxBytesReader`?",
          options: [
            "To compress the JSON response automatically",
            "To cap request body size so oversized payloads cannot exhaust server memory",
            "To generate shorter URL codes",
            "To enable HTTP/2 keep-alive"
          ],
          answer: 1,
          explain: "MaxBytesReader enforces a strict byte cap on incoming request bodies before decoding JSON, preventing trivial memory-exhaustion DoS attacks."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click the <strong>file tabs</strong> above the code editor to inspect every file in the project: <code>go.mod</code>, <code>cmd/server/main.go</code>, <code>internal/links/store.go</code>, <code>handler.go</code>, and <code>handler_test.go</code>.",
            callout: { tone: "tip", title: "Core habits learned", text: "Request validation, http.MaxBytesReader body caps, mapping DB errors (errors.Is) to clean 404/409 JSON responses, and handler tests with httptest." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Shows how the URL shortener splits into a thin cmd/server entrypoint and a private internal/links domain package so handlers, storage, and tests stay cleanly separated.",
                code: `urlshort/
├── go.mod                          # module path & Go version
├── cmd/
│   └── server/
│       └── main.go                 # wire store, routes, timeouts, shutdown
└── internal/
    └── links/
        ├── store.go                # Store interface + MemoryStore (swap SQLite/Postgres)
        ├── handler.go              # POST /links, GET /{code}, GET /links/{code}/stats
        └── handler_test.go         # httptest tests (create, 302 redirect, stats)

# Run locally:
#   go run ./cmd/server
#   go test -race ./...`
              },
              {
                name: "go.mod",
                role: "module",
                desc: "Defines the canonical module import path (github.com/acme/urlshort) and pins the Go version. This project needs zero third-party packages to start.",
                code: `module github.com/acme/urlshort

go 1.25.1`
              },
              {
                name: "cmd/server/main.go",
                role: "entrypoint",
                desc: "Wires the JSON logger, store, and HTTP handlers, configures all four server timeouts, starts listening on :8080, and drains active requests gracefully on SIGINT/SIGTERM.",
                code: `package main

import (
    "context"
    "log/slog"
    "net/http"
    "os"
    "os/signal"
    "syscall"
    "time"

    "github.com/acme/urlshort/internal/links"
)

func main() {
    logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
    store := links.NewMemoryStore() // swap for SQLite/Postgres store
    h := links.NewHandler(store, logger)

    mux := http.NewServeMux()
    h.RegisterRoutes(mux)

    srv := &http.Server{
        Addr:              ":8080",
        Handler:           mux,
        ReadHeaderTimeout: 5 * time.Second,
        ReadTimeout:       10 * time.Second,
        WriteTimeout:      15 * time.Second,
        IdleTimeout:       60 * time.Second,
    }

    ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
    defer stop()

    go func() {
        logger.Info("urlshort listening", "addr", srv.Addr)
        if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
            logger.Error("server error", "err", err)
            os.Exit(1)
        }
    }()

    <-ctx.Done()
    shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
    defer cancel()
    _ = srv.Shutdown(shutdownCtx)
}`
              },
              {
                name: "internal/links/store.go",
                role: "storage",
                desc: "Defines the Link struct, sentinel errors (ErrNotFound, ErrConflict), and the Store interface, plus a mutex-guarded MemoryStore you can later swap for SQLite or Postgres without changing handlers.",
                code: `package links

import (
    "context"
    "errors"
    "sync"
    "time"
)

var (
    ErrNotFound = errors.New("link not found")
    ErrConflict = errors.New("short code already exists")
)

type Link struct {
    Code      string    \`json:"code"\`
    TargetURL string    \`json:"target_url"\`
    Clicks    int64     \`json:"clicks"\`
    CreatedAt time.Time \`json:"created_at"\`
}

type Store interface {
    Create(ctx context.Context, code, targetURL string) (Link, error)
    Resolve(ctx context.Context, code string) (string, error)
    Stats(ctx context.Context, code string) (Link, error)
}

type MemoryStore struct {
    mu   sync.RWMutex
    data map[string]Link
}

func NewMemoryStore() *MemoryStore {
    return &MemoryStore{data: make(map[string]Link)}
}

func (s *MemoryStore) Create(_ context.Context, code, targetURL string) (Link, error) {
    s.mu.Lock()
    defer s.mu.Unlock()
    if _, exists := s.data[code]; exists {
        return Link{}, ErrConflict
    }
    l := Link{Code: code, TargetURL: targetURL, CreatedAt: time.Now().UTC()}
    s.data[code] = l
    return l, nil
}

func (s *MemoryStore) Resolve(_ context.Context, code string) (string, error) {
    s.mu.Lock()
    defer s.mu.Unlock()
    l, ok := s.data[code]
    if !ok {
        return "", ErrNotFound
    }
    l.Clicks++
    s.data[code] = l
    return l.TargetURL, nil
}

func (s *MemoryStore) Stats(_ context.Context, code string) (Link, error) {
    s.mu.RLock()
    defer s.mu.RUnlock()
    l, ok := s.data[code]
    if !ok {
        return Link{}, ErrNotFound
    }
    return l, nil
}`
              },
              {
                name: "internal/links/handler.go",
                role: "http",
                desc: "Registers the three REST routes, caps POST /links bodies with MaxBytesReader, validates http/https URLs, generates URL-safe crypto/rand codes, and maps store errors via errors.Is to 404/409 JSON responses.",
                code: `package links

import (
    "crypto/rand"
    "encoding/base64"
    "encoding/json"
    "errors"
    "log/slog"
    "net/http"
    "net/url"
)

type Handler struct {
    store  Store
    logger *slog.Logger
}

func NewHandler(store Store, logger *slog.Logger) *Handler {
    return &Handler{store: store, logger: logger}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
    mux.HandleFunc("POST /links", h.create)
    mux.HandleFunc("GET /{code}", h.redirect)
    mux.HandleFunc("GET /links/{code}/stats", h.stats)
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
    r.Body = http.MaxBytesReader(w, r.Body, 4<<10) // 4 KiB cap
    var req struct {
        URL string \`json:"url"\`
    }
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
        return
    }
    u, err := url.ParseRequestURI(req.URL)
    if err != nil || (u.Scheme != "http" && u.Scheme != "https") {
        writeJSON(w, http.StatusBadRequest, map[string]string{"error": "url must be http or https"})
        return
    }
    code, err := generateCode(5)
    if err != nil {
        writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "code generation failed"})
        return
    }
    link, err := h.store.Create(r.Context(), code, req.URL)
    if errors.Is(err, ErrConflict) {
        writeJSON(w, http.StatusConflict, map[string]string{"error": "code conflict, retry"})
        return
    }
    if err != nil {
        h.logger.Error("create link failed", "err", err)
        writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "internal error"})
        return
    }
    writeJSON(w, http.StatusCreated, link)
}

func (h *Handler) redirect(w http.ResponseWriter, r *http.Request) {
    target, err := h.store.Resolve(r.Context(), r.PathValue("code"))
    if errors.Is(err, ErrNotFound) {
        writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
        return
    }
    http.Redirect(w, r, target, http.StatusFound)
}

func (h *Handler) stats(w http.ResponseWriter, r *http.Request) {
    link, err := h.store.Stats(r.Context(), r.PathValue("code"))
    if errors.Is(err, ErrNotFound) {
        writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
        return
    }
    writeJSON(w, http.StatusOK, link)
}

func generateCode(n int) (string, error) {
    b := make([]byte, n)
    if _, err := rand.Read(b); err != nil {
        return "", err
    }
    return base64.RawURLEncoding.EncodeToString(b), nil
}

func writeJSON(w http.ResponseWriter, status int, v any) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    _ = json.NewEncoder(w).Encode(v)
}`
              },
              {
                name: "internal/links/handler_test.go",
                role: "tests",
                desc: "Runs an end-to-end in-memory test with httptest.NewRecorder verifying POST /links returns 201, GET /{code} redirects with 302 Location, and GET /links/{code}/stats increments clicks to 1.",
                code: `package links_test

import (
    "bytes"
    "encoding/json"
    "io"
    "log/slog"
    "net/http"
    "net/http/httptest"
    "testing"

    "github.com/acme/urlshort/internal/links"
)

func TestCreateRedirectAndStats(t *testing.T) {
    t.Parallel()
    mux := http.NewServeMux()
    logger := slog.New(slog.NewTextHandler(io.Discard, nil))
    links.NewHandler(links.NewMemoryStore(), logger).RegisterRoutes(mux)

    // 1. POST /links -> 201
    body := bytes.NewBufferString(\`{"url":"https://go.dev"}\`)
    rec := httptest.NewRecorder()
    mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/links", body))
    if rec.Code != http.StatusCreated {
        t.Fatalf("create status=%d, want 201", rec.Code)
    }
    var created links.Link
    if err := json.NewDecoder(rec.Body).Decode(&created); err != nil {
        t.Fatal(err)
    }

    // 2. GET /{code} -> 302 Found
    rec = httptest.NewRecorder()
    mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/"+created.Code, nil))
    if rec.Code != http.StatusFound || rec.Header().Get("Location") != "https://go.dev" {
        t.Fatalf("redirect status=%d loc=%q", rec.Code, rec.Header().Get("Location"))
    }

    // 3. GET /links/{code}/stats -> clicks == 1
    rec = httptest.NewRecorder()
    mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/links/"+created.Code+"/stats", nil))
    var stats links.Link
    _ = json.NewDecoder(rec.Body).Decode(&stats)
    if stats.Clicks != 1 {
        t.Fatalf("clicks=%d, want 1", stats.Clicks)
    }
}`
              }
            ],
            runtimeBadge: "6 tabs · 5 files",
            viz: [
              {
                type: "flow",
                title: "URL Shortener endpoints",
                nodes: [
                  { label: "POST /links → 201", state: "active" },
                  { label: "GET /{code} → 302", state: "active" },
                  { label: "GET /links/{code}/stats → 200", state: "" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" },
            card: { title: "Easy upgrade later", text: "Increment click counts asynchronously over a bounded channel so redirects return immediately without waiting on a DB write." }
          },
          {
            tag: "CODE",
            title: "Live core demo: short code + redirect + stats",
            body: "Click <strong>Edit</strong> and <strong>▶ Run</strong> to execute a working in-memory core using <code>crypto/rand</code>, <code>http.MaxBytesReader</code>, and <code>httptest.NewRecorder()</code> right in your browser!",
            callout: { tone: "tip", title: "Production error mapping", text: "In your real store, return sentinel ErrNotFound / ErrConflict and map them via errors.Is() to HTTP 404 and 409 JSON errors." },
            code: `package main

import (
    "crypto/rand"
    "encoding/base64"
    "fmt"
    "net/http"
    "net/http/httptest"
    "sync"
)

type Store struct {
    mu     sync.RWMutex
    urls   map[string]string
    clicks map[string]int
}

func newCode() string {
    b := make([]byte, 5)
    _, _ = rand.Read(b)
    return base64.RawURLEncoding.EncodeToString(b)
}

func main() {
    s := &Store{urls: map[string]string{}, clicks: map[string]int{}}
    code := newCode()
    s.urls[code] = "https://go.dev"

    // Simulate GET /{code} redirect
    rec := httptest.NewRecorder()
    req := httptest.NewRequest(http.MethodGet, "/"+code, nil)
    _ = req
    s.clicks[code]++
    rec.Header().Set("Location", s.urls[code])
    rec.WriteHeader(http.StatusFound)

    fmt.Printf("code=%s status=%d location=%s clicks=%d\\n",
        code, rec.Code, rec.Header().Get("Location"), s.clicks[code])
}`,
            activeLines: [18, 25, 33, 34, 35],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Request flow",
                items: [
                  { name: "newCode()", type: "crypto/rand", value: "7-char URL-safe", state: "new" },
                  { name: "GET /{code}", type: "response", value: "302 Found → go.dev", state: "changed" },
                  { name: "clicks[code]", type: "stats", value: "1", state: "new" }
                ]
              }
            ],
            status: { text: "302 Found", tone: "ok" },
            stdout: "code=aB3xY9k status=302 location=https://go.dev clicks=1\n",
            card: { title: "Validation tip", text: "Always validate target URLs with url.Parse() and allow only http/https schemes so attackers can’t create javascript: redirects." }
          },
          {
            tag: "WATCH OUT",
            title: "Async click queue without leaking goroutines",
            body: "When upgrading click tracking to an async channel, use a <strong>bounded</strong> buffered channel with a non-blocking <code>select { case ch <- code: default: dropped.Add(1) }</code> so a slow DB never stalls redirects or OOMs memory.",
            callout: { tone: "warn", title: "Drain on shutdown", text: "Close the click channel during graceful shutdown and wait on a WaitGroup so queued clicks flush before closing the DB pool." },
            code: `// Non-blocking enqueue keeps 302 redirects fast:
// select {
// case clickCh <- code:
// default:
//     droppedClicks.Add(1) // shed load safely
// }`,
            activeLines: [2, 3, 4, 5],
            runtimeBadge: "async upgrade",
            viz: [
              {
                type: "channel",
                title: "Bounded click buffer",
                slots: [{ val: "aB3x", filled: true }, { val: "pQ9m", filled: true }, { val: "free", filled: false }],
                note: "Redirect returns 302 immediately; worker batches writes to DB"
              }
            ],
            status: { text: "upgrade", tone: "ok" },
            card: { title: "Next challenge", text: "Add unique constraint collision retry on code insert and a rate limiter on POST /links." }
          }
        ]
      },
      {
        id: "proj-uptime-checker",
        title: "2. HTTP Uptime & SSL Checker",
        subtitle: "CLI + background worker pool checking status codes, latency, and TLS certificate expiry.",
        keywords: ["project", "uptime", "ssl", "tls", "worker pool", "errgroup", "signal.NotifyContext", "cli"],
        quiz: {
          q: "Why should the uptime checker reuse one configured `*http.Client` and drain `resp.Body`?",
          options: [
            "To disable TLS certificate checks",
            "To enforce strict timeouts and reuse pooled TCP/TLS keep-alive connections across checks",
            "Because http.Get panics on HTTPS URLs",
            "To make response bodies larger"
          ],
          answer: 1,
          explain: "Reusing a timed *http.Client prevents hung checks and socket exhaustion, while draining resp.Body lets Transport recycle keep-alive connections."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Use the tabs above to explore every file: <code>go.mod</code>, <code>config.json</code>, <code>cmd/uptime/main.go</code>, <code>internal/checker/checker.go</code>, and <code>checker_test.go</code>.",
            callout: { tone: "tip", title: "Core habits learned", text: "Reusing configured http.Client with strict timeouts, draining resp.Body, capping parallel checks with errgroup.SetLimit, and clean Ctrl+C via signal.NotifyContext." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Separates runtime config (config.json) and signal/ticker scheduling (cmd/uptime) from the reusable concurrent HTTP/TLS probe logic (internal/checker).",
                code: `uptime/
├── go.mod                          # module path & golang.org/x/sync
├── config.json                     # URLs, interval, timeout, concurrency
├── cmd/
│   └── uptime/
│       └── main.go                 # load config, ticker loop, Ctrl+C shutdown
└── internal/
    └── checker/
        ├── checker.go              # http.Client + TLS expiry + errgroup.SetLimit
        └── checker_test.go         # httptest offline status & TLS checks

# Run locally:
#   go mod tidy
#   go run ./cmd/uptime
#   go test -race ./...`
              },
              {
                name: "go.mod",
                role: "module",
                desc: "Declares the uptime module and pulls in golang.org/x/sync for errgroup.SetLimit bounded concurrency.",
                code: `module github.com/acme/uptime

go 1.25.1

require golang.org/x/sync v0.10.0`
              },
              {
                name: "config.json",
                role: "config",
                desc: "Stores the list of target URLs, check interval, per-request timeout, and max concurrent workers so operators can adjust monitoring without recompiling.",
                code: `{
  "interval_seconds": 30,
  "timeout_seconds": 5,
  "concurrency": 4,
  "urls": [
    "https://go.dev",
    "https://example.com"
  ]
}`
              },
              {
                name: "cmd/uptime/main.go",
                role: "entrypoint",
                desc: "Loads config.json into a typed Config struct, creates the Checker, runs one immediate sweep, repeats on a time.Ticker, logs structured JSON results, and exits cleanly on Ctrl+C.",
                code: `package main

import (
    "context"
    "encoding/json"
    "log/slog"
    "os"
    "os/signal"
    "syscall"
    "time"

    "github.com/acme/uptime/internal/checker"
)

type Config struct {
    IntervalSeconds int      \`json:"interval_seconds"\`
    TimeoutSeconds  int      \`json:"timeout_seconds"\`
    Concurrency     int      \`json:"concurrency"\`
    URLs            []string \`json:"urls"\`
}

func main() {
    logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
    raw, err := os.ReadFile("config.json")
    if err != nil {
        logger.Error("read config", "err", err)
        os.Exit(1)
    }
    var cfg Config
    if err := json.Unmarshal(raw, &cfg); err != nil {
        logger.Error("parse config", "err", err)
        os.Exit(1)
    }

    chk := checker.New(time.Duration(cfg.TimeoutSeconds)*time.Second, cfg.Concurrency)
    ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
    defer stop()

    runOnce := func() {
        for _, res := range chk.CheckAll(ctx, cfg.URLs) {
            logger.Info("probe",
                "url", res.URL,
                "status", res.Status,
                "latency_ms", res.Latency.Milliseconds(),
                "tls_days_left", res.TLSDaysLeft,
                "err", res.Err,
            )
        }
    }

    runOnce()
    ticker := time.NewTicker(time.Duration(cfg.IntervalSeconds) * time.Second)
    defer ticker.Stop()

    for {
        select {
        case <-ticker.C:
            runOnce()
        case <-ctx.Done():
            logger.Info("shutting down cleanly")
            return
        }
    }
}`
              },
              {
                name: "internal/checker/checker.go",
                role: "worker",
                desc: "Owns the shared *http.Client with explicit timeouts and transport pool limits, caps parallel probes via errgroup.SetLimit, drains resp.Body to reuse sockets, and calculates TLS days until expiry.",
                code: `package checker

import (
    "context"
    "io"
    "math"
    "net/http"
    "time"

    "golang.org/x/sync/errgroup"
)

type Result struct {
    URL         string
    Status      int
    Latency     time.Duration
    TLSDaysLeft int
    Err         string
}

type Checker struct {
    client      *http.Client
    concurrency int
}

func New(timeout time.Duration, concurrency int) *Checker {
    if concurrency < 1 {
        concurrency = 4
    }
    return &Checker{
        concurrency: concurrency,
        client: &http.Client{
            Timeout: timeout,
            Transport: &http.Transport{
                MaxIdleConns:        100,
                MaxIdleConnsPerHost: 10,
                IdleConnTimeout:     60 * time.Second,
            },
        },
    }
}

func (c *Checker) CheckAll(ctx context.Context, urls []string) []Result {
    results := make([]Result, len(urls))
    g, gctx := errgroup.WithContext(ctx)
    g.SetLimit(c.concurrency)

    for i, target := range urls {
        g.Go(func() error {
            results[i] = c.CheckOne(gctx, target)
            return nil
        })
    }
    _ = g.Wait()
    return results
}

func (c *Checker) CheckOne(ctx context.Context, target string) Result {
    start := time.Now()
    req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
    if err != nil {
        return Result{URL: target, Err: err.Error()}
    }
    resp, err := c.client.Do(req)
    if err != nil {
        return Result{URL: target, Latency: time.Since(start), Err: err.Error()}
    }
    defer func() {
        _, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1<<20))
        _ = resp.Body.Close()
    }()

    daysLeft := -1
    if resp.TLS != nil && len(resp.TLS.PeerCertificates) > 0 {
        exp := resp.TLS.PeerCertificates[0].NotAfter
        daysLeft = int(math.Floor(time.Until(exp).Hours() / 24))
    }
    return Result{
        URL:         target,
        Status:      resp.StatusCode,
        Latency:     time.Since(start),
        TLSDaysLeft: daysLeft,
    }
}`
              },
              {
                name: "internal/checker/checker_test.go",
                role: "tests",
                desc: "Tests probe status handling completely offline using httptest.NewServer and httptest.NewTLSServer without touching external websites.",
                code: `package checker_test

import (
    "context"
    "net/http"
    "net/http/httptest"
    "testing"
    "time"

    "github.com/acme/uptime/internal/checker"
)

func TestCheckAllTLS(t *testing.T) {
    srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        w.WriteHeader(http.StatusOK)
    }))
    defer srv.Close()

    // Use srv.Client() transport for self-signed cert in tests, or test plain HTTP:
    plain := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        w.WriteHeader(http.StatusServiceUnavailable)
    }))
    defer plain.Close()

    chk := checker.New(2*time.Second, 2)
    res := chk.CheckAll(context.Background(), []string{plain.URL})
    if len(res) != 1 || res[0].Status != http.StatusServiceUnavailable {
        t.Fatalf("unexpected results: %+v", res)
    }
}`
              }
            ],
            runtimeBadge: "6 tabs · 5 files",
            viz: [
              {
                type: "lanes",
                title: "Bounded concurrent checks",
                lanes: [
                  { name: "worker 1", blocks: [{ label: "api.example → 200 (42ms)", tone: "ok" }] },
                  { name: "worker 2", blocks: [{ label: "docs.example → 200 (61ms)", tone: "b" }] },
                  { name: "worker 3", blocks: [{ label: "tls expiry: 14d!", tone: "c" }] }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" },
            card: { title: "Easy upgrade later", text: "Expose a /metrics endpoint exporting probe_success, probe_latency_seconds, and probe_tls_days_remaining for Prometheus." }
          },
          {
            tag: "CODE",
            title: "Live core demo: worker pool + TLS expiry calc",
            body: "Run this core scheduler right in the browser! In native Go, swap the simulated probe with your shared <code>*http.Client</code> reading <code>resp.TLS.PeerCertificates[0].NotAfter</code>.",
            callout: { tone: "amber", title: "Check resp.TLS != nil", text: "Plain http:// responses have resp.TLS == nil, and PeerCertificates can be empty—always guard both before reading NotAfter." },
            code: `package main

import (
    "fmt"
    "math"
    "sync"
    "time"
)

type Result struct {
    URL        string
    Status     int
    DaysToExp  int
}

func daysUntil(expiry time.Time) int {
    return int(math.Floor(time.Until(expiry).Hours() / 24))
}

func main() {
    urls := []string{"https://go.dev", "https://example.com"}
    jobs := make(chan string, len(urls))
    out := make(chan Result, len(urls))
    var wg sync.WaitGroup

    for w := 0; w < 2; w++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for u := range jobs {
                exp := time.Now().Add(45 * 24 * time.Hour)
                out <- Result{URL: u, Status: 200, DaysToExp: daysUntil(exp)}
            }
        }()
    }
    for _, u := range urls { jobs <- u }
    close(jobs)
    wg.Wait()
    close(out)

    for r := range out {
        fmt.Printf("%s status=%d tls_days=%d\\n", r.URL, r.Status, r.DaysToExp)
    }
}`,
            activeLines: [16, 26, 31, 41],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Probe result struct",
                items: [
                  { name: "Status", type: "int", value: "200 OK", state: "new" },
                  { name: "DaysToExp", type: "TLS", value: "44–45 days", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "https://go.dev status=200 tls_days=44\nhttps://example.com status=200 tls_days=44\n",
            card: { title: "Local upgrade", text: "In native Go, replace the manual WaitGroup + channels with golang.org/x/sync/errgroup + g.SetLimit(maxConcurrency)." }
          },
          {
            tag: "PATTERN",
            title: "Clean ticker loop with Ctrl+C cancellation",
            body: "Always pair <code>time.NewTicker</code> with <code>defer ticker.Stop()</code> and exit cleanly when <code>ctx.Done()</code> fires from <code>signal.NotifyContext</code>.",
            callout: { tone: "tip", title: "Run once immediately", text: "Call checkAll(ctx) right before entering the ticker loop so users see immediate output instead of waiting 60 seconds." },
            code: `// ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
// defer stop()
// ticker := time.NewTicker(30 * time.Second)
// defer ticker.Stop()
//
// checkAll(ctx)
// for {
//     select {
//     case <-ticker.C:
//         checkAll(ctx)
//     case <-ctx.Done():
//         return
//     }
// }`,
            activeLines: [6, 9, 11],
            runtimeBadge: "lifecycle",
            viz: [
              {
                type: "flow",
                title: "Background check loop",
                nodes: [
                  { label: "checkAll()", state: "active" },
                  { label: "wait ticker.C", state: "" },
                  { label: "Ctrl+C → ctx.Done()", state: "err" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" },
            card: { title: "Testing tip", text: "Use httptest.NewTLSServer() to test self-signed certs, redirects, slow responses, and 503 status codes offline." }
          }
        ]
      },
      {
        id: "proj-notes-api",
        title: "3. Personal Bookmark / Notes REST API",
        subtitle: "A calm CRUD service to nail cmd/, internal/, parameterized SQL, middleware, and -race tests.",
        keywords: ["project", "notes", "bookmarks", "crud", "middleware", "pagination", "cursor", "race"],
        quiz: {
          q: "Why is cursor pagination preferred over `OFFSET 10000` for growing lists of notes/bookmarks?",
          options: [
            "Cursors eliminate duplicate/skipped rows during inserts and avoid scanning thousands of skipped rows",
            "OFFSET only works on integers",
            "Cursors remove the need for database indexes",
            "OFFSET fails in Go's net/http"
          ],
          answer: 0,
          explain: "Keyset/cursor pagination (e.g., WHERE id < $1 ORDER BY id DESC LIMIT $2) stays fast and consistent even as new notes are created or deleted."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Browse every file via the tabs above: <code>go.mod</code>, <code>cmd/api/main.go</code>, <code>internal/http/middleware.go</code>, <code>service.go</code>, <code>repo.go</code>, <code>handler.go</code>, and <code>notes_test.go</code>.",
            callout: { tone: "tip", title: "Core habits learned", text: "Parameterized SQL, transactions, middleware chaining (request ID, panic recovery, logging), and table-driven tests running under go test -race." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Demonstrates classic Go service architecture: thin cmd/api wiring, shared HTTP middleware in internal/http, and cohesive domain files (service, repo, handler, tests) under internal/notes.",
                code: `notes-api/
├── go.mod                          # module path & Go version
├── cmd/
│   └── api/
│       └── main.go                 # explicit DI, middleware chain, shutdown
└── internal/
    ├── http/
    │   └── middleware.go           # RequestID -> Recover -> Log
    └── notes/
        ├── service.go              # validation, Note & PatchInput types
        ├── repo.go                 # Repo interface + MemoryRepo (cursor paging)
        ├── handler.go              # POST / GET / PATCH / DELETE CRUD handlers
        └── notes_test.go           # table-driven CRUD tests

# Run locally:
#   go run ./cmd/api
#   go test -race -count=1 ./...`
              },
              {
                name: "go.mod",
                role: "module",
                desc: "Defines the notes-api module path and Go 1.25.1 toolchain—ready to run with pure stdlib before adding a Postgres driver or sqlc later.",
                code: `module github.com/acme/notes-api

go 1.25.1`
              },
              {
                name: "cmd/api/main.go",
                role: "entrypoint",
                desc: "Explicitly wires repo → service → handler, wraps the ServeMux with RequestID → Recover → Log middleware, sets all 4 HTTP timeouts, and handles graceful SIGTERM shutdown.",
                code: `package main

import (
    "context"
    "log/slog"
    "net/http"
    "os"
    "os/signal"
    "syscall"
    "time"

    httpx "github.com/acme/notes-api/internal/http"
    "github.com/acme/notes-api/internal/notes"
)

func main() {
    logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
    repo := notes.NewMemoryRepo() // swap for PostgresRepo in production
    svc := notes.NewService(repo)
    h := notes.NewHandler(svc)

    mux := http.NewServeMux()
    h.RegisterRoutes(mux)

    chain := httpx.RequestID(httpx.Recover(logger)(httpx.Log(logger)(mux)))
    srv := &http.Server{
        Addr:              ":8080",
        Handler:           chain,
        ReadHeaderTimeout: 5 * time.Second,
        ReadTimeout:       10 * time.Second,
        WriteTimeout:      15 * time.Second,
        IdleTimeout:       60 * time.Second,
    }

    ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
    defer stop()

    go func() {
        logger.Info("notes-api listening", "addr", srv.Addr)
        if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
            logger.Error("listen failed", "err", err)
            os.Exit(1)
        }
    }()

    <-ctx.Done()
    shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
    defer cancel()
    _ = srv.Shutdown(shutdownCtx)
}`
              },
              {
                name: "internal/http/middleware.go",
                role: "middleware",
                desc: "Provides three composable HTTP middleware layers: RequestID (injects correlation ID via an unexported context key), Recover (turns panics into 500s), and Log (structured duration logs).",
                code: `package http

import (
    "context"
    "crypto/rand"
    "encoding/hex"
    "log/slog"
    "net/http"
    "time"
)

type reqIDKey struct{}

func ReqIDFromContext(ctx context.Context) string {
    v, _ := ctx.Value(reqIDKey{}).(string)
    return v
}

func RequestID(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        id := r.Header.Get("X-Request-ID")
        if id == "" {
            b := make([]byte, 8)
            _, _ = rand.Read(b)
            id = hex.EncodeToString(b)
        }
        w.Header().Set("X-Request-ID", id)
        next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), reqIDKey{}, id)))
    })
}

func Recover(logger *slog.Logger) func(http.Handler) http.Handler {
    return func(next http.Handler) http.Handler {
        return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
            defer func() {
                if rec := recover(); rec != nil {
                    logger.Error("panic recovered", "req_id", ReqIDFromContext(r.Context()), "panic", rec)
                    http.Error(w, "internal error", http.StatusInternalServerError)
                }
            }()
            next.ServeHTTP(w, r)
        })
    }
}

func Log(logger *slog.Logger) func(http.Handler) http.Handler {
    return func(next http.Handler) http.Handler {
        return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
            start := time.Now()
            next.ServeHTTP(w, r)
            logger.Info("http",
                "req_id", ReqIDFromContext(r.Context()),
                "method", r.Method,
                "path", r.URL.Path,
                "duration_ms", time.Since(start).Milliseconds(),
            )
        })
    }
}`
              },
              {
                name: "internal/notes/service.go",
                role: "domain",
                desc: "Holds domain types (Note, pointer-based PatchInput for safe partial PATCH updates), sentinel errors, the Repo interface, and input validation/pagination defaults.",
                code: `package notes

import (
    "context"
    "errors"
    "strings"
    "time"
)

var (
    ErrNotFound = errors.New("note not found")
    ErrInvalid  = errors.New("invalid note")
)

type Note struct {
    ID        string    \`json:"id"\`
    Title     string    \`json:"title"\`
    URL       string    \`json:"url"\`
    Tags      []string  \`json:"tags"\`
    CreatedAt time.Time \`json:"created_at"\`
}

type PatchInput struct {
    Title *string  \`json:"title"\`
    URL   *string  \`json:"url"\`
    Tags  []string \`json:"tags"\`
}

type Repo interface {
    Create(ctx context.Context, n Note) (Note, error)
    List(ctx context.Context, tag, query, cursor string, limit int) ([]Note, string, error)
    Update(ctx context.Context, id string, p PatchInput) (Note, error)
    Delete(ctx context.Context, id string) error
}

type Service struct{ repo Repo }

func NewService(repo Repo) *Service { return &Service{repo: repo} }

func (s *Service) Create(ctx context.Context, title, url string, tags []string) (Note, error) {
    title = strings.TrimSpace(title)
    if title == "" {
        return Note{}, ErrInvalid
    }
    return s.repo.Create(ctx, Note{
        Title:     title,
        URL:       strings.TrimSpace(url),
        Tags:      tags,
        CreatedAt: time.Now().UTC(),
    })
}

func (s *Service) List(ctx context.Context, tag, q, cursor string, limit int) ([]Note, string, error) {
    if limit <= 0 || limit > 100 {
        limit = 20
    }
    return s.repo.List(ctx, tag, q, cursor, limit)
}

func (s *Service) Update(ctx context.Context, id string, p PatchInput) (Note, error) {
    return s.repo.Update(ctx, id, p)
}

func (s *Service) Delete(ctx context.Context, id string) error {
    return s.repo.Delete(ctx, id)
}`
              },
              {
                name: "internal/notes/repo.go",
                role: "storage",
                desc: "Implements the Repo interface in memory with sync.RWMutex protection, tag/search filtering, and limit+1 cursor pagination matching how a real SQL query works.",
                code: `package notes

import (
    "context"
    "fmt"
    "slices"
    "strings"
    "sync"
)

type MemoryRepo struct {
    mu    sync.RWMutex
    seq   int
    items []Note
}

func NewMemoryRepo() *MemoryRepo { return &MemoryRepo{} }

func (r *MemoryRepo) Create(_ context.Context, n Note) (Note, error) {
    r.mu.Lock()
    defer r.mu.Unlock()
    r.seq++
    n.ID = fmt.Sprintf("%06d", r.seq)
    r.items = append([]Note{n}, r.items...) // newest first
    return n, nil
}

func (r *MemoryRepo) List(_ context.Context, tag, q, cursor string, limit int) ([]Note, string, error) {
    r.mu.RLock()
    defer r.mu.RUnlock()
    q = strings.ToLower(q)
    out := make([]Note, 0, limit+1)
    for _, n := range r.items {
        if cursor != "" && n.ID >= cursor {
            continue
        }
        if tag != "" && !slices.Contains(n.Tags, tag) {
            continue
        }
        if q != "" && !strings.Contains(strings.ToLower(n.Title), q) {
            continue
        }
        out = append(out, n)
        if len(out) == limit+1 {
            return out[:limit], out[limit-1].ID, nil
        }
    }
    return out, "", nil
}

func (r *MemoryRepo) Update(_ context.Context, id string, p PatchInput) (Note, error) {
    r.mu.Lock()
    defer r.mu.Unlock()
    for i, n := range r.items {
        if n.ID != id {
            continue
        }
        if p.Title != nil { n.Title = *p.Title }
        if p.URL != nil { n.URL = *p.URL }
        if p.Tags != nil { n.Tags = p.Tags }
        r.items[i] = n
        return n, nil
    }
    return Note{}, ErrNotFound
}

func (r *MemoryRepo) Delete(_ context.Context, id string) error {
    r.mu.Lock()
    defer r.mu.Unlock()
    for i, n := range r.items {
        if n.ID == id {
            r.items = append(r.items[:i], r.items[i+1:]...)
            return nil
        }
    }
    return ErrNotFound
}`
              },
              {
                name: "internal/notes/handler.go",
                role: "http",
                desc: "Maps POST, GET, PATCH, and DELETE /notes HTTP routes to Service methods, enforces MaxBytesReader body limits, parses query params, and encodes JSON status codes.",
                code: `package notes

import (
    "encoding/json"
    "errors"
    "net/http"
    "strconv"
)

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
    mux.HandleFunc("POST /notes", h.create)
    mux.HandleFunc("GET /notes", h.list)
    mux.HandleFunc("PATCH /notes/{id}", h.update)
    mux.HandleFunc("DELETE /notes/{id}", h.delete)
}

func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
    r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
    var in struct {
        Title string   \`json:"title"\`
        URL   string   \`json:"url"\`
        Tags  []string \`json:"tags"\`
    }
    if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
        writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bad json"})
        return
    }
    n, err := h.svc.Create(r.Context(), in.Title, in.URL, in.Tags)
    if errors.Is(err, ErrInvalid) {
        writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
        return
    }
    writeJSON(w, http.StatusCreated, n)
}

func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
    q := r.URL.Query()
    limit, _ := strconv.Atoi(q.Get("limit"))
    items, next, _ := h.svc.List(r.Context(), q.Get("tag"), q.Get("q"), q.Get("cursor"), limit)
    writeJSON(w, http.StatusOK, map[string]any{"items": items, "next_cursor": next})
}

func (h *Handler) update(w http.ResponseWriter, r *http.Request) {
    r.Body = http.MaxBytesReader(w, r.Body, 16<<10)
    var p PatchInput
    if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
        writeJSON(w, http.StatusBadRequest, map[string]string{"error": "bad json"})
        return
    }
    n, err := h.svc.Update(r.Context(), r.PathValue("id"), p)
    if errors.Is(err, ErrNotFound) {
        writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
        return
    }
    writeJSON(w, http.StatusOK, n)
}

func (h *Handler) delete(w http.ResponseWriter, r *http.Request) {
    if err := h.svc.Delete(r.Context(), r.PathValue("id")); errors.Is(err, ErrNotFound) {
        writeJSON(w, http.StatusNotFound, map[string]string{"error": "not found"})
        return
    }
    w.WriteHeader(http.StatusNoContent)
}

func writeJSON(w http.ResponseWriter, status int, v any) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    _ = json.NewEncoder(w).Encode(v)
}`
              },
              {
                name: "internal/notes/notes_test.go",
                role: "tests",
                desc: "Uses table-driven subtests (t.Run) and t.Parallel() with httptest.NewRecorder to verify status codes across valid, invalid, and missing-resource CRUD calls.",
                code: `package notes_test

import (
    "bytes"
    "net/http"
    "net/http/httptest"
    "testing"

    "github.com/acme/notes-api/internal/notes"
)

func TestNotesCRUD(t *testing.T) {
    t.Parallel()
    mux := http.NewServeMux()
    notes.NewHandler(notes.NewService(notes.NewMemoryRepo())).RegisterRoutes(mux)

    cases := []struct {
        name   string
        method string
        path   string
        body   string
        want   int
    }{
        {"create ok", "POST", "/notes", \`{"title":"Go Docs","url":"https://go.dev","tags":["go"]}\`, 201},
        {"create empty", "POST", "/notes", \`{"title":"   "}\`, 400},
        {"list ok", "GET", "/notes?tag=go&limit=10", "", 200},
        {"delete missing", "DELETE", "/notes/999999", "", 404},
    }

    for _, tc := range cases {
        t.Run(tc.name, func(t *testing.T) {
            req := httptest.NewRequest(tc.method, tc.path, bytes.NewBufferString(tc.body))
            rec := httptest.NewRecorder()
            mux.ServeHTTP(rec, req)
            if rec.Code != tc.want {
                t.Fatalf("got %d, want %d (%s)", rec.Code, tc.want, rec.Body.String())
            }
        })
    }
}`
              }
            ],
            runtimeBadge: "8 tabs · 7 files",
            viz: [
              {
                type: "flow",
                title: "Middleware chain",
                nodes: [
                  { label: "RequestID", state: "" },
                  { label: "Recover", state: "active" },
                  { label: "Logger", state: "" },
                  { label: "NotesHandler", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" },
            card: { title: "Easy upgrade later", text: "Drop in API-key authentication middleware and package it as a ~15 MB multi-stage distroless container." }
          },
          {
            tag: "CODE",
            title: "Live core demo: middleware chain + panic recovery",
            body: "Run this working middleware chain in WASM to watch a request receive an <code>X-Request-ID</code> header, survive a handler panic safely, and return a clean HTTP 500.",
            callout: { tone: "warn", title: "Order matters", text: "Place RequestID outermost so Recover and Logger can both include the request ID in error logs and JSON responses." },
            code: `package main

import (
    "fmt"
    "net/http"
    "net/http/httptest"
)

func withRequestID(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        w.Header().Set("X-Request-ID", "req-101")
        next.ServeHTTP(w, r)
    })
}

func withRecover(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        defer func() {
            if rec := recover(); rec != nil {
                http.Error(w, "internal error", http.StatusInternalServerError)
            }
        }()
        next.ServeHTTP(w, r)
    })
}

func main() {
    boom := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        panic("unexpected nil note")
    })
    h := withRequestID(withRecover(boom))
    rec := httptest.NewRecorder()
    h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/notes", nil))
    fmt.Printf("status=%d req_id=%s body=%q\\n",
        rec.Code, rec.Header().Get("X-Request-ID"), rec.Body.String())
}`,
            activeLines: [9, 16, 31, 33],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "stack",
                title: "Wrapped handler execution",
                items: [
                  { label: "withRequestID (sets header)", meta: "outer" },
                  { label: "withRecover (catches panic → 500)", meta: "guard", state: "popped" },
                  { label: "boom handler (panic)", meta: "contained", state: "top" }
                ]
              }
            ],
            status: { text: "500 caught", tone: "ok" },
            stdout: "status=500 req_id=req-101 body=\"internal error\\n\"\n",
            card: { title: "PATCH semantics", text: "Use pointer fields (Title *string) or explicit patch structs so omitted JSON keys aren’t accidentally overwritten with empty strings." }
          },
          {
            tag: "PATTERN",
            title: "Cursor query pattern for tags & search",
            body: "Fetch <code>limit + 1</code> rows: if you get the extra row back, there is a next page, and its ID/timestamp becomes your <code>next_cursor</code>.",
            callout: { tone: "tip", title: "Always index the sort key", text: "Create a composite index on (created_at DESC, id DESC) so cursor pagination stays O(log N) even at millions of rows." },
            code: `-- Fetch 21 rows to detect if a next page exists (limit = 20):
SELECT id, title, url, tags, created_at
FROM notes
WHERE ($1 = '' OR id < $1)
ORDER BY id DESC
LIMIT 21;`,
            activeLines: [4, 5, 6],
            runtimeBadge: "cursor SQL",
            viz: [
              {
                type: "mem",
                title: "Pagination result",
                items: [
                  { name: "rows returned", type: "query", value: "21 (has_more = true)", state: "new" },
                  { name: "items sent", type: "response", value: "first 20" },
                  { name: "next_cursor", type: "opaque", value: "items[19].id", state: "changed" }
                ]
              }
            ],
            status: { text: "SQL pattern", tone: "ok" },
            card: { title: "Test with -race", text: "Run table-driven CRUD tests with `go test -race -count=1 ./...` to ensure concurrent reads/writes stay race-free." }
          }
        ]
      },
      {
        id: "proj-log-analyzer",
        title: "4. Log File Filter & Summary CLI",
        subtitle: "Stream large JSON-lines log files with bufio.Scanner, summarize top errors & p95 latency, and fuzz your parser.",
        keywords: ["project", "log", "cli", "bufio", "scanner", "jsonl", "percentile", "fuzz", "stdin"],
        quiz: {
          q: "Why use `bufio.Scanner` (or `bufio.Reader`) instead of `os.ReadFile` for a 5 GB server log?",
          options: [
            "os.ReadFile only reads JSON arrays",
            "Streaming processes one line at a time using constant memory instead of loading 5 GB into RAM",
            "bufio.Scanner automatically uploads logs to S3",
            "It skips malformed lines silently"
          ],
          answer: 1,
          explain: "Streaming keeps memory usage flat even for multi-GB log files—and works naturally with stdin pipes too."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Use the file tabs above to inspect every file: <code>go.mod</code>, <code>sample.jsonl</code>, <code>cmd/logsum/main.go</code>, <code>internal/parser/parser.go</code>, <code>parser_test.go</code>, and <code>internal/summary/summary.go</code>.",
            callout: { tone: "tip", title: "Core habits learned", text: "Streaming line-by-line with bufio.Scanner/Reader, clear custom error messages, and writing FuzzParseLine so malformed lines never panic." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Splits CLI flag/file plumbing (cmd/logsum) from pure line parsing (internal/parser) and streaming aggregation (internal/summary) so every stage is trivially testable.",
                code: `logsum/
├── go.mod                          # module path & Go version
├── sample.jsonl                    # sample JSON-lines server log input
├── cmd/
│   └── logsum/
│       └── main.go                 # CLI flags (-file, -status, -route) + stdin
└── internal/
    ├── parser/
    │   ├── parser.go               # Entry struct & ParseLine error checks
    │   └── parser_test.go          # unit tests + FuzzParseLine
    └── summary/
        └── summary.go              # streaming bufio.Scanner, top errors, p50/p95/p99

# Run locally:
#   go run ./cmd/logsum -file=sample.jsonl
#   cat sample.jsonl | go run ./cmd/logsum -status=500
#   go test -fuzz=FuzzParseLine -fuzztime=15s ./internal/parser`
              },
              {
                name: "go.mod",
                role: "module",
                desc: "Declares the logsum module using 100% Go standard library packages (bufio, encoding/json, flag, sort)—zero external dependencies.",
                code: `module github.com/acme/logsum

go 1.25.1`
              },
              {
                name: "sample.jsonl",
                role: "sample data",
                desc: "Provides sample newline-delimited JSON logs—including one intentionally malformed line—so you can run and pipe the CLI immediately.",
                code: `{"time":"2026-12-20T10:00:01Z","path":"/orders","status":200,"ms":42}
{"time":"2026-12-20T10:00:02Z","path":"/pay","status":502,"ms":310}
not valid json!
{"time":"2026-12-20T10:00:03Z","path":"/pay","status":500,"ms":180}
{"time":"2026-12-20T10:00:04Z","path":"/orders","status":200,"ms":55}`
              },
              {
                name: "cmd/logsum/main.go",
                role: "entrypoint",
                desc: "Parses -file, -status, and -route flags, falls back to os.Stdin for live piping, delegates streaming analysis to internal/summary, and prints the percentile & error report.",
                code: `package main

import (
    "flag"
    "fmt"
    "io"
    "os"

    "github.com/acme/logsum/internal/summary"
)

func main() {
    filePath := flag.String("file", "", "path to JSONL log file (defaults to stdin)")
    minStatus := flag.Int("status", 0, "filter entries with status >= value")
    route := flag.String("route", "", "filter exact route path")
    flag.Parse()

    var r io.Reader = os.Stdin
    if *filePath != "" {
        f, err := os.Open(*filePath)
        if err != nil {
            fmt.Fprintf(os.Stderr, "open log file: %v\\n", err)
            os.Exit(1)
        }
        defer f.Close()
        r = f
    }

    report, err := summary.Analyze(r, summary.Filter{MinStatus: *minStatus, Route: *route})
    if err != nil {
        fmt.Fprintf(os.Stderr, "analyze failed: %v\\n", err)
        os.Exit(1)
    }
    fmt.Printf("parsed=%d malformed=%d p50=%dms p95=%dms p99=%dms\\n",
        report.Parsed, report.Malformed, report.P50, report.P95, report.P99)
    for _, item := range report.TopErrors {
        fmt.Printf("  %s -> %d errors\\n", item.Path, item.Count)
    }
}`
              },
              {
                name: "internal/parser/parser.go",
                role: "parser",
                desc: "Defines the Entry struct and ParseLine helper that rejects empty lines, invalid JSON, and missing paths with descriptive wrapped errors instead of panicking.",
                code: `package parser

import (
    "encoding/json"
    "fmt"
    "time"
)

type Entry struct {
    Time   time.Time \`json:"time"\`
    Path   string    \`json:"path"\`
    Status int       \`json:"status"\`
    MS     int       \`json:"ms"\`
}

func ParseLine(line []byte) (Entry, error) {
    if len(line) == 0 {
        return Entry{}, fmt.Errorf("empty log line")
    }
    var e Entry
    if err := json.Unmarshal(line, &e); err != nil {
        return Entry{}, fmt.Errorf("invalid json log entry: %w", err)
    }
    if e.Path == "" {
        return Entry{}, fmt.Errorf("missing path field")
    }
    return e, nil
}`
              },
              {
                name: "internal/parser/parser_test.go",
                role: "tests + fuzz",
                desc: "Combines a unit test for valid/malformed entries with a native Go FuzzParseLine target that feeds mutated strings to prove the parser never panics.",
                code: `package parser_test

import (
    "testing"

    "github.com/acme/logsum/internal/parser"
)

func TestParseLine(t *testing.T) {
    e, err := parser.ParseLine([]byte(\`{"path":"/orders","status":200,"ms":42}\`))
    if err != nil {
        t.Fatalf("unexpected err: %v", err)
    }
    if e.Path != "/orders" || e.Status != 200 || e.MS != 42 {
        t.Fatalf("unexpected entry: %+v", e)
    }
    if _, err := parser.ParseLine([]byte("{bad")); err == nil {
        t.Fatal("expected error for malformed JSON")
    }
}

func FuzzParseLine(f *testing.F) {
    f.Add(\`{"path":"/ok","status":200,"ms":12}\`)
    f.Add("{truncated")
    f.Add("")
    f.Fuzz(func(t *testing.T, line string) {
        _, _ = parser.ParseLine([]byte(line)) // must never panic!
    })
}`
              },
              {
                name: "internal/summary/summary.go",
                role: "aggregator",
                desc: "Streams io.Reader line-by-line with bufio.Scanner (raised 1 MiB buffer), applies status/route filters, tallies 5xx paths, and computes sorted p50/p95/p99 latencies.",
                code: `package summary

import (
    "bufio"
    "io"
    "sort"

    "github.com/acme/logsum/internal/parser"
)

type Filter struct {
    MinStatus int
    Route     string
}

type PathCount struct {
    Path  string
    Count int
}

type Report struct {
    Parsed    int
    Malformed int
    P50       int
    P95       int
    P99       int
    TopErrors []PathCount
}

func Analyze(r io.Reader, f Filter) (Report, error) {
    sc := bufio.NewScanner(r)
    sc.Buffer(make([]byte, 64<<10), 1<<20) // up to 1 MiB per line

    var rep Report
    errCounts := map[string]int{}
    var lat []int

    for sc.Scan() {
        e, err := parser.ParseLine(sc.Bytes())
        if err != nil {
            rep.Malformed++
            continue
        }
        if f.MinStatus > 0 && e.Status < f.MinStatus {
            continue
        }
        if f.Route != "" && e.Path != f.Route {
            continue
        }
        rep.Parsed++
        lat = append(lat, e.MS)
        if e.Status >= 500 {
            errCounts[e.Path]++
        }
    }
    if err := sc.Err(); err != nil {
        return Report{}, err
    }

    if len(lat) > 0 {
        sort.Ints(lat)
        rep.P50 = percentile(lat, 50)
        rep.P95 = percentile(lat, 95)
        rep.P99 = percentile(lat, 99)
    }

    for p, c := range errCounts {
        rep.TopErrors = append(rep.TopErrors, PathCount{Path: p, Count: c})
    }
    sort.Slice(rep.TopErrors, func(i, j int) bool {
        return rep.TopErrors[i].Count > rep.TopErrors[j].Count
    })
    return rep, nil
}

func percentile(sorted []int, pct int) int {
    idx := (len(sorted) - 1) * pct / 100
    return sorted[idx]
}`
              }
            ],
            runtimeBadge: "7 tabs · 6 files",
            viz: [
              {
                type: "flow",
                title: "Constant-memory streaming pipeline",
                nodes: [
                  { label: "file / stdin", state: "" },
                  { label: "bufio.Scanner", state: "active" },
                  { label: "filter + count", state: "active" },
                  { label: "p95 summary", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" },
            card: { title: "Easy upgrade later", text: "Default input to os.Stdin when -file is omitted so you can pipe live container logs directly into it." }
          },
          {
            tag: "CODE",
            title: "Live core demo: stream JSONL + error tally + p95",
            body: "Run this streaming analyzer right in the browser! Notice it checks <code>scanner.Err()</code> after the loop and handles malformed lines gracefully instead of panicking.",
            callout: { tone: "warn", title: "Scanner line limit", text: "bufio.Scanner defaults to a 64 KiB max line size. Call scanner.Buffer(buf, 1<<20) or use bufio.Reader.ReadBytes('\\n') for huge log lines." },
            code: `package main

import (
    "bufio"
    "encoding/json"
    "fmt"
    "sort"
    "strings"
)

type Entry struct {
    Path   string \`json:"path"\`
    Status int    \`json:"status"\`
    MS     int    \`json:"ms"\`
}

func main() {
    sample := strings.Join([]string{
        \`{"path":"/orders","status":200,"ms":42}\`,
        \`{"path":"/pay","status":502,"ms":310}\`,
        \`not valid json!\`,
        \`{"path":"/pay","status":500,"ms":180}\`,
        \`{"path":"/orders","status":200,"ms":55}\`,
    }, "\\n")

    sc := bufio.NewScanner(strings.NewReader(sample))
    errs := map[string]int{}
    lat := []int{}
    bad := 0

    for sc.Scan() {
        var e Entry
        if err := json.Unmarshal(sc.Bytes(), &e); err != nil {
            bad++
            continue
        }
        lat = append(lat, e.MS)
        if e.Status >= 500 {
            errs[e.Path]++
        }
    }
    if err := sc.Err(); err != nil {
        fmt.Println("scan error:", err)
        return
    }
    sort.Ints(lat)
    p95 := lat[(len(lat)*95)/100]
    fmt.Printf("parsed=%d bad=%d errs=%v p95=%dms\\n", len(lat), bad, errs, p95)
}`,
            activeLines: [26, 31, 33, 47],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Aggregated summary",
                items: [
                  { name: "parsed / bad", type: "counts", value: "4 valid, 1 skipped", state: "new" },
                  { name: "5xx paths", type: "map", value: "/pay: 2", state: "changed" },
                  { name: "p95 latency", type: "sorted slice", value: "310ms", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "parsed=4 bad=1 errs=map[/pay:2] p95=310ms\n",
            card: { title: "Guard empty input", text: "In production, guard `if len(lat) == 0` before indexing lat[...] so an empty file never panics!" }
          },
          {
            tag: "PATTERN",
            title: "Fuzz your line parser for zero panics",
            body: "Add a 10-line <code>FuzzParseLine</code> target and let Go throw thousands of weird UTF-8, truncated, and oversized inputs at your parser.",
            callout: { tone: "tip", title: "Run command", text: "go test -fuzz=FuzzParseLine -fuzztime=20s" },
            code: `// File: parser_test.go
// func FuzzParseLine(f *testing.F) {
//     f.Add(\`{"path":"/ok","status":200,"ms":12}\`)
//     f.Add("{truncated")
//     f.Add("")
//     f.Fuzz(func(t *testing.T, line string) {
//         _, _ = parseLine([]byte(line)) // must never panic!
//     })
// }`,
            activeLines: [3, 4, 6, 7],
            runtimeBadge: "FuzzParseLine",
            viz: [
              {
                type: "flow",
                title: "Fuzzing catches edge cases early",
                nodes: [
                  { label: "seed lines", state: "" },
                  { label: "random mutations", state: "active" },
                  { label: "0 panics ✓", state: "active" }
                ]
              }
            ],
            status: { text: "fuzz pattern", tone: "ok" },
            card: { title: "Next step", text: "Use a streaming t-digest or HdrHistogram if you need exact percentiles over tens of millions of lines without sorting a huge slice." }
          }
        ]
      },
      {
        id: "proj-file-upload",
        title: "5. File Upload & SHA-256 Service",
        subtitle: "Stream uploads to disk while hashing in one pass with io.TeeReader and UUID storage names.",
        keywords: ["project", "upload", "sha256", "io.TeeReader", "path traversal", "uuid", "streaming", "s3", "minio"],
        quiz: {
          q: "Why should uploaded files be stored on disk under a generated UUID instead of the user-supplied filename?",
          options: [
            "UUIDs compress files automatically",
            "To prevent path-traversal attacks (like ../../etc/passwd) and filename collisions",
            "Because Go's os.Create rejects letters",
            "To bypass SHA-256 hashing"
          ],
          answer: 1,
          explain: "Never trust user filenames in filesystem paths. Store the file under a safe generated ID/UUID and keep the original display name strictly as metadata in SQLite."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click through all 7 files using the tabs above: <code>go.mod</code>, <code>cmd/server/main.go</code>, <code>internal/storage/store.go</code>, <code>disk.go</code>, <code>s3.go</code>, <code>internal/upload/handler.go</code>, and <code>handler_test.go</code>.",
            callout: { tone: "tip", title: "Core habits learned", text: "Single-pass io.TeeReader hashing + saving, path-traversal prevention via generated UUID filenames, and strict upload size limits." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Isolates storage backends (disk.go and future s3.go) behind BlobStore/MetaStore interfaces so HTTP upload handlers never touch os.Create or bucket SDKs directly.",
                code: `filesvc/
├── go.mod                          # module path & Go version
├── cmd/
│   └── server/
│       └── main.go                 # wire DiskStore, MetaStore, 50 MiB limit
└── internal/
    ├── storage/
    │   ├── store.go                # BlobStore & MetaStore interfaces
    │   ├── disk.go                 # single-pass SHA-256 + atomic temp/rename
    │   └── s3.go                   # swappable S3 / MinIO adapter skeleton
    └── upload/
        ├── handler.go              # POST /files, GET /files/{id} (nosniff)
        └── handler_test.go         # multipart upload/download + SHA-256 test

# Run locally:
#   go run ./cmd/server
#   go test -race ./...`
              },
              {
                name: "go.mod",
                role: "module",
                desc: "Declares the filesvc module with zero third-party deps for the local disk version; AWS SDK or SQLite drivers only enter when you upgrade.",
                code: `module github.com/acme/filesvc

go 1.25.1`
              },
              {
                name: "cmd/server/main.go",
                role: "entrypoint",
                desc: "Creates the DiskStore in ./uploads and metadata store, injects them into upload.NewHandler with a 50 MiB cap, and configures HTTP timeouts for uploads/downloads.",
                code: `package main

import (
    "log/slog"
    "net/http"
    "os"
    "time"

    "github.com/acme/filesvc/internal/storage"
    "github.com/acme/filesvc/internal/upload"
)

func main() {
    logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
    blobs, err := storage.NewDiskStore("./uploads")
    if err != nil {
        logger.Error("init disk store", "err", err)
        os.Exit(1)
    }
    meta := storage.NewMemoryMetaStore() // swap for SQLite in production

    mux := http.NewServeMux()
    upload.NewHandler(blobs, meta, 50<<20).RegisterRoutes(mux) // 50 MiB limit

    srv := &http.Server{
        Addr:              ":8080",
        Handler:           mux,
        ReadHeaderTimeout: 5 * time.Second,
        ReadTimeout:       30 * time.Second,
        WriteTimeout:      30 * time.Second,
        IdleTimeout:       60 * time.Second,
    }
    logger.Info("filesvc listening", "addr", srv.Addr)
    if err := srv.ListenAndServe(); err != nil {
        logger.Error("server exit", "err", err)
    }
}`
              },
              {
                name: "internal/storage/store.go",
                role: "interfaces",
                desc: "Defines Meta, ErrNotFound, BlobStore (Put/Open), and MetaStore interfaces plus an in-memory MetaStore ready to swap for SQLite or Postgres.",
                code: `package storage

import (
    "context"
    "errors"
    "io"
    "sync"
    "time"
)

var ErrNotFound = errors.New("file not found")

type Meta struct {
    ID           string    \`json:"id"\`
    OriginalName string    \`json:"original_name"\`
    Size         int64     \`json:"size"\`
    SHA256       string    \`json:"sha256"\`
    UploadedAt   time.Time \`json:"uploaded_at"\`
}

// BlobStore lets you swap local disk for S3/MinIO with zero handler changes!
type BlobStore interface {
    Put(ctx context.Context, id string, r io.Reader) (size int64, sha256Hex string, err error)
    Open(ctx context.Context, id string) (io.ReadCloser, error)
}

type MetaStore interface {
    Save(ctx context.Context, m Meta) error
    Get(ctx context.Context, id string) (Meta, error)
}

type MemoryMetaStore struct {
    mu   sync.RWMutex
    data map[string]Meta
}

func NewMemoryMetaStore() *MemoryMetaStore {
    return &MemoryMetaStore{data: make(map[string]Meta)}
}

func (s *MemoryMetaStore) Save(_ context.Context, m Meta) error {
    s.mu.Lock()
    defer s.mu.Unlock()
    s.data[m.ID] = m
    return nil
}

func (s *MemoryMetaStore) Get(_ context.Context, id string) (Meta, error) {
    s.mu.RLock()
    defer s.mu.RUnlock()
    m, ok := s.data[id]
    if !ok {
        return Meta{}, ErrNotFound
    }
    return m, nil
}`
              },
              {
                name: "internal/storage/disk.go",
                role: "disk store",
                desc: "Saves uploads safely using os.CreateTemp + io.TeeReader (computing SHA-256 while streaming in one pass) + atomic os.Rename under a sanitized UUID key to prevent partial files and path traversal.",
                code: `package storage

import (
    "context"
    "crypto/sha256"
    "encoding/hex"
    "io"
    "os"
    "path/filepath"
)

type DiskStore struct {
    dir string
}

func NewDiskStore(dir string) (*DiskStore, error) {
    if err := os.MkdirAll(dir, 0o750); err != nil {
        return nil, err
    }
    return &DiskStore{dir: dir}, nil
}

// Put streams bytes to a temp file while hashing in ONE pass, then atomically renames.
func (d *DiskStore) Put(_ context.Context, id string, r io.Reader) (int64, string, error) {
    tmp, err := os.CreateTemp(d.dir, ".upload-*")
    if err != nil {
        return 0, "", err
    }
    tmpName := tmp.Name()
    defer func() { _ = os.Remove(tmpName) }() // no-op after successful Rename

    hasher := sha256.New()
    n, err := io.Copy(tmp, io.TeeReader(r, hasher))
    if err != nil {
        _ = tmp.Close()
        return 0, "", err
    }
    if err := tmp.Close(); err != nil {
        return 0, "", err
    }
    finalPath := filepath.Join(d.dir, filepath.Base(id)) // safe UUID key
    if err := os.Rename(tmpName, finalPath); err != nil {
        return 0, "", err
    }
    return n, hex.EncodeToString(hasher.Sum(nil)), nil
}

func (d *DiskStore) Open(_ context.Context, id string) (io.ReadCloser, error) {
    f, err := os.Open(filepath.Join(d.dir, filepath.Base(id)))
    if os.IsNotExist(err) {
        return nil, ErrNotFound
    }
    return f, err
}`
              },
              {
                name: "internal/storage/s3.go",
                role: "s3 adapter",
                desc: "Shows a compile-time-checked S3/MinIO BlobStore skeleton (var _ BlobStore = (*S3Store)(nil)) proving you can swap storage backends without touching HTTP handlers.",
                code: `package storage

import (
    "context"
    "errors"
    "io"
)

// S3Store satisfies BlobStore so handlers stay unchanged when moving to S3 / MinIO.
type S3Store struct {
    Bucket string
    // client *s3.Client (from aws-sdk-go-v2/service/s3)
}

var _ BlobStore = (*S3Store)(nil) // compile-time interface check

func (s *S3Store) Put(ctx context.Context, id string, r io.Reader) (int64, string, error) {
    // Wrap r in io.TeeReader(r, sha256.New()) and stream via s3.PutObject
    return 0, "", errors.New("not configured")
}

func (s *S3Store) Open(ctx context.Context, id string) (io.ReadCloser, error) {
    // Return output.Body from s3.GetObject
    return nil, errors.New("not configured")
}`
              },
              {
                name: "internal/upload/handler.go",
                role: "http",
                desc: "Enforces MaxBytesReader, parses multipart uploads, generates opaque random IDs (keeping user filenames as metadata only), and sets X-Content-Type-Options: nosniff + Content-Disposition on downloads.",
                code: `package upload

import (
    "crypto/rand"
    "encoding/hex"
    "encoding/json"
    "errors"
    "io"
    "net/http"
    "path/filepath"
    "time"

    "github.com/acme/filesvc/internal/storage"
)

type Handler struct {
    blobs    storage.BlobStore
    meta     storage.MetaStore
    maxBytes int64
}

func NewHandler(b storage.BlobStore, m storage.MetaStore, maxBytes int64) *Handler {
    return &Handler{blobs: b, meta: m, maxBytes: maxBytes}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
    mux.HandleFunc("POST /files", h.upload)
    mux.HandleFunc("GET /files/{id}", h.download)
}

func (h *Handler) upload(w http.ResponseWriter, r *http.Request) {
    r.Body = http.MaxBytesReader(w, r.Body, h.maxBytes)
    if err := r.ParseMultipartForm(8 << 20); err != nil {
        http.Error(w, "invalid or oversized upload", http.StatusBadRequest)
        return
    }
    file, header, err := r.FormFile("file")
    if err != nil {
        http.Error(w, "missing file field", http.StatusBadRequest)
        return
    }
    defer file.Close()

    id := newID()
    size, sum, err := h.blobs.Put(r.Context(), id, file)
    if err != nil {
        http.Error(w, "storage error", http.StatusInternalServerError)
        return
    }
    m := storage.Meta{
        ID:           id,
        OriginalName: filepath.Base(header.Filename), // metadata only!
        Size:         size,
        SHA256:       sum,
        UploadedAt:   time.Now().UTC(),
    }
    _ = h.meta.Save(r.Context(), m)

    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(http.StatusCreated)
    _ = json.NewEncoder(w).Encode(m)
}

func (h *Handler) download(w http.ResponseWriter, r *http.Request) {
    id := r.PathValue("id")
    m, err := h.meta.Get(r.Context(), id)
    if errors.Is(err, storage.ErrNotFound) {
        http.Error(w, "not found", http.StatusNotFound)
        return
    }
    rc, err := h.blobs.Open(r.Context(), id)
    if err != nil {
        http.Error(w, "file missing", http.StatusNotFound)
        return
    }
    defer rc.Close()

    w.Header().Set("X-Content-Type-Options", "nosniff")
    w.Header().Set("Content-Disposition", \`attachment; filename="\`+m.OriginalName+\`"\`)
    w.Header().Set("ETag", \`"\`+m.SHA256+\`"\`)
    _, _ = io.Copy(w, rc)
}

func newID() string {
    b := make([]byte, 16)
    _, _ = rand.Read(b)
    return hex.EncodeToString(b)
}`
              },
              {
                name: "internal/upload/handler_test.go",
                role: "tests",
                desc: "Uploads a multipart file named \"../../evil.txt\" into an isolated t.TempDir(), verifies the SHA-256 digest matches, and confirms downloading returns the exact bytes.",
                code: `package upload_test

import (
    "bytes"
    "crypto/sha256"
    "encoding/hex"
    "encoding/json"
    "mime/multipart"
    "net/http"
    "net/http/httptest"
    "testing"

    "github.com/acme/filesvc/internal/storage"
    "github.com/acme/filesvc/internal/upload"
)

func TestUploadAndDownload(t *testing.T) {
    t.Parallel()
    blobs, err := storage.NewDiskStore(t.TempDir()) // auto-cleaned!
    if err != nil {
        t.Fatal(err)
    }
    mux := http.NewServeMux()
    upload.NewHandler(blobs, storage.NewMemoryMetaStore(), 1<<20).RegisterRoutes(mux)

    payload := []byte("hello streaming Go uploads!")
    wantSum := sha256.Sum256(payload)

    var body bytes.Buffer
    mw := multipart.NewWriter(&body)
    fw, _ := mw.CreateFormFile("file", "../../evil.txt")
    _, _ = fw.Write(payload)
    _ = mw.Close()

    req := httptest.NewRequest(http.MethodPost, "/files", &body)
    req.Header.Set("Content-Type", mw.FormDataContentType())
    rec := httptest.NewRecorder()
    mux.ServeHTTP(rec, req)

    if rec.Code != http.StatusCreated {
        t.Fatalf("upload status=%d, want 201", rec.Code)
    }
    var m storage.Meta
    _ = json.NewDecoder(rec.Body).Decode(&m)
    if m.SHA256 != hex.EncodeToString(wantSum[:]) {
        t.Fatalf("sha256 mismatch: got %s", m.SHA256)
    }

    dl := httptest.NewRecorder()
    mux.ServeHTTP(dl, httptest.NewRequest(http.MethodGet, "/files/"+m.ID, nil))
    if dl.Code != http.StatusOK || !bytes.Equal(dl.Body.Bytes(), payload) {
        t.Fatalf("download failed: status=%d", dl.Code)
    }
}`
              }
            ],
            runtimeBadge: "8 tabs · 7 files",
            viz: [
              {
                type: "flow",
                title: "Single-pass upload pipeline",
                nodes: [
                  { label: "MaxBytesReader", state: "" },
                  { label: "io.TeeReader(r, sha256)", state: "active" },
                  { label: "disk/<uuid>", state: "active" },
                  { label: "SQLite metadata", state: "" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" },
            card: { title: "Easy upgrade later", text: "Because HTTP handlers depend only on a small BlobStore interface, swapping local disk for S3/MinIO takes zero handler changes." }
          },
          {
            tag: "CODE",
            title: "Live core demo: io.TeeReader hashes while copying",
            body: "Run this single-pass streaming demo right in the browser! Every byte flows through <code>io.TeeReader</code> into <code>sha256.New()</code> and the destination writer simultaneously—zero double-reads or full-file buffering.",
            callout: { tone: "warn", title: "Always set Content-Disposition", text: "When serving user-uploaded files back, set `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment` to prevent stored XSS." },
            code: `package main

import (
    "bytes"
    "crypto/sha256"
    "encoding/hex"
    "fmt"
    "io"
    "strings"
)

func saveAndHash(src io.Reader, dst io.Writer) (int64, string, error) {
    hasher := sha256.New()
    tee := io.TeeReader(src, hasher) // hashes every byte as it's read!
    n, err := io.Copy(dst, tee)
    if err != nil {
        return 0, "", err
    }
    return n, hex.EncodeToString(hasher.Sum(nil)), nil
}

func main() {
    upload := strings.NewReader("hello streaming Go uploads!")
    var disk bytes.Buffer // represents os.Create(filepath.Join(dir, uuid))
    size, sum, err := saveAndHash(upload, &disk)
    fmt.Printf("bytes=%d err=%v sha256=%s\\n", size, err, sum)
}`,
            activeLines: [13, 14, 15, 19],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Metadata stored in SQLite",
                items: [
                  { name: "disk key", type: "UUID", value: "f47ac10b-58cc…", state: "new" },
                  { name: "bytes", type: "int64", value: "27" },
                  { name: "sha256", type: "hex", value: "computed in 1 pass ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "bytes=27 err=<nil> sha256=a86f2e7d67037bf3d53e9688596cc4af1700e2944fbd80695f73ced6f49249db\n",
            card: { title: "Atomic writes on disk", text: "Write to a temp file first, fsync/close, then os.Rename(tmp, finalPath) so interrupted uploads never leave half-written files behind." }
          },
          {
            tag: "WATCH OUT",
            title: "Never concatenate user filenames into paths",
            body: "Even if you sanitize slashes, subtle Unicode or symlink tricks sneak past ad-hoc filters. Always generate an opaque UUID filename on disk and store the user’s original name safely in the database.",
            callout: { tone: "warn", title: "Go 1.24+ os.Root", text: "In native Go 1.24+, `os.OpenRoot(dir)` enforces OS-level confinement so file operations cannot escape your upload directory." },
            code: `// UNSAFE: attacker sends filename "../../etc/passwd"
//   os.Create(filepath.Join(uploadDir, userFilename))  // ✗
//
// SAFE: store under generated ID, keep original name in DB only
//   id := uuid.NewString()
//   dst := filepath.Join(uploadDir, id)                // ✓`,
            errLines: [2],
            okLines: [5, 6],
            runtimeBadge: "security",
            viz: [
              {
                type: "mem",
                title: "Path safety comparison",
                items: [
                  { name: "user filename", type: "../../etc/passwd", value: "PATH TRAVERSAL ✗", state: "err" },
                  { name: "generated UUID", type: "safe key", value: "contained in uploadDir ✓", state: "new" }
                ]
              }
            ],
            status: { text: "safe pattern", tone: "ok" },
            card: { title: "Cap upload size", text: "Wrap r.Body with http.MaxBytesReader(w, r.Body, 50<<20) before calling ParseMultipartForm or io.Copy." }
          }
        ]
      }
    ]
  }
];
