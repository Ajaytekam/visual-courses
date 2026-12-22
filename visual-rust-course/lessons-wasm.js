export const chaptersWasm = [
  {
    n: "15",
    title: "Rust WebAssembly",
    lessons: [
      {
        id: "rust-wasm-basics",
        title: "wasm32-unknown-unknown & wasm-bindgen",
        subtitle: "Compile Rust directly to tiny browser WebAssembly modules with zero garbage collector.",
        keywords: ["wasm", "webassembly", "wasm32-unknown-unknown", "wasm-bindgen", "wasm-pack", "browser"],
        quiz: {
          q: "Why are Rust WebAssembly binaries typically much smaller than GC-language WASM binaries?",
          options: [
            "Rust removes all functions at compile time",
            "Rust has no runtime garbage collector to bundle inside the .wasm file",
            "wasm-bindgen stores code on a CDN",
            "Rust only supports integers in WASM"
          ],
          answer: 1,
          explain: "Without a bundled GC or VM runtime, tiny Rust WASM modules can be tens of kilobytes gzipped!"
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Export Rust functions cleanly to JS",
            body: "Add the <code>wasm32-unknown-unknown</code> target and annotate functions with <code>#[wasm_bindgen]</code> to generate typed JS/TypeScript glue automatically via <code>wasm-pack</code>.",
            callout: { tone: "tip", title: "Zero GC overhead", text: "Rust WASM modules start instantaneously and avoid GC pauses—ideal for parsers, image/audio tools, codecs, and editors." },
            code: `# 1. Install target & wasm-pack
$ rustup target add wasm32-unknown-unknown
$ cargo install wasm-pack

# 2. src/lib.rs
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn add(a: i32, b: i32) -> i32 {
    a + b
}

# 3. Build web ES module package
$ wasm-pack build --target web`,
            activeLines: [2, 8, 9, 14],
            runtimeBadge: "wasm-bindgen",
            viz: [
              {
                type: "flow",
                title: "Rust → Browser WASM pipeline",
                nodes: [
                  { label: "src/lib.rs", state: "" },
                  { label: "wasm-pack", state: "active" },
                  { label: ".wasm + .js + .d.ts", state: "active" },
                  { label: "Browser", state: "" }
                ]
              }
            ],
            status: { text: "tiny wasm", tone: "ok" }
          }
        ]
      },
      {
        id: "rust-wasm-opt-wasi",
        title: "Workers, wasm-opt & WASI",
        subtitle: "Keep UI responsive in Web Workers, shrink size with LTO + wasm-opt, and run server-side WASI.",
        keywords: ["wasm-opt", "opt-level", "lto", "worker", "wasi", "wasip1", "wasip2", "wasmtime"],
        quiz: {
          q: "Which Cargo release profile flags optimize Rust WASM for smallest download size?",
          options: [
            "opt-level = 0, debug = true",
            "opt-level = \"s\" or \"z\" combined with lto = true (plus wasm-opt -Oz)",
            "incremental = true",
            "panic = \"unwind\""
          ],
          answer: 1,
          explain: "Size optimization levels plus LTO and Binaryen’s wasm-opt -Oz routinely shrink Rust WASM modules dramatically."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Trim aggressively & target WASI outside the browser",
            body: "Host heavy Rust WASM workloads in a <strong>Web Worker</strong> so the main UI stays 60fps. Run <code>wasm-opt -Oz</code> for minimum browser size—or compile to <code>wasm32-wasip2</code> for sandboxed server plugins in Wasmtime.",
            callout: { tone: "tip", title: "CSP requirement", text: "Include 'wasm-unsafe-eval' in script-src CSP and serve .wasm with MIME type application/wasm + Brotli/gzip." },
            code: `# Cargo.toml (size-optimized WASM profile)
# [profile.release]
# opt-level = "z"
# lto = true
# codegen-units = 1

# Post-process with Binaryen wasm-opt:
$ wasm-opt -Oz pkg/app_bg.wasm -o pkg/app_bg.wasm

# Server-side WASI target (no browser needed!):
$ rustup target add wasm32-wasip2
$ cargo build --release --target wasm32-wasip2`,
            activeLines: [3, 4, 8, 12],
            runtimeBadge: "opt-level = z",
            viz: [
              {
                type: "mem",
                title: "Two Rust WASM targets",
                items: [
                  { name: "wasm32-unknown-unknown", type: "browser", value: "wasm-bindgen + Workers", state: "new" },
                  { name: "wasm32-wasip2", type: "server/CLI", value: "Wasmtime components", state: "new" }
                ]
              }
            ],
            status: { text: "optimized", tone: "ok" }
          }
        ]
      }
    ]
  }
];
