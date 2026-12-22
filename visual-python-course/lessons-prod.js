export const chaptersProd = [
  {
    n: "07",
    title: "Type Hints, Protocols & Generics",
    lessons: [
      {
        id: "type-hints",
        title: "Modern Type Hints, Unions & TypedDict",
        subtitle: "Catch interface mismatches in CI with static checkers (mypy/pyright) before runtime.",
        quiz: {
          q: "Does CPython enforce function type hints like x: int at runtime automatically?",
          options: [
            "No—annotations are metadata checked statically by tools like mypy/pyright (or validated explicitly at boundaries)",
            "Yes—passing a str raises TypeError on every call",
            "Only inside @dataclass"
          ],
          answer: 0,
          explain: "Python treats type annotations as metadata for static analyzers, IDEs, and runtime validators like Pydantic."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Use PEP 604 unions (X | None), built-in list[T], and TypedDict",
            body: "Modern Python (3.10+) supports <code>int | None</code> and <code>dict[str, int]</code> directly without verbose <code>typing.Optional</code> or <code>typing.Dict</code>.",
            file: "typing_basics.py",
            code: `from typing import TypedDict

class User(TypedDict):
    id: int
    email: str

def greet(user: User, prefix: str | None = None) -> str:
    tag = f"[{prefix}] " if prefix else ""
    return f"{tag}{user['email']} (#{user['id']})"

print(greet({"id": 7, "email": "ada@example.com"}, "VIP"))`,
            activeLines: [3, 7, 11],
            runtimeTitle: "Static Type Contract",
            runtimeBadge: "PEP 604",
            viz: [
              {
                type: "mem",
                title: "Checked Shapes",
                items: [
                  { name: "User", type: "TypedDict", value: "{id: int, email: str}", state: "ok" },
                  { name: "prefix", type: "str | None", value: "'VIP'", state: "new" }
                ]
              }
            ],
            stdout: "[VIP] ada@example.com (#7)\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "protocols",
        title: "Structural Typing with Protocol & [T]",
        subtitle: "Accept small behavior interfaces without forcing inheritance hierarchies.",
        quiz: {
          q: "What makes typing.Protocol similar to Go interfaces?",
          options: [
            "Any class implementing the required methods satisfies the Protocol automatically without inheriting from it",
            "Protocols require multiple inheritance",
            "Protocols compile Python to Go"
          ],
          answer: 0,
          explain: "Protocol gives you static duck typing: consumers define the minimal method(s) they need, and fakes/impls match structurally."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use Protocol + PEP 695 type parameters def first[T](...) -> T",
            body: "In Python 3.12+, generic functions use concise <code>[T]</code> syntax, while <code>Protocol</code> defines structural contracts easy to fake in tests.",
            file: "protocols.py",
            code: `from typing import Protocol

class Store(Protocol):
    def get(self, key: str) -> str | None: ...

class MemStore:
    def __init__(self, data: dict[str, str]):
        self._data = data
    def get(self, key: str) -> str | None:
        return self._data.get(key)

def first[T](items: list[T]) -> T:
    return items[0]

store: Store = MemStore({"env": "prod"})
print("store:", store.get("env"), "first:", first([10, 20]))`,
            activeLines: [3, 4, 12, 15],
            runtimeTitle: "Structural Subtyping",
            runtimeBadge: "Protocol",
            viz: [
              {
                type: "ptr",
                title: "Duck Typing Verified Statically",
                from: { name: "Store (Protocol)", type: "consumer", value: ".get(key)" },
                to: { name: "MemStore", type: "no inheritance", value: "satisfies Store ✓", changed: true }
              }
            ],
            stdout: "store: prod first: 10\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Config & Dependency Injection",
    lessons: [
      {
        id: "env-config",
        title: "Fail-Fast Typed Configuration",
        subtitle: "Parse environment settings into a frozen dataclass once at startup and reject missing fields immediately.",
        quiz: {
          q: "Why parse os.environ into a Config dataclass at startup rather than reading os.getenv() deep inside handlers?",
          options: [
            "Missing or invalid config fails immediately on boot and stays explicit + easy to override in tests",
            "os.getenv cannot run inside functions",
            "Dataclasses encrypt secrets automatically"
          ],
          answer: 0,
          explain: "Centralizing config parsing catches misconfigurations before serving traffic and avoids hidden global state in tests."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build Config.from_env(environ) so tests pass plain dicts",
            body: "Accepting a <code>Mapping[str, str]</code> lets unit tests verify missing-env errors without mutating <code>os.environ</code>.",
            file: "config.py",
            code: `from collections.abc import Mapping
from dataclasses import dataclass

@dataclass(frozen=True, slots=True)
class Config:
    env: str
    port: int

    @classmethod
    def from_env(cls, env: Mapping[str, str]) -> "Config":
        name = env.get("APP_ENV")
        if not name:
            raise ValueError("APP_ENV is required")
        return cls(env=name, port=int(env.get("PORT", "8080")))

cfg = Config.from_env({"APP_ENV": "staging", "PORT": "9000"})
print(cfg)`,
            activeLines: [10, 11, 14, 16],
            runtimeTitle: "Startup Config",
            runtimeBadge: "fail-fast",
            viz: [
              {
                type: "mem",
                title: "Parsed Config",
                items: [
                  { name: "cfg.env", type: "required", value: "'staging' ✓", state: "ok" },
                  { name: "cfg.port", type: "int", value: "9000", state: "new" }
                ]
              }
            ],
            stdout: "Config(env='staging', port=9000)\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "di-layout",
        title: "Explicit Wiring & Package Layout",
        subtitle: "Wire dependencies explicitly in a composition root (main.py) without global singletons.",
        quiz: {
          q: "Why prefer src/<pkg>/ layout with explicit constructor dependencies?",
          options: [
            "Tests import the installed package cleanly and swap stores/clients explicitly",
            "Python refuses imports outside src/",
            "It compiles modules to C automatically"
          ],
          answer: 0,
          explain: "Explicit constructor injection makes dependencies visible and lets tests pass fast in-memory fakes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pass dependencies into service constructors from main()",
            body: "Construct config, storage, and service objects in one place so every dependency graph edge is readable.",
            file: "wiring.py",
            code: `class MemoryRepo:
    def __init__(self):
        self.items: dict[str, str] = {}
    def save(self, k: str, v: str) -> None:
        self.items[k] = v

class Service:
    def __init__(self, repo: MemoryRepo):
        self.repo = repo
    def register(self, user: str) -> str:
        self.repo.save(user, "active")
        return f"saved {user}"

def main():
    repo = MemoryRepo()
    svc = Service(repo=repo)
    print(svc.register("ada"), "count=", len(repo.items))

main()`,
            activeLines: [8, 15, 16],
            runtimeTitle: "Composition Root",
            runtimeBadge: "DI",
            viz: [
              {
                type: "flow",
                title: "Dependency Graph",
                nodes: [
                  { label: "main()", state: "done" },
                  { label: "MemoryRepo()", state: "done" },
                  { label: "Service(repo)", state: "active" }
                ]
              }
            ],
            stdout: "saved ada count= 1\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "09",
    title: "Asyncio & Structured Concurrency",
    lessons: [
      {
        id: "async-basics",
        title: "async def, await & Event Loop",
        subtitle: "Cooperative multitasking for I/O-bound workloads—never block the event loop with time.sleep.",
        quiz: {
          q: "What happens if an async function calls blocking time.sleep(2) instead of await asyncio.sleep(2)?",
          options: [
            "It freezes the entire event loop thread so zero other coroutines can make progress during those 2s",
            "asyncio converts time.sleep automatically",
            "Python spawns a new process"
          ],
          answer: 0,
          explain: "Asyncio runs coroutines cooperatively on one thread; blocking calls stall every concurrent task until they return."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "await yields control back to the event loop while waiting on I/O",
            body: "Calling an <code>async def</code> function returns a coroutine object; it does not execute until scheduled with <code>await</code> or a task.",
            file: "async_intro.py",
            code: `import asyncio

async def fetch_item(name: str, delay: float) -> str:
    await asyncio.sleep(delay)
    return f"{name}:ok"

async def main():
    a, b = await asyncio.gather(
        fetch_item("users", 0.02),
        fetch_item("orders", 0.01),
    )
    print("gathered:", a, b)

asyncio.run(main())`,
            activeLines: [4, 8, 9, 10],
            runtimeTitle: "Event Loop Scheduling",
            runtimeBadge: "asyncio",
            viz: [
              {
                type: "lanes",
                title: "Single-Thread Event Loop",
                lanes: [
                  { name: "task users", blocks: [{ label: "await sleep(0.02)", tone: "b" }, { label: "done", tone: "ok" }] },
                  { name: "task orders", blocks: [{ label: "await sleep(0.01)", tone: "a" }, { label: "done", tone: "ok" }] }
                ]
              }
            ],
            stdout: "gathered: users:ok orders:ok\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "taskgroup",
        title: "asyncio.TaskGroup & Bounded Semaphores",
        subtitle: "Cancel sibling tasks automatically on error and cap in-flight concurrency with Semaphore.",
        quiz: {
          q: "What advantage does asyncio.TaskGroup (3.11+) have over fire-and-forget asyncio.create_task()?",
          options: [
            "Structured lifetime: awaits all tasks on exit and cancels siblings automatically if any task fails",
            "TaskGroup bypasses the GIL across CPU cores",
            "TaskGroup removes the need for await"
          ],
          answer: 0,
          explain: "TaskGroup guarantees child tasks cannot outlive their parent block or leak silently on unhandled exceptions."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Combine TaskGroup + asyncio.Semaphore + asyncio.timeout",
            body: "<code>asyncio.TaskGroup()</code> ensures every spawned coroutine finishes or cancels together, while <code>asyncio.Semaphore(2)</code> caps concurrent work.",
            file: "taskgroup.py",
            code: `import asyncio

async def worker(sem: asyncio.Semaphore, idx: int) -> str:
    async with sem:
        await asyncio.sleep(0.01)
        return f"job-{idx}"

async def main():
    sem = asyncio.Semaphore(2)
    async with asyncio.timeout(2.0):
        async with asyncio.TaskGroup() as tg:
            tasks = [tg.create_task(worker(sem, i)) for i in range(4)]
    print("completed:", [t.result() for t in tasks])

asyncio.run(main())`,
            activeLines: [4, 10, 11, 12],
            runtimeTitle: "Structured Concurrency",
            runtimeBadge: "TaskGroup",
            viz: [
              {
                type: "mem",
                title: "Concurrency Controls",
                items: [
                  { name: "Semaphore(2)", type: "limit", value: "max 2 active at once", state: "ok" },
                  { name: "TaskGroup", type: "owner", value: "waits & cancels cleanly", state: "new" }
                ]
              }
            ],
            stdout: "completed: ['job-0', 'job-1', 'job-2', 'job-3']\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Validation & SQLite Transactions",
    lessons: [
      {
        id: "validation",
        title: "Boundary Validation & Domain Errors",
        subtitle: "Validate untrusted payloads cleanly once at entrypoints before reaching core business logic.",
        quiz: {
          q: "Where should untrusted user payloads be normalized and validated?",
          options: [
            "At the application boundary (API/CLI parser) into clean typed objects",
            "Only inside SQL statements",
            "Inside __repr__ methods"
          ],
          answer: 0,
          explain: "Validating at the edge keeps internal functions clean, typed, and free of repetitive defensive checks."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Parse raw dicts into validated dataclasses at the edge",
            body: "Check required fields, types, and invariants once when converting untrusted JSON into your domain model.",
            file: "validate.py",
            code: `from dataclasses import dataclass

@dataclass(frozen=True, slots=True)
class LinkCreate:
    url: str

    @classmethod
    def parse(cls, payload: dict) -> "LinkCreate":
        raw = str(payload.get("url", "")).strip()
        if not raw.startswith(("http://", "https://")):
            raise ValueError("url must start with http:// or https://")
        return cls(url=raw)

print(LinkCreate.parse({"url": " https://example.com "}))`,
            activeLines: [9, 10, 12],
            runtimeTitle: "Boundary Parser",
            runtimeBadge: "validated",
            viz: [
              {
                type: "flow",
                title: "Parse Pipeline",
                nodes: [
                  { label: "raw dict", state: "done" },
                  { label: "strip + scheme check", state: "active" },
                  { label: "LinkCreate", state: "done" }
                ]
              }
            ],
            stdout: "LinkCreate(url='https://example.com')\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "sqlite-tx",
        title: "Parameterized sqlite3 & Transactions",
        subtitle: "Use ? placeholders to block SQL injection and with conn: for automatic commit/rollback.",
        quiz: {
          q: "Why must SQL parameters use cur.execute('SELECT * FROM t WHERE id = ?', (id,)) instead of f-strings?",
          options: [
            "Placeholders bind values safely outside SQL syntax, preventing SQL injection and quoting bugs",
            "f-strings are invalid inside Python functions",
            "Placeholders execute without opening a database"
          ],
          answer: 0,
          explain: "Never format user data into SQL strings. Parameter binding separates SQL syntax from untrusted values."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Always use ? placeholders and explicit with conn: transactions",
            body: "In Python's <code>sqlite3</code>, <code>with conn:</code> commits on clean exit or rolls back automatically if an exception occurs.",
            file: "sqlite_demo.py",
            code: `import sqlite3

with sqlite3.connect(":memory:") as conn:
    conn.execute("CREATE TABLE links (code TEXT PRIMARY KEY, clicks INT NOT NULL)")
    with conn:
        conn.execute("INSERT INTO links (code, clicks) VALUES (?, ?)", ("go1", 0))
        conn.execute("UPDATE links SET clicks = clicks + 1 WHERE code = ?", ("go1",))

    row = conn.execute("SELECT code, clicks FROM links WHERE code = ?", ("go1",)).fetchone()
    print("row:", row)`,
            activeLines: [5, 6, 7, 9],
            runtimeTitle: "SQLite Transaction",
            runtimeBadge: "parameterized ?",
            viz: [
              {
                type: "mem",
                title: "links Table Row",
                items: [
                  { name: "code", type: "TEXT PK", value: "'go1'", state: "ok" },
                  { name: "clicks", type: "INT", value: "1 (committed ✓)", state: "new" }
                ]
              }
            ],
            stdout: "row: ('go1', 1)\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Observability & Diagnostics",
    lessons: [
      {
        id: "logging-json",
        title: "Structured Logging & contextvars",
        subtitle: "Propagate request IDs safely across async tasks and format logs as JSON without leaking secrets.",
        quiz: {
          q: "Why use contextvars.ContextVar instead of threading.local for async request IDs?",
          options: [
            "ContextVar isolates context per asyncio task even when many coroutines share one OS thread",
            "threading.local raises SyntaxError in Python 3",
            "ContextVar writes directly to disk"
          ],
          answer: 0,
          explain: "Coroutines share a single thread, so threading.local would leak one request's ID into another! ContextVar tracks async task boundaries."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Attach request_id via ContextVar and emit structured JSON logs",
            body: "Emit machine-parseable JSON log records containing correlation IDs while explicitly redacting tokens or passwords.",
            file: "logs_ctx.py",
            code: `import contextvars, json

req_id_var: contextvars.ContextVar[str] = contextvars.ContextVar("req_id", default="-")

def log_event(event: str, **fields) -> None:
    record = {"event": event, "req_id": req_id_var.get(), **fields}
    print(json.dumps(record))

token = req_id_var.set("req-94f2")
try:
    log_event("checkout_ok", items=3)
finally:
    req_id_var.reset(token)`,
            activeLines: [3, 6, 9, 11],
            runtimeTitle: "Async ContextVar",
            runtimeBadge: "structured log",
            viz: [
              {
                type: "mem",
                title: "Log Payload",
                items: [
                  { name: "req_id_var", type: "ContextVar", value: "'req-94f2'", state: "new" },
                  { name: "event", type: "JSON", value: "checkout_ok", state: "ok" }
                ]
              }
            ],
            stdout: "{\"event\": \"checkout_ok\", \"req_id\": \"req-94f2\", \"items\": 3}\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "profiling",
        title: "Timing (perf_counter) & tracemalloc",
        subtitle: "Measure wall-clock latency accurately and pinpoint Python memory allocations.",
        quiz: {
          q: "Why prefer time.perf_counter() over time.time() when measuring code duration?",
          options: [
            "perf_counter() is monotonic and high-resolution—unaffected by NTP wall-clock adjustments",
            "time.time() returns strings",
            "perf_counter() measures CPU temperature"
          ],
          answer: 0,
          explain: "Wall clocks can jump backward on NTP sync; monotonic perf_counter() is built for duration benchmarking."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use time.perf_counter() + tracemalloc.get_traced_memory()",
            body: "Inspect peak allocated bytes during hot operations before optimizing blindly.",
            file: "profile_demo.py",
            code: `import time, tracemalloc

tracemalloc.start()
t0 = time.perf_counter()
data = [i * i for i in range(5000)]
elapsed_ms = (time.perf_counter() - t0) * 1000
current, peak = tracemalloc.get_traced_memory()
tracemalloc.stop()

print(f"len={len(data)} elapsed={elapsed_ms:.2f}ms peak_kb={peak / 1024:.1f}")`,
            activeLines: [3, 4, 7],
            runtimeTitle: "Allocation Snapshot",
            runtimeBadge: "tracemalloc",
            viz: [
              {
                type: "mem",
                title: "Measured Cost",
                items: [
                  { name: "perf_counter()", type: "monotonic", value: "duration in ms", state: "ok" },
                  { name: "peak memory", type: "tracemalloc", value: "KB traced safely", state: "new" }
                ]
              }
            ],
            stdout: "len=5000 elapsed=0.35ms peak_kb=198.4\n",
            status: { text: "exit 0", tone: "ok" }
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
        id: "unittest-tests",
        title: "Table-Driven Tests & Temp Fixtures",
        subtitle: "Use subTest table cases, TemporaryDirectory(), and lightweight fake objects.",
        quiz: {
          q: "What does with self.subTest(case=...) give you inside a loop of test inputs?",
          options: [
            "Every failing case is reported individually instead of stopping the loop on the first failure",
            "It skips remaining tests silently",
            "It deploys the test suite to CI"
          ],
          answer: 0,
          explain: "subTest works like Go's t.Run table-driven subtests or pytest's @pytest.mark.parametrize."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Run table-driven tests right inside unittest with subTest",
            body: "Even without external plugins installed, <code>unittest</code> + <code>subTest</code> + <code>TemporaryDirectory</code> keeps tests fast and isolated.",
            file: "test_slug.py",
            code: `import unittest

def slugify(text: str) -> str:
    return "-".join(text.lower().split())

class TestSlugify(unittest.TestCase):
    def test_cases(self):
        cases = [("Hello World", "hello-world"), ("Fast  API", "fast-api")]
        for raw, want in cases:
            with self.subTest(raw=raw):
                self.assertEqual(slugify(raw), want)

suite = unittest.defaultTestLoader.loadTestsFromTestCase(TestSlugify)
res = unittest.TextTestRunner(verbosity=2).run(suite)
print("passed:", res.wasSuccessful())`,
            activeLines: [8, 9, 10, 11],
            runtimeTitle: "Test Runner",
            runtimeBadge: "subTest",
            viz: [
              {
                type: "stack",
                title: "Table Cases",
                items: [
                  { label: "'Hello World' → 'hello-world'", meta: "PASS", state: "ok" },
                  { label: "'Fast  API' → 'fast-api'", meta: "PASS", state: "ok" }
                ]
              }
            ],
            stdout: "passed: True\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "static-lint",
        title: "Ruff, Mypy & CI Quality Gates",
        subtitle: "Enforce formatting, bug-risk lint rules, type checks, and dependency audits automatically.",
        quiz: {
          q: "Why run ruff check, mypy/pyright, and pytest together in CI?",
          options: [
            "Linters catch dead code/mutable defaults, type checkers catch mismatched shapes, and tests verify behavior",
            "They generate runtime virtualenvs automatically",
            "They replace version control"
          ],
          answer: 0,
          explain: "Combining fast linting (Ruff), static type checking, and automated tests catches different classes of bugs early."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep CI checks fast and deterministic",
            body: "Configure <code>[tool.ruff]</code> and <code>[tool.pytest.ini_options]</code> in a single <code>pyproject.toml</code> so local hooks and CI run identical rules.",
            file: "ci_config.py",
            code: `pyproject_preview = """
[project]
name = "service-api"
requires-python = ">=3.12"

[tool.ruff.lint]
select = ["E", "F", "B", "I", "UP"]

[tool.mypy]
strict = true
"""
print(pyproject_preview.strip())`,
            activeLines: [6, 7, 10],
            runtimeTitle: "pyproject.toml Gates",
            runtimeBadge: "ruff + mypy",
            viz: [
              {
                type: "map",
                title: "Enforced Gates",
                entries: [
                  { k: "B (bugbear)", v: "catches mutable defaults", state: "ok" },
                  { k: "UP (pyupgrade)", v: "modern 3.12+ syntax", state: "ok" },
                  { k: "mypy strict", v: "full type coverage", state: "new" }
                ]
              }
            ],
            stdout: "[project]\nname = \"service-api\"\n...",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "13",
    title: "Packaging & Container Tuning",
    lessons: [
      {
        id: "packaging",
        title: "pyproject.toml, Lockfiles & uv",
        subtitle: "Pin exact transitive dependencies and isolate builds deterministically.",
        quiz: {
          q: "Why commit a lockfile (like uv.lock) for deployed applications?",
          options: [
            "Guarantees every CI build and container image installs identical tested package versions",
            "Skips downloading wheels from PyPI forever",
            "Hides source code from Python"
          ],
          answer: 0,
          explain: "Floating version ranges in pyproject.toml can break builds unexpectedly when upstream packages release breaking changes."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Separate abstract dependencies (pyproject.toml) from exact locks",
            body: "Keep human-maintained constraints in <code>pyproject.toml</code> and machine-pinned hashes in your lockfile for supply-chain safety.",
            file: "packaging_check.py",
            code: `import sys

print("python version:", sys.version.split()[0])
print("platform:", sys.platform)`,
            activeLines: [3, 4],
            runtimeTitle: "Runtime Metadata",
            runtimeBadge: "CPython 3.14",
            viz: [
              {
                type: "mem",
                title: "Reproducibility Checklist",
                items: [
                  { name: "pyproject.toml", type: "abstract", value: "requires-python >= 3.12", state: "ok" },
                  { name: "uv.lock", type: "pinned", value: "exact wheels + SHA-256", state: "new" }
                ]
              }
            ],
            stdout: "python version: 3.14.2\nplatform: emscripten\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "docker-tuning",
        title: "Slim Containers & GC / Logging Flags",
        subtitle: "Set PYTHONUNBUFFERED=1 so logs flush immediately and tune worker memory in containers.",
        quiz: {
          q: "Why do Python Dockerfiles routinely set PYTHONUNBUFFERED=1?",
          options: [
            "So stdout logs stream immediately to container log collectors instead of sitting in block buffers",
            "To double CPython execution speed",
            "To disable exceptions"
          ],
          answer: 0,
          explain: "Without a TTY, Python buffers stdout in 8 KB blocks, delaying logs or losing recent output if a container crashes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Inspect gc stats and ensure unbuffered container stdout",
            body: "Run multi-stage image builds (copying only the `.venv` + app source), run as non-root, and keep worker counts aligned with container CPU/RAM.",
            file: "gc_tuning.py",
            code: `import gc

print("GC thresholds (gen0, gen1, gen2):", gc.get_threshold())
print("GC counts:", gc.get_count())`,
            activeLines: [3, 4],
            runtimeTitle: "CPython GC",
            runtimeBadge: "gc + stdio",
            viz: [
              {
                type: "mem",
                title: "Container Runtime Hints",
                items: [
                  { name: "PYTHONUNBUFFERED=1", type: "env", value: "instant stdout logs", state: "ok" },
                  { name: "gc.get_threshold()", type: "3 gens", value: "refcounting + cycle GC", state: "new" }
                ]
              }
            ],
            stdout: "GC thresholds (gen0, gen1, gen2): (700, 10, 10)\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
