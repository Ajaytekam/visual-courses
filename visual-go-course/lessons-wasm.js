export const chaptersWasm = [
  {
    n: "15",
    title: "Go WebAssembly",
    lessons: [
      {
        id: "go-wasm-basics",
        title: "Compiling Go to WASM (js/wasm)",
        subtitle: "Build browser-ready Go binaries with GOOS=js GOARCH=wasm, wasm_exec.js, and proper CSP/MIME setup.",
        keywords: ["wasm", "webassembly", "GOOS=js", "GOARCH=wasm", "wasm_exec.js", "application/wasm", "csp", "lazy load"],
        quiz: {
          q: "Where is `wasm_exec.js` located in Go 1.24 and newer?",
          options: [
            "$(go env GOROOT)/bin/wasm_exec.js",
            "$(go env GOROOT)/lib/wasm/wasm_exec.js",
            "You have to download it from npm",
            "It is embedded automatically inside index.html"
          ],
          answer: 1,
          explain: "Starting in Go 1.24, Go moved wasm_exec.js from misc/wasm/ to lib/wasm/. Always copy it from the exact same Go version that built your .wasm binary."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Build target & matching wasm_exec.js",
            body: "Go compiles natively to browser WebAssembly with <code>GOOS=js GOARCH=wasm</code>. Copy <code>wasm_exec.js</code> from the <strong>exact same Go installation</strong> you compiled with—mismatched runtime glue fails to boot.",
            callout: { tone: "tip", title: "Go 1.24+ path change", text: "wasm_exec.js moved from $(go env GOROOT)/misc/wasm/ to $(go env GOROOT)/lib/wasm/ in Go 1.24+." },
            code: `# 1. Copy Go's JS/WASM runtime glue (matches your Go version!)
$ cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ./wasm/wasm_exec.js

# 2. Compile a stripped release .wasm binary
$ GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o ./wasm/app.wasm .

# 3. Check raw vs gzipped transfer size
$ ls -lh ./wasm/app.wasm
$ gzip -c ./wasm/app.wasm | wc -c`,
            activeLines: [2, 5, 8, 9],
            runtimeBadge: "js/wasm build",
            viz: [
              {
                type: "flow",
                title: "Go → Browser WASM pipeline",
                nodes: [
                  { label: "main.go", state: "" },
                  { label: "GOOS=js GOARCH=wasm", state: "active" },
                  { label: "app.wasm + wasm_exec.js", state: "active" },
                  { label: "Browser", state: "" }
                ]
              }
            ],
            status: { text: "compiled", tone: "ok" },
            card: { title: "Server & CSP requirements", text: "Serve .wasm with MIME type application/wasm + gzip/brotli, and include 'wasm-unsafe-eval' in your script-src CSP header." }
          },
          {
            tag: "PATTERN",
            title: "Lazy-load WASM & stream download progress",
            body: "Go WASM binaries are several megabytes compressed. Load them only when the user actually triggers a feature (like clicking <strong>Run</strong>), and stream bytes via <code>resp.body.getReader()</code> so initial page load stays instant.",
            callout: { tone: "tip", title: "Static hosting works great", text: "GitHub Pages, Vercel, and Cloudflare Pages serve .wasm with compression automatically—no backend required." },
            code: `// Browser JS loader (runs inside a Web Worker)
const resp = await fetch("./app.wasm");
const bytes = await resp.arrayBuffer();

const go = new Go(); // provided by wasm_exec.js
const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
go.run(instance);`,
            activeLines: [2, 5, 6, 7],
            runtimeBadge: "browser loader",
            viz: [
              {
                type: "mem",
                title: "Loading strategy",
                items: [
                  { name: "initial load", type: "HTML/JS/CSS", value: "< 100 KB (instant) ✓", state: "new" },
                  { name: "first Run click", type: "fetch yaegi.wasm", value: "5.25 MB gz (cached)", state: "changed" }
                ]
              }
            ],
            status: { text: "lazy loaded", tone: "ok" },
            card: { title: "Avoid file:// URLs", text: "ES modules, fetch(), and Web Workers require HTTP (e.g., python3 -m http.server 8080)." }
          }
        ]
      },
      {
        id: "go-wasm-js-bridge",
        title: "syscall/js, Async Goroutines & Workers",
        subtitle: "Export Go functions to JavaScript safely without deadlocking the browser event loop.",
        keywords: ["syscall/js", "js.FuncOf", "js.Global", "worker", "deadlock", "async", "select {}", "Release"],
        quiz: {
          q: "Why should blocking operations (`time.Sleep`, channels, `WaitGroup.Wait`) inside a `js.FuncOf` callback run inside a new goroutine?",
          options: [
            "Because Go forbids goroutines in WebAssembly",
            "Because synchronous js.FuncOf runs on the JS event loop—blocking it deadlocks the Go WASM runtime",
            "To skip compiling wasm_exec.js",
            "To reduce the binary size by half"
          ],
          answer: 1,
          explain: "js.FuncOf runs synchronously on the JS thread. Spawning `go func() { ... callback.Invoke(result) }()` lets Go's scheduler and timers execute asynchronously without deadlocking."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Expose Go functions with syscall/js",
            body: "Add <code>//go:build js &amp;&amp; wasm</code> so the file only compiles for WebAssembly. Register functions on <code>js.Global()</code> using <code>js.FuncOf</code> and keep the Go runtime alive forever with <code>select {}</code>.",
            callout: { tone: "amber", title: "Don't let main() return!", text: "If main() exits, the Go WASM instance shuts down immediately and later JS calls to your registered functions throw an error." },
            code: `//go:build js && wasm

package main

import "syscall/js"

func add(_ js.Value, args []js.Value) any {
    if len(args) < 2 {
        return 0
    }
    return args[0].Int() + args[1].Int()
}

func main() {
    js.Global().Set("goAdd", js.FuncOf(add))
    select {} // keep the Go runtime alive for JS calls!
}`,
            activeLines: [1, 7, 15, 16],
            runtimeBadge: "syscall/js",
            viz: [
              {
                type: "mem",
                title: "JS ↔ Go bridge",
                items: [
                  { name: "js.Global().Set", type: "export", value: "window.goAdd", state: "new" },
                  { name: "args[0].Int()", type: "input", value: "JS number → Go int" },
                  { name: "select {}", type: "lifecycle", value: "keeps instance alive", state: "changed" }
                ]
              }
            ],
            status: { text: "exported", tone: "ok" },
            card: { title: "Release dynamic callbacks", text: "For temporary callbacks created dynamically at runtime, call fn.Release() once JS no longer needs them." }
          },
          {
            tag: "WATCH OUT",
            title: "Run async in a goroutine + host inside a Web Worker",
            body: "Calling <code>time.Sleep</code>, channels, or <code>wg.Wait()</code> directly inside a synchronous <code>js.FuncOf</code> deadlocks the JS event loop. Spawn a goroutine that calls a JS callback when finished—and host the entire WASM runtime inside a <strong>Web Worker</strong> so heavy work never freezes the UI.",
            callout: { tone: "warn", title: "Real pattern used by this app", text: "Learn Go runs Yaegi inside ./wasm/worker.js with runGoAsync() + a 6s timeout watchdog that terminates runaway infinite loops cleanly!" },
            code: `//go:build js && wasm

package main

import (
    "syscall/js"
    "time"
)

func runAsync(_ js.Value, args []js.Value) any {
    input := args[0].String()
    cb := args[1] // JS callback function

    go func() {
        time.Sleep(50 * time.Millisecond) // safe inside goroutine!
        cb.Invoke("processed: " + input)
    }()
    return nil // returns immediately to JS event loop
}`,
            activeLines: [14, 15, 16, 18],
            runtimeBadge: "async worker",
            viz: [
              {
                type: "lanes",
                title: "Non-blocking UI architecture",
                lanes: [
                  { name: "Main UI", blocks: [{ label: "postMessage()", tone: "b" }, { label: "stays responsive ✓", tone: "ok" }] },
                  { name: "Worker", blocks: [{ label: "go func() + Sleep", tone: "c" }, { label: "cb.Invoke()", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "no deadlock", tone: "ok" },
            card: { title: "Watchdog tip", text: "Unlike Go threads, you can forcibly kill an infinite loop in the browser by calling worker.terminate() and spawning a fresh Worker." }
          }
        ]
      },
      {
        id: "go-wasm-optimize",
        title: "Trimming Size & wasip1 (WASI)",
        subtitle: "Cut WASM bundle size with dead-code elimination, trimmed symbol maps, and know when to use WASI.",
        keywords: ["trim", "size", "minstdlib", "yaegi", "wasip1", "wasi", "wazero", "wasmtime", "brotli", "gzip"],
        quiz: {
          q: "Why doesn’t filtering a `stdlib.Symbols` map inside a `for` loop shrink a compiled Go WASM binary?",
          options: [
            "Go disables dead-code elimination on maps",
            "Because referencing stdlib.Symbols still links every imported package's init() into the binary",
            "Because gzip cannot compress maps",
            "Because WASM always has a fixed 37 MB size"
          ],
          answer: 1,
          explain: "To let Go’s linker drop unused packages, you must avoid importing the full stdlib package altogether—include only the specific symbol files you need (like minstdlib)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Trim imported packages to shrink WASM",
            body: "Go WASM binaries bundle the Go runtime and GC, so unused imports add up quickly. Replacing Yaegi’s full <code>stdlib.Symbols</code> (~170 packages) with a 28-package <code>minstdlib</code> cut this app’s <code>yaegi.wasm</code> from <strong>37 MB → 22 MB raw</strong> (<strong>8.36 MB → 5.25 MB gzipped</strong>).",
            callout: { tone: "tip", title: "Brotli saves even more", text: "On CDNs like Vercel or Cloudflare Pages, Brotli typically trims Go WASM transfers another 20–25% smaller than gzip." },
            code: `# Rebuilding Learn Go's trimmed Yaegi WASM:
$ cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ./wasm/wasm_exec.js
$ cd /Users/ajaykt/ATGSystems/Visual-Courses/yaegi-wasm-build
$ GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o yaegi.wasm .

# Real size savings measured on this repo:
#   Full stdlib.Symbols : 37 MB raw  / 8.36 MB gzip
#   Trimmed minstdlib   : 22 MB raw  / 5.25 MB gzip  (-40% raw / -37% gz!)`,
            activeLines: [4, 7, 8],
            runtimeBadge: "-40% size",
            viz: [
              {
                type: "mem",
                title: "Bundle size comparison",
                items: [
                  { name: "full stdlib", type: "~170 pkgs", value: "37 MB / 8.36 MB gz", state: "dim" },
                  { name: "minstdlib", type: "28 pkgs", value: "22 MB / 5.25 MB gz ✓", state: "new" }
                ]
              }
            ],
            status: { text: "optimized", tone: "ok" },
            card: { title: "Skip Git LFS on Pages", text: "22 MB is well under GitHub’s 100 MB limit—commit directly (or build in GitHub Actions) rather than using LFS on GitHub Pages." }
          },
          {
            tag: "CONCEPT",
            title: "Server-side WASM: GOOS=wasip1 GOARCH=wasm",
            body: "Not all WebAssembly runs in browsers! Go also compiles to <strong>WASI Preview 1</strong> (<code>wasip1</code>), letting you run sandboxed Go plugins or CLIs inside runtimes like <strong>wazero</strong> (pure Go) or <strong>Wasmtime</strong>—with no JS or browser required.",
            callout: { tone: "tip", title: "When to pick each target", text: "Use js/wasm for interactive browser apps (DOM, Canvas, Workers). Use wasip1/wasm for sandboxed plugins and edge/CLI runtimes." },
            code: `# Browser target (needs wasm_exec.js + syscall/js):
$ GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o app.wasm .

# WASI target (no browser needed; runs in wazero / wasmtime):
$ GOOS=wasip1 GOARCH=wasm go build -trimpath -ldflags="-s -w" -o app.wasi.wasm .`,
            activeLines: [2, 5],
            runtimeBadge: "js vs wasip1",
            viz: [
              {
                type: "mem",
                title: "Two Go WASM targets",
                items: [
                  { name: "js/wasm", type: "browser", value: "DOM, Workers, syscall/js", state: "new" },
                  { name: "wasip1/wasm", type: "server/CLI", value: "wazero, Wasmtime, plugins", state: "new" }
                ]
              }
            ],
            status: { text: "WASI ready", tone: "ok" },
            card: { title: "Next: Chapter 16", text: "Now put everything together by exploring all 5 multi-file Go projects in Chapter 16!" }
          }
        ]
      }
    ]
  }
];
