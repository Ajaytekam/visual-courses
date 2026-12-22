export const chaptersPart2 = [
  {
    n: "05",
    title: "Context, Timeouts & Hardened Server",
    lessons: [
      {
        id: "server-timeouts",
        title: "Slowloris Defense: Hardened http.Server Timeouts",
        subtitle: "Configure ReadHeaderTimeout, ReadTimeout, WriteTimeout & IdleTimeout explicitly",
        quiz: {
          q: "Why is calling bare `http.ListenAndServe(\":8080\", mux)` dangerous in production?",
          options: [
            "It disables HTTP/2",
            "Its default `http.Server` has ZERO ReadHeaderTimeout/ReadTimeout/WriteTimeout, letting slow attackers exhaust file descriptors indefinitely",
            "It buffers only 1 KB responses"
          ],
          answer: 1,
          explain: "Always construct `&http.Server{Addr: ..., Handler: ..., ReadHeaderTimeout: 5*time.Second, ReadTimeout: 15*time.Second, WriteTimeout: 30*time.Second, IdleTimeout: 60*time.Second}`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate ReadHeaderTimeout, body ReadTimeout, and WriteTimeout",
            body: "<code>ReadHeaderTimeout</code> drops slow-header Slowloris clients fast while giving legitimate uploads bounded <code>ReadTimeout</code>.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"time"
)

func buildHardenedServer(h http.Handler) *http.Server {
	return &http.Server{
		Addr:              ":8080",
		Handler:           h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    1 << 20,
	}
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /ping", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("pong"))
	})
	srv := buildHardenedServer(mux)
	fmt.Printf("ReadHeader=%s Read=%s Write=%s Idle=%s\\n",
		srv.ReadHeaderTimeout, srv.ReadTimeout, srv.WriteTimeout, srv.IdleTimeout)

	rec := httptest.NewRecorder()
	srv.Handler.ServeHTTP(rec, httptest.NewRequest("GET", "/ping", nil))
	fmt.Println("GET /ping ->", rec.Code, rec.Body.String())
}`,
            okLines: [14, 15, 16, 17, 18],
            runtimeTitle: "Socket Timeout Guardrails",
            runtimeBadge: "slowloris-safe",
            viz: [
              {
                type: "mem",
                title: "Configured Server Budgets",
                items: [
                  { name: "ReadHeaderTimeout", type: "5s", value: "anti-Slowloris ✓", state: "ok" },
                  { name: "Read / Write", type: "15s / 30s", value: "bounded I/O ✓", state: "ok" },
                  { name: "IdleTimeout", type: "60s", value: "keep-alive reap ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "ctx-propagation",
        title: "Context Cancellation & Typed Value Keys",
        subtitle: "Propagate client disconnects across DB/RPC calls and prevent key collisions",
        lab: { kind: "ctxtimeout" },
        quiz: {
          q: "Why define `type ctxKey struct{}` instead of using plain string keys in `context.WithValue(ctx, \"userID\", ...)`?",
          options: [
            "String keys across different packages can collide silently; unexported struct keys cannot collide across packages",
            "Structs serialize to JSON faster",
            "Strings cannot store request IDs"
          ],
          answer: 0,
          explain: "Two packages both using `\"id\"` overwrite each other; an unexported zero-size `type ctxKey struct{}` is globally unique to its defining package."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Never store context.Context inside structs—pass ctx as first param",
            body: "Toggle the <strong>Live Lab</strong> above or run the snippet to watch downstream work abort immediately when a deadline expires.",
            file: "main.go",
            code: `package main

import (
	"context"
	"fmt"
	"time"
)

type ctxKey struct{}

func withRequestID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, ctxKey{}, id)
}

func requestID(ctx context.Context) string {
	id, _ := ctx.Value(ctxKey{}).(string)
	return id
}

func fetchProfile(ctx context.Context, latency time.Duration) error {
	select {
	case <-time.After(latency):
		fmt.Printf("req=%s fetched profile in %s\\n", requestID(ctx), latency)
		return nil
	case <-ctx.Done():
		return fmt.Errorf("req=%s aborted: %w", requestID(ctx), ctx.Err())
	}
}

func main() {
	ctx := withRequestID(context.Background(), "req-42")
	fastCtx, cancel1 := context.WithTimeout(ctx, 100*time.Millisecond)
	defer cancel1()
	fmt.Println("within budget:", fetchProfile(fastCtx, 15*time.Millisecond))

	tightCtx, cancel2 := context.WithTimeout(ctx, 10*time.Millisecond)
	defer cancel2()
	fmt.Println("tight budget:", fetchProfile(tightCtx, 60*time.Millisecond))
}`,
            activeLines: [9, 12, 20, 24],
            runtimeTitle: "Deadline Propagation",
            runtimeBadge: "ctx.Done()",
            viz: [
              {
                type: "ptr",
                title: "Typed Unexported Key + Timeout",
                from: { name: "WithTimeout(10ms)", type: "ctx.Done()", value: "req-42" },
                to: { name: "fetchProfile(60ms)", type: "aborted early", value: "DeadlineExceeded ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Outbound Clients & Resilience",
    lessons: [
      {
        id: "http-client-pool",
        title: "Configured http.Client & Body Draining",
        subtitle: "Never use http.DefaultClient (zero timeout!) and always drain resp.Body for keep-alive reuse",
        quiz: {
          q: "Even when you only care about `resp.StatusCode` (say HTTP 204 or 500), why call `io.Copy(io.Discard, resp.Body)` before `resp.Body.Close()`?",
          options: [
            "Unless the response body is drained to EOF, `net/http` cannot return the underlying TCP connection to the keep-alive pool",
            "Go leaks file descriptors otherwise only on GET requests",
            "Closing Body throws away headers"
          ],
          answer: 0,
          explain: "Draining small unread bodies lets `http.Transport` recycle persistent TLS/TCP sockets instead of performing a fresh TLS handshake on every call."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Reuse one shared Transport with explicit pool limits and Timeouts",
            body: "Construct one long-lived <code>*http.Client</code> at startup—never create a new <code>&http.Transport{}</code> per HTTP request (which leaks sockets).",
            file: "main.go",
            code: `package main

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"time"
)

func newAPIClient() *http.Client {
	tr := &http.Transport{
		MaxIdleConns:        100,
		MaxIdleConnsPerHost: 20,
		IdleConnTimeout:     90 * time.Second,
	}
	return &http.Client{
		Timeout:   5 * time.Second,
		Transport: tr,
	}
}

func consumeCleanly(body io.ReadCloser) (int64, error) {
	defer body.Close()
	return io.Copy(io.Discard, io.LimitReader(body, 64<<10))
}

func main() {
	c := newAPIClient()
	n, _ := consumeCleanly(io.NopCloser(bytes.NewBufferString(\`{"ok":true}\`)))
	fmt.Printf("client timeout=%s drained=%d bytes for socket reuse\\n", c.Timeout, n)
}`,
            activeLines: [12, 17, 23, 24],
            runtimeTitle: "Keep-Alive Connection Pool",
            runtimeBadge: "Transport reuse",
            viz: [
              {
                type: "flow",
                title: "Safe Outbound Call Lifecycle",
                nodes: [
                  { label: "Pooled Socket", state: "is-done" },
                  { label: "Read / Discard EOF", state: "is-active" },
                  { label: "Returned to Idle Pool ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "retries-breaker",
        title: "Bounded Jitter Retries & Circuit Breakers",
        subtitle: "Retry ONLY idempotent operations with jitter and trip open on sustained downstream failure",
        quiz: {
          q: "Why add random jitter to exponential retry backoff (`base * 2^attempt + jitter`)?",
          options: [
            "To prevent synchronized 'thundering herd' spikes where thousands of clients retry an overloaded service at the exact same millisecond",
            "To bypass TLS verification",
            "To double total attempts"
          ],
          answer: 0,
          explain: "Full jitter spreads retries across the backoff window so a recovering database isn't crushed by aligned retry waves."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Simple thread-safe 3-state Circuit Breaker + ctx-aware retry",
            body: "Stop hammering a failing dependency once consecutive failures cross a threshold; probe gently after cool-down.",
            file: "main.go",
            code: `package main

import (
	"errors"
	"fmt"
	"sync"
)

type Breaker struct {
	mu       sync.Mutex
	failures int
	open     bool
}

func (b *Breaker) Call(fn func() error) error {
	b.mu.Lock()
	if b.open {
		b.mu.Unlock()
		return errors.New("circuit open: fail fast")
	}
	b.mu.Unlock()

	err := fn()
	b.mu.Lock()
	defer b.mu.Unlock()
	if err != nil {
		b.failures++
		if b.failures >= 2 {
			b.open = true
		}
		return err
	}
	b.failures = 0
	return nil
}

func main() {
	cb := &Breaker{}
	for i := 1; i <= 4; i++ {
		err := cb.Call(func() error { return errors.New("503 upstream down") })
		fmt.Printf("attempt #%d -> %v\\n", i, err)
	}
}`,
            activeLines: [17, 27, 28, 29],
            runtimeTitle: "Failure Threshold Tripping",
            runtimeBadge: "Circuit Breaker",
            viz: [
              {
                type: "flow",
                title: "Upstream Protection",
                nodes: [
                  { label: "Attempt 1 (503)", state: "is-done" },
                  { label: "Attempt 2 -> Trip Open", state: "is-err" },
                  { label: "Attempt 3+ Fail Fast ✓", state: "is-active" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "07",
    title: "AuthN, Sessions & Rate Limiting",
    lessons: [
      {
        id: "bearer-tokens",
        title: "Bearer Tokens & SHA-256 Constant-Time Lookup",
        subtitle: "Store hashed API keys on the server so a database read leak never exposes raw tokens",
        quiz: {
          q: "Why hash API bearer tokens with SHA-256 before storing or looking them up in your backend store?",
          options: [
            "Raw high-entropy API keys don't need slow scrypt/argon2, and hashing ensures read-only DB dumps cannot impersonate users",
            "SHA-256 compresses HTTP headers",
            "Browsers only send SHA-256 headers"
          ],
          answer: 0,
          explain: "Never store plaintext API keys; hash incoming tokens (`sha256.Sum256`) and map the hex digest to tenant/scopes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Extract Bearer token cleanly, hash with SHA-256, and attach principal",
            body: "Return uniform <code>401 Unauthorized</code> with <code>WWW-Authenticate: Bearer</code> for both missing and invalid tokens.",
            file: "main.go",
            code: `package main

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
)

func hashKey(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func authMiddleware(validHashes map[string]string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tok, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		tenant, exists := validHashes[hashKey(tok)]
		if !ok || !exists {
			w.Header().Set("WWW-Authenticate", "Bearer")
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		w.Header().Set("X-Tenant", tenant)
		next.ServeHTTP(w, r)
	})
}

func main() {
	hashes := map[string]string{hashKey("sk_live_secret_123"): "acme-corp"}
	h := authMiddleware(hashes, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("secret data"))
	}))

	for _, hdr := range []string{"Bearer sk_live_secret_123", "Bearer wrong"} {
		req := httptest.NewRequest("GET", "/v1/data", nil)
		req.Header.Set("Authorization", hdr)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		fmt.Printf("auth=%q -> %d tenant=%q\\n", hdr, rec.Code, rec.Header().Get("X-Tenant"))
	}
}`,
            activeLines: [12, 19, 20, 22],
            runtimeTitle: "Zero-Plaintext Key Store",
            runtimeBadge: "SHA-256 auth",
            viz: [
              {
                type: "ptr",
                title: "Bearer Token Verification",
                from: { name: "Authorization", type: "SHA-256 hex", value: "sk_live_..." },
                to: { name: "Tenant Store", type: "hashed index", value: "acme-corp (200 OK) ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "rate-limiter",
        title: "Mutex-Guarded Per-Client Rate Limiter",
        subtitle: "Protect handlers from burst abuse with token buckets and HTTP 429 Retry-After",
        lab: { kind: "ratelimit" },
        quiz: {
          q: "What HTTP status code should rate-limiting middleware return when a caller exhausts their burst quota?",
          options: ["403 Forbidden", "429 Too Many Requests (with Retry-After)", "500 Internal Server Error"],
          answer: 1,
          explain: "429 Too Many Requests signals clients and SDKs to back off respectfully until `Retry-After` elapses."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Per-IP token bucket protected by sync.Mutex",
            body: "Toggle the <strong>Live Lab</strong> above or run the 5-request burst test below to see request #4 rejected cleanly with HTTP <code>429</code>.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
)

type Limiter struct {
	mu      sync.Mutex
	buckets map[string]int
	burst   int
}

func (l *Limiter) Allow(client string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	rem, ok := l.buckets[client]
	if !ok {
		rem = l.burst
	}
	if rem <= 0 {
		l.buckets[client] = 0
		return false
	}
	l.buckets[client] = rem - 1
	return true
}

func main() {
	lim := &Limiter{buckets: map[string]int{}, burst: 3}
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !lim.Allow("10.0.0.5") {
			w.Header().Set("Retry-After", "1")
			http.Error(w, "rate limit exceeded", http.StatusTooManyRequests)
			return
		}
		w.Write([]byte("ok"))
	})

	for i := 1; i <= 4; i++ {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/feed", nil))
		fmt.Printf("req #%d -> %d\\n", i, rec.Code)
	}
}`,
            activeLines: [17, 23, 35, 36],
            runtimeTitle: "Token Bucket Enforcement",
            runtimeBadge: "429 Retry-After",
            viz: [
              {
                type: "mem",
                title: "Burst=3 Window State",
                items: [
                  { name: "Req #1..#3", type: "tokens 3->0", value: "200 OK ✓", state: "ok" },
                  { name: "Req #4", type: "0 tokens left", value: "429 Retry-After: 1", state: "err" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Concurrency, Workers & Queues",
    lessons: [
      {
        id: "worker-pool",
        title: "Bounded Worker Pools & Channel Ownership",
        subtitle: "Decouple slow async work (emails/webhooks) safely without unbounded goroutine leaks",
        quiz: {
          q: "In a bounded worker pool reading from `jobs <-chan Job`, who owns closing `jobs`?",
          options: [
            "Each worker closes `jobs` when idle",
            "The single producer closes `jobs` after enqueuing the final item so workers drain remaining tasks and `WaitGroup.Done()` cleanly",
            "Nobody closes `jobs`; goroutines leak intentionally"
          ],
          answer: 1,
          explain: "Never close a channel from the receiver side; closing from the sole producer signals `for job := range jobs` to drain queued items and exit."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Fixed N workers + buffered queue + sync.WaitGroup drain",
            body: "Bounding concurrency protects downstream databases from thousands of simultaneous goroutines.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"sync"
)

func runPool(workers int, tasks []string) {
	jobs := make(chan string, len(tasks))
	var wg sync.WaitGroup

	for w := 1; w <= workers; w++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			for job := range jobs {
				fmt.Printf("worker-%d processed %s\\n", id, job)
			}
		}(w)
	}

	for _, t := range tasks {
		jobs <- t
	}
	close(jobs)
	wg.Wait()
}

func main() {
	runPool(2, []string{"email-1", "webhook-2", "audit-3", "push-4"})
	fmt.Println("all workers drained cleanly")
}`,
            activeLines: [9, 13, 16, 25, 26],
            runtimeTitle: "Bounded Worker Queue",
            runtimeBadge: "2 workers · WaitGroup",
            viz: [
              {
                type: "lanes",
                title: "Channel Fan-Out",
                lanes: [
                  { name: "worker-1", blocks: [{ label: "job A", tone: "b" }, { label: "job C", tone: "g" }] },
                  { name: "worker-2", blocks: [{ label: "job B", tone: "b" }, { label: "job D", tone: "g" }] }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "idempotency-keys",
        title: "Idempotency-Key Store for Safe Retries",
        subtitle: "Prevent double charges when mobile/webhook clients retry a POST after a timeout",
        quiz: {
          q: "What should happen when a client retries `POST /charges` with the SAME `Idempotency-Key` header?",
          options: [
            "Charge the card a second time",
            "Return the cached original status code & response without executing the side effect again",
            "Fail with 500"
          ],
          answer: 1,
          explain: "Recording `(key -> response)` atomically turns unsafe POST mutations into safely retryable operations."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deduplicate POST mutations via atomic map lookup",
            body: "Check the key under a mutex BEFORE running the payment charge, storing the finalized result once completed.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"sync"
)

type IdempStore struct {
	mu      sync.Mutex
	results map[string]string
}

func (s *IdempStore) ChargeOnce(key string, amountCents int) (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if prev, seen := s.results[key]; seen {
		return prev, true // replayed cleanly
	}
	res := fmt.Sprintf("charged_%d_cents", amountCents)
	s.results[key] = res
	return res, false
}

func main() {
	st := &IdempStore{results: map[string]string{}}
	for i := 1; i <= 2; i++ {
		res, replayed := st.ChargeOnce("idem-key-99", 2500)
		fmt.Printf("attempt #%d -> res=%s replayed=%v\\n", i, res, replayed)
	}
}`,
            activeLines: [14, 16, 17, 20],
            runtimeTitle: "Duplicate Charge Prevention",
            runtimeBadge: "replayed=true",
            viz: [
              {
                type: "map",
                title: "Idempotency Cache Trace",
                entries: [
                  { k: "attempt #1 (idem-key-99)", v: "charged_2500_cents (replayed=false)", state: "ok" },
                  { k: "attempt #2 (idem-key-99)", v: "cached replay (replayed=true) ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
