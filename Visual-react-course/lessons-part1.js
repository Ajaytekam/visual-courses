export const chaptersPart1 = [
  {
    n: "01",
    title: "JSX, Components & Props",
    lessons: [
      {
        id: "hello-react",
        title: "Hello, React!",
        subtitle: "Components are plain JS functions returning JSX descriptions of your UI.",
        keywords: ["hello", "component", "jsx", "createRoot", "render", "virtual dom"],
        quiz: {
          q: "What does a React component function return?",
          options: [
            "Raw HTML strings concatenated together",
            "A lightweight React element tree (JSX) describing what the UI should look like",
            "Direct document.createElement calls",
            "CSS stylesheets"
          ],
          answer: 1,
          explain: "JSX compiles to plain JS object descriptions (React.createElement). React diffs that tree and updates only changed DOM nodes."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "JSX compiles to React.createElement()",
            body: "A React component is a Capitalized JS function returning JSX. Click <strong>Edit</strong> (<code>E</code>) and <strong>▶ Run</strong> (<code>⌘Enter</code>) to compile with Sucrase and render real React 19 inside an isolated sandboxed iframe.",
            callout: { tone: "tip", title: "Sandboxed React 19 runtime", text: "Each run executes inside <iframe sandbox=\"allow-scripts\"> using bundled React 19 + Sucrase with zero unsafe-eval." },
            code: `function Greeting({ name }) {
  return <h3>Hello, {name}!</h3>;
}

export default function App() {
  return (
    <div>
      <Greeting name="React" />
      <p>Components compose like Lego bricks.</p>
    </div>
  );
}`,
            activeLines: [1, 2, 5, 8],
            runtimeBadge: "render #1",
            viz: [
              {
                type: "flow",
                title: "JSX → Element Tree → Real DOM",
                nodes: [
                  { label: "<Greeting name=\"React\" />", state: "active" },
                  { label: "h(Greeting, {name})", state: "active" },
                  { label: "<h3>Hello, React!</h3>", state: "" }
                ]
              }
            ],
            status: { text: "mounted", tone: "ok" },
            preview: { head: "Rendered DOM", body: "Hello, React!\nComponents compose like Lego bricks." },
            card: { title: "Why Capitalize?", text: "Lowercase tags (<div>) become HTML elements; Capitalized names (<Greeting />) invoke your component function." }
          }
        ]
      },
      {
        id: "jsx-rules",
        title: "JSX Rules, Fragments & XSS Safety",
        subtitle: "Return a single root (or <>...</> Fragment), use camelCase attributes, and rely on auto-escaping.",
        keywords: ["jsx", "fragment", "className", "htmlFor", "xss", "escaping", "expression"],
        quiz: {
          q: "Why does JSX auto-escape `{userInput}` inside tags like `<p>{userInput}</p>`?",
          options: [
            "To convert Markdown to HTML",
            "To prevent XSS injection—text is rendered safely as a TextNode, never parsed as raw HTML",
            "To minify whitespace",
            "Because JS forbids HTML strings"
          ],
          answer: 1,
          explain: "Interpolating strings inside JSX escapes HTML characters automatically, blocking script injection unless you opt into dangerouslySetInnerHTML."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Fragments, curly braces & XSS protection",
            body: "Wrap sibling elements in <code>&lt;&gt;...&lt;/&gt;</code> instead of adding extra wrapper <code>&lt;div&gt;</code>s. Use <code>className</code> / <code>htmlFor</code>, and put any JS <strong>expression</strong> inside <code>{}</code>.",
            callout: { tone: "warn", title: "No if/for statements inside {}", text: "Use expressions like ternaries (ok ? 'Yes' : 'No'), &&, or .map() inside JSX braces." },
            code: `export default function App() {
  const userInput = "<img src=x onerror=alert(1)>";
  const items = 3;
  return (
    <>
      <p className="note">Cart items: {items}</p>
      <p>Escaped safely: {userInput}</p>
    </>
  );
}`,
            activeLines: [5, 6, 7],
            runtimeBadge: "auto-escaped",
            viz: [
              {
                type: "mem",
                title: "JSX guarantees",
                items: [
                  { name: "<>...</>", type: "Fragment", value: "0 extra DOM nodes ✓", state: "new" },
                  { name: "{userInput}", type: "TextNode", value: "safe (no script exec) ✓", state: "new" }
                ]
              }
            ],
            status: { text: "safe DOM", tone: "ok" },
            preview: { head: "Rendered DOM", body: "Cart items: 3\nEscaped safely: <img src=x onerror=alert(1)>" }
          }
        ]
      },
      {
        id: "props-children",
        title: "Props, Immutability & children",
        subtitle: "Props flow top-down and are read-only; compose wrappers cleanly with children.",
        keywords: ["props", "children", "immutable", "composition", "destructuring", "one-way"],
        quiz: {
          q: "What should a child component NEVER do with its `props`?",
          options: [
            "Destructure them in parameters",
            "Mutate props directly (e.g., props.count = 5)",
            "Pass props down to grandchildren",
            "Render props.children"
          ],
          answer: 1,
          explain: "Props are a read-only snapshot passed from parent to child. To change data, call an event callback prop so the owner updates its state."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "One-way data flow + children slots",
            body: "Pass JSX inside <code>&lt;Card&gt;...&lt;/Card&gt;</code> and receive it as <code>children</code>—building flexible layouts without prop drilling.",
            code: `function Card({ title, children }) {
  return (
    <div style={{ border: "1px solid #999", padding: "8px", borderRadius: "8px" }}>
      <strong>{title}</strong>
      <div>{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <Card title="Profile">
      <span>Ada Lovelace · Admin</span>
    </Card>
  );
}`,
            activeLines: [1, 5, 12, 13],
            runtimeBadge: "composition",
            viz: [
              {
                type: "ptr",
                label: "props + children →",
                from: { name: "App", type: "parent", value: "title=\"Profile\"" },
                to: { name: "Card", type: "child", value: "renders children" }
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            preview: { head: "Rendered DOM", body: "Profile\nAda Lovelace · Admin" }
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "State, Events & Rendering",
    lessons: [
      {
        id: "usestate-snapshot",
        title: "useState & Render Snapshots",
        subtitle: "State lives inside React across renders; each render sees an immutable snapshot.",
        keywords: ["useState", "snapshot", "batching", "updater", "state", "rerender"],
        lab: { kind: "stateSnapshot" },
        quiz: {
          q: "If `count` is `0` and an onClick runs `setCount(count + 1); setCount(count + 1);`, what is `count` on the next render?",
          options: [
            "2",
            "1 (both calls saw count = 0 in the current render's snapshot!)",
            "0",
            "Throws an error"
          ],
          answer: 1,
          explain: "State variables don't change mid-render. Use updater functions `setCount(c => c + 1)` when queueing multiple updates from the same event."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "setCount(count + 1) reads the current render snapshot",
            body: "Calling <code>setCount(count + 1)</code> twice in one click both evaluate <code>0 + 1</code>! Pass an updater function <code>c =&gt; c + 1</code> when computing from the latest queued state.",
            callout: { tone: "warn", title: "Try the lab above!", text: "Compare Direct snapshot updates vs Updater function batching in the visualization." },
            code: `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => { setCount(count + 1); setCount(count + 1); }}>
        +1 (snapshot trap)
      </button>
      <button onClick={() => { setCount(c => c + 1); setCount(c => c + 1); }}>
        +2 (updater fn)
      </button>
    </div>
  );
}`,
            errLines: [8],
            okLines: [11],
            runtimeBadge: "snapshot trap",
            viz: [
              {
                type: "mem",
                title: "Queued updates in 1 click (count = 0)",
                items: [
                  { name: "setCount(count+1) ×2", type: "snapshot", value: "0+1, 0+1 → 1 ✗", state: "err" },
                  { name: "setCount(c => c+1) ×2", type: "updater", value: "0→1→2 ✓", state: "new" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" },
            preview: { head: "Rendered DOM (before vs after click)", body: "Count: 0\n[+1 (snapshot trap)] [+2 (updater fn)]" }
          }
        ]
      },
      {
        id: "events-forms",
        title: "Events & Controlled Inputs",
        subtitle: "Drive form inputs from React state so validation, reset, and formatting stay predictable.",
        keywords: ["onChange", "onSubmit", "controlled", "input", "form", "preventDefault"],
        quiz: {
          q: "What makes an `<input>` a “controlled component” in React?",
          options: [
            "It has a CSS border",
            "React state holds its value (`value={text}`) and updates via `onChange`",
            "It uses document.getElementById",
            "It has disabled={true}"
          ],
          answer: 1,
          explain: "When React owns the input's value, the UI and state can never drift out of sync."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Single source of truth for inputs",
            body: "Every keystroke calls <code>onChange</code>, updates <code>text</code>, and re-renders the input with the latest value—making live character counts or validation effortless.",
            code: `import { useState } from "react";

export default function App() {
  const [name, setName] = useState("");
  return (
    <div>
      <input
        value={name}
        placeholder="Type your name…"
        onChange={(e) => setName(e.target.value)}
      />
      <button onClick={() => setName("")}>Clear</button>
      <p>Hello, {name || "stranger"} ({name.length} chars)</p>
    </div>
  );
}`,
            activeLines: [8, 10, 12],
            runtimeBadge: "controlled",
            viz: [
              {
                type: "flow",
                title: "Controlled input loop",
                nodes: [
                  { label: "keystroke", state: "" },
                  { label: "onChange → setName", state: "active" },
                  { label: "re-render value={name}", state: "active" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" },
            preview: { head: "Rendered DOM", body: "[Type your name…] [Clear]\nHello, stranger (0 chars)" }
          }
        ]
      },
      {
        id: "lists-keys",
        title: "Lists & key Reconciliation",
        subtitle: "Stable IDs as keys preserve component identity; array indexes scramble stateful items on reorder.",
        keywords: ["list", "map", "key", "index", "reconciliation", "identity"],
        lab: { kind: "keys" },
        quiz: {
          q: "When is using the array `index` as a React `key` dangerous?",
          options: [
            "Whenever the list is longer than 3 items",
            "When items can be inserted, deleted, or reordered—especially if items hold state or inputs",
            "When items are strings",
            "Always even on static lists"
          ],
          answer: 1,
          explain: "React matches Fiber state by key. If item 0 is prepended, index 0 now points to a brand-new item while keeping the old item's DOM/input state!"
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Use stable IDs—never array index—on dynamic lists",
            body: "Keys tell React <strong>which item is which</strong> across renders. If you prepend an item with <code>key={index}</code>, React reuses index <code>0</code>'s old state on the wrong row!",
            callout: { tone: "warn", title: "Try the lab above!", text: "Simulate prepending an item with index keys vs stable ID keys." },
            code: `import { useState } from "react";

export default function App() {
  const [items, setItems] = useState([
    { id: "a1", text: "First task" },
    { id: "b2", text: "Second task" }
  ]);
  const prepend = () => setItems(xs => [{ id: "n" + Date.now(), text: "New top!" }, ...xs]);
  return (
    <div>
      <button onClick={prepend}>Prepend item</button>
      <ul>
        {items.map((item) => <li key={item.id}>{item.text}</li>)}
      </ul>
    </div>
  );
}`,
            activeLines: [13],
            runtimeBadge: "stable key",
            viz: [
              {
                type: "slice",
                title: "Key matching across prepend",
                arrayLabel: "Stable keys move DOM nodes cleanly without scrambling state",
                cells: [
                  { idx: "key=n99", val: "New top!", state: "is-mut" },
                  { idx: "key=a1", val: "First", state: "in-len" },
                  { idx: "key=b2", val: "Second", state: "in-len" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Component Lifecycle & useEffect",
    lessons: [
      {
        id: "render-commit",
        title: "Render Phase vs Commit Phase",
        subtitle: "Rendering calls your pure functions to calculate JSX; Commit applies minimal DOM mutations.",
        keywords: ["render", "commit", "paint", "pure", "phase", "lifecycle"],
        quiz: {
          q: "Why must the Render phase (your component body) stay pure with no side effects?",
          options: [
            "Because browsers forbid console.log",
            "React may call render multiple times (e.g., StrictMode, concurrent transitions) before committing to DOM",
            "Render runs on a Web Worker",
            "Because JSX cannot return numbers"
          ],
          answer: 1,
          explain: "Side effects like network calls or subscriptions belong in event handlers or useEffect (after commit), never directly during render."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Three steps of every screen update",
            body: "<strong>1. Trigger</strong> (initial mount or <code>setState</code>) → <strong>2. Render</strong> (call component functions purely to diff JSX) → <strong>3. Commit</strong> (apply minimal changes to the DOM, then run <code>useEffect</code>).",
            code: `// 1. Trigger: setCount(1)
// 2. Render:  App() runs -> returns <h3>1</h3> (must be pure!)
// 3. Commit:  React updates textNode "0" -> "1" in real DOM
// 4. Effects: useEffect callbacks run after paint`,
            activeLines: [1, 2, 3, 4],
            runtimeBadge: "3 phases",
            viz: [
              {
                type: "flow",
                title: "React update pipeline",
                nodes: [
                  { label: "1. Trigger", state: "" },
                  { label: "2. Render (pure)", state: "active" },
                  { label: "3. Commit DOM", state: "active" },
                  { label: "4. Effects", state: "" }
                ]
              }
            ],
            status: { text: "lifecycle", tone: "ok" }
          }
        ]
      },
      {
        id: "useeffect-deps",
        title: "useEffect, Dependencies & Cleanup",
        subtitle: "Synchronize with timers, WebSockets, or subscriptions—and always return a cleanup function.",
        keywords: ["useEffect", "cleanup", "dependencies", "stale closure", "timer", "subscription"],
        quiz: {
          q: "When does React run the cleanup function returned from `useEffect`?",
          options: [
            "Never",
            "Before re-running the effect on dependency change, AND when the component unmounts",
            "Before the component mounts",
            "Only when an error is thrown"
          ],
          answer: 1,
          explain: "Running cleanup before every re-execution (and on unmount) stops leaked intervals, duplicate listeners, and stale subscriptions."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Always pair subscriptions/timers with cleanup",
            body: "Return <code>() =&gt; clearInterval(id)</code> so unmounting or changing dependencies tears down the old timer before starting a new one.",
            callout: { tone: "warn", title: "Never lie to the dependency array", text: "Every reactive value read inside useEffect belongs in its dependency array—fix infinite loops with updater fns or moving logic, not suppressing exhaustive-deps." },
            code: `import { useState, useEffect } from "react";

export default function App() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec(s => s + 1), 1000);
    return () => clearInterval(id); // cleanup on unmount!
  }, []);
  return <p>Elapsed seconds: {sec}</p>;
}`,
            activeLines: [5, 6, 7, 8],
            runtimeBadge: "cleanup ready",
            viz: [
              {
                type: "stack",
                title: "Effect lifecycle",
                items: [
                  { label: "mount → setInterval()", meta: "active", state: "top" },
                  { label: "unmount → clearInterval()", meta: "cleanup ✓", state: "popped" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      },
      {
        id: "when-not-effect",
        title: "You Might Not Need an Effect",
        subtitle: "Compute derived values directly during render instead of redundant state + useEffect.",
        keywords: ["derived state", "useEffect", "anti-pattern", "double render"],
        quiz: {
          q: "You have `firstName` and `lastName` in state. How should you compute `fullName`?",
          options: [
            "Store fullName in a 3rd useState and sync it inside useEffect",
            "Compute `const fullName = `${firstName} ${lastName}`;` directly during render",
            "Use localStorage",
            "Use useRef"
          ],
          answer: 1,
          explain: "Deriving directly during render eliminates cascading double-renders and impossible out-of-sync states."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Derive directly during render—zero Effect needed",
            body: "Skip <code>useState</code> + <code>useEffect</code> whenever a value can be calculated from existing props or state!",
            code: `import { useState } from "react";

export default function App() {
  const [price, setPrice] = useState(20);
  const [qty, setQty] = useState(2);
  const total = price * qty; // derived during render—no useEffect!
  return (
    <div>
      <button onClick={() => setQty(q => q + 1)}>Qty: {qty}</button>
      <p>Total: \${total}</p>
    </div>
  );
}`,
            okLines: [6],
            runtimeBadge: "1 render (fast)",
            viz: [
              {
                type: "mem",
                title: "Avoid vs Prefer",
                items: [
                  { name: "useState + useEffect", type: "anti-pattern", value: "2 renders + stale frame", state: "err" },
                  { name: "const total = price * qty", type: "derived", value: "1 render, always synced ✓", state: "new" }
                ]
              }
            ],
            status: { text: "interactive", tone: "ok" }
          }
        ]
      }
    ]
  }
];
