export const chaptersPart1 = [
  {
    n: "01",
    title: "HTTP Foundations & Routing",
    lessons: [
      {
        id: "net-http-mux",
        title: "Method & Path Routing with http.NewServeMux",
        subtitle: "Go 1.22+ ServeMux supports HTTP verbs, path parameters, and explicit fallback priority",
        quiz: {
          q: "In Go 1.22+, how does `mux.HandleFunc(\"GET /orders/{id}\", ...)` extract `{id}` safely?",
          options: [
            "Using regex splitting on r.URL.Path",
            "By calling r.PathValue(\"id\") inside the handler",
            "From r.Header.Get(\"id\")"
          ],
          answer: 1,
          explain: "Go 1.22+ enhanced ServeMux with method prefixes and `{param}` wildcards accessible via `r.PathValue(name)`."
        },
        steps: [
          {
            tag: "CODE",
            title: "Method-scoped routing without third-party frameworks",
            body: "Register explicit <code>GET</code> / <code>POST</code> routes on <code>http.NewServeMux()</code>. Wrong methods automatically return <code>405 Method Not Allowed</code> with an <code>Allow</code> header.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func newMux() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/orders/{id}", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, "{\\"order_id\\":%q,\\"status\\":\\"paid\\"}\\n", id)
	})
	return mux
}

func main() {
	mux := newMux()
	for _, tc := range []struct{ method, path string }{
		{"GET", "/v1/orders/ord_42"},
		{"DELETE", "/v1/orders/ord_42"},
	} {
		req := httptest.NewRequest(tc.method, tc.path, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		fmt.Printf("%s %s -> %d %s\\n", tc.method, tc.path, rec.Code, rec.Body.String())
	}
}`,
            activeLines: [10, 11, 12, 27],
            runtimeTitle: "ServeMux Dispatch Table",
            runtimeBadge: "stdlib routing",
            viz: [
              {
                type: "map",
                title: "Method + Path Routing Results",
                entries: [
                  { k: "GET /v1/orders/ord_42", v: "200 OK {order_id: ord_42}", state: "ok" },
                  { k: "DELETE /v1/orders/ord_42", v: "405 Method Not Allowed", state: "err" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "handlers-json",
        title: "Body Limits & Strict JSON Decoding",
        subtitle: "Guard against memory bombs with MaxBytesReader and reject unknown fields",
        quiz: {
          q: "Why wrap `r.Body` with `http.MaxBytesReader(w, r.Body, limit)` BEFORE calling `json.NewDecoder`?",
          options: [
            "To compress JSON responses automatically",
            "To cap request memory/bandwidth and fail fast with 413 if a client streams gigabytes of payload",
            "To allow trailing garbage JSON objects"
          ],
          answer: 1,
          explain: "`http.MaxBytesReader` stops reading cleanly at the byte cap and signals the server to close abusive connections."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Cap payload size, DisallowUnknownFields, and reject trailing tokens",
            body: "Check both strict unknown fields and a second <code>dec.Decode(&struct{}{})</code> equal to <code>io.EOF</code> so trailing junk fails cleanly.",
            file: "main.go",
            code: `package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
)

type CreateUser struct {
	Email string \`json:"email"\`
}

func createUserHandler(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20) // 1 MiB cap
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	var in CreateUser
	if err := dec.Decode(&in); err != nil {
		http.Error(w, "invalid json: "+err.Error(), http.StatusBadRequest)
		return
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		http.Error(w, "unexpected trailing data", http.StatusBadRequest)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(in)
}

func main() {
	for _, body := range []string{
		\`{"email":"ada@example.com"}\`,
		\`{"email":"ada@example.com","admin":true}\`,
	} {
		req := httptest.NewRequest("POST", "/users", strings.NewReader(body))
		rec := httptest.NewRecorder()
		createUserHandler(rec, req)
		fmt.Printf("body=%s -> %d %s\\n", body, rec.Code, strings.TrimSpace(rec.Body.String()))
	}
}`,
            activeLines: [17, 18, 19, 26],
            runtimeTitle: "JSON Ingress Guard",
            runtimeBadge: "MaxBytesReader",
            viz: [
              {
                type: "flow",
                title: "Strict Decode Pipeline",
                nodes: [
                  { label: "MaxBytes 1MiB", state: "is-done" },
                  { label: "DisallowUnknownFields", state: "is-active" },
                  { label: "Single Object EOF ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "httptest-lab",
        title: "Testing Handlers with net/http/httptest",
        subtitle: "Exercise routing, headers, and status codes in microseconds without binding TCP sockets",
        quiz: {
          q: "What is the purpose of `httptest.NewRecorder()`?",
          options: [
            "It opens a public TLS port",
            "It implements `http.ResponseWriter` in memory so unit tests can assert status codes, headers, and response bodies directly",
            "It mocks SQL queries automatically"
          ],
          answer: 1,
          explain: "`httptest.ResponseRecorder` captures writes in RAM—giving fast, parallelizable handler tests."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build the full mux + middleware stack once, test it via httptest",
            body: "Call <code>handler.ServeHTTP(rec, req)</code> rather than testing isolated helper functions so URL patterns and middleware headers are verified together.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func healthHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Service", "orders-api")
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(\`{"status":"ok"}\`))
}

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", healthHandler)

	req := httptest.NewRequest("GET", "/healthz", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	fmt.Printf("code=%d header=%s body=%s\\n",
		rec.Code, rec.Header().Get("X-Service"), rec.Body.String())
}`,
            okLines: [19, 20, 21],
            runtimeTitle: "In-Memory Handler Verification",
            runtimeBadge: "httptest",
            viz: [
              {
                type: "ptr",
                title: "Zero-Socket Handler Test",
                from: { name: "httptest.NewRequest", type: "GET /healthz", value: "no OS port bound" },
                to: { name: "ResponseRecorder", type: "200 OK", value: "X-Service: orders-api ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Middleware & Request Pipeline",
    lessons: [
      {
        id: "middleware-chain",
        title: "Composable http.Handler Middleware Chains",
        subtitle: "Wrap handlers cleanly with request IDs, timing, and status capture",
        quiz: {
          q: "In `chain(h, withReqID, withLog)`, if `withReqID` wraps `withLog(h)`, which middleware executes FIRST on an incoming request?",
          options: [
            "withLog executes first",
            "withReqID executes first on ingress (so withLog can log the attached request ID)",
            "Both run concurrently"
          ],
          answer: 1,
          explain: "The outermost wrapper runs first on request entry and last on response unwind."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use a tiny ResponseWriter wrapper to observe downstream status codes",
            body: "Capture <code>status := http.StatusOK</code> in a custom <code>statusWriter</code> before calling <code>next.ServeHTTP</code> so outer loggers record accurate HTTP status codes.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

type statusWriter struct {
	http.ResponseWriter
	code int
}

func (w *statusWriter) WriteHeader(c int) {
	w.code = c
	w.ResponseWriter.WriteHeader(c)
}

func withReqID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Request-Id", "req-991a")
		next.ServeHTTP(w, r)
	})
}

func withLog(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sw := &statusWriter{ResponseWriter: w, code: http.StatusOK}
		next.ServeHTTP(sw, r)
		fmt.Printf("[access] %s %s -> %d\\n", r.Method, r.URL.Path, sw.code)
	})
}

func main() {
	base := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusCreated)
		w.Write([]byte("created"))
	})
	h := withReqID(withLog(base))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/items", nil))
	fmt.Println("X-Request-Id:", rec.Header().Get("X-Request-Id"))
}`,
            activeLines: [9, 14, 19, 28, 39],
            runtimeTitle: "Onion Middleware Pipeline",
            runtimeBadge: "ingress -> unwind",
            viz: [
              {
                type: "flow",
                title: "Nested Request -> Response Chain",
                nodes: [
                  { label: "withReqID", state: "is-done" },
                  { label: "withLog (sw)", state: "is-active" },
                  { label: "base handler (201) ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "panic-recovery",
        title: "Panic Recovery Middleware Boundary",
        subtitle: "Catch unexpected panics in worker/HTTP boundaries and log safely without crashing the server",
        quiz: {
          q: "Why should `recover()` stay strictly at top-level request/worker boundaries instead of inside everyday domain helpers?",
          options: [
            "Using panic for routine validation breaks control flow and obscures expected error returns",
            "Go prohibits recover() inside helper packages",
            "recover() ignores nil pointers"
          ],
          answer: 0,
          explain: "Return explicit `error` values for normal failures; keep `recover()` at request/goroutine boundaries so one bad request never kills every concurrent client."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Defer recover() around next.ServeHTTP and emit clean HTTP 500 JSON",
            body: "Without HTTP recovery middleware, a panic inside one handler goroutine crashes the entire Go process.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func withRecover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				fmt.Printf("panic recovered on %s: %v\\n", r.URL.Path, rec)
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusInternalServerError)
				w.Write([]byte(\`{"error":"internal server error"}\`))
			}
		}()
		next.ServeHTTP(w, r)
	})
}

func main() {
	buggy := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		panic("nil cache pointer")
	})

	rec := httptest.NewRecorder()
	withRecover(buggy).ServeHTTP(rec, httptest.NewRequest("GET", "/boom", nil))
	fmt.Printf("status=%d body=%s\\n", rec.Code, rec.Body.String())
}`,
            activeLines: [11, 12, 15, 25],
            runtimeTitle: "Top-Level Fault Isolation",
            runtimeBadge: "process stays alive",
            viz: [
              {
                type: "ptr",
                title: "Contained Handler Panic",
                from: { name: "GET /boom", type: "panic", value: '"nil cache pointer"' },
                to: { name: "withRecover", type: "500 JSON", value: "sibling requests unaffected ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "cors-security",
        title: "Security Headers & Strict CORS Middleware",
        subtitle: "Enforce explicit origin allowlists and defense-in-depth HTTP response headers",
        quiz: {
          q: "When authenticating requests via cookies or Authorization headers, why must `Access-Control-Allow-Origin` NEVER mirror an unvalidated `Origin` header alongside `Allow-Credentials: true`?",
          options: [
            "Any malicious site could trigger credentialed requests and read private API responses cross-origin",
            "Browsers reject non-HTTPS origins anyway",
            "CORS strips GET parameters"
          ],
          answer: 0,
          explain: "Always validate `r.Header.Get(\"Origin\")` against an exact allowlist set and add `Vary: Origin` cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Allowlist Origin checking + Vary: Origin + nosniff",
            body: "Respond cleanly with <code>204 No Content</code> for preflight <code>OPTIONS</code> requests from trusted origins.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

func withSecurityCORS(allowed map[string]bool, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Add("Vary", "Origin")

		if origin := r.Header.Get("Origin"); allowed[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func main() {
	allowed := map[string]bool{"https://app.example.com": true}
	h := withSecurityCORS(allowed, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte("ok"))
	}))

	for _, orig := range []string{"https://app.example.com", "https://evil.test"} {
		req := httptest.NewRequest("GET", "/v1/me", nil)
		req.Header.Set("Origin", orig)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		fmt.Printf("origin=%s -> allow-origin=%q nosniff=%s\\n",
			orig, rec.Header().Get("Access-Control-Allow-Origin"), rec.Header().Get("X-Content-Type-Options"))
	}
}`,
            activeLines: [11, 13, 15, 19],
            runtimeTitle: "Origin Allowlist Gate",
            runtimeBadge: "CORS + Headers",
            viz: [
              {
                type: "map",
                title: "Origin Validation Results",
                entries: [
                  { k: "https://app.example.com", v: "Allowed + Vary: Origin ✓", state: "ok" },
                  { k: "https://evil.test", v: "No ACAO header emitted", state: "changed" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Error Contracts & Domain Modeling",
    lessons: [
      {
        id: "domain-errors",
        title: "Mapping Sentinel Errors to HTTP Status Codes",
        subtitle: "Keep HTTP transport codes out of domain/storage packages cleanly via errors.Is / errors.As",
        quiz: {
          q: "Why should your repository/domain layer return `ErrNotFound` instead of `http.StatusNotFound`?",
          options: [
            "So domain logic works cleanly across HTTP handlers, gRPC endpoints, CLI commands, and background workers without coupling to net/http",
            "Go forbids returning integers from database helpers",
            "`errors.Is` cannot compare integers"
          ],
          answer: 0,
          explain: "Translate wrapped sentinel errors (`fmt.Errorf(\"...: %w\", ErrNotFound)`) cleanly into HTTP 404/409/400 strictly at the transport boundary."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Centralize HTTP error mapping in one transport helper",
            body: "Handlers stay thin: call service, pass any returned <code>error</code> to <code>writeError(w, err)</code>, and never leak raw SQL errors to callers.",
            file: "main.go",
            code: `package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
)

var (
	ErrNotFound = errors.New("not found")
	ErrConflict = errors.New("already exists")
)

type apiErr struct {
	Code    string \`json:"code"\`
	Message string \`json:"message"\`
}

func writeError(w http.ResponseWriter, err error) {
	status, code, msg := http.StatusInternalServerError, "internal", "internal error"
	switch {
	case errors.Is(err, ErrNotFound):
		status, code, msg = http.StatusNotFound, "not_found", "resource not found"
	case errors.Is(err, ErrConflict):
		status, code, msg = http.StatusConflict, "conflict", "resource conflict"
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(apiErr{Code: code, Message: msg})
}

func main() {
	for _, err := range []error{
		fmt.Errorf("lookup user 7: %w", ErrNotFound),
		fmt.Errorf("create user: %w", ErrConflict),
	} {
		rec := httptest.NewRecorder()
		writeError(rec, err)
		fmt.Printf("%d %s", rec.Code, rec.Body.String())
	}
}`,
            activeLines: [12, 13, 24, 26],
            runtimeTitle: "Domain -> Transport Error Translation",
            runtimeBadge: "errors.Is",
            viz: [
              {
                type: "map",
                title: "Wrapped Error Translation",
                entries: [
                  { k: "... %w ErrNotFound", v: "404 not_found ✓", state: "ok" },
                  { k: "... %w ErrConflict", v: "409 conflict ✓", state: "changed" },
                  { k: "unexpected err", v: "500 opaque message (no leak)", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "validation",
        title: "Structured Field Validation & 422 Responses",
        subtitle: "Collect all field errors in one pass cleanly with a custom error type",
        quiz: {
          q: "What interface must a custom `ValidationError` struct implement to work seamlessly with `errors.As`?",
          options: [
            "Error() string",
            "Validate() bool",
            "Unwrap() []string"
          ],
          answer: 0,
          explain: "Any type implementing `Error() string` satisfies `error` and can be extracted from wrapped error chains via `errors.As(err, &target)`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Return typed ValidationError maps extracted via errors.As",
            body: "Clients receive actionable per-field errors instead of stopping at the first bad field.",
            file: "main.go",
            code: `package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

type ValidationError struct {
	Fields map[string]string \`json:"fields"\`
}

func (e *ValidationError) Error() string { return "validation failed" }

func validateOrder(email string, qty int) error {
	ve := &ValidationError{Fields: map[string]string{}}
	if !strings.Contains(email, "@") {
		ve.Fields["email"] = "must be a valid address"
	}
	if qty <= 0 || qty > 100 {
		ve.Fields["qty"] = "must be between 1 and 100"
	}
	if len(ve.Fields) > 0 {
		return fmt.Errorf("create order: %w", ve)
	}
	return nil
}

func main() {
	err := validateOrder("bad-email", 0)
	if ve, ok := errors.Unwrap(err).(*ValidationError); ok {
		b, _ := json.Marshal(ve)
		fmt.Println("422 payload:", string(b))
	}
}`,
            activeLines: [10, 14, 24, 32],
            runtimeTitle: "Custom Error Unwrap",
            runtimeBadge: "errors.As",
            viz: [
              {
                type: "mem",
                title: "Extracted *ValidationError",
                items: [
                  { name: "email", type: "string", value: "must be a valid address", state: "err" },
                  { name: "qty", type: "string", value: "must be between 1 and 100", state: "err" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "04",
    title: "Configuration & Dependency Injection",
    lessons: [
      {
        id: "typed-config",
        title: "Fail-Fast Typed Config Parsing",
        subtitle: "Validate required env/ports at startup rather than panicking 3 hours later in prod",
        quiz: {
          q: "When should missing required config keys (like DB_DSN or JWT_SECRET) trigger an error?",
          options: [
            "On the first authenticated user request",
            "Immediately at startup in `main()` before binding HTTP listeners",
            "Ignore missing secrets and fall back to 'dev-secret'"
          ],
          answer: 1,
          explain: "Failing fast in `main()` ensures broken deploys fail readiness probes immediately rather than serving insecure or broken requests."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Parse into an immutable Config struct and redact secrets on print",
            body: "Accumulate all missing keys with <code>errors.Join</code> so operators fix every misconfiguration in one restart.",
            file: "main.go",
            code: `package main

import (
	"errors"
	"fmt"
	"strconv"
	"time"
)

type Config struct {
	Port        int
	ReadTimeout time.Duration
	DatabaseDSN string
}

func (c Config) String() string {
	return fmt.Sprintf("Config{Port:%d ReadTimeout:%s DatabaseDSN:[REDACTED]}", c.Port, c.ReadTimeout)
}

func loadConfig(getenv func(string) string) (Config, error) {
	var errs []error
	portStr := getenv("PORT")
	if portStr == "" {
		portStr = "8080"
	}
	port, err := strconv.Atoi(portStr)
	if err != nil || port < 1 || port > 65535 {
		errs = append(errs, fmt.Errorf("invalid PORT=%q", portStr))
	}
	dsn := getenv("DATABASE_DSN")
	if dsn == "" {
		errs = append(errs, errors.New("DATABASE_DSN is required"))
	}
	if len(errs) > 0 {
		return Config{}, errors.Join(errs...)
	}
	return Config{Port: port, ReadTimeout: 5 * time.Second, DatabaseDSN: dsn}, nil
}

func main() {
	_, badErr := loadConfig(func(k string) string { return "" })
	fmt.Println("missing env ->", badErr)

	cfg, err := loadConfig(func(k string) string {
		if k == "DATABASE_DSN" {
			return "postgres://user:supersecret@db:5432/app"
		}
		return ""
	})
	fmt.Println("valid ->", cfg, "err:", err)
}`,
            activeLines: [16, 20, 35, 37],
            runtimeTitle: "Startup Contract Check",
            runtimeBadge: "fail fast",
            viz: [
              {
                type: "flow",
                title: "Boot Sequence",
                nodes: [
                  { label: "Parse Env", state: "is-done" },
                  { label: "Validate All Fields", state: "is-active" },
                  { label: "Bind Server / Fail Fast ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "explicit-di",
        title: "Explicit Constructor Dependency Graph",
        subtitle: "Wire store -> service -> handler explicitly in main without global package vars",
        quiz: {
          q: "What is the main advantage of passing dependencies via explicit struct constructors in `main()`?",
          options: [
            "No `init()` ordering bugs, clear dependency graph, and effortless isolated testing with fake stores",
            "Eliminates the need for interfaces",
            "Forces global mutable state"
          ],
          answer: 0,
          explain: "Explicit wiring keeps initialization deterministic and allows every test to construct its own independent server instance."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Consumer-defined interfaces + explicit NewServer wiring",
            body: "Each layer declares only the narrow interface it calls—zero package-level global DB handles.",
            file: "main.go",
            code: `package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
)

type UserFinder interface {
	FindEmail(id string) (string, bool)
}

type MemoryUsers struct{ rows map[string]string }

func (m *MemoryUsers) FindEmail(id string) (string, bool) {
	v, ok := m.rows[id]
	return v, ok
}

type Server struct{ users UserFinder }

func (s *Server) Routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /users/{id}", func(w http.ResponseWriter, r *http.Request) {
		email, ok := s.users.FindEmail(r.PathValue("id"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		fmt.Fprintf(w, "%s\\n", email)
	})
	return mux
}

func main() {
	store := &MemoryUsers{rows: map[string]string{"u1": "grace@example.com"}}
	srv := &Server{users: store}

	rec := httptest.NewRecorder()
	srv.Routes().ServeHTTP(rec, httptest.NewRequest("GET", "/users/u1", nil))
	fmt.Printf("%d -> %s", rec.Code, rec.Body.String())
}`,
            activeLines: [9, 20, 36, 37],
            runtimeTitle: "Explicit Dependency Graph",
            runtimeBadge: "no globals",
            viz: [
              {
                type: "ptr",
                title: "Clean Composition in main()",
                from: { name: "*Server", type: "HTTP layer", value: "depends on UserFinder" },
                to: { name: "*MemoryUsers", type: "storage layer", value: "wired explicitly ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  }
];
