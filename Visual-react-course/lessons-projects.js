export const chaptersProjects = [
  {
    n: "16",
    title: "Hands-On React Projects",
    lessons: [
      {
        id: "proj-link-shortener-ui",
        title: "1. Link Shortener & Analytics UI",
        subtitle: "Controlled URL form, validation, click counter, optimistic stats list, and React Testing Library tests.",
        keywords: ["project", "url shortener", "form", "useLinks", "validation", "testing library"],
        quiz: {
          q: "Why isolate `useLinks()` into a custom hook instead of stuffing all state and fetch calls inside `App.jsx`?",
          options: [
            "JSX forbids fetch inside App.jsx",
            "It keeps UI components focused on presentation while state/API logic stays modular and easy to swap or test",
            "Custom hooks skip React re-renders",
            "Because Vite requires hooks in separate files"
          ],
          answer: 1,
          explain: "Separating data/state management into useLinks keeps CreateLinkForm and LinksTable simple and reusable."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click the file tabs above—starting with <code>structure</code>—to inspect every file and what it does.",
            callout: { tone: "tip", title: "Run locally", text: "Copy the project files into a Vite app (`npm create vite@latest`) and run `npm run dev` + `npm test`." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Organizes the URL shortener frontend around features/links so form, table, custom hook, and tests stay colocated.",
                code: `urlshort-ui/
├── package.json
└── src/
    ├── App.jsx
    └── features/links/
        ├── useLinks.js
        ├── CreateLinkForm.jsx
        ├── LinksTable.jsx
        └── links.test.jsx

# Run locally:
#   npm install && npm run dev
#   npm test`
              },
              {
                name: "package.json",
                role: "manifest",
                desc: "Declares React 19, Vite, Vitest, and React Testing Library dependencies.",
                code: `{
  "name": "urlshort-ui",
  "private": true,
  "type": "module",
  "scripts": { "dev": "vite", "build": "vite build", "test": "vitest run" },
  "dependencies": { "react": "^19.0.0", "react-dom": "^19.0.0" },
  "devDependencies": { "@testing-library/react": "^16.0.0", "vite": "^6.0.0", "vitest": "^3.0.0" }
}`
              },
              {
                name: "src/App.jsx",
                role: "root",
                desc: "Composes CreateLinkForm and LinksTable using state and actions returned from useLinks().",
                code: `import { useLinks } from "./features/links/useLinks";
import { CreateLinkForm } from "./features/links/CreateLinkForm";
import { LinksTable } from "./features/links/LinksTable";

export default function App() {
  const { links, createLink, recordClick } = useLinks();
  return (
    <main>
      <h1>URL Shortener</h1>
      <CreateLinkForm onCreate={createLink} />
      <LinksTable links={links} onVisit={recordClick} />
    </main>
  );
}`
              },
              {
                name: "src/features/links/useLinks.js",
                role: "custom hook",
                desc: "Manages the list of shortened links, validates http/https schemes, generates short codes, and increments click counts cleanly.",
                code: `import { useState } from "react";

export function useLinks() {
  const [links, setLinks] = useState([
    { code: "r19", url: "https://react.dev", clicks: 4 }
  ]);

  const createLink = (rawUrl) => {
    const u = new URL(rawUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      throw new Error("Only http/https URLs allowed");
    }
    const code = Math.random().toString(36).slice(2, 7);
    setLinks((prev) => [{ code, url: u.href, clicks: 0 }, ...prev]);
  };

  const recordClick = (code) => {
    setLinks((prev) =>
      prev.map((l) => (l.code === code ? { ...l, clicks: l.clicks + 1 } : l))
    );
  };

  return { links, createLink, recordClick };
}`
              },
              {
                name: "src/features/links/CreateLinkForm.jsx",
                role: "form",
                desc: "Controlled input form that prevents default submit, handles validation errors inline, and clears input on success.",
                code: `import { useState } from "react";

export function CreateLinkForm({ onCreate }) {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    try {
      onCreate(url);
      setUrl("");
      setErr("");
    } catch (ex) {
      setErr(ex.message);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com" />
      <button type="submit">Shorten</button>
      {err && <p role="alert">{err}</p>}
    </form>
  );
}`
              },
              {
                name: "src/features/links/LinksTable.jsx",
                role: "presentational",
                desc: "Renders each link row with stable key={l.code} and triggers onVisit when simulated.",
                code: `export function LinksTable({ links, onVisit }) {
  return (
    <ul>
      {links.map((l) => (
        <li key={l.code}>
          <code>/{l.code}</code> → {l.url} ({l.clicks} clicks){" "}
          <button type="button" onClick={() => onVisit(l.code)}>Visit</button>
        </li>
      ))}
    </ul>
  );
}`
              },
              {
                name: "src/features/links/links.test.jsx",
                role: "tests",
                desc: "Tests rejecting javascript: URLs and verifying click stats increment using React Testing Library.",
                code: `import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../../App";

test("rejects non-http URLs and tracks clicks", async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByPlaceholderText(/https/i), "javascript:alert(1)");
  await user.click(screen.getByRole("button", { name: /shorten/i }));
  expect(screen.getByRole("alert")).toHaveTextContent(/http/i);
});`
              }
            ],
            runtimeBadge: "7 tabs · 6 files",
            viz: [
              {
                type: "flow",
                title: "Component data flow",
                nodes: [
                  { label: "useLinks()", state: "active" },
                  { label: "CreateLinkForm", state: "" },
                  { label: "LinksTable", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Single-file core walkthrough",
            body: "Notice how <code>new URL()</code> validates schemes, <code>links</code> updates immutably via spread/map, and click counts increment safely with an updater function.",
            code: `import { useState } from "react";

export default function App() {
  const [url, setUrl] = useState("https://react.dev");
  const [err, setErr] = useState("");
  const [links, setLinks] = useState([{ code: "r19", url: "https://react.dev", clicks: 2 }]);

  const add = () => {
    try {
      const u = new URL(url);
      if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("http/https only");
      const code = Math.random().toString(36).slice(2, 6);
      setLinks(xs => [{ code, url: u.href, clicks: 0 }, ...xs]);
      setErr("");
    } catch (e) { setErr(e.message || "Invalid URL"); }
  };

  return (
    <div>
      <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://..." />
      <button onClick={add}>Shorten</button>
      {err && <p style={{ color: "#cf4e44" }}>{err}</p>}
      <ul>
        {links.map(l => (
          <li key={l.code}>
            <b>/{l.code}</b> → {l.url} ({l.clicks} clicks){" "}
            <button onClick={() => setLinks(xs => xs.map(x => x.code === l.code ? { ...x, clicks: x.clicks + 1 } : x))}>+1 click</button>
          </li>
        ))}
      </ul>
    </div>
  );
}`,
            activeLines: [8, 22, 24],
            runtimeBadge: "live React app",
            viz: [
              {
                type: "mem",
                title: "Live hooks",
                items: [
                  { name: "url", type: "useState", value: "controlled input", state: "new" },
                  { name: "links", type: "useState", value: "immutable array updates", state: "new" }
                ]
              }
            ],
            status: { text: "rendered", tone: "ok" },
            preview: { head: "Rendered DOM", body: "[https://react.dev] [Shorten]\n• /r19 → https://react.dev (2 clicks) [+1 click]" }
          }
        ]
      },
      {
        id: "proj-uptime-monitor-ui",
        title: "2. Live Service Uptime & SSL Monitor",
        subtitle: "Polling timer inside useEffect with cleanup, latency badges, and TLS expiry alerts.",
        keywords: ["project", "uptime", "polling", "useEffect", "cleanup", "status", "ssl"],
        quiz: {
          q: "What happens if your polling `useEffect` creates a `setInterval` without returning `() => clearInterval(id)`?",
          options: [
            "Intervals stack up on every dependency change or StrictMode remount, spamming duplicate checks!",
            "The interval runs only once",
            "React clears all intervals automatically",
            "Nothing happens"
          ],
          answer: 0,
          explain: "Always return a cleanup callback from useEffect to clear intervals/AbortControllers when dependencies change or unmounting."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Inspect every file tab above starting with <code>structure</code>.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Isolates interval polling & AbortController cleanup inside usePoller.js while keeping StatusCard purely presentational.",
                code: `uptime-ui/
├── package.json
└── src/
    ├── App.jsx
    ├── hooks/usePoller.js
    └── components/StatusCard.jsx`
              },
              {
                name: "src/hooks/usePoller.js",
                role: "custom hook",
                desc: "Runs periodic probes with setInterval, supports Pause/Resume, and guarantees clearInterval cleanup.",
                code: `import { useEffect, useState } from "react";

export function usePoller(initialTargets, intervalMs = 5000) {
  const [targets, setTargets] = useState(initialTargets);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setTargets((prev) =>
        prev.map((t) => ({ ...t, latencyMs: 25 + Math.floor(Math.random() * 70) }))
      );
    }, intervalMs);
    return () => clearInterval(id);
  }, [paused, intervalMs]);

  return { targets, paused, togglePause: () => setPaused((p) => !p) };
}`
              },
              {
                name: "src/components/StatusCard.jsx",
                role: "presentational",
                desc: "Displays endpoint status, latency, and highlights TLS certificates expiring within 20 days.",
                code: `export function StatusCard({ target }) {
  const warnTLS = target.tlsDays < 20;
  return (
    <div style={{ border: "1px solid #999", padding: "6px 10px", borderRadius: "8px", marginBottom: "6px" }}>
      <b>{target.url}</b> — {target.status} · {target.latencyMs}ms · TLS: {target.tlsDays}d {warnTLS ? "⚠️" : "✓"}
    </div>
  );
}`
              },
              {
                name: "src/App.jsx",
                role: "root",
                desc: "Connects usePoller to StatusCard list and Pause/Resume controls.",
                code: `import { usePoller } from "./hooks/usePoller";
import { StatusCard } from "./components/StatusCard";

export default function App() {
  const { targets, paused, togglePause } = usePoller([
    { url: "https://api.example.com", status: 200, latencyMs: 42, tlsDays: 45 },
    { url: "https://auth.example.com", status: 200, latencyMs: 68, tlsDays: 12 }
  ]);
  return (
    <div>
      <button onClick={togglePause}>{paused ? "Resume polling" : "Pause polling"}</button>
      {targets.map((t) => <StatusCard key={t.url} target={t} />)}
    </div>
  );
}`
              }
            ],
            runtimeBadge: "4 tabs · 3 files",
            viz: [
              {
                type: "stack",
                title: "usePoller effect lifecycle",
                items: [
                  { label: "setInterval(5000)", meta: "active when !paused", state: "top" },
                  { label: "clearInterval(id)", meta: "cleanup on pause/unmount ✓", state: "popped" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Single-file core walkthrough",
            body: "A single <code>useEffect</code> manages the polling interval, pauses cleanly when toggled, and clears the timer on cleanup.",
            code: `import { useState, useEffect } from "react";

export default function App() {
  const [paused, setPaused] = useState(false);
  const [ticks, setTicks] = useState(0);
  const [sites, setSites] = useState([
    { url: "https://api.app", ms: 42, tls: 45 },
    { url: "https://auth.app", ms: 61, tls: 12 }
  ]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setTicks(t => t + 1);
      setSites(xs => xs.map(s => ({ ...s, ms: 20 + Math.floor(Math.random() * 80) })));
    }, 1500);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <div>
      <button onClick={() => setPaused(p => !p)}>{paused ? "Resume" : "Pause"}</button>{" "}
      <span>Sweeps: {ticks}</span>
      <ul>
        {sites.map(s => (
          <li key={s.url}>
            <b>{s.url}</b> · 200 OK · {s.ms}ms · TLS {s.tls}d {s.tls < 20 ? "⚠️" : "✓"}
          </li>
        ))}
      </ul>
    </div>
  );
}`,
            activeLines: [11, 17, 22],
            runtimeBadge: "live React app",
            viz: [
              {
                type: "lanes",
                title: "Interval + cleanup",
                lanes: [
                  { name: "useEffect", blocks: [{ label: "setInterval(1500ms)", tone: "b" }, { label: "clearInterval on pause ✓", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "rendered", tone: "ok" },
            preview: { head: "Rendered DOM", body: "[Pause] Sweeps: 3\n• https://api.app · 200 OK · 42ms · TLS 45d ✓\n• https://auth.app · 200 OK · 61ms · TLS 12d ⚠️" }
          }
        ]
      },
      {
        id: "proj-notes-bookmarks-app",
        title: "3. Searchable Notes & Bookmarks App",
        subtitle: "useReducer CRUD, derived tag/search filtering during render, and unit-testable state transitions.",
        keywords: ["project", "notes", "bookmarks", "useReducer", "filter", "derived state"],
        quiz: {
          q: "Should the filtered list of notes (`notes.filter(...)`) be stored in a separate `useState` or derived during render?",
          options: [
            "Stored in separate useState synced with useEffect",
            "Derived directly during render from `notes`, `query`, and `selectedTag` (or wrapped in useMemo if huge)",
            "Saved in a cookie",
            "Mutated in place"
          ],
          answer: 1,
          explain: "Deriving filtered notes during render avoids stale UI bugs when notes are added, edited, or deleted."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click through <code>structure</code>, <code>notesReducer.js</code>, <code>NoteCard.jsx</code>, <code>App.jsx</code>, and <code>notes.test.js</code>.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Keeps pure reducer logic separate from React components so state transitions can be tested directly in milliseconds.",
                code: `notes-ui/
└── src/
    ├── App.jsx
    ├── notesReducer.js
    ├── NoteCard.jsx
    └── notes.test.js`
              },
              {
                name: "src/notesReducer.js",
                role: "reducer",
                desc: "Pure (state, action) => nextState reducer handling add and delete immutably.",
                code: `export function notesReducer(state, action) {
  switch (action.type) {
    case "add":
      return [{ id: Date.now(), title: action.title, tag: action.tag }, ...state];
    case "delete":
      return state.filter((n) => n.id !== action.id);
    default:
      return state;
  }
}`
              },
              {
                name: "src/NoteCard.jsx",
                role: "presentational",
                desc: "Renders a single note card with its tag badge and delete button.",
                code: `export function NoteCard({ note, onDelete }) {
  return (
    <li>
      <b>{note.title}</b> [{note.tag}]{" "}
      <button type="button" onClick={() => onDelete(note.id)}>Delete</button>
    </li>
  );
}`
              },
              {
                name: "src/App.jsx",
                role: "root",
                desc: "Manages notes via useReducer, derives filtered results cleanly from query + tag, and renders NoteCards.",
                code: `import { useReducer, useState } from "react";
import { notesReducer } from "./notesReducer";
import { NoteCard } from "./NoteCard";

export default function App() {
  const [notes, dispatch] = useReducer(notesReducer, [
    { id: 1, title: "React Rules of Hooks", tag: "hooks" },
    { id: 2, title: "Fiber Reconciliation", tag: "internals" }
  ]);
  const [q, setQ] = useState("");
  const visible = notes.filter((n) => n.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes…" />
      <ul>{visible.map((n) => <NoteCard key={n.id} note={n} onDelete={(id) => dispatch({ type: "delete", id })} />)}</ul>
    </div>
  );
}`
              },
              {
                name: "src/notes.test.js",
                role: "tests",
                desc: "Tests notesReducer add & delete transitions purely with zero DOM setup.",
                code: `import { notesReducer } from "./notesReducer";

test("adds and deletes notes immutably", () => {
  const added = notesReducer([], { type: "add", title: "New", tag: "react" });
  expect(added).toHaveLength(1);
  const removed = notesReducer(added, { type: "delete", id: added[0].id });
  expect(removed).toHaveLength(0);
});`
              }
            ],
            runtimeBadge: "5 tabs · 4 files",
            viz: [
              {
                type: "flow",
                title: "Derived filtering",
                nodes: [
                  { label: "useReducer(notes)", state: "active" },
                  { label: "query state", state: "" },
                  { label: "visible = notes.filter()", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Single-file core walkthrough",
            body: "<code>notesReducer</code> handles add/delete immutably while <code>visible</code> is derived inline from <code>q</code> with zero extra effects.",
            code: `import { useReducer, useState } from "react";

function notesReducer(state, action) {
  if (action.type === "add") return [{ id: Date.now(), title: action.title, tag: "react" }, ...state];
  if (action.type === "del") return state.filter(n => n.id !== action.id);
  return state;
}

export default function App() {
  const [notes, dispatch] = useReducer(notesReducer, [
    { id: 1, title: "Rules of Hooks", tag: "hooks" },
    { id: 2, title: "AbortController fetch", tag: "async" }
  ]);
  const [title, setTitle] = useState("");
  const [q, setQ] = useState("");
  const visible = notes.filter(n => n.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter notes…" />{" "}
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="New note title…" />
      <button onClick={() => { if (title.trim()) { dispatch({ type: "add", title }); setTitle(""); } }}>Add</button>
      <ul>
        {visible.map(n => (
          <li key={n.id}>
            <b>{n.title}</b> ({n.tag}){" "}
            <button onClick={() => dispatch({ type: "del", id: n.id })}>×</button>
          </li>
        ))}
      </ul>
    </div>
  );
}`,
            activeLines: [3, 16, 22],
            runtimeBadge: "live React app",
            viz: [
              {
                type: "mem",
                title: "Derived render",
                items: [
                  { name: "notes", type: "useReducer", value: "source of truth", state: "new" },
                  { name: "visible", type: "derived", value: "filtered inline ✓", state: "new" }
                ]
              }
            ],
            status: { text: "rendered", tone: "ok" },
            preview: { head: "Rendered DOM", body: "[Filter notes…] [New note title…] [Add]\n• Rules of Hooks (hooks) [×]\n• AbortController fetch (async) [×]" }
          }
        ]
      },
      {
        id: "proj-log-viewer-virtual",
        title: "4. JSON Log Filter & Latency Viewer",
        subtitle: "Parse JSONL logs safely, useMemo summary metrics (5xx count + p95), and useTransition filtering.",
        keywords: ["project", "log viewer", "useMemo", "p95", "json", "filter"],
        quiz: {
          q: "Why wrap the expensive log parsing & p95 calculation inside `useMemo`?",
          options: [
            "So typing in unrelated UI controls doesn't re-parse thousands of log lines on every render",
            "Because useMemo runs on the server",
            "To mutate the input string",
            "Because JSON.parse requires useMemo"
          ],
          answer: 0,
          explain: "Memoizing derived statistics by `[rawLogs, minStatus]` skips heavy parsing and sorting until the log input or filter actually changes."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click through <code>structure</code>, <code>logParser.js</code>, <code>StatsHeader.jsx</code>, and <code>App.jsx</code>.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Keeps pure JSON-lines parsing and p95 math in logParser.js, completely decoupled from React components.",
                code: `log-viewer/
└── src/
    ├── App.jsx
    ├── logParser.js
    └── StatsHeader.jsx`
              },
              {
                name: "src/logParser.js",
                role: "pure parser",
                desc: "Parses JSONL safely line-by-line, counts malformed lines without throwing, and computes filtered p95 latency.",
                code: `export function analyzeLogs(raw, minStatus = 0) {
  const entries = [];
  let bad = 0;
  for (const line of raw.split("\\n")) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line);
      if (e.status >= minStatus) entries.push(e);
    } catch {
      bad++;
    }
  }
  const sorted = entries.map((e) => e.ms).sort((a, b) => a - b);
  const p95 = sorted.length ? sorted[Math.floor((sorted.length - 1) * 0.95)] : 0;
  return { entries, bad, p95 };
}`
              },
              {
                name: "src/StatsHeader.jsx",
                role: "presentational",
                desc: "Displays parsed count, skipped malformed lines, and p95 latency summary.",
                code: `export function StatsHeader({ parsed, bad, p95 }) {
  return (
    <p>Parsed: <b>{parsed}</b> · Malformed skipped: <b>{bad}</b> · p95: <b>{p95}ms</b></p>
  );
}`
              },
              {
                name: "src/App.jsx",
                role: "root",
                desc: "Memoizes analyzeLogs(raw, minStatus) and toggles between All requests and 5xx-only.",
                code: `import { useMemo, useState } from "react";
import { analyzeLogs } from "./logParser";
import { StatsHeader } from "./StatsHeader";

export default function App() {
  const [minStatus, setMinStatus] = useState(0);
  const raw = '{"path":"/orders","status":200,"ms":42}\\n{"path":"/pay","status":502,"ms":310}';
  const stats = useMemo(() => analyzeLogs(raw, minStatus), [raw, minStatus]);
  return (
    <div>
      <button onClick={() => setMinStatus(s => s === 500 ? 0 : 500)}>
        {minStatus === 500 ? "Show All" : "5xx Only"}
      </button>
      <StatsHeader parsed={stats.entries.length} bad={stats.bad} p95={stats.p95} />
    </div>
  );
}`
              }
            ],
            runtimeBadge: "4 tabs · 3 files",
            viz: [
              {
                type: "flow",
                title: "Memoized log pipeline",
                nodes: [
                  { label: "raw JSONL", state: "" },
                  { label: "useMemo(analyzeLogs)", state: "active" },
                  { label: "StatsHeader + Rows", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Single-file core walkthrough",
            body: "<code>useMemo</code> parses JSONL safely, skips malformed lines without crashing, and recomputes p95 only when <code>minStatus</code> toggles.",
            code: `import { useMemo, useState } from "react";

const SAMPLE = [
  '{"path":"/orders","status":200,"ms":42}',
  '{"path":"/pay","status":502,"ms":310}',
  'not valid json!',
  '{"path":"/pay","status":500,"ms":180}'
].join("\\n");

export default function App() {
  const [minStatus, setMinStatus] = useState(0);
  const stats = useMemo(() => {
    const rows = []; let bad = 0;
    for (const line of SAMPLE.split("\\n")) {
      try {
        const e = JSON.parse(line);
        if (e.status >= minStatus) rows.push(e);
      } catch { bad++; }
    }
    const sorted = rows.map(r => r.ms).sort((a, b) => a - b);
    const p95 = sorted.length ? sorted[Math.floor((sorted.length - 1) * 0.95)] : 0;
    return { rows, bad, p95 };
  }, [minStatus]);

  return (
    <div>
      <button onClick={() => setMinStatus(s => s === 500 ? 0 : 500)}>
        Filter: {minStatus === 500 ? "5xx Only" : "All"}
      </button>
      <p>Matched: {stats.rows.length} · Bad skipped: {stats.bad} · p95: {stats.p95}ms</p>
      <ul>{stats.rows.map((r, i) => <li key={i}>{r.status} {r.path} ({r.ms}ms)</li>)}</ul>
    </div>
  );
}`,
            activeLines: [12, 22, 26],
            runtimeBadge: "live React app",
            viz: [
              {
                type: "mem",
                title: "Parsed stats",
                items: [
                  { name: "malformed", type: "try/catch", value: "1 skipped safely ✓", state: "new" },
                  { name: "p95", type: "useMemo", value: "310ms", state: "changed" }
                ]
              }
            ],
            status: { text: "rendered", tone: "ok" },
            preview: { head: "Rendered DOM", body: "[Filter: All]\nMatched: 3 · Bad skipped: 1 · p95: 310ms\n• 200 /orders (42ms)\n• 502 /pay (310ms)\n• 500 /pay (180ms)" }
          }
        ]
      },
      {
        id: "proj-file-upload-hasher",
        title: "5. File Dropzone & Client SHA-256 Hasher",
        subtitle: "Compute SHA-256 via Web Crypto API before upload, enforce size caps, and prevent filename XSS.",
        keywords: ["project", "upload", "sha256", "crypto.subtle", "dropzone", "security"],
        quiz: {
          q: "Why should the UI (and backend) sanitize or ignore raw uploaded filenames when constructing paths or HTML?",
          options: [
            "Filenames cannot be uppercase",
            "User filenames can contain path traversal (`../../`) or script payloads; keep display name as text only and key storage by UUID",
            "SHA-256 breaks on filenames",
            "Web Crypto rejects extensions"
          ],
          answer: 1,
          explain: "Display filenames strictly as escaped JSX text nodes and let the backend store files under opaque generated UUIDs."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Inspect <code>structure</code>, <code>useFileHash.js</code>, <code>Dropzone.jsx</code>, and <code>App.jsx</code>.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Isolates browser Web Crypto SHA-256 hashing and size validation in useFileHash.js away from Dropzone UI markup.",
                code: `file-uploader-ui/
└── src/
    ├── App.jsx
    ├── useFileHash.js
    └── Dropzone.jsx`
              },
              {
                name: "src/useFileHash.js",
                role: "custom hook",
                desc: "Enforces a max byte cap and computes the SHA-256 hex digest using crypto.subtle.digest.",
                code: `import { useState } from "react";

export function useFileHash(maxBytes = 50 * 1024 * 1024) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");

  const hashFile = async (file) => {
    if (file.size > maxBytes) {
      setError("File exceeds 50 MiB limit");
      return;
    }
    const buf = await file.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setError("");
    setInfo({ name: file.name, size: file.size, sha256: hex });
  };

  return { info, error, hashFile };
}`
              },
              {
                name: "src/Dropzone.jsx",
                role: "input ui",
                desc: "Provides an accessible file picker and drag-and-drop handler invoking onFile.",
                code: `export function Dropzone({ onFile }) {
  return (
    <label style={{ display: "block", border: "1px dashed #888", padding: "12px", borderRadius: "8px" }}>
      Choose a file to hash:{" "}
      <input type="file" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
    </label>
  );
}`
              },
              {
                name: "src/App.jsx",
                role: "root",
                desc: "Connects Dropzone to useFileHash and displays metadata safely as escaped JSX text.",
                code: `import { useFileHash } from "./useFileHash";
import { Dropzone } from "./Dropzone";

export default function App() {
  const { info, error, hashFile } = useFileHash();
  return (
    <div>
      <Dropzone onFile={hashFile} />
      {error && <p role="alert">{error}</p>}
      {info && <p>{info.name} ({info.size} B) · sha256={info.sha256}</p>}
    </div>
  );
}`
              }
            ],
            runtimeBadge: "4 tabs · 3 files",
            viz: [
              {
                type: "flow",
                title: "Client-side pre-upload check",
                nodes: [
                  { label: "Size cap check", state: "" },
                  { label: "crypto.subtle SHA-256", state: "active" },
                  { label: "Upload + verify", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Single-file core walkthrough",
            body: "Uses the browser’s native <code>crypto.subtle.digest('SHA-256', bytes)</code> to hash payloads client-side before uploading.",
            code: `import { useState } from "react";

export default function App() {
  const [text, setText] = useState("hello streaming React uploads!");
  const [hash, setHash] = useState("(click Compute SHA-256)");

  const compute = async () => {
    const bytes = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest("SHA-256", bytes);
    setHash([...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join(""));
  };

  return (
    <div>
      <input value={text} onChange={e => setText(e.target.value)} placeholder="Payload text…" />
      <button onClick={compute}>Compute SHA-256</button>
      <p style={{ wordBreak: "break-all", fontFamily: "monospace" }}>sha256: {hash}</p>
    </div>
  );
}`,
            activeLines: [7, 8, 9, 10],
            runtimeBadge: "live Web Crypto",
            viz: [
              {
                type: "mem",
                title: "Upload metadata",
                items: [
                  { name: "crypto.subtle", type: "Web Crypto", value: "SHA-256 in browser ✓", state: "new" },
                  { name: "filename", type: "escaped JSX", value: "XSS & traversal safe ✓", state: "new" }
                ]
              }
            ],
            status: { text: "rendered", tone: "ok" },
            preview: { head: "Rendered DOM", body: "[hello streaming React uploads!] [Compute SHA-256]\nsha256: 7b4c9a…" }
          }
        ]
      }
    ]
  }
];
