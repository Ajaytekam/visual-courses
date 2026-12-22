export const chaptersPart2 = [
  {
    n: "04",
    title: "Refs, Context & Reducers",
    lessons: [
      {
        id: "useref-dom",
        title: "useRef: Escape Hatch Without Re-renders",
        subtitle: "Store mutable values (.current) or DOM node handles without triggering extra renders.",
        keywords: ["useRef", "ref", "current", "DOM", "focus", "mutable"],
        quiz: {
          q: "What happens when you mutate `myRef.current = 42`?",
          options: [
            "React immediately re-renders the component",
            "The value persists across renders without triggering a re-render",
            "React throws an immutability error",
            "It clears localStorage"
          ],
          answer: 1,
          explain: "Unlike useState, updating ref.current never schedules a render—making refs ideal for DOM handles, timer IDs, and previous values."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Focus DOM nodes & track non-visual counters",
            body: "Pass <code>ref={inputRef}</code> to grab the real DOM element after commit so you can call <code>inputRef.current.focus()</code>.",
            callout: { tone: "warn", title: "Don't read/write ref.current during render", text: "Render functions must stay pure; read or mutate DOM refs inside event handlers or useEffect." },
            code: `import { useRef } from "react";

export default function App() {
  const inputRef = useRef(null);
  return (
    <div>
      <input ref={inputRef} placeholder="Click Focus button…" />
      <button onClick={() => inputRef.current?.focus()}>Focus input</button>
    </div>
  );
}`,
            activeLines: [4, 7, 8],
            runtimeBadge: "DOM ref",
            viz: [
              {
                type: "ptr",
                label: "ref.current →",
                from: { name: "inputRef", type: "{ current }", value: "persists across renders" },
                to: { name: "<input>", type: "Real DOM node", value: ".focus() ✓" }
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      },
      {
        id: "usereducer",
        title: "useReducer & Pure State Transitions",
        subtitle: "Consolidate complex state logic into a pure (state, action) => nextState reducer.",
        keywords: ["useReducer", "dispatch", "action", "reducer", "state machine"],
        quiz: {
          q: "Why are reducer functions easy to unit test outside React?",
          options: [
            "They require a running browser",
            "They are pure JS functions taking (state, action) and returning nextState with no DOM dependencies",
            "They mutate global variables",
            "They run inside useEffect"
          ],
          answer: 1,
          explain: "You can test `expect(reducer(prev, { type: 'inc' })).toEqual(...)` in milliseconds with zero React rendering!"
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Dispatch intentions, not raw setters",
            body: "Instead of scattering 5 <code>set*</code> calls across event handlers, dispatch clear action objects like <code>{ type: \"add\" }</code>.",
            code: `import { useReducer } from "react";

function reducer(state, action) {
  switch (action.type) {
    case "inc": return { count: state.count + 1 };
    case "reset": return { count: 0 };
    default: return state;
  }
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, { count: 0 });
  return (
    <div>
      <p>Count: {state.count}</p>
      <button onClick={() => dispatch({ type: "inc" })}>+1</button>
      <button onClick={() => dispatch({ type: "reset" })}>Reset</button>
    </div>
  );
}`,
            activeLines: [3, 12, 16],
            runtimeBadge: "reducer",
            viz: [
              {
                type: "flow",
                title: "Predictable state loop",
                nodes: [
                  { label: "dispatch({type:'inc'})", state: "" },
                  { label: "reducer(state, action)", state: "active" },
                  { label: "new state → UI", state: "active" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      },
      {
        id: "usecontext",
        title: "createContext & Avoiding Prop Drilling",
        subtitle: "Share theme, auth, or dispatch down a subtree—while avoiding unnecessary re-renders.",
        keywords: ["createContext", "useContext", "Provider", "prop drilling", "re-render"],
        lab: { kind: "context" },
        quiz: {
          q: "What happens to every component calling `useContext(AppCtx)` whenever `AppCtx.Provider` receives a new `value`?",
          options: [
            "Nothing unless they use props",
            "Every consumer re-renders—even if wrapped in React.memo()",
            "Only the root re-renders",
            "Only siblings re-render"
          ],
          answer: 1,
          explain: "Context changes trigger re-renders in all consumers. Split frequently changing state from stable dispatch/config contexts, or memoize the Provider value."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Provide context above, read cleanly below",
            body: "Before reaching for Context, check if simple <code>children</code> composition solves your prop drilling! For app-wide state (theme/auth), wrap with <code>&lt;ThemeCtx.Provider value={...}&gt;</code>.",
            code: `import { createContext, useContext, useState } from "react";

const ThemeCtx = createContext("light");

function Badge() {
  const theme = useContext(ThemeCtx);
  return <span>Active theme: <b>{theme}</b></span>;
}

export default function App() {
  const [theme, setTheme] = useState("light");
  return (
    <ThemeCtx.Provider value={theme}>
      <button onClick={() => setTheme(t => t === "light" ? "dark" : "light")}>Toggle</button>{" "}
      <Badge />
    </ThemeCtx.Provider>
  );
}`,
            activeLines: [3, 6, 13, 15],
            runtimeBadge: "Context tree",
            viz: [
              {
                type: "ptr",
                label: "read via useContext →",
                from: { name: "ThemeCtx.Provider", type: "value={theme}", value: "\"light\"" },
                to: { name: "Badge", type: "consumer", value: "reads \"light\" ✓" }
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "05",
    title: "Performance & Custom Hooks",
    lessons: [
      {
        id: "custom-hooks",
        title: "Custom Hooks & Rules of Hooks",
        subtitle: "Extract reusable stateful logic into useXxx functions—always called at the top level.",
        keywords: ["custom hook", "rules of hooks", "useDebounce", "conditional", "top-level"],
        quiz: {
          q: "Why must hooks (`useState`, `useEffect`, `useCustom`) NEVER be called inside `if` conditions or loops?",
          options: [
            "Because JS forbids closures in loops",
            "React relies on a fixed call order across renders to match each hook slot to its saved state",
            "Hooks only work once per app",
            "It breaks CSS Modules"
          ],
          answer: 1,
          explain: "React tracks hooks in an internal array indexed by call order. Skipping a hook shifts every later slot and corrupts state!"
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Share logic (not state!) with custom hooks",
            body: "Each component calling <code>useCounter()</code> gets its <strong>own independent state</strong>. Never call hooks conditionally—put the <code>if</code> inside the hook or render branch instead.",
            code: `import { useState } from "react";

function useCounter(start = 0) {
  const [n, setN] = useState(start);
  const inc = () => setN(x => x + 1);
  return { n, inc };
}

export default function App() {
  const a = useCounter(0);
  const b = useCounter(10);
  return (
    <div>
      <button onClick={a.inc}>A: {a.n}</button>
      <button onClick={b.inc}>B: {b.n}</button>
    </div>
  );
}`,
            activeLines: [3, 10, 11],
            runtimeBadge: "reusable hooks",
            viz: [
              {
                type: "mem",
                title: "Independent hook instances",
                items: [
                  { name: "a = useCounter(0)", type: "slot A", value: "n = 0", state: "new" },
                  { name: "b = useCounter(10)", type: "slot B", value: "n = 10", state: "new" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      },
      {
        id: "memoization",
        title: "memo, useMemo & useCallback",
        subtitle: "Understand referential equality ({} !== {}) and optimize hot paths without premature memo bloat.",
        keywords: ["memo", "useMemo", "useCallback", "referential equality", "performance", "React Compiler"],
        quiz: {
          q: "Why does `React.memo(Child)` still re-render if Parent passes `onClick={() => doWork()}` on every render?",
          options: [
            "React.memo ignores function props",
            "Every render creates a brand-new arrow function reference, so Object.is(prev, next) is false",
            "Arrow functions mutate state",
            "memo only works with class components"
          ],
          answer: 1,
          explain: "Wrap the callback in `useCallback` (or use React Compiler) when passing callbacks to memoized children—otherwise the new function reference breaks the bailout."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Cache expensive work or stabilize references",
            body: "Every object literal <code>{}</code> or arrow function <code>() =&gt; {}</code> is a new reference on re-render. Measure with React Profiler before scattering <code>useMemo</code>/<code>useCallback</code> everywhere.",
            callout: { tone: "tip", title: "React Compiler", text: "React 19's React Compiler automates memoization safely at build time—meanwhile keep manual memoization targeted to real bottlenecks." },
            code: `import { useState, useMemo } from "react";

export default function App() {
  const [limit, setLimit] = useState(50);
  const [dark, setDark] = useState(false);

  const sum = useMemo(() => {
    let s = 0;
    for (let i = 1; i <= limit; i++) s += i;
    return s;
  }, [limit]); // skips recalculation when only 'dark' toggles!

  return (
    <div>
      <button onClick={() => setLimit(l => l + 10)}>Limit: {limit} (sum={sum})</button>
      <button onClick={() => setDark(d => !d)}>Theme: {dark ? "dark" : "light"}</button>
    </div>
  );
}`,
            activeLines: [7, 11],
            runtimeBadge: "memoized",
            viz: [
              {
                type: "mem",
                title: "Dependency check on Theme toggle",
                items: [
                  { name: "dark changed", type: "state", value: "true", state: "changed" },
                  { name: "useMemo([limit])", type: "cache hit", value: "reused! (0ms) ✓", state: "new" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      },
      {
        id: "concurrent-transitions",
        title: "useTransition & useDeferredValue",
        subtitle: "Keep typing and clicks snappy by marking heavy list updates as non-urgent transitions.",
        keywords: ["useTransition", "useDeferredValue", "concurrent", "INP", "priority", "responsive"],
        quiz: {
          q: "What does `startTransition(() => setFilter(val))` tell React?",
          options: [
            "Skip rendering altogether",
            "Treat setFilter as a lower-priority, interruptible transition so urgent input typing stays responsive",
            "Run setFilter in a database",
            "Run setFilter synchronously before paint"
          ],
          answer: 1,
          explain: "React can interrupt rendering a heavy transition if the user types another keystroke, keeping Input Latency (INP) fast."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate urgent input from heavy UI updates",
            body: "Update the text input urgently with <code>setQuery</code>, while wrapping the slow filtered list update inside <code>startTransition</code> (with automatic <code>isPending</code> indicator).",
            code: `// const [isPending, startTransition] = useTransition();
// const onInput = (e) => {
//   const next = e.target.value;
//   setQuery(next);                        // urgent: updates input immediately
//   startTransition(() => setList(filter(next))); // interruptible!
// };`,
            activeLines: [4, 5],
            runtimeBadge: "priority lanes",
            viz: [
              {
                type: "lanes",
                title: "Concurrent lane scheduling",
                lanes: [
                  { name: "Urgent", blocks: [{ label: "input typing (immediate!)", tone: "ok" }] },
                  { name: "Transition", blocks: [{ label: "10,000-row filter (interruptible)", tone: "c" }] }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Error Boundaries, Portals & Actions",
    lessons: [
      {
        id: "error-boundaries",
        title: "Error Boundaries & Fallback UI",
        subtitle: "Contain render errors to isolated fallbacks instead of white-screening the whole page.",
        keywords: ["ErrorBoundary", "getDerivedStateFromError", "componentDidCatch", "fallback", "crash"],
        quiz: {
          q: "Which errors do React Error Boundaries NOT catch automatically?",
          options: [
            "Errors thrown while rendering child JSX",
            "Errors inside event handlers (`onClick`), `setTimeout`, or async promises",
            "Errors inside child constructors",
            "Errors thrown in useMemo during render"
          ],
          answer: 1,
          explain: "Error Boundaries catch render/lifecycle errors in their subtree. Use try/catch in event handlers and error state (or TanStack Query) for async fetches."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Isolate fragile widgets with fallback UI",
            body: "Wrap risky subtrees (charts, markdown renderers, route outlets) in an Error Boundary (e.g., <code>react-error-boundary</code>) so one crashed widget never kills the sidebar or navbar.",
            code: `// Using react-error-boundary:
// <ErrorBoundary fallback={<p>Chart failed to load.</p>}>
//   <RevenueChart />
// </ErrorBoundary>`,
            activeLines: [2, 3, 4],
            runtimeBadge: "fault isolation",
            viz: [
              {
                type: "flow",
                title: "Contained subtree crash",
                nodes: [
                  { label: "Layout (alive ✓)", state: "active" },
                  { label: "ErrorBoundary", state: "err" },
                  { label: "Fallback UI", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "portals-suspense",
        title: "Portals, Suspense & lazy()",
        subtitle: "Escape parent CSS overflow/z-index with createPortal and split bundles with React.lazy + Suspense.",
        keywords: ["createPortal", "Suspense", "lazy", "code splitting", "modal", "fallback"],
        quiz: {
          q: "What does `createPortal(modalJSX, document.body)` change—and what does it preserve?",
          options: [
            "It breaks React Context completely",
            "It mounts the DOM under document.body (escaping overflow:hidden), while preserving React Context and event bubbling through the React tree!",
            "It disables keyboard events",
            "It makes the modal synchronous SSR only"
          ],
          answer: 1,
          explain: "Portals relocate the DOM node without breaking React tree parent-child Context or event propagation."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Code-split heavy routes with lazy() + Suspense",
            body: "Load heavy charts or admin pages only when needed using <code>lazy(() =&gt; import('./Admin'))</code> wrapped in <code>&lt;Suspense fallback={&lt;Spinner /&gt;}&gt;</code>.",
            code: `// const AdminPage = lazy(() => import("./AdminPage"));
//
// <Suspense fallback={<p>Loading panel…</p>}>
//   <AdminPage />
// </Suspense>`,
            activeLines: [1, 3, 4],
            runtimeBadge: "lazy chunk",
            viz: [
              {
                type: "flow",
                title: "On-demand chunk loading",
                nodes: [
                  { label: "Initial bundle (small)", state: "active" },
                  { label: "Suspense fallback", state: "" },
                  { label: "AdminPage.js loaded ✓", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "react19-actions",
        title: "React 19 Actions & Optimistic UI",
        subtitle: "Handle async form pending states, errors, and instant optimistic updates cleanly.",
        keywords: ["useActionState", "useFormStatus", "useOptimistic", "React 19", "actions", "form"],
        quiz: {
          q: "What does `useOptimistic` automatically handle if the async server mutation rejects or finishes?",
          options: [
            "It deletes localStorage",
            "It displays the optimistic UI immediately while pending, then cleanly reverts/syncs to real state once the action settles",
            "It reloads the browser tab",
            "It disables buttons permanently"
          ],
          answer: 1,
          explain: "useOptimistic shows speculative UI updates during an active transition/action and reconciles back to authoritative state when done."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Built-in async form state with useActionState",
            body: "React 19’s <code>useActionState</code> tracks <code>[state, formAction, isPending]</code> automatically—paired with <code>useOptimistic</code> for zero-lag likes, comments, and toggles.",
            code: `// const [error, submitAction, isPending] = useActionState(
//   async (_prev, formData) => {
//     const err = await saveName(formData.get("name"));
//     return err ?? null;
//   },
//   null
// );
// <form action={submitAction}>
//   <input name="name" />
//   <button disabled={isPending}>{isPending ? "Saving…" : "Save"}</button>
// </form>`,
            activeLines: [1, 8, 10],
            runtimeBadge: "React 19",
            viz: [
              {
                type: "flow",
                title: "Action lifecycle",
                nodes: [
                  { label: "submitAction", state: "" },
                  { label: "isPending = true", state: "active" },
                  { label: "settled → UI synced ✓", state: "active" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      }
    ]
  }
];
