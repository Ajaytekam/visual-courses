export const chaptersProd = [
  {
    n: "09",
    title: "Project Layout & Architecture",
    lessons: [
      {
        id: "feature-layout",
        title: "Feature-Based Folder Architecture",
        subtitle: "Group components, hooks, and API code by domain feature instead of giant shared/utils dumps.",
        keywords: ["architecture", "features", "layout", "barrel", "colocation"],
        quiz: {
          q: "Why does grouping by feature (`src/features/notes/`) scale better than `src/components/`, `src/hooks/`, `src/api/`?",
          options: [
            "Vite requires a features/ folder",
            "Related UI, hooks, types, and tests stay colocated and deleting a feature doesn’t leave dead helpers scattered everywhere",
            "It reduces React Fiber size",
            "It skips TypeScript checking"
          ],
          answer: 1,
          explain: "Feature colocation keeps high cohesion inside each domain and makes cross-feature imports explicit."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Colocate components, hooks, API & tests per feature",
            body: "Keep shared UI primitives (<code>Button</code>, <code>Modal</code>) in <code>src/ui/</code>, and put domain code inside <code>src/features/&lt;domain&gt;/</code> exporting only a clean public API.",
            code: `// Recommended React app structure:
// src/
// ├── app/            // router, providers, AppShell
// ├── ui/             // generic design-system primitives
// └── features/
//     ├── links/      // CreateLinkForm, LinksTable, useLinks, api.ts, links.test.tsx
//     └── notes/      // NoteCard, notesReducer, notes.test.tsx`,
            activeLines: [5, 6, 7],
            runtimeBadge: "colocation",
            viz: [
              {
                type: "flow",
                title: "Dependency direction",
                nodes: [
                  { label: "src/app/", state: "active" },
                  { label: "src/features/*", state: "active" },
                  { label: "src/ui/", state: "" }
                ]
              }
            ],
            status: { text: "architecture", tone: "ok" }
          }
        ]
      },
      {
        id: "composition-di",
        title: "Composition, Slots & Testing DI",
        subtitle: "Replace 15 boolean props with clean slot composition and injectable API clients.",
        keywords: ["composition", "slots", "children", "DI", "props"],
        quiz: {
          q: "What is the cleaner alternative to `<Modal showHeader hasFooter footerBtnText=... isLoadingFooter=... />`?",
          options: [
            "Add 10 more boolean flags",
            "Pass composable JSX slots like `header={...}` and `footer={...}` or `children`",
            "Store modal HTML in localStorage",
            "Use global window variables"
          ],
          answer: 1,
          explain: "Slot props (`header`, `footer`, `children`) keep components flexible without exploding boolean prop combinations."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Prefer slots over prop-flag explosion",
            body: "Accepting JSX slots (<code>actions</code>, <code>children</code>) keeps shared shells simple and lets callers customize freely.",
            code: `function Panel({ title, actions, children }) {
  return (
    <section>
      <header style={{ display: "flex", justifyContent: "space-between" }}>
        <strong>{title}</strong>
        <span>{actions}</span>
      </header>
      <div>{children}</div>
    </section>
  );
}

export default function App() {
  return (
    <Panel title="Notes" actions={<button>New +</button>}>
      <p>Clean slot composition!</p>
    </Panel>
  );
}`,
            activeLines: [1, 6, 15],
            runtimeBadge: "slots",
            viz: [
              {
                type: "mem",
                title: "Panel slots",
                items: [
                  { name: "actions", type: "JSX slot", value: "<button>New +</button>", state: "new" },
                  { name: "children", type: "JSX slot", value: "<p>Clean…</p>", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Routing, Auth & Security",
    lessons: [
      {
        id: "routing-code-split",
        title: "Routing, URL State & No Waterfalls",
        subtitle: "Keep filters/tabs in URL search params, lazy-split routes, and load data in parallel.",
        keywords: ["router", "URLSearchParams", "lazy", "waterfall", "protected route"],
        quiz: {
          q: "What causes a React “request waterfall”?",
          options: [
            "Using CSS Grid",
            "Parent fetches data, renders Child only after loading finishes, and then Child starts its own fetch",
            "Preloading route chunks on hover",
            "Using Promise.all"
          ],
          answer: 1,
          explain: "Start independent fetches in parallel (route loaders or Promise.all) so child components don’t wait sequentially."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "URL search params = shareable state",
            body: "Storing search queries, active tabs, and pagination cursors in <code>URLSearchParams</code> makes back/forward buttons and shared links work naturally.",
            code: `// Keep filter state shareable in URL:
//   /notes?tag=react&cursor=120
// Route-level code splitting:
//   const Settings = lazy(() => import("./features/settings/SettingsPage"));`,
            activeLines: [2, 4],
            runtimeBadge: "routing",
            viz: [
              {
                type: "flow",
                title: "Parallel route loading",
                nodes: [
                  { label: "Route match", state: "active" },
                  { label: "fetch chunk + data", state: "active" },
                  { label: "render ✓", state: "" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" }
          }
        ]
      },
      {
        id: "xss-security",
        title: "XSS Prevention, URLs & Auth Tokens",
        subtitle: "Never trust href={userUrl} without scheme checks, avoid dangerouslySetInnerHTML, and prefer HttpOnly cookies.",
        keywords: ["security", "xss", "dangerouslySetInnerHTML", "javascript:", "cookie", "HttpOnly", "CORS"],
        quiz: {
          q: "Why is `<a href={userWebsite}>Visit</a>` still an XSS risk in React if `userWebsite` isn’t validated?",
          options: [
            "React escapes URLs automatically",
            "An attacker can submit `javascript:alert(document.cookie)` which executes JS when clicked!",
            "Anchors ignore onClick",
            "CORS blocks <a> tags"
          ],
          answer: 1,
          explain: "JSX escapes text nodes, NOT `javascript:` schemes inside href/src! Always parse URLs and allow only `http:` or `https:`."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Sanitize href schemes & prefer HttpOnly auth cookies",
            body: "Check <code>new URL(raw).protocol</code> allows only <code>http:</code> or <code>https:</code>. Store session tokens in <code>HttpOnly; Secure; SameSite=Lax</code> cookies rather than <code>localStorage</code> where any XSS script could steal them.",
            code: `function safeHref(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "#";
  } catch {
    return "#";
  }
}

export default function App() {
  return (
    <div>
      <p>Evil: {safeHref("javascript:alert(1)")}</p>
      <p>Good: {safeHref("https://react.dev")}</p>
    </div>
  );
}`,
            activeLines: [3, 4],
            runtimeBadge: "XSS guard",
            viz: [
              {
                type: "mem",
                title: "URL validation",
                items: [
                  { name: "javascript:alert(1)", type: "blocked", value: "\"#\" ✓", state: "err" },
                  { name: "https://react.dev", type: "allowed", value: "\"https://react.dev/\" ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Accessibility & Styling Systems",
    lessons: [
      {
        id: "a11y-focus",
        title: "Accessibility (a11y) & Focus Management",
        subtitle: "Use native semantic HTML first, aria-live announcements, and keyboard navigation.",
        keywords: ["a11y", "accessibility", "button", "aria-live", "focus", "keyboard", "dialog"],
        quiz: {
          q: "Why should clickable actions use `<button type=\"button\">` instead of `<div onClick={...}>`?",
          options: [
            "Buttons are faster to render",
            "Native <button> provides focusability, Enter/Space activation, disabled states, and screen-reader role automatically",
            "<div> forbids onClick in React",
            "Buttons prevent CSS inheritance"
          ],
          answer: 1,
          explain: "Semantic HTML gives keyboard and assistive-tech support for free without reinventing tabIndex and keyDown handlers."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Semantic elements + aria-live regions",
            body: "Use native <code>&lt;button&gt;</code>, <code>&lt;dialog&gt;</code>, and <code>&lt;label htmlFor=...&gt;</code>. Announce dynamic toast/status messages via <code>aria-live=\"polite\"</code>.",
            code: `// Accessible pattern:
// <button type="button" aria-expanded={open} aria-controls="menu">
//   Menu
// </button>
// <div role="status" aria-live="polite">{statusMessage}</div>`,
            activeLines: [2, 5],
            runtimeBadge: "a11y",
            viz: [
              {
                type: "mem",
                title: "Checklist",
                items: [
                  { name: "Controls", type: "semantic", value: "<button>, <a href>, <label>", state: "new" },
                  { name: "Updates", type: "live region", value: "aria-live=\"polite\"", state: "new" }
                ]
              }
            ],
            status: { text: "a11y ok", tone: "ok" }
          }
        ]
      },
      {
        id: "css-architecture",
        title: "Design Tokens, CSS Modules & Motion",
        subtitle: "Drive light/dark themes from CSS custom properties and respect prefers-reduced-motion.",
        keywords: ["css", "tokens", "variables", "dark mode", "prefers-reduced-motion", "tailwind", "modules"],
        quiz: {
          q: "Why drive dark mode with CSS custom properties (`--bg`, `--surface`) on `:root` / `[data-theme=\"dark\"]`?",
          options: [
            "It avoids re-rendering the entire React component tree when switching themes!",
            "It removes the need for HTML",
            "CSS variables run in WebAssembly",
            "Because JS cannot read colors"
          ],
          answer: 0,
          explain: "Flipping a single attribute on <html> updates every color instantaneously in CSS with zero React re-renders."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Zero-rerender theming with CSS tokens",
            body: "Define semantic tokens (<code>--bg</code>, <code>--surface</code>, <code>--ink</code>) and honor <code>@media (prefers-reduced-motion: reduce)</code>.",
            code: `/* Toggle [data-theme="dark"] on <html> with zero React re-renders! */
/* :root { --bg: #f3f0e9; --ink: #1f1d1a; } */
/* [data-theme="dark"] { --bg: #141311; --ink: #f1ede5; } */
/* @media (prefers-reduced-motion: reduce) { * { transition: none !important; } } */`,
            activeLines: [2, 3, 4],
            runtimeBadge: "CSS tokens",
            viz: [
              {
                type: "mem",
                title: "Theme swap cost",
                items: [
                  { name: "Context theme", type: "React", value: "re-renders consumers", state: "changed" },
                  { name: "CSS [data-theme]", type: "browser", value: "0 React renders ✓", state: "new" }
                ]
              }
            ],
            status: { text: "tokens", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Testing & Code Quality",
    lessons: [
      {
        id: "testing-library",
        title: "React Testing Library & MSW",
        subtitle: "Test accessible user behavior (getByRole + userEvent) instead of internal component state.",
        keywords: ["testing library", "userEvent", "getByRole", "MSW", "vitest", "test"],
        quiz: {
          q: "Which query should you reach for FIRST in React Testing Library?",
          options: [
            "container.querySelector('.btn-blue')",
            "screen.getByRole('button', { name: /save/i })",
            "getByTestId",
            "component.state()"
          ],
          answer: 1,
          explain: "Querying by ARIA role and accessible name tests both functionality and accessibility simultaneously!"
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Test what the user sees & clicks",
            body: "Use <code>userEvent.setup()</code>, <code>getByRole</code>, <code>findByText</code> for async updates, and <strong>MSW (Mock Service Worker)</strong> to intercept real <code>fetch()</code> calls cleanly.",
            code: `// test("increments count on click", async () => {
//   const user = userEvent.setup();
//   render(<Counter />);
//   await user.click(screen.getByRole("button", { name: /increment/i }));
//   expect(screen.getByText("Count: 1")).toBeInTheDocument();
// });`,
            activeLines: [2, 4, 5],
            runtimeBadge: "Vitest + RTL",
            viz: [
              {
                type: "flow",
                title: "Testing pyramid",
                nodes: [
                  { label: "Unit (reducers/utils)", state: "" },
                  { label: "Component (RTL + MSW)", state: "active" },
                  { label: "E2E (Playwright)", state: "" }
                ]
              }
            ],
            status: { text: "PASS", tone: "ok" }
          }
        ]
      },
      {
        id: "eslint-tsc-ci",
        title: "Strict TypeScript, ESLint & CI Gates",
        subtitle: "Enforce tsc --noEmit, react-hooks lint rules, and Playwright smoke tests on every PR.",
        keywords: ["typescript", "tsc", "eslint", "react-hooks", "exhaustive-deps", "playwright", "ci"],
        quiz: {
          q: "What does `eslint-plugin-react-hooks` enforce?",
          options: [
            "CSS naming conventions",
            "Rules of Hooks (no conditional hooks) and exhaustive-deps on useEffect/useMemo/useCallback",
            "Bundle gzip compression",
            "Database schema migrations"
          ],
          answer: 1,
          explain: "It catches broken hook call order and stale closure dependencies before code ever merges."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Fast automated PR quality gates",
            body: "Gate every PR with <code>tsc --noEmit</code>, <code>eslint</code> (including <code>react-hooks</code>), <code>vitest run</code>, and a <code>vite build</code> size check.",
            code: `// CI pipeline essentials:
//   npx tsc --noEmit
//   npx eslint . --max-warnings=0
//   npx vitest run
//   npx playwright test`,
            activeLines: [2, 3, 4, 5],
            runtimeBadge: "CI gates",
            viz: [
              {
                type: "flow",
                title: "PR verification",
                nodes: [
                  { label: "tsc", state: "" },
                  { label: "eslint", state: "active" },
                  { label: "vitest", state: "active" },
                  { label: "playwright", state: "" }
                ]
              }
            ],
            status: { text: "CI green", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "13",
    title: "Build, Bundle & Core Web Vitals",
    lessons: [
      {
        id: "vite-bundling",
        title: "Vite Builds, Tree-Shaking & Chunks",
        subtitle: "Keep initial JS lean with ES module tree-shaking, dynamic import(), and bundle budgets.",
        keywords: ["vite", "rollup", "tree-shaking", "bundle", "chunk", "dynamic import"],
        quiz: {
          q: "Which import style lets bundlers tree-shake unused library functions?",
          options: [
            "const lib = require('lib')",
            "Named ES module imports (`import { format } from 'date-fns'`) with sideEffects: false",
            "Attaching libraries to window",
            "Importing entire barrel index files with default exports"
          ],
          answer: 1,
          explain: "Static ESM imports allow Rollup/Vite to eliminate dead exports at build time."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Split heavy dependencies off the initial bundle",
            body: "Audit chunks with <code>rollup-plugin-visualizer</code>. Move heavy editors, charts, or PDF viewers behind <code>React.lazy(() =&gt; import(...))</code>.",
            code: `// vite.config.ts chunk splitting:
// build: {
//   rollupOptions: {
//     output: {
//       manualChunks: { react: ["react", "react-dom"] }
//     }
//   }
// }`,
            activeLines: [5],
            runtimeBadge: "Vite prod",
            viz: [
              {
                type: "mem",
                title: "Bundle split",
                items: [
                  { name: "entry.js", type: "initial", value: "core UI only (fast LCP) ✓", state: "new" },
                  { name: "charts.js", type: "lazy()", value: "loaded only on /analytics" }
                ]
              }
            ],
            status: { text: "optimized", tone: "ok" }
          }
        ]
      },
      {
        id: "web-vitals",
        title: "LCP, INP & CLS Optimization",
        subtitle: "Deliver fast Largest Contentful Paint, crisp Interaction to Next Paint, and zero layout shift.",
        keywords: ["web vitals", "LCP", "INP", "CLS", "performance", "skeleton"],
        quiz: {
          q: "How do you prevent Cumulative Layout Shift (CLS) when async images or data cards load?",
          options: [
            "Render nothing until everything finishes",
            "Reserve explicit width/height or aspect-ratio (and matching skeleton dimensions) before data arrives",
            "Increase font size",
            "Disable browser caching"
          ],
          answer: 1,
          explain: "Explicit box dimensions keep surrounding content from jumping when media or fetched data renders."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Three Core Web Vitals targets",
            body: "<strong>LCP &le; 2.5s</strong> (preload hero image, slim JS), <strong>INP &le; 200ms</strong> (<code>useTransition</code>, Web Workers, no long main-thread tasks), and <strong>CLS &le; 0.1</strong> (explicit sizes on images/skeletons).",
            code: `// Keep CLS near 0:
// <img src={hero} width={1200} height={630} fetchPriority="high" alt="Hero" />`,
            activeLines: [2],
            runtimeBadge: "Core Web Vitals",
            viz: [
              {
                type: "mem",
                title: "Vitals thresholds",
                items: [
                  { name: "LCP", type: "loading", value: "≤ 2.5s", state: "new" },
                  { name: "INP", type: "responsiveness", value: "≤ 200ms", state: "new" },
                  { name: "CLS", type: "visual stability", value: "≤ 0.1", state: "new" }
                ]
              }
            ],
            status: { text: "vitals", tone: "ok" }
          }
        ]
      }
    ]
  }
];
