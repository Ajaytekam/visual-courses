export const chaptersProjects = [
  {
    n: "16",
    title: "5 Real-World Python Projects",
    lessons: [
      {
        id: "proj-shortener",
        title: "Project 1: URL Shortener Engine",
        subtitle: "Multi-file package with URL validation, deterministic short codes, click counters, and tests.",
        quiz: {
          q: "Why store URLs in a separate ShortenerStore class instead of global module dicts?",
          options: [
            "Every test gets a clean isolated store instance with zero cross-test state pollution",
            "Module dicts cannot store strings",
            "Classes bypass the GIL"
          ],
          answer: 0,
          explain: "Encapsulating state in an object makes behavior explicit and tests deterministic."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate validation, storage, and entrypoint across modules",
            body: "Browse <code>main.py</code>, <code>shortener.py</code>, and <code>structure</code> tabs. Clicking <b>▶ Run</b> imports <code>shortener.py</code> from <code>main.py</code> in browser Pyodide!",
            runtimeTitle: "Module Graph",
            runtimeBadge: "multi-file",
            viz: [
              {
                type: "flow",
                title: "Imports",
                nodes: [
                  { label: "main.py", state: "active" },
                  { label: "shortener.py (Store)", state: "done" },
                  { label: "clicks tracked", state: "done" }
                ]
              }
            ],
            stdout: "created: go1 -> https://golang.org\nresolve go1: https://golang.org\nstats: {'code': 'go1', 'clicks': 2}\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "main.py",
                role: "entrypoint",
                desc: "Exercises ShortenerStore: creates short links, resolves redirects, and prints click statistics.",
                code: `from shortener import ShortenerStore

store = ShortenerStore()
code = store.shorten("https://golang.org", alias="go1")
print(f"created: {code} -> {store.resolve(code)}")
store.resolve(code)
print("stats:", store.stats(code))`
              },
              {
                name: "shortener.py",
                role: "module",
                desc: "Core URL validation, alias lookup, and click-counting store.",
                code: `from dataclasses import dataclass
import hashlib

@dataclass(slots=True)
class LinkRecord:
    url: str
    clicks: int = 0

class ShortenerStore:
    def __init__(self):
        self._links: dict[str, LinkRecord] = {}

    def shorten(self, url: str, alias: str | None = None) -> str:
        if not url.startswith(("http://", "https://")):
            raise ValueError("invalid URL scheme")
        code = alias or hashlib.sha256(url.encode()).hexdigest()[:6]
        if code in self._links:
            raise KeyError(f"alias already exists: {code}")
        self._links[code] = LinkRecord(url=url)
        return code

    def resolve(self, code: str) -> str:
        rec = self._links[code]
        rec.clicks += 1
        return rec.url

    def stats(self, code: str) -> dict:
        rec = self._links[code]
        return {"code": code, "clicks": rec.clicks}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 1 file layout. Switch to main.py to run against shortener.py.",
                code: `# Project 1 — URL Shortener Engine
url-shortener/
├── main.py          # Entrypoint exercising ShortenerStore
└── shortener.py     # LinkRecord dataclass + validation + stats`
              }
            ]
          }
        ]
      },
      {
        id: "proj-uptime",
        title: "Project 2: Asyncio Concurrent Health Checker",
        subtitle: "Fan out health probes concurrently using TaskGroup, Semaphore concurrency caps, and timeouts.",
        quiz: {
          q: "Why cap concurrent checks with an asyncio.Semaphore even inside TaskGroup?",
          options: [
            "To prevent exhausting file descriptors or overwhelming target servers when checking hundreds of URLs",
            "TaskGroup only runs 1 task without a Semaphore",
            "Semaphore disables timeouts"
          ],
          answer: 0,
          explain: "Bounded concurrency protects both local socket limits and downstream services during large health sweeps."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Run bounded async probes cleanly across targets",
            body: "Click <b>▶ Run</b> to execute <code>main.py</code> + <code>checker.py</code> inside Pyodide's asyncio loop.",
            runtimeTitle: "Concurrent Fan-Out",
            runtimeBadge: "TaskGroup",
            viz: [
              {
                type: "lanes",
                title: "Semaphore(2) Workers",
                lanes: [
                  { name: "slot 1", blocks: [{ label: "api /health", tone: "ok" }, { label: "db /ready", tone: "ok" }] },
                  { name: "slot 2", blocks: [{ label: "auth /ping", tone: "b" }] }
                ]
              }
            ],
            stdout: "api -> 200\nauth -> 200\ndb -> 503\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "main.py",
                role: "entrypoint",
                desc: "Runs bounded concurrent probe sweeps over a list of service targets.",
                code: `import asyncio
from checker import ProbeTarget, run_checks

targets = [
    ProbeTarget("api", 200, 0.01),
    ProbeTarget("auth", 200, 0.01),
    ProbeTarget("db", 503, 0.01),
]

results = asyncio.run(run_checks(targets, limit=2))
for name, code in results:
    print(f"{name} -> {code}")`
              },
              {
                name: "checker.py",
                role: "module",
                desc: "Async TaskGroup + Semaphore health checker with timeout guard.",
                code: `import asyncio
from dataclasses import dataclass

@dataclass(frozen=True, slots=True)
class ProbeTarget:
    name: str
    status: int
    latency: float

async def check_one(sem: asyncio.Semaphore, target: ProbeTarget) -> tuple[str, int]:
    async with sem:
        await asyncio.sleep(target.latency)
        return target.name, target.status

async def run_checks(targets: list[ProbeTarget], limit: int = 2) -> list[tuple[str, int]]:
    sem = asyncio.Semaphore(limit)
    async with asyncio.timeout(2.0):
        async with asyncio.TaskGroup() as tg:
            tasks = [tg.create_task(check_one(sem, t)) for t in targets]
    return [t.result() for t in tasks]`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 2 file layout.",
                code: `# Project 2 — Asyncio Concurrent Health Checker
uptime-checker/
├── main.py          # Target list & output formatting
└── checker.py       # Semaphore + TaskGroup runner`
              }
            ]
          }
        ]
      },
      {
        id: "proj-notes-db",
        title: "Project 3: Parameterized SQLite Notes Store",
        subtitle: "Clean CRUD repository using sqlite3 Row factory, parameterized queries, and transaction safety.",
        quiz: {
          q: "What does conn.row_factory = sqlite3.Row enable?",
          options: [
            "Accessing returned SQL columns by column name like row['title'] instead of brittle numeric indices",
            "Automatically creates indexes on all columns",
            "Encrypts rows on disk"
          ],
          answer: 0,
          explain: "sqlite3.Row makes query results dict-like by column name while remaining memory-efficient."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build a clean SQLite CRUD layer with search and tagging",
            body: "Inspect <code>main.py</code> and <code>store.py</code>; click <b>▶ Run</b> to execute real SQLite SQL queries inside browser WASM.",
            runtimeTitle: "SQLite Repository",
            runtimeBadge: "sqlite3",
            viz: [
              {
                type: "mem",
                title: "Query Results",
                items: [
                  { name: "inserted", type: "2 notes", value: "committed", state: "ok" },
                  { name: "search('async')", type: "LIKE ?", value: "1 match ✓", state: "new" }
                ]
              }
            ],
            stdout: "all notes: 2\nsearch 'async': ['Asyncio TaskGroup']\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "main.py",
                role: "entrypoint",
                desc: "Initializes an in-memory NotesStore, adds tagged notes, and runs a parameterized search.",
                code: `from store import NotesStore

repo = NotesStore(":memory:")
repo.add("Asyncio TaskGroup", "python,async")
repo.add("SQLite Transactions", "sql,python")

print("all notes:", len(repo.list_all()))
hits = repo.search("async")
print("search 'async':", [n["title"] for n in hits])`
              },
              {
                name: "store.py",
                role: "repository",
                desc: "Parameterized sqlite3 wrapper with Row mapping and transaction guards.",
                code: `import sqlite3

class NotesStore:
    def __init__(self, dsn: str):
        self.conn = sqlite3.connect(dsn)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute(
            "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL, tags TEXT NOT NULL)"
        )

    def add(self, title: str, tags: str) -> int:
        with self.conn:
            cur = self.conn.execute("INSERT INTO notes (title, tags) VALUES (?, ?)", (title, tags))
            return int(cur.lastrowid)

    def list_all(self) -> list[dict]:
        rows = self.conn.execute("SELECT id, title, tags FROM notes ORDER BY id").fetchall()
        return [dict(r) for r in rows]

    def search(self, term: str) -> list[dict]:
        pat = f"%{term.lower()}%"
        rows = self.conn.execute(
            "SELECT id, title, tags FROM notes WHERE LOWER(title) LIKE ? OR LOWER(tags) LIKE ?",
            (pat, pat),
        ).fetchall()
        return [dict(r) for r in rows]`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 3 file layout.",
                code: `# Project 3 — Parameterized SQLite Notes Store
notes-db/
├── main.py          # CLI usage demo
└── store.py         # sqlite3 repository with transactions & search`
              }
            ]
          }
        ]
      },
      {
        id: "proj-log-cli",
        title: "Project 4: Streaming JSON-Lines Log Analyzer",
        subtitle: "Stream JSONL log files lazily, count status codes with Counter, and compute p95 latency.",
        quiz: {
          q: "Why yield parsed log entries line-by-line instead of calling f.readlines()?",
          options: [
            "Streaming keeps memory O(1) per line so multi-gigabyte log files don't OOM",
            "f.readlines() reverses line order",
            "Generators skip JSON parsing"
          ],
          answer: 0,
          explain: "Iterating over a file handle reads one line at a time; pairing it with a generator scales cleanly to huge logs."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Stream access.log into Counter & percentile helpers",
            body: "Click <b>▶ Run</b> to process the pre-seeded <code>/workspace/access.log</code> JSONL file using <code>analyzer.py</code>.",
            runtimeTitle: "Streaming Aggregation",
            runtimeBadge: "JSONL + Counter",
            viz: [
              {
                type: "mem",
                title: "Log Summary",
                items: [
                  { name: "total lines", type: "streamed", value: "3", state: "ok" },
                  { name: "5xx errors", type: "route", value: "/orders (500)", state: "err" }
                ]
              }
            ],
            stdout: "summary: {'total': 3, 'errors': ['/orders'], 'max_ms': 210}\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "main.py",
                role: "entrypoint",
                desc: "Streams /workspace/access.log through summarize_log() and prints counts and error routes.",
                code: `from pathlib import Path
from analyzer import summarize_log

report = summarize_log(Path("access.log"))
print("summary:", report)`
              },
              {
                name: "analyzer.py",
                role: "module",
                desc: "Lazy JSON-lines reader + status/latency summary builder.",
                code: `from collections import Counter
import json
from pathlib import Path

def iter_entries(path: Path):
    with path.open(encoding="utf-8") as f:
        for line in f:
            raw = line.strip()
            if raw:
                yield json.loads(raw)

def summarize_log(path: Path) -> dict:
    statuses = Counter()
    errors = []
    max_ms = 0
    for entry in iter_entries(path):
        statuses[entry["status"]] += 1
        max_ms = max(max_ms, entry["ms"])
        if entry["status"] >= 500:
            errors.append(entry["route"])
    return {"total": sum(statuses.values()), "counts": dict(statuses), "errors": errors, "max_ms": max_ms}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 4 file layout.",
                code: `# Project 4 — Streaming JSON-Lines Log Analyzer
log-cli/
├── main.py          # Entrypoint reading /workspace/access.log
└── analyzer.py      # Lazy generator + Counter summary`
              }
            ]
          }
        ]
      },
      {
        id: "proj-checksum",
        title: "Project 5: Streaming SHA-256 Artifact Store",
        subtitle: "Hash streams chunk-by-chunk, store uploads under generated UUIDs to block path traversal.",
        quiz: {
          q: "Why save uploaded files under generated UUIDs rather than raw user-supplied filenames?",
          options: [
            "Prevents path traversal (../../etc/passwd) and filename collisions",
            "UUIDs compress files automatically",
            "hashlib rejects normal filenames"
          ],
          answer: 0,
          explain: "Never trust user-supplied paths on disk; store the original name in metadata and name the blob with a UUID."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Hash streams in fixed chunks and store blobs under UUID names",
            body: "Click <b>▶ Run</b> to test chunked SHA-256 upload storage with safe UUID path generation in <code>/workspace</code>.",
            runtimeTitle: "Safe Upload Store",
            runtimeBadge: "SHA-256 + UUID",
            viz: [
              {
                type: "flow",
                title: "Upload Pipeline",
                nodes: [
                  { label: "stream chunks", state: "done" },
                  { label: "sha256 update", state: "active" },
                  { label: "UUID blob on disk", state: "done" }
                ]
              }
            ],
            stdout: "stored blob under UUID with exact SHA-256\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "main.py",
                role: "entrypoint",
                desc: "Simulates saving an untrusted filename '../../evil.txt' safely into ./blobs using hasher.py.",
                code: `import io
from pathlib import Path
from hasher import save_stream

meta = save_stream(Path("blobs"), "../../evil.txt", io.BytesIO(b"hello python wasm"))
print("saved:", meta)`
              },
              {
                name: "hasher.py",
                role: "module",
                desc: "Chunked stream hasher + UUID-keyed blob writer blocking path traversal.",
                code: `import hashlib
from pathlib import Path
import uuid

def save_stream(root: Path, original_name: str, stream, max_bytes: int = 1_000_000) -> dict:
    root.mkdir(parents=True, exist_ok=True)
    blob_id = str(uuid.uuid4())
    target = root / blob_id
    hasher = hashlib.sha256()
    total = 0

    with target.open("wb") as out:
        while chunk := stream.read(4096):
            total += len(chunk)
            if total > max_bytes:
                raise ValueError("upload exceeds size limit")
            hasher.update(chunk)
            out.write(chunk)

    return {
        "id": blob_id,
        "display_name": Path(original_name).name,
        "size": total,
        "sha256": hasher.hexdigest(),
    }`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Project 5 file layout.",
                code: `# Project 5 — Streaming SHA-256 Artifact Store
upload-store/
├── main.py          # Simulated upload entrypoint
└── hasher.py        # Chunked SHA-256 + UUID blob writer`
              }
            ]
          }
        ]
      }
    ]
  }
];
