export const chaptersPart3 = [
  {
    n: "07",
    title: "Internals & Fiber Reconciliation",
    lessons: [
      {
        id: "fiber-reconciliation",
        title: "Virtual DOM, Fiber & Subtree Resets",
        subtitle: "Understand double-buffered Fiber trees and why changing an element's type resets all state underneath.",
        keywords: ["Fiber", "reconciliation", "diffing", "double buffer", "state reset", "key"],
        quiz: {
          q: "What happens if you switch `<Counter />` from inside a `<div>` to inside a `<section>` at the same tree position?",
          options: [
            "Counter keeps its internal state",
            "React unmounts the entire old <div> subtree (destroying Counter's state) and mounts a fresh <section> subtree",
            "Only CSS styles update",
            "React throws an error"
          ],
          answer: 1,
          explain: "When an element's type changes (`div` -> `section`), React tears down the whole subtree and resets its state. Keep wrapper types consistent or use `key` intentionally when you WANT a reset."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Changing element type destroys child state",
            body: "React’s reconciler compares trees level by level using <strong>type + key</strong>. Changing <code>&lt;div&gt;</code> to <code>&lt;span&gt;</code> (or defining a component inside another component!) remounts children from scratch every render.",
            callout: { tone: "warn", title: "Never nest component definitions!", text: "Defining `function Child() {}` INSIDE `function Parent()` creates a brand-new function reference every render, destroying Child’s state and DOM focus!" },
            code: `// BAD: Child is redefined on every Parent render -> state resets!
// function Parent() {
//   function Child() { const [n, setN] = useState(0); ... }
//   return <Child />;
// }
//
// GOOD: Declare Child at module top level so its type reference stays stable!`,
            errLines: [3],
            okLines: [7],
            runtimeBadge: "Fiber diff",
            viz: [
              {
                type: "mem",
                title: "Double-buffered Fiber trees",
                items: [
                  { name: "Current tree", type: "on screen", value: "div → Child (n=5)" },
                  { name: "Work-In-Progress", type: "same type+key", value: "reuses state ✓", state: "new" }
                ]
              }
            ],
            status: { text: "reconciler", tone: "ok" }
          }
        ]
      },
      {
        id: "strictmode-purity",
        title: "Pure Components & StrictMode",
        subtitle: "Why React double-invokes components and effects in development to expose impure bugs early.",
        keywords: ["StrictMode", "purity", "double render", "double effect", "idempotent"],
        quiz: {
          q: "Why does `<StrictMode>` run your `useEffect` setup → cleanup → setup twice on mount in development?",
          options: [
            "It's a performance bug in React",
            "To stress-test that your cleanup function actually undoes everything your setup created (production only runs once!)",
            "To double API revenue",
            "To force infinite loops"
          ],
          answer: 1,
          explain: "Double-invoking effects in dev exposes missing cleanups (leaked timers, duplicate listeners, un-aborted fetches) before shipping to production."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "StrictMode catches missing cleanups in dev",
            body: "If your component pushes into an external array during render or forgets cleanup in <code>useEffect</code>, <code>&lt;StrictMode&gt;</code> makes the bug obvious immediately during development.",
            code: `// Development under <StrictMode>:
//   1. Render -> Render (verifies component purity)
//   2. Effect setup -> Cleanup -> Setup (verifies cleanup symmetry)
// Production build:
//   Runs once normally—zero extra overhead!`,
            activeLines: [2, 3, 5],
            runtimeBadge: "dev check",
            viz: [
              {
                type: "flow",
                title: "StrictMode dev verification",
                nodes: [
                  { label: "setup()", state: "active" },
                  { label: "cleanup()", state: "err" },
                  { label: "setup() ✓", state: "active" }
                ]
              }
            ],
            status: { text: "dev only", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Data Fetching & Client State",
    lessons: [
      {
        id: "race-conditions",
        title: "Fetch Race Conditions & AbortController",
        subtitle: "Stop slow earlier responses from overwriting fast newer search results.",
        keywords: ["fetch", "race condition", "AbortController", "useEffect", "cleanup", "stale"],
        quiz: {
          q: "User types `r`, then `re`. Request `r` takes 900ms while `re` finishes in 100ms. What happens without cleanup?",
          options: [
            "The browser cancels `r` automatically",
            "`r` resolves last and overwrites the screen with stale results for `r`!",
            "React throws an error",
            "Nothing changes"
          ],
          answer: 1,
          explain: "Always pass an AbortController signal (or set an `ignore = false` cleanup flag) in fetch effects so superseded responses are discarded."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Cancel stale fetches in useEffect cleanup",
            body: "Network replies can arrive out of order! Passing <code>controller.signal</code> to <code>fetch</code> and calling <code>controller.abort()</code> in cleanup guarantees stale responses never win.",
            code: `// useEffect(() => {
//   const ctrl = new AbortController();
//   fetch("/api/search?q=" + encodeURIComponent(query), { signal: ctrl.signal })
//     .then(r => r.json())
//     .then(data => setResults(data))
//     .catch(err => { if (err.name !== "AbortError") setError(err); });
//   return () => ctrl.abort(); // cancels previous in-flight query!
// }, [query]);`,
            activeLines: [2, 3, 7],
            runtimeBadge: "AbortController",
            viz: [
              {
                type: "lanes",
                title: "Out-of-order network race prevented",
                lanes: [
                  { name: "q='r'", blocks: [{ label: "fetch…", tone: "c" }, { label: "aborted! ✕", tone: "err" }] },
                  { name: "q='re'", blocks: [{ label: "fetch 100ms → setResults ✓", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "race-safe", tone: "ok" }
          }
        ]
      },
      {
        id: "server-vs-client-state",
        title: "Server Cache vs Client UI State",
        subtitle: "Use TanStack Query for async server state (caching, deduping, retries) instead of manual useEffect.",
        keywords: ["TanStack Query", "React Query", "server state", "client state", "Zustand", "staleTime"],
        quiz: {
          q: "Why do production React apps prefer TanStack Query (or SWR) over raw `useEffect` + `useState` for API data?",
          options: [
            "It replaces HTML",
            "It handles caching, request deduplication, race cancellation, retries, and background refetches automatically",
            "It skips JSON parsing",
            "It works only without TypeScript"
          ],
          answer: 1,
          explain: "Server data is an asynchronous cache—tools like TanStack Query solve caching, deduplication, stale-while-revalidate, and mutations cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate server cache from local UI state",
            body: "Keep local UI state (open modals, selected tab) in <code>useState</code> or tiny stores (Zustand), and manage remote API data with query keys (<code>['links', code]</code>).",
            code: `// Server state (TanStack Query):
// const { data, isPending, error } = useQuery({
//   queryKey: ["link", code],
//   queryFn: ({ signal }) => fetchLink(code, signal),
//   staleTime: 30_000,
// });
//
// Client UI state:
// const [isModalOpen, setModalOpen] = useState(false);`,
            activeLines: [2, 3, 4, 5],
            runtimeBadge: "server vs client",
            viz: [
              {
                type: "mem",
                title: "Where state lives",
                items: [
                  { name: "API data", type: "TanStack Query", value: "cached, deduped, retried ✓", state: "new" },
                  { name: "UI state", type: "useState / URL", value: "filters, modals, tabs", state: "new" }
                ]
              }
            ],
            status: { text: "architecture", tone: "ok" }
          }
        ]
      }
    ]
  }
];
