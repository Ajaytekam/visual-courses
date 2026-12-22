export const chaptersProd = [
  {
    n: "09",
    title: "Storage Patterns & Transactions",
    lessons: [
      {
        id: "repo-interface",
        title: "Consumer-Defined Repositories & Fakes",
        subtitle: "Keep SQL isolated behind tiny interfaces so business logic tests without Postgres",
        quiz: {
          q: "Where should a small Go interface like `OrderRepo` live?",
          options: [
            "Beside the handler or service that consumes it (accept interfaces, return structs)",
            "In a giant global `interfaces.go` file with 40 methods",
            "Inside `cmd/main.go` only"
          ],
          answer: 0,
          explain: "Defining narrow interfaces on the consumer side keeps dependencies inverted and lets tests swap minimal in-memory fakes effortlessly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Concrete store structs + tiny service-side interfaces",
            body: "<code>RWMutex</code> protects concurrent reads and writes inside fast unit fakes mirroring real database uniqueness rules.",
            file: "main.go",
            code: `package main

import (
	"context"
	"errors"
	"fmt"
	"sync"
)

var ErrDuplicate = errors.New("duplicate id")

type OrderStore interface {
	Insert(ctx context.Context, id string, total int) error
}

type InMemOrders struct {
	mu   sync.RWMutex
	rows map[string]int
}

func (m *InMemOrders) Insert(_ context.Context, id string, total int) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, exists := m.rows[id]; exists {
		return ErrDuplicate
	}
	m.rows[id] = total
	return nil
}

func placeOrder(ctx context.Context, repo OrderStore, id string, total int) error {
	return repo.Insert(ctx, id, total)
}

func main() {
	repo := &InMemOrders{rows: map[string]int{}}
	fmt.Println("insert #1:", placeOrder(context.Background(), repo, "ord-1", 4900))
	fmt.Println("insert #2:", placeOrder(context.Background(), repo, "ord-1", 4900))
}`,
            activeLines: [12, 13, 21, 24, 31],
            runtimeTitle: "Repository Interface Seam",
            runtimeBadge: "Accept interfaces",
            viz: [
              {
                type: "ptr",
                title: "Service -> Swappable Storage Seam",
                from: { name: "placeOrder()", type: "service", value: "calls OrderStore" },
                to: { name: "*InMemOrders", type: "impl / Postgres", value: "unique ID constraint ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "tx-boundaries",
        title: "Explicit Transaction Boundaries & Rollback",
        subtitle: "Wrap multi-step updates in WithTx(ctx, fn) so partial errors always roll back",
        quiz: {
          q: "In Go SQL (`defer tx.Rollback()`), what happens when `tx.Commit()` already succeeded before the function returns?",
          options: [
            "Defer rolls back committed rows!",
            "After a successful Commit(), calling deferred `tx.Rollback()` returns `sql.ErrTxDone` harmlessly (no-op rollback)",
            "Go panics on double finish"
          ],
          answer: 1,
          explain: "`defer tx.Rollback()` immediately after `BeginTx` ensures every early error OR panic cleanly rolls back before commit, while committed transactions become a safe no-op."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Atomic debit + credit protected by rollback-on-error wrapper",
            body: "Run the demo to see a failed debit roll back changes automatically while valid transfers commit atomically.",
            file: "main.go",
            code: `package main

import (
	"errors"
	"fmt"
)

type Ledger struct{ balances map[string]int }

func (l *Ledger) WithTx(fn func(draft map[string]int) error) error {
	snapshot := map[string]int{}
	for k, v := range l.balances {
		snapshot[k] = v
	}
	if err := fn(snapshot); err != nil {
		return err // rolled back: live balances untouched
	}
	l.balances = snapshot
	return nil
}

func main() {
	l := &Ledger{balances: map[string]int{"alice": 100, "bob": 20}}

	err := l.WithTx(func(b map[string]int) error {
		b["alice"] -= 150
		b["bob"] += 150
		if b["alice"] < 0 {
			return errors.New("insufficient funds")
		}
		return nil
	})
	fmt.Printf("failed tx err=%v balances=%v\\n", err, l.balances)
}`,
            activeLines: [10, 15, 16, 18],
            runtimeTitle: "Atomic Transaction Wrapper",
            runtimeBadge: "rollback on err",
            viz: [
              {
                type: "mem",
                title: "Post-Rollback State",
                items: [
                  { name: "alice", type: "rolled back", value: "100 (unchanged ✓)", state: "ok" },
                  { name: "bob", type: "rolled back", value: "20 (unchanged ✓)", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Pagination, Caching & Uploads",
    lessons: [
      {
        id: "cursor-pagination",
        title: "Keyset / Cursor Pagination vs Slow OFFSET",
        subtitle: "Avoid O(N) table scans on deep pages with opaque base64 keyset cursors",
        quiz: {
          q: "Why does `SELECT * FROM events ORDER BY id LIMIT 20 OFFSET 100000` degrade badly as tables grow?",
          options: [
            "Postgres must still read and discard 100,000 rows before returning 20, whereas `WHERE id > $cursor LIMIT 20` jumps directly via B-tree index",
            "OFFSET breaks JSON encoding",
            "SQL forbids OFFSET above 1000"
          ],
          answer: 0,
          explain: "Keyset pagination gives constant index lookup speed AND never skips/duplicates rows if new items arrive mid-scroll."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Fetch limit+1 rows cleanly to compute hasMore + nextCursor",
            body: "Encode the last returned ID cleanly into base64 so clients treat cursors as opaque tokens.",
            file: "main.go",
            code: `package main

import (
	"encoding/base64"
	"fmt"
	"strconv"
)

func paginate(items []string, cursor string, limit int) (page []string, next string) {
	start := 0
	if cursor != "" {
		raw, _ := base64.RawURLEncoding.DecodeString(cursor)
		idx, _ := strconv.Atoi(string(raw))
		start = idx
	}
	end := start + limit
	if end > len(items) {
		end = len(items)
	}
	page = items[start:end]
	if end < len(items) {
		next = base64.RawURLEncoding.EncodeToString([]byte(strconv.Itoa(end)))
	}
	return page, next
}

func main() {
	all := []string{"e1", "e2", "e3", "e4", "e5"}
	p1, c1 := paginate(all, "", 2)
	p2, c2 := paginate(all, c1, 2)
	fmt.Printf("page1=%v next=%s\\npage2=%v next=%s\\n", p1, c1, p2, c2)
}`,
            activeLines: [9, 12, 18, 19],
            runtimeTitle: "O(1) Cursor Stepping",
            runtimeBadge: "base64 keyset",
            viz: [
              {
                type: "flow",
                title: "Keyset Window",
                nodes: [
                  { label: "page 1 [e1,e2]", state: "is-done" },
                  { label: "cursor=Mg", state: "is-active" },
                  { label: "page 2 [e3,e4] ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "streaming-uploads",
        title: "Single-Pass SHA-256 Uploads with io.TeeReader",
        subtitle: "Stream uploads to disk/object store and verify SHA-256 without loading files into RAM",
        quiz: {
          q: "What two security protections matter when saving user-uploaded files on a Go backend?",
          options: [
            "Ignore size limits and save under `header.Filename`",
            "Enforce max upload bytes AND generate server-owned UUID storage paths (never trust client filenames against `../../` path traversal)",
            "Base64 encode every file in URL params"
          ],
          answer: 1,
          explain: "Never pass client filenames directly to `os.Create`; hash/store via generated IDs and cap stream size."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use io.TeeReader(body, sha256.New()) for O(1)-RAM single-pass hashing",
            body: "Bytes written to storage simultaneously update the SHA-256 digest in one stream pass.",
            file: "main.go",
            code: `package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"strings"
)

func ingestStream(r io.Reader) (storageID, digest string, n int64, err error) {
	h := sha256.New()
	tee := io.TeeReader(io.LimitReader(r, 10<<20), h)
	n, err = io.Copy(io.Discard, tee) // swap io.Discard with disk/S3 writer
	if err != nil {
		return "", "", 0, err
	}
	var id [8]byte
	rand.Read(id[:])
	return hex.EncodeToString(id[:]), hex.EncodeToString(h.Sum(nil)), n, nil
}

func main() {
	id, sum, n, err := ingestStream(strings.NewReader("streaming upload payload bytes"))
	fmt.Printf("stored id=%s bytes=%d sha256=%.16s... err=%v\\n", id, n, sum, err)
}`,
            activeLines: [14, 15, 20, 21],
            runtimeTitle: "Zero-Buffer Stream Hashing",
            runtimeBadge: "io.TeeReader",
            viz: [
              {
                type: "ptr",
                title: "Single-Pass Stream Split",
                from: { name: "HTTP Body Stream", type: "LimitReader", value: "streaming bytes" },
                to: { name: "Sink + SHA-256", type: "io.TeeReader", value: "O(1) memory footprint ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Graceful Shutdown & Health Probes",
    lessons: [
      {
        id: "health-probes",
        title: "Separating Liveness (/livez) from Readiness (/readyz)",
        subtitle: "Keep /livez instant & dependency-free while /readyz checks DB/dependencies with fast timeouts",
        quiz: {
          q: "If Postgres temporarily restarts for 5 seconds, what should happen to `/livez` vs `/readyz`?",
          options: [
            "Fail BOTH so Kubernetes crash-loops every API Pod!",
            "`/livez` stays 200 OK (the Go process isn't deadlocked); `/readyz` returns 503 so load balancers stop sending new traffic until DB recovers",
            "Return 200 OK on `/readyz` always"
          ],
          answer: 1,
          explain: "Never check external dependencies inside liveness probes—failing `/livez` causes cascading Pod restarts during brief downstream blips."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Distinct probe handlers with short dependency check deadlines",
            body: "Test both endpoints when DB is up vs degraded cleanly using <code>httptest</code>.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
)

func main() {
	var dbHealthy atomic.Bool
	mux := http.NewServeMux()

	mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("alive"))
	})
	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		if !dbHealthy.Load() {
			http.Error(w, "db not ready", http.StatusServiceUnavailable)
			return
		}
		w.Write([]byte("ready"))
	})

	for _, up := range []bool{false, true} {
		dbHealthy.Store(up)
		rLive, rReady := httptest.NewRecorder(), httptest.NewRecorder()
		mux.ServeHTTP(rLive, httptest.NewRequest("GET", "/livez", nil))
		mux.ServeHTTP(rReady, httptest.NewRequest("GET", "/readyz", nil))
		fmt.Printf("dbUp=%v -> livez=%d readyz=%d\\n", up, rLive.Code, rReady.Code)
	}
}`,
            activeLines: [14, 18, 19, 20],
            runtimeTitle: "Load Balancer Health Separation",
            runtimeBadge: "livez vs readyz",
            viz: [
              {
                type: "map",
                title: "Probe Response Matrix (DB Degraded)",
                entries: [
                  { k: "GET /livez", v: "200 alive (no restart storm ✓)", state: "ok" },
                  { k: "GET /readyz", v: "503 not ready (pulled from LB ✓)", state: "changed" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "graceful-drain",
        title: "SIGTERM Draining & Coordinated Shutdown",
        subtitle: "Flip readiness false, stop accepting new sockets, wait for active handlers, close DB pools",
        lab: { kind: "shutdown" },
        quiz: {
          q: "What is the correct shutdown order on `SIGINT` / `SIGTERM` before `main()` exits?",
          options: [
            "Close the database pool first while HTTP handlers are still running",
            "Cancel signal context -> fail readiness -> `srv.Shutdown(drainCtx)` (waits for active HTTP calls) -> flush telemetry & close DB pools",
            "Call `os.Exit(0)` immediately"
          ],
          answer: 1,
          explain: "Closing DB pools BEFORE `srv.Shutdown()` finishes breaks in-flight SQL queries; always drain HTTP handlers first."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use signal.NotifyContext + drain deadline + ordered cleanup",
            body: "Toggle the <strong>Live Lab</strong> above or run this shutdown orchestrator demo to inspect orderly request draining.",
            file: "main.go",
            code: `package main

import (
	"context"
	"fmt"
	"sync"
	"time"
)

func gracefulRun(stopAfter time.Duration) {
	ctx, cancel := context.WithTimeout(context.Background(), stopAfter)
	defer cancel()

	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		fmt.Println("serving active HTTP request...")
		time.Sleep(15 * time.Millisecond)
		fmt.Println("active HTTP request drained cleanly")
	}()

	<-ctx.Done()
	fmt.Println("SIGTERM received -> stopping new accepts -> draining workers")
	wg.Wait()
	fmt.Println("flushed telemetry & closed DB pool -> exit 0")
}

func main() {
	gracefulRun(25 * time.Millisecond)
}`,
            activeLines: [11, 23, 25, 26],
            runtimeTitle: "Ordered Drain Pipeline",
            runtimeBadge: "Zero dropped reqs",
            viz: [
              {
                type: "flow",
                title: "Shutdown Coordinator",
                nodes: [
                  { label: "SIGTERM", state: "is-done" },
                  { label: "Stop Accept()", state: "is-active" },
                  { label: "Drain Workers", state: "is-done" },
                  { label: "Close DB ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Structured Logging & Telemetry",
    lessons: [
      {
        id: "slog-redaction",
        title: "Structured JSON Logging & Secret Redaction",
        subtitle: "Use stdlib log/slog JSONHandler + LogValuer to guarantee tokens never leak in logs",
        quiz: {
          q: "How can a Go struct guarantee its secret fields NEVER appear in `log/slog` output even if a caller logs the whole struct?",
          options: [
            "Rely on callers never passing the struct to slog",
            "Implement `LogValue() slog.Value` on the type returning redacted fields",
            "Use fmt.Println only"
          ],
          answer: 1,
          explain: "`slog.LogValuer` lets types mask tokens/emails centrally at serialization time so PII never reaches JSON log aggregators."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Emit machine-parseable JSON logs with masked sensitive types",
            body: "Implement <code>LogValue() slog.Value</code> on credential structs so logging <code>slog.Any(\"creds\", c)</code> is always safe.",
            file: "main.go",
            code: `package main

import (
	"bytes"
	"fmt"
	"log/slog"
)

type APICreds struct {
	Tenant string
	Secret string
}

func (c APICreds) LogValue() slog.Value {
	return slog.GroupValue(
		slog.String("tenant", c.Tenant),
		slog.String("secret", "[REDACTED]"),
	)
}

func main() {
	var buf bytes.Buffer
	log := slog.New(slog.NewJSONHandler(&buf, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	creds := APICreds{Tenant: "acme", Secret: "sk_live_never_log_me"}
	log.Info("authenticated request",
		slog.String("request_id", "req-88"),
		slog.Any("creds", creds),
	)
	fmt.Print(buf.String())
}`,
            activeLines: [13, 16, 21, 27],
            runtimeTitle: "Structured JSON + PII Redaction",
            runtimeBadge: "slog.LogValuer",
            viz: [
              {
                type: "ptr",
                title: "Safe Log Serialization",
                from: { name: "APICreds", type: "in RAM", value: "sk_live_never_log_me" },
                to: { name: "slog JSON line", type: "stdout", value: 'secret: "[REDACTED]" ✓', changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "red-metrics",
        title: "Atomic RED Metrics (Rate, Errors, Duration)",
        subtitle: "Track request counts, 5xx errors, and cumulative latency lock-free via sync/atomic",
        quiz: {
          q: "What are the three RED signals every HTTP backend microservice should track?",
          options: [
            "Rate (requests/sec), Errors (failed responses), and Duration (latency distribution)",
            "RAM, Env vars, and Disk",
            "Retries, Exports, and Domains"
          ],
          answer: 0,
          explain: "RED metrics let on-call engineers detect traffic drops, elevated error rates, and p95/p99 latency spikes immediately."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Lock-free atomic instrumentation middleware + /metrics exposition",
            body: "<code>atomic.Int64</code> updates stay zero-allocation and contention-free across hundreds of handler goroutines.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
)

type Metrics struct {
	requests atomic.Int64
	errors   atomic.Int64
}

func (m *Metrics) Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		m.requests.Add(1)
		next.ServeHTTP(w, r)
	})
}

func main() {
	m := &Metrics{}
	h := m.Wrap(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/fail" {
			m.errors.Add(1)
			http.Error(w, "err", 500)
			return
		}
		w.Write([]byte("ok"))
	}))

	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/ok", nil))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/ok", nil))
	h.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/fail", nil))
	fmt.Printf("http_requests_total=%d http_errors_total=%d\\n",
		m.requests.Load(), m.errors.Load())
}`,
            activeLines: [11, 12, 17, 26],
            runtimeTitle: "Lock-Free RED Telemetry",
            runtimeBadge: "sync/atomic",
            viz: [
              {
                type: "mem",
                title: "Atomic Counters",
                items: [
                  { name: "http_requests_total", type: "atomic.Int64", value: "3", state: "ok" },
                  { name: "http_errors_total", type: "atomic.Int64", value: "1", state: "err" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
