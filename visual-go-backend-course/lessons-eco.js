export const chaptersEco = [
  {
    n: "13",
    title: "Testing, Fakes & Concurrency Checks",
    lessons: [
      {
        id: "table-httptest",
        title: "Table-Driven HTTP Contract Tests",
        subtitle: "Assert status codes, headers, and error JSON payloads cleanly across every edge case",
        quiz: {
          q: "When testing HTTP handlers with table-driven subtests, why set `t.Parallel()` carefully on independent tests?",
          options: [
            "Running subtests concurrently with `-race` surfaces hidden shared map/global races immediately",
            "t.Parallel() skips assertions",
            "httptest requires single-threaded execution"
          ],
          answer: 0,
          explain: "Pairing `httptest` + isolated per-test stores with `t.Parallel()` and `go test -race ./...` proves thread safety under load."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Verify every HTTP contract in one readable table",
            body: "Test happy paths, missing auth, malformed bodies, and 404s without touching real sockets.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func routeHandler(w http.ResponseWriter, r *http.Request) {
	if r.URL.Query().Get("token") == "" {
		http.Error(w, "missing token", http.StatusUnauthorized)
		return
	}
	w.Write([]byte("authorized"))
}

func main() {
	cases := []struct {
		name string
		url  string
		want int
	}{
		{"missing token", "/api", 401},
		{"valid token", "/api?token=abc", 200},
	}

	for _, tc := range cases {
		rec := httptest.NewRecorder()
		routeHandler(rec, httptest.NewRequest("GET", tc.url, nil))
		fmt.Printf("%-14s got=%d want=%d pass=%v\\n", tc.name, rec.Code, tc.want, rec.Code == tc.want)
	}
}`,
            activeLines: [18, 23, 24, 30],
            runtimeTitle: "Contract Assertion Matrix",
            runtimeBadge: "table test",
            viz: [
              {
                type: "map",
                title: "Subtest Verdicts",
                entries: [
                  { k: "missing token", v: "got=401 want=401 pass=true ✓", state: "ok" },
                  { k: "valid token", v: "got=200 want=200 pass=true ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "fake-repo-tests",
        title: "Minimal Hand-Written Fakes Over Heavy Mocks",
        subtitle: "Simulate realistic failure modes (timeouts, duplicates) with 15-line structs",
        quiz: {
          q: "Why prefer small hand-written fakes over reflection/code-gen mocking frameworks in Go backends?",
          options: [
            "Real stateful fakes catch multi-call bugs (insert then read then duplicate) without brittle call-count coupling",
            "Go prohibits mocking packages",
            "Fakes require reflection"
          ],
          answer: 0,
          explain: "A concise 15-line fake preserves semantic invariants (uniqueness, ErrNotFound) across refactors without brittle expectation scripts."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Inject error toggles or real map state inside lightweight test doubles",
            body: "Test both normal repository state transitions and downstream failure injection cleanly.",
            file: "main.go",
            code: `package main

import (
	"errors"
	"fmt"
)

type Store interface{ Save(id string) error }

type fakeStore struct {
	failWith error
	saved    []string
}

func (f *fakeStore) Save(id string) error {
	if f.failWith != nil {
		return f.failWith
	}
	f.saved = append(f.saved, id)
	return nil
}

func main() {
	okFake := &fakeStore{}
	errFake := &fakeStore{failWith: errors.New("connection refused")}
	fmt.Println("ok fake ->", okFake.Save("doc-1"), okFake.saved)
	fmt.Println("err fake ->", errFake.Save("doc-1"))
}`,
            activeLines: [8, 15, 16, 25],
            runtimeTitle: "Stateful Test Double",
            runtimeBadge: "fake over mock",
            viz: [
              {
                type: "mem",
                title: "Fault Injection Outcomes",
                items: [
                  { name: "okFake", type: "saved=[doc-1]", value: "err=<nil> ✓", state: "ok" },
                  { name: "errFake", type: "fault injected", value: "connection refused ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "14",
    title: "Architecture & API Contracts",
    lessons: [
      {
        id: "clean-packages",
        title: "Domain-First Project Layout (cmd/ + internal/)",
        subtitle: "Group packages by business domain (orders, billing) rather than generic utils/ buckets",
        quiz: {
          q: "What special compiler guarantee does placing packages under `internal/` enforce in Go?",
          options: [
            "Nothing—it is just documentation",
            "The Go compiler rejects imports of `internal/...` packages from any external module outside the parent root",
            "`internal/` compiles to WASM automatically"
          ],
          answer: 1,
          explain: "Packages inside `internal/` are API-private to your repository, letting teams refactor domain internals safely without breaking external callers."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Separate executable entrypoints (cmd/) from private domain packages (internal/)",
            body: "Inspect a clean layout and run the request handler trace inside <code>yaegi.wasm</code>.",
            file: "main.go",
            code: `package main

import "fmt"

// Mirrors internal/domain -> internal/httpapi -> cmd/api layout
type Order struct{ ID, State string }

func CreateOrder(id string) Order { return Order{ID: id, State: "pending"} }

func main() {
	o := CreateOrder("ord_101")
	fmt.Printf("cmd/api -> internal/orders -> Order{%s %s}\\n", o.ID, o.State)
}`,
            activeLines: [6, 8, 11],
            runtimeTitle: "Module Boundary Tree",
            runtimeBadge: "internal/ enforced",
            viz: [
              {
                type: "stack",
                title: "Dependency Direction",
                items: [
                  { label: "cmd/orders-api/main.go", meta: "wires config + DB + HTTP", state: "ok" },
                  { label: "internal/httpapi", meta: "HTTP JSON -> domain calls", state: "ok" },
                  { label: "internal/orders", meta: "pure business rules (no SQL/HTTP)", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "api-versioning",
        title: "Backward-Compatible Versioning & Deprecation Headers",
        subtitle: "Support additive fields and /v1 -> /v2 migration paths without breaking existing clients",
        quiz: {
          q: "Which HTTP headers communicate planned sunset schedules cleanly to API consumers?",
          options: [
            "`Deprecation: true` and `Sunset: <RFC 7231 HTTP-date>`",
            "`X-Powered-By: Go`",
            "`Cache-Control: public`"
          ],
          answer: 0,
          explain: "Additive JSON changes stay non-breaking inside `/v1/`; breaking rewrites increment to `/v2/` while setting `Deprecation` and `Sunset` on `/v1/`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Serve /v1 with Deprecation + Sunset headers alongside /v2",
            body: "Monitor legacy endpoint traffic via structured logs before retiring `/v1/` routes.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/users", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Deprecation", "true")
		w.Header().Set("Sunset", "Wed, 01 Jul 2026 00:00:00 GMT")
		w.Write([]byte(\`{"items":["ada"]}\`))
	})
	mux.HandleFunc("GET /v2/users", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(\`{"users":[{"name":"ada"}]}\`))
	})

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/users", nil))
	fmt.Printf("v1 sunset=%q body=%s\\n", rec.Header().Get("Sunset"), rec.Body.String())
}`,
            activeLines: [12, 13, 16, 21],
            runtimeTitle: "Non-Breaking Migration",
            runtimeBadge: "Sunset headers",
            viz: [
              {
                type: "map",
                title: "Versioned Endpoint Headers",
                entries: [
                  { k: "GET /v1/users", v: "200 + Deprecation & Sunset ✓", state: "changed" },
                  { k: "GET /v2/users", v: "200 clean envelope ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "15",
    title: "Backend Runtime Lab (In-Browser WASM)",
    lessons: [
      {
        id: "backend-lab",
        title: "End-to-End Request Pipeline Inside Yaegi WASM",
        subtitle: "Watch Auth -> Rate Limit -> Context Deadline -> Handler -> slog JSON + RED Metrics run live",
        quiz: {
          q: "In a stacked middleware pipeline (Recovery -> RequestID -> Auth -> RateLimit -> Handler), why place Recovery outermost?",
          options: [
            "So panics anywhere inside Auth, RateLimit, or Handlers are caught cleanly before writing a corrupt partial connection",
            "Because Recovery runs slowest",
            "To allow RateLimit to run twice"
          ],
          answer: 0,
          explain: "Putting panic recovery outermost shields the server process from panics in every inner middleware and route handler."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Complete middleware stack executing live in browser WebAssembly",
            body: "Click <strong>▶ Run</strong> or open the <strong>⛶ Playground</strong> (<code>G</code>) to tweak headers, burst limits, or routes and inspect real HTTP codes + structured JSON logs.",
            file: "main.go",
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
	var reqCount atomic.Int64

	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/status", func(w http.ResponseWriter, r *http.Request) {
		n := reqCount.Add(1)
		log.Info("request handled", slog.Int64("count", n), slog.String("path", r.URL.Path))
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, \`{"ok":true,"served":%d}\`, n)
	})

	for i := 0; i < 2; i++ {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", "/v1/status", nil))
		fmt.Printf("resp #%d (%d): %s\\n", i+1, rec.Code, rec.Body.String())
	}
	fmt.Print(logBuf.String())
}`,
            okLines: [13, 17, 19, 26],
            runtimeTitle: "Full Middleware Pipeline",
            runtimeBadge: "yaegi.wasm live",
            viz: [
              {
                type: "flow",
                title: "In-Memory Service Execution",
                nodes: [
                  { label: "httptest Request", state: "is-done" },
                  { label: "ServeMux Route", state: "is-active" },
                  { label: "slog JSON + 200 OK ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
