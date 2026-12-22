export const chaptersPart3 = [
  {
    n: "05",
    title: "Errors & Defer",
    lessons: [
      {
        id: "errors",
        title: "Errors as Values",
        subtitle: "Handle failures right where they happen, wrap them with context, and inspect with errors.Is.",
        keywords: ["error", "err != nil", "wrap", "errors.Is", "fmt.Errorf", "%w", "sentinel"],
        quiz: {
          q: "Which format verb wraps an underlying error so `errors.Is` can still match it?",
          options: ["%v", "%s", "%w", "%e"],
          answer: 2,
          explain: "%w wraps the error inside a chain. errors.Is walks that chain to check for sentinel errors like ErrNotFound."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Check err != nil right away",
            body: "Go treats errors as ordinary values rather than thrown exceptions. Return early on error so the “happy path” stays flat and readable.",
            callout: { tone: "tip", title: "Error style", text: "Write lowercase error strings without trailing punctuation (e.g., \"load user: not found\") so wrapping with %w reads naturally." },
            card: { title: "Handle errors explicitly", text: "Flat `if err != nil { return ... }` blocks make every failure path obvious right next to the call that can fail." },
            code: `package main

import (
    "errors"
    "fmt"
)

var ErrNotFound = errors.New("not found")

func findUser(id int) (string, error) {
    if id != 1 {
        return "", fmt.Errorf("load user %d: %w", id, ErrNotFound)
    }
    return "Ada", nil
}

func main() {
    name, err := findUser(99)
    if err != nil {
        fmt.Println("err:", err)
        return
    }
    fmt.Println(name)
}`,
            activeLines: [12, 18, 19, 20, 21],
            runtimeBadge: "wrapped",
            viz: [
              {
                type: "flow",
                title: "Error chain created by %w",
                nodes: [
                  { label: "outer: \"load user 99\"", state: "err" },
                  { label: "wraps → ErrNotFound", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "err: load user 99: not found\n"
          },
          {
            tag: "PATTERN",
            title: "Match wrapped errors with errors.Is",
            body: "Never compare error strings with <code>==</code>! Use <code>errors.Is(err, ErrNotFound)</code> to walk the wrapped error chain cleanly.",
            code: `package main

import (
    "errors"
    "fmt"
)

var ErrNotFound = errors.New("not found")

func main() {
    err := fmt.Errorf("api: %w", ErrNotFound)
    fmt.Println("is not found?", errors.Is(err, ErrNotFound))
}`,
            activeLines: [12],
            runtimeBadge: "unwrap",
            viz: [
              {
                type: "mem",
                title: "errors.Is traversal",
                items: [
                  { name: "step 1", type: "outer", value: "api: not found" },
                  { name: "step 2", type: "unwrap", value: "ErrNotFound == match! ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "is not found? true\n"
          }
        ]
      },
      {
        id: "defer",
        title: "defer & Cleanup Stack",
        subtitle: "Schedule cleanup right next to resource creation—deferred calls run LIFO on return.",
        keywords: ["defer", "lifo", "stack", "close", "cleanup", "arguments", "evaluated"],
        quiz: {
          q: "If a function defers `A`, then `B`, then `C`, in what order do they run?",
          options: ["A, B, C", "C, B, A (last-in, first-out)", "Random order", "Simultaneously"],
          answer: 1,
          explain: "Deferred calls are pushed onto a per-function stack and popped in reverse (LIFO) order right before the function returns."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Each defer pushes onto a stack",
            body: "Think of <code>defer</code> like closing a file or unlocking a mutex right after opening it. Calls aren’t executed yet—they wait on the function’s defer stack.",
            callout: { tone: "tip", title: "Keep resource close next to open", text: "Putting `defer f.Close()` on the line right after opening a file ensures cleanup runs on EVERY return path—even errors." },
            card: { title: "Function-scoped", text: "defer runs when the enclosing function returns, NOT at the end of a `for` loop iteration—avoid deferring inside huge loops." },
            code: `package main

import "fmt"

func main() {
    fmt.Println("start")
    defer fmt.Println("first")
    defer fmt.Println("second")
    fmt.Println("end")
}`,
            activeLines: [7, 8],
            runtimeBadge: "push LIFO",
            viz: [
              {
                type: "stack",
                title: "Defer stack (top runs first)",
                items: [
                  { label: "fmt.Println(\"first\")", meta: "pushed #1" },
                  { label: "fmt.Println(\"second\")", meta: "pushed #2 (top)", state: "top" }
                ]
              }
            ],
            status: { text: "running", tone: "wait" },
            stdout: "start\nend\n"
          },
          {
            tag: "RUNTIME",
            title: "On return, deferred calls pop in reverse!",
            body: "When <code>main()</code> finishes line 9, Go drains the stack from top to bottom: <code>second</code> prints before <code>first</code>.",
            callout: { tone: "tip", title: "Keep resource close next to open", text: "Putting `defer f.Close()` on the line right after opening a file ensures cleanup runs on EVERY return path—even errors." },
            card: { title: "Function-scoped", text: "defer runs when the enclosing function returns, NOT at the end of a `for` loop iteration—avoid deferring inside huge loops." },
            code: `package main

import "fmt"

func main() {
    fmt.Println("start")
    defer fmt.Println("first")
    defer fmt.Println("second")
    fmt.Println("end")
}`,
            okLines: [7, 8],
            runtimeBadge: "unwind",
            viz: [
              {
                type: "stack",
                title: "Unwinding LIFO stack",
                items: [
                  { label: "fmt.Println(\"first\")", meta: "ran 2nd", state: "popped" },
                  { label: "fmt.Println(\"second\")", meta: "ran 1st", state: "popped" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "start\nend\nsecond\nfirst\n"
          },
          {
            tag: "WATCH OUT",
            title: "Arguments are evaluated immediately!",
            body: "Here <code>x</code> is <code>10</code> when <code>defer</code> runs on line 7, so <code>10</code> is captured—even though <code>x</code> changes to <code>99</code> right afterward.",
            callout: { tone: "warn", title: "Subtle rule", text: "Wrap in a closure defer func() { fmt.Println(x) }() if you need the final value." },
            code: `package main

import "fmt"

func main() {
    x := 10
    defer fmt.Println("deferred x:", x) // captures 10!
    x = 99
    fmt.Println("current x:", x)
}`,
            errLines: [7],
            runtimeBadge: "captured 10",
            viz: [
              {
                type: "mem",
                title: "Captured argument vs live var",
                tone: "amber",
                items: [
                  { name: "deferred arg", type: "copied at line 7", value: "10", state: "ptr" },
                  { name: "x", type: "updated at line 8", value: "99", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "current x: 99\ndeferred x: 10\n"
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Concurrency & HTTP",
    lessons: [
      {
        id: "goroutines",
        title: "Goroutines & WaitGroup",
        subtitle: "Launch thousands of lightweight tasks with the `go` keyword—and wait for them safely.",
        keywords: ["goroutine", "concurrency", "go", "WaitGroup", "sync", "Done", "Wait"],
        lab: { kind: "waitgroup" },
        quiz: {
          q: "What happens if `main()` finishes while background goroutines are still running?",
          options: [
            "Go automatically waits for all goroutines",
            "The program exits immediately, cutting them off",
            "Go throws a deadlock error",
            "They turn into OS daemons"
          ],
          answer: 1,
          explain: "When main() returns, the process ends right away. Use sync.WaitGroup (or a channel) to wait for goroutines to finish."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "main() won’t wait for goroutines!",
            body: "Prefixing a call with <code>go</code> starts it concurrently and returns immediately. If <code>main()</code> exits first, the goroutine never gets to print.",
            callout: { tone: "warn", title: "Try the lab above!", text: "Toggle WaitGroup ON/OFF to see why waiting matters." },
            code: `package main

import "fmt"

func work(id int) {
    fmt.Println("done:", id)
}

func main() {
    go work(1)
    go work(2)
    // main exits before work finishes!
}`,
            errLines: [10, 11],
            runtimeBadge: "race to exit",
            viz: [
              {
                type: "lanes",
                title: "Execution timeline",
                lanes: [
                  { name: "main", blocks: [{ label: "go #1", tone: "a" }, { label: "go #2", tone: "a" }, { label: "EXIT!", tone: "err" }] },
                  { name: "g#1", blocks: [{ label: "starting… (killed)", tone: "err" }] },
                  { name: "g#2", blocks: [{ label: "starting… (killed)", tone: "err" }] }
                ]
              }
            ],
            status: { text: "exit 0 (too early!)", tone: "wait" },
            stdout: "(nothing printed—main exited first!)"
          },
          {
            tag: "PATTERN",
            title: "Coordinate cleanly with sync.WaitGroup",
            body: "Call <code>wg.Add(1)</code> before launching, <code>defer wg.Done()</code> inside the goroutine, and <code>wg.Wait()</code> in <code>main()</code> so it blocks until the counter hits <code>0</code>.",
            callout: { tone: "tip", title: "Pass &wg as a pointer", text: "Always pass *sync.WaitGroup (never a value copy) and call wg.Add(1) BEFORE launching the goroutine to avoid a race with wg.Wait()." },
            card: { title: "Concurrency ≠ Parallelism", text: "Goroutines are tiny (~2 KB initial stack) and multiplexed by the Go runtime scheduler onto OS threads automatically." },
            code: `package main

import (
    "fmt"
    "sync"
)

func work(id int, wg *sync.WaitGroup) {
    defer wg.Done()
    fmt.Println("done:", id)
}

func main() {
    var wg sync.WaitGroup
    for i := 1; i <= 2; i++ {
        wg.Add(1)
        go work(i, &wg)
    }
    wg.Wait()
    fmt.Println("all finished")
}`,
            activeLines: [16, 17, 19],
            okLines: [9],
            runtimeBadge: "WaitGroup = 0",
            viz: [
              {
                type: "lanes",
                title: "Synchronized timeline",
                lanes: [
                  { name: "main", blocks: [{ label: "Add(2)", tone: "c" }, { label: "Wait()…", tone: "c" }, { label: "all finished", tone: "ok" }] },
                  { name: "g#1", blocks: [{ label: "work(1)", tone: "b" }, { label: "Done()", tone: "ok" }] },
                  { name: "g#2", blocks: [{ label: "work(2)", tone: "b" }, { label: "Done()", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "done: 2\ndone: 1\nall finished\n"
          }
        ]
      },
      {
        id: "channels",
        title: "Channels (Unbuffered & Buffered)",
        subtitle: "Share memory by communicating: pass typed values safely between goroutines.",
        keywords: ["channel", "chan", "<-", "buffered", "unbuffered", "send", "receive", "deadlock"],
        quiz: {
          q: "What happens when a goroutine sends to an unbuffered channel with no receiver waiting?",
          options: [
            "The value is dropped silently",
            "The sender blocks until another goroutine receives it",
            "The channel doubles its buffer automatically",
            "It always returns false"
          ],
          answer: 1,
          explain: "Unbuffered channels synchronize sender and receiver: a send blocks until a receive happens (and vice versa)."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Unbuffered channel = direct handoff",
            body: "<code>make(chan string)</code> has capacity <code>0</code>. The sender pauses until the receiver is ready, transferring the value safely without locks.",
            callout: { tone: "tip", title: "Proverb", text: "“Don’t communicate by sharing memory; share memory by communicating.” Unbuffered channels synchronize both goroutines at the handoff." },
            card: { title: "Deadlock tip", text: "Sending on an unbuffered channel inside the ONLY goroutine throws: fatal error: all goroutines are asleep - deadlock!" },
            code: `package main

import "fmt"

func main() {
    ch := make(chan string)
    go func() {
        ch <- "ping" // blocks until received
    }()
    msg := <-ch      // receives "ping"
    fmt.Println(msg)
}`,
            activeLines: [8, 10],
            runtimeBadge: "handoff",
            viz: [
              {
                type: "channel",
                title: "ch (unbuffered chan string)",
                slots: [{ val: "\"ping\"", filled: true }],
                note: "goroutine → ch → main (synchronized handoff)"
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "ping\n"
          },
          {
            tag: "PATTERN",
            title: "Buffered channel = small FIFO queue",
            body: "<code>make(chan int, 2)</code> lets a sender drop up to <code>2</code> values without blocking. Only a 3rd send waits until someone reads.",
            code: `package main

import "fmt"

func main() {
    jobs := make(chan int, 2)
    jobs <- 101 // fits!
    jobs <- 102 // fits!
    fmt.Println(<-jobs, <-jobs)
}`,
            activeLines: [6, 7, 8],
            runtimeBadge: "buf 2/2",
            viz: [
              {
                type: "channel",
                title: "jobs (buffered cap=2)",
                slots: [
                  { val: "101", filled: true },
                  { val: "102", filled: true }
                ],
                note: "FIFO order: 101 comes out before 102"
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "101 102\n"
          }
        ]
      },
      {
        id: "select",
        title: "select & Timeouts",
        subtitle: "Wait on multiple channels at once—whichever is ready first wins.",
        keywords: ["select", "timeout", "time.After", "channel", "multiplex", "default"],
        quiz: {
          q: "What is a common idiomatic way to add a timeout to a channel receive in Go?",
          options: [
            "Wrap it in try/catch",
            "Use select with case <-time.After(duration)",
            "Pass a timeout argument to <-ch",
            "Set a global timer variable"
          ],
          answer: 1,
          explain: "select listens to both your work channel and time.After(...), taking whichever delivers a value first."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Race a result channel against a timeout",
            body: "<code>select</code> looks like <code>switch</code>, but every <code>case</code> waits on a channel operation. Whichever arrives first executes.",
            callout: { tone: "amber", title: "Prefer context.WithTimeout in loops", text: "In hot loops, reuse time.NewTimer or context.WithTimeout instead of calling time.After repeatedly (each un-fired timer stays alive until it expires)." },
            card: { title: "Non-blocking select", text: "Add a `default:` branch inside select to try sending/receiving immediately without blocking." },
            code: `package main

import (
    "fmt"
    "time"
)

func main() {
    res := make(chan string, 1)
    go func() {
        time.Sleep(300 * time.Millisecond)
        res <- "slow reply"
    }()

    select {
    case msg := <-res:
        fmt.Println(msg)
    case <-time.After(100 * time.Millisecond):
        fmt.Println("timed out!")
    }
}`,
            activeLines: [15, 18, 19],
            runtimeBadge: "timeout wins",
            viz: [
              {
                type: "lanes",
                title: "100ms timeout fires before 300ms reply",
                lanes: [
                  { name: "res", blocks: [{ label: "sleeping 300ms…", tone: "b" }] },
                  { name: "time.After", blocks: [{ label: "100ms ✓ WINNER", tone: "a" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "timed out!\n"
          }
        ]
      },
      {
        id: "http-server",
        title: "Your First HTTP Server",
        subtitle: "Serve real JSON APIs using only Go’s built-in net/http standard library.",
        keywords: ["http", "server", "net/http", "handler", "json", "ResponseWriter", "api"],
        quiz: {
          q: "Do you need a third-party framework to build a production HTTP server in Go?",
          options: [
            "Yes, Go has no HTTP server built in",
            "No, net/http and encoding/json are in the standard library",
            "Only for JSON responses",
            "Yes, for routing GET requests"
          ],
          answer: 1,
          explain: "Go's standard library ships a fast, concurrent net/http server and encoding/json right out of the box."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Register a handler and encode JSON",
            body: "Every incoming HTTP request runs in its own goroutine automatically! Your handler reads <code>r</code> (<code>*http.Request</code>) and writes the response to <code>w</code> (<code>http.ResponseWriter</code>).",
            callout: { tone: "tip", title: "One goroutine per request", text: "Unlike single-threaded event loops, Go’s net/http handles each incoming request concurrently—just remember to guard shared state!" },
            card: { title: "Next step", text: "See Chapter 10 (Hardened net/http & Graceful Shutdown) for timeouts, body caps, middleware, and SIGTERM draining." },
            code: `package main

import (
    "encoding/json"
    "net/http"
)

func main() {
    http.HandleFunc("GET /hello", func(w http.ResponseWriter, r *http.Request) {
        w.Header().Set("Content-Type", "application/json")
        json.NewEncoder(w).Encode(map[string]string{
            "message": "hello from Go!",
        })
    })
    http.ListenAndServe(":8080", nil)
}`,
            activeLines: [9, 10, 11, 12, 13],
            runtimeBadge: "net/http",
            viz: [
              {
                type: "flow",
                title: "Request lifecycle (runs in its own goroutine)",
                nodes: [
                  { label: "GET /hello", state: "" },
                  { label: "ServeMux", state: "" },
                  { label: "handler(w, r)", state: "active" },
                  { label: "200 JSON", state: "active" }
                ]
              }
            ],
            status: { text: "200 OK", tone: "ok" },
            http: {
              head: "HTTP/1.1 200 OK · application/json",
              body: `{\n  "message": "hello from Go!"\n}`
            }
          },
          {
            tag: "OUTPUT",
            title: "Live server running on :8080",
            body: "<code>http.ListenAndServe(\":8080\", nil)</code> blocks and serves concurrent requests indefinitely using Go’s built-in goroutine-per-connection model.",
            callout: { tone: "tip", title: "One goroutine per request", text: "Unlike single-threaded event loops, Go’s net/http handles each incoming request concurrently—just remember to guard shared state!" },
            card: { title: "Next step", text: "See Chapter 10 (Hardened net/http & Graceful Shutdown) for timeouts, body caps, middleware, and SIGTERM draining." },
            code: `package main

import (
    "encoding/json"
    "net/http"
)

func main() {
    http.HandleFunc("GET /hello", func(w http.ResponseWriter, r *http.Request) {
        w.Header().Set("Content-Type", "application/json")
        json.NewEncoder(w).Encode(map[string]string{
            "message": "hello from Go!",
        })
    })
    http.ListenAndServe(":8080", nil)
}`,
            okLines: [15],
            runtimeBadge: "serving",
            viz: [
              {
                type: "lanes",
                title: "Concurrent requests handled safely",
                lanes: [
                  { name: "req #1", blocks: [{ label: "GET /hello → 200", tone: "ok" }] },
                  { name: "req #2", blocks: [{ label: "GET /hello → 200", tone: "b" }] },
                  { name: "req #3", blocks: [{ label: "GET /hello → 200", tone: "b" }] }
                ]
              }
            ],
            status: { text: "listening :8080", tone: "ok" },
            http: {
              head: "curl http://localhost:8080/hello",
              body: `{"message":"hello from Go!"}`
            }
          }
        ]
      }
    ]
  }
];
