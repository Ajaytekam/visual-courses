export const chaptersProd1 = [
  {
    n: "07",
    title: "Core Language & Memory",
    lessons: [
      {
        id: "memory-internals",
        title: "Slice Retention, Prealloc & Maps",
        subtitle: "Avoid leaking huge backing arrays, preallocate with make, and guard concurrent map writes.",
        keywords: ["slice", "memory leak", "backing array", "retention", "prealloc", "make", "copy", "concurrent map"],
        quiz: {
          q: "You read a 50 MB buffer and return `buf[:16]`. Why can memory stay pinned at 50 MB?",
          options: [
            "Go never garbage-collects byte slices",
            "The 16-byte sub-slice keeps a pointer into the 50 MB backing array",
            "len(buf[:16]) is still 50 MB",
            "fmt.Sprint copies the entire buffer globally"
          ],
          answer: 1,
          explain: "The sub-slice header still holds a pointer to the original 50 MB backing array, preventing GC from freeing it. Copy the 16 bytes into a fresh slice to release the buffer."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Sub-slicing pins the entire backing array",
            body: "Returning <code>buf[:4]</code> keeps a live pointer to the whole large buffer. Even though you only use 4 bytes, the GC cannot free the other megabytes until that sub-slice dies.",
            callout: { tone: "warn", title: "Production memory leak", text: "Fix: allocate a tiny slice with make() and copy() (or slices.Clone) the needed bytes." },
            code: `package main

import "fmt"

func readHeaderLeaky(huge []byte) []byte {
    return huge[:4] // pins entire huge buffer!
}

func readHeaderSafe(huge []byte) []byte {
    out := make([]byte, 4)
    copy(out, huge[:4]) // releases huge buffer
    return out
}

func main() {
    big := make([]byte, 1024)
    copy(big, "HEAD_payload...")
    fmt.Println(string(readHeaderSafe(big)))
}`,
            activeLines: [6, 10, 11, 12],
            runtimeBadge: "heap retention",
            viz: [
              {
                type: "slice",
                title: "Leaky sub-slice pins 50 MB",
                tone: "err",
                headers: [{ name: "hdr (leaky)", ptr: "0xc900", len: 4, cap: 1024, tone: "a" }],
                arrayLabel: "huge backing array stays alive in heap!",
                cells: [
                  { idx: 0, val: "H", state: "in-shared" },
                  { idx: 1, val: "E", state: "in-shared" },
                  { idx: 2, val: "A", state: "in-shared" },
                  { idx: 3, val: "D", state: "in-shared" },
                  { idx: "4..1023", val: "PINNED", state: "is-mut" }
                ]
              },
              {
                type: "slice",
                title: "Detached copy lets GC free huge buffer",
                tone: "b",
                headers: [{ name: "out (safe)", ptr: "0xd100", len: 4, cap: 4, tone: "b" }],
                arrayLabel: "tiny 4-byte backing array @ 0xd100",
                cells: [
                  { idx: 0, val: "H", state: "in-len" },
                  { idx: 1, val: "E", state: "in-len" },
                  { idx: 2, val: "A", state: "in-len" },
                  { idx: 3, val: "D", state: "in-len" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "HEAD\n"
          },
          {
            tag: "PATTERN",
            title: "Preallocate slices & maps when size is known",
            body: "Using <code>make([]int, 0, n)</code> and <code>make(map[string]int, n)</code> skips repeated backing-array reallocations and map rehashing on hot paths.",
            callout: { tone: "tip", title: "Prealloc rule", text: "Preallocating with make([]T, 0, n) sets len=0 so append() starts at index 0—not after n zero values!" },
            card: { title: "Map preallocation", text: "Use make(map[K]V, n) when you know the approximate key count to avoid repeated bucket rehashing." },
            code: `package main

import "fmt"

func main() {
    const n = 5
    nums := make([]int, 0, n) // len=0, cap=5
    for i := 0; i < n; i++ {
        nums = append(nums, i*10)
    }
    fmt.Println(nums, len(nums), cap(nums))
}`,
            activeLines: [7, 9],
            runtimeBadge: "0 reallocs",
            viz: [
              {
                type: "mem",
                title: "Growth comparison (n = 10,000)",
                items: [
                  { name: "var s []int", type: "no hint", value: "~18 reallocs", state: "err" },
                  { name: "make([]int, 0, n)", type: "preallocated", value: "1 alloc total ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "[0 10 20 30 40] 5 5\n"
          },
          {
            tag: "WATCH OUT",
            title: "Maps are NOT safe for concurrent writes",
            body: "Multiple goroutines reading a map are fine, but concurrent read+write or write+write triggers an unrecoverable <code>fatal error: concurrent map writes</code> (not even <code>recover()</code> can catch it!). Guard with <code>sync.RWMutex</code> or use <code>sync.Map</code> for read-heavy disjoint keys.",
            callout: { tone: "warn", title: "Cannot be recovered", text: "Fatal runtime errors terminate the entire process immediately." },
            code: `package main

import "sync"

type SafeCache struct {
    mu sync.RWMutex
    m  map[string]int
}

func (c *SafeCache) Set(k string, v int) {
    c.mu.Lock()
    defer c.mu.Unlock()
    c.m[k] = v
}`,
            activeLines: [11, 12, 13],
            runtimeBadge: "mutex guard",
            viz: [
              {
                type: "lanes",
                title: "Protecting map writes with RWMutex",
                lanes: [
                  { name: "goroutine A", blocks: [{ label: "Lock()", tone: "c" }, { label: "m[k]=v", tone: "b" }, { label: "Unlock()", tone: "ok" }] },
                  { name: "goroutine B", blocks: [{ label: "waiting…", tone: "a" }, { label: "RLock()", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "compile ok", tone: "ok" },
            card: { title: "Note", text: "Always run go test -race to catch unguarded map access in CI." }
          }
        ]
      },
      {
        id: "escape-analysis",
        title: "Value vs Pointer & Escape Analysis",
        subtitle: "See how the Go compiler decides stack vs heap allocation with -gcflags='-m'.",
        keywords: ["value", "pointer", "escape analysis", "stack", "heap", "gcflags", "allocation", "hot path"],
        quiz: {
          q: "Which command shows why a variable escaped to the heap?",
          options: [
            "go fmt -heap",
            "go build -gcflags=\"-m\"",
            "go vet -escape",
            "go mod tidy -m"
          ],
          answer: 1,
          explain: "Passing -gcflags=\"-m\" prints the compiler's escape-analysis and inlining decisions."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Returning a pointer forces heap allocation",
            body: "Stack frames disappear when a function returns. If you return <code>&u</code>, the compiler moves <code>u</code> to the <strong>heap</strong> so the caller’s pointer stays valid—creating work for the garbage collector.",
            callout: { tone: "warn", title: "Avoid accidental pinning", text: "Watch out for returning small slices from large JSON/HTTP bodies or regex Submatch results—copy out what you keep." },
            code: `package main

import "fmt"

type Point struct{ X, Y int }

func makeStackInt() int {
    x := 42
    return x // copied on stack, 0 heap allocs
}

func makeHeapPoint() *Point {
    p := Point{X: 1, Y: 2}
    return &p // escapes to heap!
}

func main() {
    v := makeStackInt()
    p := makeHeapPoint()
    fmt.Println("stack:", v, "heap:", *p)
}`,
            activeLines: [7, 12],
            runtimeBadge: "escape analysis",
            viz: [
              {
                type: "mem",
                title: "Stack vs Heap placement",
                items: [
                  { name: "makeStackPoint()", type: "returns Point", value: "stays on STACK ✓", state: "new" },
                  { name: "makeHeapPoint()", type: "returns *Point", value: "escapes to HEAP", state: "changed" }
                ]
              }
            ],
            status: { text: "gcflags=\"-m\"", tone: "ok" },
            stdout: "./main.go:11:2: moved to heap: p\n"
          },
          {
            tag: "PATTERN",
            title: "Choose value vs pointer semantics deliberately",
            body: "Pass small, immutable data (<code>time.Time</code>, IDs, small structs) <strong>by value</strong>. Use pointers when you need mutation, optionality (<code>nil</code>), sharing large structs, or guarding a <code>sync.Mutex</code> (never copy a mutex!).",
            callout: { tone: "tip", title: "Hot-path rule", text: "Don’t guess—measure with go test -bench=. -benchmem and inspect with go build -gcflags=\"-m\"." },
            code: `package main

import "fmt"

// Value: small, immutable, easy to inline
func addPoints(a, b [2]int) [2]int {
    return [2]int{a[0] + b[0], a[1] + b[1]}
}

func main() {
    fmt.Println(addPoints([2]int{1, 2}, [2]int{3, 4}))
}`,
            activeLines: [6, 7],
            runtimeBadge: "0 allocs/op",
            viz: [
              {
                type: "flow",
                title: "Allocation checklist",
                nodes: [
                  { label: "needs mutation?", state: "" },
                  { label: "holds Mutex?", state: "" },
                  { label: "large (>64B)?", state: "" },
                  { label: "use *T", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "[4 6]\n"
          }
        ]
      },
      {
        id: "interface-traps",
        title: "Interfaces, Embedding & Typed-Nil",
        subtitle: "Accept interfaces, return structs, avoid the typed-nil trap, and verify compliance at compile time.",
        keywords: ["interface", "embedding", "composition", "typed nil", "nil trap", "accept interfaces", "return structs", "var _"],
        quiz: {
          q: "What is an interface value `(type: *MyErr, val: nil)` compared with `err == nil`?",
          options: [
            "true, because val is nil",
            "false, because the dynamic type is non-nil (*MyErr)",
            "Compile error",
            "Panics at runtime"
          ],
          answer: 1,
          explain: "An interface value is only == nil when BOTH its dynamic type and its value are nil. Returning a typed nil pointer as error produces a non-nil error!"
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "The typed-nil interface trap",
            body: "An interface stores two words: <code>(type, value)</code>. When <code>bad()</code> returns a typed <code>var e *MyErr = nil</code> as <code>error</code>, the interface becomes <code>(*MyErr, nil)</code>—so <code>err != nil</code> is <strong>TRUE</strong>!",
            callout: { tone: "warn", title: "Never compare typed nil to nil", text: "Always write return nil explicitly—never return a nil pointer variable (var err *MyErr) when the return type is error." },
            card: { title: "Rule of thumb", text: "If a function returns an interface type, trace every return path to verify it returns untyped nil on success." },
            code: `package main

import "fmt"

type MyErr struct{}
func (*MyErr) Error() string { return "boom" }

func bad() error {
    var e *MyErr = nil
    return e // wraps (*MyErr, nil) -> NOT nil!
}

func good() error {
    return nil // truly (nil, nil)
}

func main() {
    fmt.Println("bad() != nil:", bad() != nil)
    fmt.Println("good() != nil:", good() != nil)
}`,
            errLines: [10],
            okLines: [14],
            runtimeBadge: "2-word trap",
            viz: [
              {
                type: "mem",
                title: "Interface (type, value) comparison",
                items: [
                  { name: "bad() error", type: "(*MyErr, nil)", value: "err != nil is TRUE ✗", state: "err" },
                  { name: "good() error", type: "(nil, nil)", value: "err == nil is TRUE ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "bad() != nil: true\ngood() != nil: false\n"
          },
          {
            tag: "PATTERN",
            title: "Small consumer interfaces, embedding & compile checks",
            body: "Define tiny interfaces in the <strong>consumer</strong> package (“accept interfaces, return structs”). Compose behavior via struct embedding, and assert satisfaction at compile time with <code>var _ Greeter = (*Bot)(nil)</code>.",
            callout: { tone: "tip", title: "Zero-cost consumer interfaces", text: "Don’t define a huge IUserService beside your struct. Let each caller declare just the 1–2 methods it actually calls." },
            code: `package main

import "fmt"

type Greeter interface {
    Greet() string
}

type Base struct{ Name string }
func (b Base) Greet() string { return "hi, " + b.Name }

type Bot struct {
    Base // embedded: promotes Greet()
}

var _ Greeter = (*Bot)(nil) // compile-time check!

func sayHi(g Greeter) { fmt.Println(g.Greet()) }

func main() {
    sayHi(&Bot{Base: Base{Name: "Gopher"}})
}`,
            activeLines: [13, 16, 18],
            runtimeBadge: "composition",
            viz: [
              {
                type: "flow",
                title: "Method promotion & compile check",
                nodes: [
                  { label: "Bot embeds Base", state: "" },
                  { label: "promotes Greet()", state: "active" },
                  { label: "var _ Greeter = (*Bot)(nil) ✓", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "hi, Gopher\n"
          }
        ]
      },
      {
        id: "generics",
        title: "Generics (any, constraints, cmp)",
        subtitle: "Write type-safe helpers and repositories without over-abstracting simple code.",
        keywords: ["generics", "any", "comparable", "cmp.Ordered", "slices", "maps", "repository", "constraints"],
        quiz: {
          q: "When is writing a generic function in Go most appropriate?",
          options: [
            "Every time a function takes a struct",
            "When the exact same algorithm operates on multiple concrete types without behavior differences",
            "To replace all interfaces in your codebase",
            "Whenever a function has more than 2 parameters"
          ],
          answer: 1,
          explain: "Use generics for type-safe data structures and algorithms (like Filter, Map, Min, caches/repos)—not for single-type logic where plain Go or a small interface is clearer."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use cmp.Ordered & stdlib slices/maps helpers",
            body: "Go’s standard library ships <code>cmp.Ordered</code>, <code>slices</code>, and <code>maps</code> packages so you don’t have to reinvent generic sorting, clamping, or cloning.",
            callout: { tone: "tip", title: "Keep generics boring", text: "If you catch yourself writing 4 type parameters or using generics for a single struct, step back—plain concrete types are usually clearer." },
            code: `package main

import (
    "cmp"
    "fmt"
)

func Filter[T any](in []T, keep func(T) bool) []T {
    out := make([]T, 0, len(in))
    for _, v := range in {
        if keep(v) {
            out = append(out, v)
        }
    }
    return out
}

func Clamp[T cmp.Ordered](v, lo, hi T) T {
    if v < lo { return lo }
    if v > hi { return hi }
    return v
}

func Max[T cmp.Ordered](xs []T) T {
    best := xs[0]
    for _, x := range xs[1:] {
        if x > best { best = x }
    }
    return best
}

func main() {
    evens := Filter([]int{1, 2, 3, 4, 5}, func(n int) bool { return n%2 == 0 })
    fmt.Println(evens, Clamp(15, 0, 10), Max(evens))
}`,
            activeLines: [9, 19, 26],
            runtimeBadge: "monomorphized",
            viz: [
              {
                type: "mem",
                title: "Instantiated type parameters",
                items: [
                  { name: "Filter[int]", type: "T = int", value: "[2 4]", state: "new" },
                  { name: "Clamp[int]", type: "cmp.Ordered", value: "10", state: "new" },
                  { name: "slices.Max", type: "stdlib", value: "4" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "[2 4] 10 4\n"
          },
          {
            tag: "CONCEPT",
            title: "Generic repository with comparable keys",
            body: "Use <code>[K comparable, V any]</code> for reusable type-safe stores or caches, while keeping domain business logic concrete and readable.",
            callout: { tone: "amber", title: "Remember concurrency", text: "A generic Store[K, V] wrapping a map still needs a sync.RWMutex before sharing it across goroutines." },
            code: `package main

import "fmt"

type Store[K comparable, V any] struct {
    items map[K]V
}

func NewStore[K comparable, V any]() *Store[K, V] {
    return &Store[K, V]{items: make(map[K]V)}
}

func (s *Store[K, V]) Put(k K, v V)        { s.items[k] = v }
func (s *Store[K, V]) Get(k K) (V, bool)   { v, ok := s.items[k]; return v, ok }

func main() {
    users := NewStore[int, string]()
    users.Put(1, "Ada")
    name, ok := users.Get(1)
    fmt.Println(name, ok)
}`,
            activeLines: [5, 9, 17],
            runtimeBadge: "Store[int,string]",
            viz: [
              {
                type: "map",
                title: "users (*Store[int, string])",
                entries: [{ k: "1", v: "\"Ada\"", state: "hit" }]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Ada true\n"
          }
        ]
      },
      {
        id: "error-mastery",
        title: "Error Mastery & Panic Boundaries",
        subtitle: "Wrap with %w, inspect with errors.Is/As, combine with errors.Join, and isolate panic/recover.",
        keywords: ["error", "errors.Is", "errors.As", "errors.Join", "%w", "sentinel", "custom error", "panic", "recover"],
        quiz: {
          q: "When should you use `errors.As` instead of `errors.Is`?",
          options: [
            "When checking equality against a sentinel error like io.EOF",
            "When extracting a custom error struct type (e.g., *ValidationError) to read its fields",
            "When joining multiple errors together",
            "Inside a recover() block only"
          ],
          answer: 1,
          explain: "errors.Is checks identity against a sentinel value; errors.As matches an error type in the chain and assigns it so you can inspect fields like Code or Field."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "errors.Is, errors.As & errors.Join",
            body: "Use <code>errors.Is</code> for sentinel errors, <code>errors.As</code> for custom error structs with rich fields, and <code>errors.Join</code> to aggregate multiple validation or cleanup errors without losing any of them.",
            callout: { tone: "tip", title: "Wrap once, handle once", text: "Add helpful context at each layer (fmt.Errorf(\"checkout: %w\", err)), but log the error only at the top boundary to avoid noisy duplicate logs." },
            card: { title: "Sentinel vs custom type", text: "Use sentinel errors (errors.New) for fixed conditions like ErrNotFound. Use custom structs when callers need structured details like HTTP status or field name." },
            code: `package main

import (
    "errors"
    "fmt"
)

type ValidationError struct {
    Field string
    Msg   string
}
func (e *ValidationError) Error() string { return e.Field + ": " + e.Msg }

var ErrInvalid = errors.New("invalid request")

func main() {
    ve := &ValidationError{Field: "email", Msg: "missing @"}
    err := errors.Join(ErrInvalid, fmt.Errorf("signup: %w", ve))

    var target error
    fmt.Println("Is invalid:", errors.Is(err, ErrInvalid))
    fmt.Println("Has wrapped error:", errors.As(err, &target))
}`,
            activeLines: [18, 21, 22],
            runtimeBadge: "error tree",
            viz: [
              {
                type: "flow",
                title: "errors.Join preserves every branch",
                nodes: [
                  { label: "Join", state: "active" },
                  { label: "ErrInvalid (Is ✓)", state: "active" },
                  { label: "signup → *ValidationError (As ✓)", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Is invalid: true\nAs field: true email\n"
          },
          {
            tag: "WATCH OUT",
            title: "Reserve panic/recover for startup & boundaries",
            body: "Never use <code>panic</code> for normal control flow like a missing DB row. Keep it strictly for unrecoverable startup bugs (e.g. invalid compiled regex) or top-level HTTP/worker recovery middleware.",
            callout: { tone: "warn", title: "Goroutine panics don’t cross boundaries", text: "A recover() inside main() will NOT catch a panic inside a child goroutine—each spawned goroutine needs its own recovery guard if you catch panics." },
            code: `package main

import "fmt"

func runSafely(fn func()) (err error) {
    defer func() {
        if r := recover(); r != nil {
            err = fmt.Errorf("recovered panic: %v", r)
        }
    }()
    fn()
    return nil
}

func main() {
    err := runSafely(func() { panic("unexpected nil") })
    fmt.Println(err)
}`,
            activeLines: [6, 7, 8, 9],
            runtimeBadge: "boundary guard",
            viz: [
              {
                type: "stack",
                title: "Top-level recovery boundary",
                items: [
                  { label: "runSafely()", meta: "catches & converts to error", state: "popped" },
                  { label: "panic(\"unexpected nil\")", meta: "stopped at boundary", state: "top" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "recovered panic: unexpected nil\n"
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Concurrency & Lifecycle",
    lessons: [
      {
        id: "context-discipline",
        title: "context.Context Discipline",
        subtitle: "Propagate cancellation and deadlines as the first parameter—never store ctx in a struct.",
        keywords: ["context", "WithTimeout", "WithCancel", "WithValue", "deadline", "first parameter", "unexported key"],
        quiz: {
          q: "Why should keys passed to `context.WithValue` be an unexported custom type?",
          options: [
            "Strings fail to compile as keys",
            "To prevent key collisions between different packages using the same string",
            "Because unexported keys are garbage-collected faster",
            "So JSON encoders serialize them automatically"
          ],
          answer: 1,
          explain: "If two packages both use the string \"userID\", one silently overwrites the other. A private type like type ctxKey struct{} guarantees uniqueness."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "First parameter + unexported value key + defer cancel()",
            body: "Pass <code>ctx context.Context</code> as the first parameter across every I/O boundary. Always <code>defer cancel()</code> so timer resources are freed immediately—and never store <code>ctx</code> inside a struct.",
            callout: { tone: "warn", title: "Four context rules", text: "1) First param named ctx. 2) Never store ctx in a struct. 3) Always defer cancel(). 4) Never pass nil—use context.TODO() while refactoring." },
            card: { title: "What belongs in WithValue?", text: "Only request-scoped cross-cutting metadata (request ID, trace ID, authenticated principal)—never required business parameters like DB connections or user emails." },
            code: `package main

import (
    "context"
    "fmt"
    "time"
)

type reqIDKey struct{} // unexported! avoids collisions

func fetchUser(ctx context.Context) string {
    id, _ := ctx.Value(reqIDKey{}).(string)
    select {
    case <-time.After(20 * time.Millisecond):
        return "user for req " + id
    case <-ctx.Done():
        return "canceled: " + ctx.Err().Error()
    }
}

func main() {
    ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
    defer cancel()
    ctx = context.WithValue(ctx, reqIDKey{}, "req-42")
    fmt.Println(fetchUser(ctx))
}`,
            activeLines: [9, 11, 22, 23, 24],
            runtimeBadge: "ctx tree",
            viz: [
              {
                type: "flow",
                title: "Immutable context chain",
                nodes: [
                  { label: "Background()", state: "" },
                  { label: "WithTimeout(100ms)", state: "active" },
                  { label: "WithValue(reqIDKey{})", state: "active" },
                  { label: "fetchUser(ctx)", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "user for req req-42\n"
          }
        ]
      },
      {
        id: "goroutine-ownership",
        title: "Goroutine Ownership & Leaks",
        subtitle: "Every goroutine you spawn needs a clear owner and a guaranteed exit condition.",
        keywords: ["goroutine", "leak", "ownership", "ctx.Done", "exit", "buffered channel", "cancel"],
        quiz: {
          q: "A caller times out and stops reading from an unbuffered result channel `ch`. What happens to the worker trying to send `ch <- res`?",
          options: [
            "The GC kills the worker automatically",
            "The worker blocks forever (goroutine leak)",
            "The send throws a panic",
            "The value gets written to stdout"
          ],
          answer: 1,
          explain: "Blocked goroutines are never garbage-collected. Either make ch buffered (cap=1) or select on <-ctx.Done() so the worker can always exit."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Never strand a goroutine on a send nobody reads",
            body: "If the caller returns early on timeout, a worker blocked on an unbuffered <code>ch <- result</code> stays stuck in memory forever. Give it a buffered channel (<code>cap=1</code>) <strong>and</strong> respect <code>ctx.Done()</code>.",
            callout: { tone: "warn", title: "Ownership checklist", text: "Before writing go func(), answer: Who stops this goroutine? How does it exit on timeout? Who waits for it during shutdown?" },
            card: { title: "Catch leaks in tests", text: "Consider calling goleak.VerifyNone(t) (uber-go/goleak) in tests of concurrent packages to fail CI whenever a goroutine stays blocked." },
            code: `package main

import (
    "context"
    "fmt"
    "time"
)

func search(ctx context.Context) (string, error) {
    ch := make(chan string, 1) // cap=1 prevents sender leak!
    go func() {
        time.Sleep(50 * time.Millisecond)
        select {
        case ch <- "result":
        case <-ctx.Done():
        }
    }()

    select {
    case res := <-ch:
        return res, nil
    case <-ctx.Done():
        return "", ctx.Err()
    }
}

func main() {
    ctx, cancel := context.WithTimeout(context.Background(), 15*time.Millisecond)
    defer cancel()
    fmt.Println(search(ctx))
}`,
            activeLines: [10, 13, 14, 15, 22],
            runtimeBadge: "no leak",
            viz: [
              {
                type: "lanes",
                title: "Caller times out at 15ms; worker exits cleanly",
                lanes: [
                  { name: "caller", blocks: [{ label: "waiting…", tone: "c" }, { label: "ctx.Done → return", tone: "a" }] },
                  { name: "worker", blocks: [{ label: "work 50ms", tone: "b" }, { label: "cap=1 / ctx exit ✓", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: " context deadline exceeded\n"
          }
        ]
      },
      {
        id: "sync-primitives",
        title: "Mutex, RWMutex, Once & Atomic",
        subtitle: "Pick the simplest synchronization tool: mutex for structs, OnceValue for lazy init, atomic for counters.",
        keywords: ["sync.Mutex", "sync.RWMutex", "sync.Once", "OnceValue", "atomic", "lock-free", "counter"],
        quiz: {
          q: "Which primitive is ideal for a single hot-path integer counter incremented from many goroutines?",
          options: [
            "sync.Once",
            "atomic.Int64",
            "A map[string]int",
            "Unbuffered channel with select"
          ],
          answer: 1,
          explain: "atomic.Int64 updates a counter lock-free with minimal overhead compared to acquiring a mutex."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use sync/atomic for counters & sync.OnceValue for lazy init",
            body: "For a single flag or counter, <code>atomic.Int64</code> avoids lock contention completely. For expensive one-time initialization, use <code>sync.Once</code> (or Go 1.21+ <code>sync.OnceValue</code> / <code>OnceValues</code> in native Go builds) so the initializer runs exactly once across concurrent callers.",
            callout: { tone: "tip", title: "Choosing the right primitive", text: "Mutex: protect related struct fields. RWMutex: read-heavy maps/caches. Once/OnceValue: lazy one-time init. Atomic: single counter or bool flag." },
            card: { title: "Never copy a sync.Mutex", text: "Always pass structs containing a Mutex or WaitGroup by pointer (*T)—copying resets internal lock state and causes subtle races." },
            code: `package main

import (
    "fmt"
    "sync"
    "sync/atomic"
)

func main() {
    var hits atomic.Int64
    var once sync.Once
    var cfg string
    loadConfig := func() string {
        once.Do(func() {
            fmt.Println("loading once!")
            cfg = "prod-config"
        })
        return cfg
    }

    var wg sync.WaitGroup
    for i := 0; i < 4; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            hits.Add(1)
            _ = loadConfig()
        }()
    }
    wg.Wait()
    fmt.Println("hits:", hits.Load(), "cfg:", loadConfig())
}`,
            activeLines: [10, 11, 21, 22],
            runtimeBadge: "lock-free + once",
            viz: [
              {
                type: "mem",
                title: "Shared state",
                items: [
                  { name: "hits", type: "atomic.Int64", value: "4 (exact!)", state: "new" },
                  { name: "loadConfig", type: "sync.OnceValue", value: "ran 1×, cached", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "loading once!\nhits: 4 cfg: prod-config\n"
          }
        ]
      },
      {
        id: "structured-concurrency",
        title: "Worker Pools, Semaphores & errgroup",
        subtitle: "Bound concurrency cleanly so traffic spikes never exhaust memory or database connections.",
        keywords: ["worker pool", "errgroup", "WithContext", "SetLimit", "semaphore", "fan-out", "fan-in", "pipeline"],
        quiz: {
          q: "What does `g.SetLimit(5)` on an `errgroup.Group` guarantee?",
          options: [
            "At most 5 errors are collected",
            "At most 5 goroutines spawned via g.Go run concurrently",
            "Each goroutine retries 5 times",
            "The program exits after 5 seconds"
          ],
          answer: 1,
          explain: "SetLimit caps active goroutines inside the errgroup, providing effortless bounded concurrency without manually building a worker pool."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bounded worker pool (fan-out / fan-in)",
            body: "Launching one goroutine per item works for 10 items and melts production at 100,000 items. Use a fixed pool of workers (or <code>golang.org/x/sync/semaphore</code> / <code>errgroup.SetLimit</code>) to cap parallelism.",
            callout: { tone: "tip", title: "Closing channels safely", text: "Only the sender should close a channel—never the receiver. Closing a channel twice or sending to a closed channel panics." },
            card: { title: "When to use semaphore", text: "Reach for golang.org/x/sync/semaphore when you need weighted permits (e.g., limiting memory-heavy tasks by megabytes instead of goroutine count)." },
            code: `package main

import (
    "fmt"
    "sync"
)

func main() {
    jobs := make(chan int, 6)
    results := make(chan int, 6)
    var wg sync.WaitGroup

    for w := 1; w <= 2; w++ { // bounded to 2 workers
        wg.Add(1)
        go func() {
            defer wg.Done()
            for j := range jobs {
                results <- j * j
            }
        }()
    }

    for j := 1; j <= 4; j++ { jobs <- j }
    close(jobs)
    wg.Wait()
    close(results)

    for r := range results { fmt.Println(r) }
}`,
            activeLines: [13, 17, 24, 25, 26],
            runtimeBadge: "max 2 workers",
            viz: [
              {
                type: "lanes",
                title: "4 jobs bounded across 2 workers",
                lanes: [
                  { name: "jobs", blocks: [{ label: "1", tone: "c" }, { label: "2", tone: "c" }, { label: "3", tone: "c" }, { label: "4", tone: "c" }] },
                  { name: "worker 1", blocks: [{ label: "1²=1", tone: "b" }, { label: "3²=9", tone: "b" }] },
                  { name: "worker 2", blocks: [{ label: "2²=4", tone: "b" }, { label: "4²=16", tone: "b" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "1\n4\n9\n16\n"
          },
          {
            tag: "PATTERN",
            title: "Production shortcut: errgroup.WithContext + SetLimit",
            body: "<code>golang.org/x/sync/errgroup</code> cancels sibling goroutines on the first error, returns that error cleanly, and caps concurrency via <code>SetLimit(n)</code>.",
            code: `// Requires: go get golang.org/x/sync/errgroup
package main

import (
    "context"
    "golang.org/x/sync/errgroup"
)

func fetchAll(ctx context.Context, urls []string, fetch func(context.Context, string) error) error {
    g, ctx := errgroup.WithContext(ctx)
    g.SetLimit(5) // bounded concurrency!

    for _, u := range urls {
        g.Go(func() error {
            return fetch(ctx, u)
        })
    }
    return g.Wait() // waits for all, returns 1st error
}`,
            activeLines: [10, 11, 14, 18],
            runtimeBadge: "x/sync/errgroup",
            viz: [
              {
                type: "flow",
                title: "errgroup lifecycle",
                nodes: [
                  { label: "WithContext(ctx)", state: "" },
                  { label: "SetLimit(5)", state: "active" },
                  { label: "1st err cancels ctx", state: "err" },
                  { label: "g.Wait()", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" },
            card: { title: "External module note", text: "golang.org/x/sync/errgroup & semaphore live outside stdlib (not pre-bundled in WASM), so run them locally with go run / go test." }
          }
        ]
      },
      {
        id: "race-detection",
        title: "Race Detection & Memory Model",
        subtitle: "Catch subtle shared-memory bugs automatically with go test -race.",
        keywords: ["race", "data race", "-race", "memory model", "happens-before", "detector"],
        quiz: {
          q: "What establishes a happens-before guarantee between two goroutines in Go?",
          options: [
            "time.Sleep(10 * time.Millisecond)",
            "Channel send/receive, mutex Unlock/Lock, WaitGroup Done/Wait, or atomic operations",
            "Writing a comment explaining ordering",
            "Declaring the variable as global"
          ],
          answer: 1,
          explain: "Only real synchronization primitives (channels, mutexes, WaitGroup, atomics) create happens-before ordering in the Go memory model. Sleep never does."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Data races break even simple counters",
            body: "<code>count++</code> is <strong>three</strong> steps (read, add 1, write). Two goroutines running it unsynchronized overwrite each other’s updates—and <code>go test -race</code> flags the exact conflicting lines.",
            callout: { tone: "warn", title: "Sleep is NOT synchronization", text: "time.Sleep() only hides races during local testing. Always run go test -race ./... in CI—even on packages you think are single-threaded." },
            card: { title: "Happens-before guarantee", text: "A channel send happens before its receive finishes; a mutex Unlock happens before the next Lock; wg.Done() happens before wg.Wait() returns." },
            code: `// Run locally with: go test -race ./...
package main

import (
    "fmt"
    "sync"
)

func main() {
    var count int
    var wg sync.WaitGroup
    for i := 0; i < 1000; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            count++ // DATA RACE: concurrent read+write!
        }()
    }
    wg.Wait()
    fmt.Println("expected 1000, got:", count)
}`,
            errLines: [16],
            runtimeBadge: "DATA RACE",
            viz: [
              {
                type: "mem",
                title: "Lost update interleaving",
                tone: "err",
                items: [
                  { name: "G1 reads", type: "t=1", value: "count = 41" },
                  { name: "G2 reads", type: "t=2", value: "count = 41 (stale!)", state: "err" },
                  { name: "both write", type: "t=3", value: "42 (1 update lost!)", state: "err" }
                ]
              }
            ],
            status: { text: "race warning", tone: "err" },
            stderr: "WARNING: DATA RACE\nWrite at 0x00c000018098 by goroutine 8\nPrevious write by goroutine 7\nFix: use atomic.Int64 or sync.Mutex."
          }
        ]
      }
    ]
  }
];
