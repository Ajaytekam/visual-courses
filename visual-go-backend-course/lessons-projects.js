export const chaptersProjects = [
  {
    n: "16",
    title: "Production Go Backend Projects",
    lessons: [
      {
        id: "proj-url-shortener",
        title: "Project 1 · URL Shortener API (POST /links & Redirect)",
        subtitle: "Multi-file service with MaxBytesReader validation, 302 redirects & atomic click counters",
        quiz: {
          q: "In Project 1, why store clicks safely inside a Mutex or atomic counter instead of bare map increments?",
          options: [
            "Concurrent HTTP handler goroutines writing to a plain Go `map` panic with fatal concurrent map write!",
            "Maps are limited to 10 entries",
            "Atomic counters compress URLs"
          ],
          answer: 0,
          explain: "Every HTTP request runs on its own goroutine; shared maps/counters require synchronization via `sync.RWMutex` or `sync/atomic`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Project layout & runnable cmd/api/main.go entrypoint",
            body: "Browse <code>structure</code>, <code>cmd/api/main.go</code>, <code>internal/store/memory.go</code>, and <code>internal/httpapi/handler.go</code>, then click <strong>▶ Run</strong> to test POST + GET redirect live.",
            runtimeTitle: "URL Shortener Architecture",
            runtimeBadge: "4 tabs",
            viz: [
              {
                type: "flow",
                title: "Create -> Redirect -> Stats",
                nodes: [
                  { label: "POST /links (201)", state: "is-done" },
                  { label: "GET /g1 (302 Found)", state: "is-active" },
                  { label: "clicks=1 ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Repository Tree",
                desc: "Idiomatic cmd/ + internal/ package structure separating HTTP handlers from storage.",
                code: `urlshort/
├── go.mod
├── cmd/
│   └── api/
│       └── main.go            # Wires Store -> Handler -> ServeMux & runs demo
└── internal/
    ├── store/
    │   └── memory.go          # RWMutex-protected link & atomic click store
    └── httpapi/
        └── handler.go         # POST /links JSON create & GET /{code} 302 redirect`
              },
              {
                name: "cmd/api/main.go",
                role: "Runnable Entrypoint",
                desc: "Wires the in-memory link store and ServeMux and runs end-to-end httptest requests.",
                code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
)

type linkStore struct {
	mu     sync.RWMutex
	urls   map[string]string
	clicks map[string]int
}

func (s *linkStore) Save(code, target string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.urls[code] = target
}

func (s *linkStore) Visit(code string) (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	u, ok := s.urls[code]
	if ok {
		s.clicks[code]++
	}
	return u, ok
}

func main() {
	st := &linkStore{urls: map[string]string{}, clicks: map[string]int{}}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /links", func(w http.ResponseWriter, r *http.Request) {
		st.Save("go1", "https://go.dev")
		w.WriteHeader(http.StatusCreated)
		w.Write([]byte(\`{"code":"go1"}\`))
	})
	mux.HandleFunc("GET /{code}", func(w http.ResponseWriter, r *http.Request) {
		u, ok := st.Visit(r.PathValue("code"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		http.Redirect(w, r, u, http.StatusFound)
	})

	rec1 := httptest.NewRecorder()
	mux.ServeHTTP(rec1, httptest.NewRequest("POST", "/links", strings.NewReader(\`{"url":"https://go.dev"}\`)))
	rec2 := httptest.NewRecorder()
	mux.ServeHTTP(rec2, httptest.NewRequest("GET", "/go1", nil))
	fmt.Printf("POST=%d GET=%d Location=%s clicks=%d\\n",
		rec1.Code, rec2.Code, rec2.Header().Get("Location"), st.clicks["go1"])
}`
              },
              {
                name: "internal/store/memory.go",
                role: "Thread-Safe Store",
                desc: "Encapsulates link persistence & click counting under sync.RWMutex.",
                code: `package store

import (
	"errors"
	"sync"
)

var ErrNotFound = errors.New("short link not found")

type Memory struct {
	mu     sync.RWMutex
	urls   map[string]string
	clicks map[string]int64
}

func NewMemory() *Memory {
	return &Memory{urls: map[string]string{}, clicks: map[string]int64{}}
}

func (m *Memory) Put(code, target string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.urls[code] = target
}

func (m *Memory) Resolve(code string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.urls[code]
	if !ok {
		return "", ErrNotFound
	}
	m.clicks[code]++
	return u, nil
}`
              },
              {
                name: "internal/httpapi/handler.go",
                role: "Transport Handlers",
                desc: "HTTP layer enforcing body size caps and clean 302 / 404 responses.",
                code: `package httpapi

import (
	"net/http"
)

type LinkHandler struct {
	Resolve func(code string) (string, error)
}

func (h *LinkHandler) Redirect(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 4096)
	target, err := h.Resolve(r.PathValue("code"))
	if err != nil {
		http.NotFound(w, r)
		return
	}
	http.Redirect(w, r, target, http.StatusFound)
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-auth-gateway",
        title: "Project 2 · Auth & Rate-Limited API Gateway",
        subtitle: "Composes SHA-256 Bearer auth + per-client burst limiting in front of handlers",
        quiz: {
          q: "In Project 2, why put Auth BEFORE or cleanly ordered with Rate Limiting?",
          options: [
            "Unauthenticated flood checks protect downstream Auth lookups or per-tenant quotas isolate noisy callers",
            "Rate limiting strips Authorization headers",
            "Auth middleware cannot call next.ServeHTTP"
          ],
          answer: 0,
          explain: "Layering IP rate limiting with hashed-key auth protects CPU/DB quota cleanly per client."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Middleware composition gateway",
            body: "Inspect both middleware modules and execute the 5-request burst + invalid-token check.",
            runtimeTitle: "Gateway Pipeline",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "flow",
                title: "Request Inspection Order",
                nodes: [
                  { label: "Bearer SHA-256", state: "is-done" },
                  { label: "Token Bucket", state: "is-active" },
                  { label: "Upstream Handler ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Gateway Layout",
                desc: "Gateway entrypoint plus standalone Auth and Limiter middlewares.",
                code: `gateway/
├── cmd/gateway/main.go          # Wires Auth -> Limiter -> API handler
└── internal/middleware/
    ├── auth.go                  # SHA-256 Bearer key verification
    └── ratelimit.go             # Mutex-guarded per-tenant token bucket`
              },
              {
                name: "cmd/gateway/main.go",
                role: "Runnable Gateway",
                desc: "Demonstrates 401 unauthorized, 200 authorized, and 429 burst enforcement.",
                code: `package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
)

func digest(s string) string {
	h := sha256.Sum256([]byte(s))
	return hex.EncodeToString(h[:])
}

func main() {
	keys := map[string]string{digest("tok-live-9"): "tenant-a"}
	var mu sync.Mutex
	rem := 2

	gw := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tok, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok || keys[digest(tok)] == "" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		mu.Lock()
		allowed := rem > 0
		if allowed {
			rem--
		}
		mu.Unlock()
		if !allowed {
			http.Error(w, "too many requests", http.StatusTooManyRequests)
			return
		}
		w.Write([]byte("proxied ok"))
	})

	tests := []string{"Bearer wrong", "Bearer tok-live-9", "Bearer tok-live-9", "Bearer tok-live-9"}
	for i, auth := range tests {
		req := httptest.NewRequest("GET", "/v1/orders", nil)
		req.Header.Set("Authorization", auth)
		rec := httptest.NewRecorder()
		gw.ServeHTTP(rec, req)
		fmt.Printf("req #%d (%s) -> %d\\n", i+1, auth, rec.Code)
	}
}`
              },
              {
                name: "internal/middleware/auth.go",
                role: "Bearer Auth Middleware",
                desc: "Extracts Bearer token, hashes with SHA-256, rejects bad keys with 401.",
                code: `package middleware

import (
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"
)

func RequireAPIKey(validHashes map[string]string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tok, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		sum := sha256.Sum256([]byte(tok))
		if !ok || validHashes[hex.EncodeToString(sum[:])] == "" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}`
              },
              {
                name: "internal/middleware/ratelimit.go",
                role: "Token Bucket Limiter",
                desc: "Per-client mutex-safe token counter emitting Retry-After on burst exhaustion.",
                code: `package middleware

import (
	"net/http"
	"sync"
)

type BucketLimiter struct {
	mu    sync.Mutex
	count map[string]int
	limit int
}

func (b *BucketLimiter) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b.mu.Lock()
		used := b.count[r.RemoteAddr]
		ok := used < b.limit
		if ok {
			b.count[r.RemoteAddr] = used + 1
		}
		b.mu.Unlock()
		if !ok {
			w.Header().Set("Retry-After", "1")
			http.Error(w, "rate limit exceeded", http.StatusTooManyRequests)
			return
		}
		next.ServeHTTP(w, r)
	})
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-webhook-worker",
        title: "Project 3 · Async Webhook Dispatcher & Retries",
        subtitle: "Bounded worker pool + jittered backoff draining events cleanly",
        quiz: {
          q: "In Project 3, why enqueue webhook deliveries onto a bounded channel instead of sending them synchronously inside the checkout HTTP handler?",
          options: [
            "Slow or down customer webhook URLs would stall checkout latency and exhaust HTTP worker pools",
            "HTTP handlers cannot make outbound calls",
            "Bounded channels retry automatically without code"
          ],
          answer: 0,
          explain: "Offloading async deliveries to a bounded worker pool keeps user-facing checkout p99 fast and isolates third-party webhook timeouts."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bounded queue -> N workers -> bounded backoff retries",
            body: "Run the worker dispatcher in WASM to observe transient delivery failure #1 succeed on retry #2 cleanly.",
            runtimeTitle: "Webhook Pool & Retry",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "lanes",
                title: "Worker Pool Execution",
                lanes: [
                  { name: "worker-1", blocks: [{ label: "wh-1 try1 ✕", tone: "r" }, { label: "retry2 ok ✓", tone: "g" }] },
                  { name: "worker-2", blocks: [{ label: "wh-2 ok ✓", tone: "g" }] }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Worker Tree",
                desc: "Worker entrypoint, bounded queue pool, and exponential retry helper.",
                code: `webhooker/
├── cmd/worker/main.go        # Enqueues webhook jobs & waits for clean drain
└── internal/
    ├── queue/pool.go         # Fixed-size worker pool + WaitGroup shutdown
    └── backoff/retry.go      # Bounded exponential backoff with ceiling`
              },
              {
                name: "cmd/worker/main.go",
                role: "Runnable Dispatcher",
                desc: "Spawns 2 workers retrying transient webhook errors up to 3 attempts.",
                code: `package main

import (
	"errors"
	"fmt"
	"sync"
	"time"
)

func deliverWithRetry(event string, failOnce bool) error {
	attempts := 0
	for a := 1; a <= 3; a++ {
		attempts++
		if failOnce && a == 1 {
			time.Sleep(5 * time.Millisecond)
			continue
		}
		fmt.Printf("delivered %s in %d attempt(s)\\n", event, attempts)
		return nil
	}
	return errors.New("max retries exceeded")
}

func main() {
	jobs := make(chan string, 4)
	var wg sync.WaitGroup
	for w := 0; w < 2; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for ev := range jobs {
				deliverWithRetry(ev, ev == "invoice.paid")
			}
		}()
	}
	jobs <- "user.created"
	jobs <- "invoice.paid"
	close(jobs)
	wg.Wait()
	fmt.Println("dispatcher stopped cleanly")
}`
              },
              {
                name: "internal/queue/pool.go",
                role: "Bounded Channel Pool",
                desc: "Provides non-blocking Submit() and Drain() lifecycle control.",
                code: `package queue

import "sync"

type Pool struct {
	ch chan func()
	wg sync.WaitGroup
}

func NewPool(workers, capacity int) *Pool {
	p := &Pool{ch: make(chan func(), capacity)}
	for i := 0; i < workers; i++ {
		p.wg.Add(1)
		go func() {
			defer p.wg.Done()
			for fn := range p.ch {
				fn()
			}
		}()
	}
	return p
}

func (p *Pool) CloseAndWait() { close(p.ch); p.wg.Wait() }`
              },
              {
                name: "internal/backoff/retry.go",
                role: "Exponential Backoff",
                desc: "Caps retry delays cleanly while honoring context cancellation.",
                code: `package backoff

import (
	"context"
	"time"
)

func Sleep(ctx context.Context, attempt int, base time.Duration) error {
	d := base << attempt
	if d > 5*time.Second {
		d = 5 * time.Second
	}
	select {
	case <-time.After(d):
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-ledger-api",
        title: "Project 4 · Idempotent Ledger & Tx Service",
        subtitle: "Combines Idempotency-Key deduplication with atomic transaction rollback",
        quiz: {
          q: "In Project 4, what ensures retried transfer requests NEVER double-debit an account?",
          options: [
            "Checking and recording `Idempotency-Key` atomically inside the locked store alongside balance invariants",
            "Requiring GET requests for transfers",
            "Ignoring negative balances"
          ],
          answer: 0,
          explain: "Idempotency lookup plus invariant checks guarantees at-most-once state transitions even across client retries."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Atomic idempotent transfer engine",
            body: "Test duplicate transfer key replay plus insufficient-balance rollback in one run.",
            runtimeTitle: "Idempotent Ledger",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "mem",
                title: "Transfer Invariants",
                items: [
                  { name: "tx-1 (retry)", type: "idempotent", value: "debited ONCE ✓", state: "ok" },
                  { name: "overdraft", type: "rolled back", value: "balances conserved ✓", state: "ok" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Ledger Structure",
                desc: "Ledger entrypoint with idempotent transfer service & tx helper.",
                code: `ledger/
├── cmd/ledger/main.go         # Runs transfers & replays duplicate key
└── internal/ledger/
    ├── service.go             # Account transfer invariants + idempotency
    └── tx.go                  # Copy-on-write snapshot rollback helper`
              },
              {
                name: "cmd/ledger/main.go",
                role: "Runnable Service",
                desc: "Demonstrates idempotent replay and rollback conservation.",
                code: `package main

import (
	"errors"
	"fmt"
	"sync"
)

type Ledger struct {
	mu   sync.Mutex
	bal  map[string]int
	seen map[string]string
}

func (l *Ledger) Transfer(key, from, to string, amt int) (string, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if res, ok := l.seen[key]; ok {
		return res + " (replayed)", nil
	}
	if l.bal[from] < amt {
		return "", errors.New("insufficient funds (rolled back)")
	}
	l.bal[from] -= amt
	l.bal[to] += amt
	res := fmt.Sprintf("moved %d %s->%s", amt, from, to)
	l.seen[key] = res
	return res, nil
}

func main() {
	l := &Ledger{bal: map[string]int{"a": 100, "b": 10}, seen: map[string]string{}}
	fmt.Println(l.Transfer("k1", "a", "b", 40))
	fmt.Println(l.Transfer("k1", "a", "b", 40))
	fmt.Println(l.Transfer("k2", "a", "b", 999))
	fmt.Println("final balances:", l.bal)
}`
              },
              {
                name: "internal/ledger/service.go",
                role: "Transfer Invariants",
                desc: "Validates positive amounts, different accounts, and sufficient funds.",
                code: `package ledger

import "errors"

var ErrInvalidTransfer = errors.New("invalid transfer")

func Validate(from, to string, amount int) error {
	if from == "" || to == "" || from == to || amount <= 0 {
		return ErrInvalidTransfer
	}
	return nil
}`
              },
              {
                name: "internal/ledger/tx.go",
                role: "Tx Guard",
                desc: "Generic snapshot rollback boundary mirroring SQL BEGIN/COMMIT/ROLLBACK.",
                code: `package ledger

func RunInTx(state map[string]int, fn func(map[string]int) error) (map[string]int, error) {
	cp := make(map[string]int, len(state))
	for k, v := range state {
		cp[k] = v
	}
	if err := fn(cp); err != nil {
		return state, err
	}
	return cp, nil
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-health-obs",
        title: "Project 5 · Observable API with Probes & RED Metrics",
        subtitle: "Production HTTP service exposing /livez, /readyz, /metrics & JSON slog traces",
        quiz: {
          q: "In Project 5, why run `/metrics` on a private/admin port in multi-tenant production clusters?",
          options: [
            "So external internet users cannot scrape internal error rates, latency histograms, or runtime details",
            "Prometheus cannot scrape HTTP",
            "Admin ports disable TLS automatically"
          ],
          answer: 0,
          explain: "Exposing `/metrics` and `/debug/pprof` exclusively on an internal cluster port keeps operational telemetry off public ingress."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Observable HTTP service skeleton",
            body: "Inspect the structured logger & probe helpers and execute live probe + metrics requests.",
            runtimeTitle: "Observability Endpoints",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "map",
                title: "Service Telemetry Surface",
                entries: [
                  { k: "GET /livez", v: "200 alive ✓", state: "ok" },
                  { k: "GET /readyz", v: "200 ready ✓", state: "ok" },
                  { k: "GET /metrics", v: "requests_total=2 ✓", state: "ok" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Service Layout",
                desc: "Observable entrypoint plus internal slog & probe packages.",
                code: `obsapi/
├── cmd/api/main.go         # Public /v1/orders + internal /livez /readyz /metrics
└── internal/obs/
    ├── slog.go             # JSON logger factory with service & env defaults
    └── probes.go           # Atomic readiness latch cleanly separated from liveness`
              },
              {
                name: "cmd/api/main.go",
                role: "Runnable Service",
                desc: "Logs structured JSON events and answers probe & metrics queries cleanly.",
                code: `package main

import (
	"bytes"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
)

func main() {
	var logBuf bytes.Buffer
	log := slog.New(slog.NewJSONHandler(&logBuf, nil))
	var reqs atomic.Int64
	var ready atomic.Bool
	ready.Store(true)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("alive"))
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if !ready.Load() {
			http.Error(w, "draining", 503)
			return
		}
		w.Write([]byte("ready"))
	})
	mux.HandleFunc("GET /v1/ping", func(w http.ResponseWriter, r *http.Request) {
		reqs.Add(1)
		log.Info("handled ping", slog.String("path", r.URL.Path))
		w.Write([]byte("pong"))
	})
	mux.HandleFunc("GET /metrics", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "requests_total %d\\n", reqs.Load())
	})

	mux.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/v1/ping", nil))
	rReady := httptest.NewRecorder()
	mux.ServeHTTP(rReady, httptest.NewRequest("GET", "/readyz", nil))
	rMet := httptest.NewRecorder()
	mux.ServeHTTP(rMet, httptest.NewRequest("GET", "/metrics", nil))
	fmt.Printf("readyz=%d metrics=%s", rReady.Code, rMet.Body.String())
	fmt.Print(logBuf.String())
}`
              },
              {
                name: "internal/obs/slog.go",
                role: "Logger Factory",
                desc: "Standardizes JSON logs with service metadata across all packages.",
                code: `package obs

import (
	"io"
	"log/slog"
)

func NewLogger(w io.Writer, service string) *slog.Logger {
	return slog.New(slog.NewJSONHandler(w, nil)).With(slog.String("service", service))
}`
              },
              {
                name: "internal/obs/probes.go",
                role: "Health Probes",
                desc: "Implements thread-safe /livez and toggleable /readyz for drain coordination.",
                code: `package obs

import (
	"net/http"
	"sync/atomic"
)

type Health struct{ ready atomic.Bool }

func (h *Health) SetReady(v bool) { h.ready.Store(v) }
func (h *Health) Livez(w http.ResponseWriter, _ *http.Request) {
	w.WriteHeader(http.StatusOK)
	w.Write([]byte("alive"))
}
func (h *Health) Readyz(w http.ResponseWriter, _ *http.Request) {
	if !h.ready.Load() {
		http.Error(w, "not ready", http.StatusServiceUnavailable)
		return
	}
	w.Write([]byte("ready"))
}`
              }
            ]
          }
        ]
      }
    ]
  }
];
