export const chaptersEco = [
  {
    n: "14",
    title: "SSR, Hydration & Server Components",
    lessons: [
      {
        id: "ssr-hydration",
        title: "SSR, Streaming & Hydration Mismatches",
        subtitle: "Render HTML on the server for fast first paint, then attach React event listeners cleanly.",
        keywords: ["SSR", "hydration", "mismatch", "streaming", "Next.js", "window", "Date.now"],
        quiz: {
          q: "What causes a React hydration mismatch warning?",
          options: [
            "Using CSS custom properties",
            "Rendering non-deterministic output (like Date.now(), Math.random(), or typeof window) so server HTML differs from the client’s first render",
            "Using useState",
            "Using semantic <button> tags"
          ],
          answer: 1,
          explain: "Server HTML and the client's very first render pass must match identically; read browser-only values inside useEffect after mount."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Avoid server vs client mismatch on first render",
            body: "During <strong>hydration</strong>, React expects client JSX to match the HTML streamed from the server. Defer browser-only APIs (<code>window.innerWidth</code>, local timezone formatting) into <code>useEffect</code>.",
            callout: { tone: "warn", title: "Never branch on typeof window during render", text: "Doing `typeof window !== 'undefined' ? ... : ...` guarantees a hydration mismatch!" },
            code: `// SAFE client-only read after hydration:
// const [mounted, setMounted] = useState(false);
// useEffect(() => setMounted(true), []);
// return <span>{mounted ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC"}</span>;`,
            activeLines: [2, 3, 4],
            runtimeBadge: "hydration",
            viz: [
              {
                type: "flow",
                title: "SSR + Streaming lifecycle",
                nodes: [
                  { label: "Server HTML", state: "" },
                  { label: "First paint (fast!)", state: "active" },
                  { label: "JS hydrates handlers", state: "active" }
                ]
              }
            ],
            status: { text: "SSR safe", tone: "ok" }
          }
        ]
      },
      {
        id: "rsc-server-actions",
        title: "React Server Components (\"use client\")",
        subtitle: "Keep DB queries and heavy markdown libs on the server (0 KB client JS) with explicit Client Islands.",
        keywords: ["RSC", "Server Components", "use client", "serialization", "Next.js", "zero bundle"],
        quiz: {
          q: "What does adding `\"use client\"` at the top of a file mark in React Server Components?",
          options: [
            "It disables SSR completely",
            "It marks the boundary where interactive client JS (useState, useEffect, event handlers) begins and gets shipped to the browser",
            "It exposes server secrets to the browser",
            "It forces every child to become a Server Component"
          ],
          answer: 1,
          explain: "Server Components stay 0 KB in the client bundle; `\"use client\"` creates interactive client islands only where state/events are needed."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Push \"use client\" leaves as low in the tree as possible",
            body: "Fetch data in a Server Component, format heavy syntax/markdown on the server, and pass serializable props down to small <code>\"use client\"</code> interactive buttons/forms.",
            code: `// app/page.tsx (Server Component — 0 KB sent to browser!)
// import { LikeButton } from "./LikeButton";
// export default async function Page() {
//   const post = await db.posts.findUnique(...);
//   return <article><h1>{post.title}</h1><LikeButton id={post.id} /></article>;
// }`,
            activeLines: [1, 4, 5],
            runtimeBadge: "RSC boundary",
            viz: [
              {
                type: "mem",
                title: "Bundle boundary",
                items: [
                  { name: "Server Component", type: "server-only", value: "0 KB client JS ✓", state: "new" },
                  { name: "\"use client\"", type: "island", value: "ships interactive hooks", state: "changed" }
                ]
              }
            ],
            status: { text: "RSC", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "15",
    title: "React + WebAssembly & Web Workers",
    lessons: [
      {
        id: "react-workers-wasm",
        title: "Offloading Heavy Work to Workers & WASM",
        subtitle: "Keep React animations 60fps by running heavy parsing, crypto, or WASM inside a Web Worker.",
        keywords: ["Web Worker", "wasm", "WebAssembly", "useEffect", "terminate", "ArrayBuffer", "60fps"],
        quiz: {
          q: "Where should a React component create and clean up a dedicated `new Worker(...)`?",
          options: [
            "Directly inside the render body without useEffect",
            "Inside `useEffect` (saving ref in useRef) and calling `worker.terminate()` in the cleanup return",
            "Inside onClick without cleanup",
            "Inside CSS Modules"
          ],
          answer: 1,
          explain: "Managing Workers inside useEffect + useRef guarantees one worker per mount and terminates it cleanly on unmount."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Run Go/Rust WASM inside a Worker, push results to state",
            body: "Never block React’s main thread with multi-megabyte parsing or WASM init! Spawn the Worker in <code>useEffect</code>, post jobs via <code>postMessage</code> (transferring <code>ArrayBuffer</code> zero-copy!), and call <code>setResult</code> when messages arrive.",
            callout: { tone: "tip", title: "CSP reminder", text: "When hosting WASM modules, include `'wasm-unsafe-eval'` in script-src and `worker-src 'self'` in your Content-Security-Policy." },
            code: `// React + WASM Worker hook pattern:
// function useWasmWorker() {
//   const workerRef = useRef(null);
//   const [output, setOutput] = useState(null);
//
//   useEffect(() => {
//     const w = new Worker(new URL("./wasm.worker.js", import.meta.url), { type: "module" });
//     workerRef.current = w;
//     w.onmessage = (e) => setOutput(e.data);
//     return () => w.terminate(); // cleanup on unmount!
//   }, []);
//
//   return { output, run: (payload) => workerRef.current?.postMessage(payload) };
// }`,
            activeLines: [7, 9, 10, 13],
            runtimeBadge: "Worker + WASM",
            viz: [
              {
                type: "lanes",
                title: "Main UI stays 60fps",
                lanes: [
                  { name: "React UI", blocks: [{ label: "typing / clicks", tone: "ok" }, { label: "setOutput()", tone: "b" }] },
                  { name: "Worker+WASM", blocks: [{ label: "heavy parse / Rust / Go WASM", tone: "c" }] }
                ]
              }
            ],
            status: { text: "60fps safe", tone: "ok" }
          }
        ]
      }
    ]
  }
];
