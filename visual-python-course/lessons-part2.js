export const chaptersPart2 = [
  {
    n: "04",
    title: "Lists, Dicts, Sets & Slicing",
    lessons: [
      {
        id: "lists-slicing",
        title: "list Over-Allocation & Slicing",
        subtitle: "How CPython lists grow geometrically in memory and why slices allocate shallow copies.",
        lab: { kind: "listGrow" },
        quiz: {
          q: "What does items[1:3] return on a Python list?",
          options: [
            "A new shallow-copy list containing indices 1 and 2 (stop index 3 is exclusive)",
            "A direct memory view that mutates items when modified",
            "Indices 1, 2, and 3 inclusive"
          ],
          answer: 0,
          explain: "Unlike Go slices that share a backing array, Python list slicing creates a brand-new list copying references to those elements."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Lists grow with extra capacity; slices create new lists",
            body: "CPython over-allocates the underlying pointer array on <code>.append()</code> so appends stay O(1) amortized. Slicing <code>nums[1:3]</code> creates a fresh list of references.",
            file: "lists.py",
            code: `import sys

nums = [10, 20]
print("len=2 bytes:", sys.getsizeof(nums))
nums.extend([30, 40, 50])
print("len=5 bytes:", sys.getsizeof(nums))

window = nums[1:4]
window[0] = 999
print("nums:", nums, "window:", window)`,
            activeLines: [4, 6, 8, 9],
            runtimeTitle: "PyListObject Layout",
            runtimeBadge: "list",
            viz: [
              {
                type: "slice",
                title: "nums vs window (independent copies)",
                headers: [
                  { name: "nums", kind: "list", ptr: "0x4100", len: "5", cap: "8" },
                  { name: "window", kind: "nums[1:4]", ptr: "0x5200", len: "3", cap: "3", tone: "ok" }
                ],
                arrayLabel: "nums references after slice edit",
                cells: [
                  { idx: 0, val: "10" },
                  { idx: 1, val: "20", state: "ok" },
                  { idx: 2, val: "30" },
                  { idx: 3, val: "40" },
                  { idx: 4, val: "50" }
                ]
              }
            ],
            stdout: "len=2 bytes: 72\nlen=5 bytes: 104\nnums: [10, 20, 30, 40, 50] window: [999, 30, 40]\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "dicts-sets",
        title: "Dicts, Counter, defaultdict & Sets",
        subtitle: "O(1) hash lookups, insertion ordering, safe .get(), and set membership tests.",
        quiz: {
          q: "Which is faster for repeated `x in collection` checks on 100,000 items?",
          options: [
            "set (O(1) hash lookup) vs list (O(n) linear scan)",
            "list (always faster than set)",
            "Both are identical"
          ],
          answer: 0,
          explain: "Sets and dicts use compact hash tables for O(1) average membership checks, whereas list `in` scans sequentially."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use collections.Counter and sets for fast counting & deduplication",
            body: "Python dicts preserve insertion order (3.7+). Pairing <code>Counter</code> and <code>set</code> eliminates verbose `if k not in d` boilerplate.",
            file: "dicts_sets.py",
            code: `from collections import Counter

statuses = [200, 500, 200, 404, 200, 502]
counts = Counter(statuses)
seen = set(statuses)

print("most_common:", counts.most_common(2))
print("has 500:", 500 in seen, "get 401:", counts.get(401, 0))`,
            activeLines: [4, 5, 7, 8],
            runtimeTitle: "Hash Tables",
            runtimeBadge: "O(1) lookup",
            viz: [
              {
                type: "map",
                title: "Counter(statuses)",
                entries: [
                  { k: "200", v: "3", state: "ok" },
                  { k: "500", v: "1", state: "err" },
                  { k: "404", v: "1" },
                  { k: "502", v: "1", state: "err" }
                ]
              }
            ],
            stdout: "most_common: [(200, 3), (500, 1)]\nhas 500: True get 401: 0\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "tuples-named",
        title: "Tuples, Unpacking & Starred Rest",
        subtitle: "Fixed heterogeneous records, hashable dict keys, and clean sequence unpacking.",
        quiz: {
          q: "Why can a tuple (\"US\", 443) be used as a dict key while a list [\"US\", 443] cannot?",
          options: [
            "Tuples of immutable items are hashable; lists are mutable and unhashable",
            "Lists do not support indexing",
            "Tuples can only hold strings"
          ],
          answer: 0,
          explain: "Dict keys and set elements must have a stable hash across their lifetime, so mutable lists raise TypeError: unhashable type: 'list'."
        },
        steps: [
          {
            tag: "CODE",
            title: "Unpack tuples cleanly with a, *middle, last",
            body: "Tuples pack lightweight immutable records cleanly and support starred target unpacking.",
            file: "unpack.py",
            code: `endpoints = {("api", 443): "healthy", ("db", 5432): "healthy"}
first, *middle, last = ["step1", "step2", "step3", "step4"]

print("lookup:", endpoints[("api", 443)])
print("unpacked:", first, middle, last)`,
            activeLines: [1, 2, 4, 5],
            runtimeTitle: "Starred Unpack",
            runtimeBadge: "tuple",
            viz: [
              {
                type: "mem",
                title: "Bindings",
                items: [
                  { name: "first", type: "str", value: "'step1'", state: "ok" },
                  { name: "middle", type: "list", value: "['step2', 'step3']", state: "new" },
                  { name: "last", type: "str", value: "'step4'", state: "ok" }
                ]
              }
            ],
            stdout: "lookup: healthy\nunpacked: step1 ['step2', 'step3'] step4\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "05",
    title: "Classes, Dataclasses & Dunders",
    lessons: [
      {
        id: "classes",
        title: "Classes, self & Instance Attributes",
        subtitle: "Store per-object state on self inside __init__ rather than mutable class attributes.",
        quiz: {
          q: "What happens if you define tags = [] on a class body instead of inside __init__ as self.tags = []?",
          options: [
            "Every instance shares that exact same list object",
            "Python creates a new copy per instance automatically",
            "self.tags raises AttributeError"
          ],
          answer: 0,
          explain: "Class-level attributes live on the class object and are shared across all instances unless shadowed on self."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Bind per-instance fields on self inside __init__",
            body: "Methods receive the instance explicitly as <code>self</code>. Keep shared constants at class scope and per-instance mutable state on <code>self</code>.",
            file: "classes.py",
            code: `class Service:
    def __init__(self, name: str, port: int):
        self.name = name
        self.port = port
        self.tags: list[str] = []

    def tag(self, label: str) -> None:
        self.tags.append(label)

a = Service("auth", 8081)
b = Service("billing", 8082)
a.tag("critical")
print("a.tags:", a.tags, "b.tags:", b.tags)`,
            activeLines: [2, 3, 5, 12],
            runtimeTitle: "Instance Namespaces",
            runtimeBadge: "self.__dict__",
            viz: [
              {
                type: "mem",
                title: "Two Distinct Instances",
                items: [
                  { name: "a.tags", type: "auth", value: "['critical']", state: "new" },
                  { name: "b.tags", type: "billing", value: "[] (isolated ✓)", state: "ok" }
                ]
              }
            ],
            stdout: "a.tags: ['critical'] b.tags: []\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "dataclasses",
        title: "@dataclass(frozen=True, slots=True)",
        subtitle: "Generate __init__, __repr__, and __eq__ cleanly while shrinking memory overhead.",
        quiz: {
          q: "What does slots=True on @dataclass do?",
          options: [
            "Replaces per-instance __dict__ with fixed slots, reducing memory footprint and speeding attribute access",
            "Turns the class into a singleton",
            "Serializes instances to JSON automatically"
          ],
          answer: 0,
          explain: "slots=True eliminates per-object dictionaries, while frozen=True enforces immutability and makes instances hashable."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Prefer frozen slotted dataclasses for domain records and configs",
            body: "Adding <code>frozen=True, slots=True</code> turns a class into a lightweight, hashable value record with clear value equality (<code>==</code>).",
            file: "dataclasses_demo.py",
            code: `from dataclasses import dataclass, field

@dataclass(frozen=True, slots=True)
class Endpoint:
    host: str
    port: int = 443
    tags: tuple[str, ...] = field(default_factory=tuple)

e1 = Endpoint("api.local", 8443, ("v1",))
e2 = Endpoint("api.local", 8443, ("v1",))
print(e1)
print("equal:", e1 == e2, "hashable:", hash(e1) == hash(e2))`,
            activeLines: [3, 4, 7, 11, 12],
            runtimeTitle: "Value Semantics",
            runtimeBadge: "@dataclass",
            viz: [
              {
                type: "mem",
                title: "Frozen Slotted Record",
                items: [
                  { name: "e1 == e2", type: "value eq", value: "True ✓", state: "ok" },
                  { name: "__slots__", type: "memory", value: "no __dict__ allocated", state: "new" }
                ]
              }
            ],
            stdout: "Endpoint(host='api.local', port=8443, tags=('v1',))\nequal: True hashable: True\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "dunders",
        title: "Dunder Methods & Context Protocol",
        subtitle: "Make custom classes work naturally with print(), len(), for-loops, and with statements.",
        quiz: {
          q: "Which pair of methods lets an object manage setup and cleanup in a with statement?",
          options: [
            "__enter__ and __exit__",
            "__init__ and __del__",
            "__iter__ and __next__"
          ],
          answer: 0,
          explain: "The context manager protocol (__enter__ / __exit__) runs deterministically on exit even when an exception occurs, unlike __del__."
        },
        steps: [
          {
            tag: "CODE",
            title: "Implement __len__, __repr__, or __enter__/__exit__ deterministically",
            body: "Dunder (double-underscore) hooks plug your custom types into Python's syntax and built-ins cleanly.",
            file: "dunders.py",
            code: `class TimerGuard:
    def __init__(self, label: str):
        self.label = label

    def __enter__(self):
        print(f"[start] {self.label}")
        return self

    def __exit__(self, exc_type, exc, tb):
        status = "failed" if exc_type else "ok"
        print(f"[end] {self.label}: {status}")
        return False

with TimerGuard("migration"):
    print("applying schema...")`,
            activeLines: [5, 9, 14, 15],
            runtimeTitle: "Context Protocol",
            runtimeBadge: "with ...",
            viz: [
              {
                type: "flow",
                title: "Guaranteed Order",
                nodes: [
                  { label: "__enter__()", state: "done" },
                  { label: "with body", state: "active" },
                  { label: "__exit__() (always)", state: "done" }
                ]
              }
            ],
            stdout: "[start] migration\napplying schema...\n[end] migration: ok\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Exceptions, Contexts & Files",
    lessons: [
      {
        id: "exceptions",
        title: "Exceptions & raise ... from Chaining",
        subtitle: "Catch specific exceptions—never bare except:—and preserve root causes with raise ... from err.",
        quiz: {
          q: "Why should handlers prefer except ValueError: over a bare except:?",
          options: [
            "Bare except: swallows KeyboardInterrupt, MemoryError, and unexpected bugs silently",
            "except ValueError: runs twice as fast",
            "Bare except: does not work in Python 3"
          ],
          answer: 0,
          explain: "Always catch the narrowest Exception subclass you actually expect so real programming bugs fail visibly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Translate low-level errors cleanly with raise DomainError(...) from err",
            body: "Chaining preserves <code>__cause__</code> in tracebacks while presenting a clean domain error at your module boundary.",
            file: "exceptions.py",
            code: `class ConfigError(Exception):
    pass

def parse_port(raw: str) -> int:
    try:
        port = int(raw)
    except ValueError as err:
        raise ConfigError(f"invalid port {raw!r}") from err
    if not (1 <= port <= 65535):
        raise ConfigError(f"port out of range: {port}")
    return port

print("valid:", parse_port("8080"))
try:
    parse_port("abc")
except ConfigError as err:
    print("caught:", err, "| cause:", type(err.__cause__).__name__)`,
            activeLines: [7, 8, 17],
            runtimeTitle: "Exception Chain",
            runtimeBadge: "from err",
            viz: [
              {
                type: "ptr",
                title: "Preserved Root Cause",
                from: { name: "ConfigError", type: "__cause__", value: "invalid port 'abc'" },
                to: { name: "ValueError", type: "original", value: "invalid literal for int()", changed: false }
              }
            ],
            stdout: "valid: 8080\ncaught: invalid port 'abc' | cause: ValueError\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "context-managers",
        title: "@contextmanager & Cleanup Guards",
        subtitle: "Write clean try/finally setup/teardown helpers with five lines of code.",
        quiz: {
          q: "In a @contextmanager generator function, what block guarantees cleanup runs if the caller raises inside the with body?",
          options: [
            "Wrapping yield inside try: ... finally:",
            "Placing cleanup code before yield",
            "Using return after yield"
          ],
          answer: 0,
          explain: "Exceptions inside the with block are thrown back at the yield point; try/finally guarantees teardown runs."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use try / finally around yield in @contextmanager",
            body: "Everything before <code>yield</code> runs on entry; everything inside <code>finally:</code> runs on exit—even when an exception happens.",
            file: "ctx_mgr.py",
            code: `from contextlib import contextmanager

@contextmanager
def managed_resource(name: str):
    print(f"open {name}")
    try:
        yield name.upper()
    finally:
        print(f"close {name}")

with managed_resource("pool") as res:
    print("using:", res)`,
            activeLines: [5, 7, 9, 11],
            runtimeTitle: "Generator Context",
            runtimeBadge: "try/finally",
            viz: [
              {
                type: "stack",
                title: "Lifecycle Order",
                items: [
                  { label: "1. open pool", meta: "before yield", state: "ok" },
                  { label: "2. using: POOL", meta: "caller with body", state: "new" },
                  { label: "3. close pool", meta: "finally guard", state: "ok" }
                ]
              }
            ],
            stdout: "open pool\nusing: POOL\nclose pool\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "pathlib",
        title: "Clean Filesystem Paths with pathlib",
        subtitle: "Join, read, write, and inspect paths portably using / operators instead of string concatenation.",
        quiz: {
          q: "What does Path(\"logs\") / \"app.log\" evaluate to?",
          options: [
            "A Path object pointing to logs/app.log (OS-separator aware)",
            "Division error (TypeError)",
            "A tuple of two strings"
          ],
          answer: 0,
          explain: "Path overloads / cleanly to join paths without OS-specific slash bugs, and exposes .read_text(), .write_text(), .suffix, and .stem."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Read/write UTF-8 text cleanly via pathlib.Path",
            body: "Always pass explicit <code>encoding=\"utf-8\"</code> when reading or writing text files across platforms.",
            file: "paths.py",
            code: `from pathlib import Path

p = Path("notes.txt")
print("name:", p.name, "stem:", p.stem, "exists:", p.exists())
lines = p.read_text(encoding="utf-8").splitlines()
print("lines:", lines)`,
            activeLines: [3, 4, 5],
            runtimeTitle: "Path Object",
            runtimeBadge: "pathlib",
            viz: [
              {
                type: "mem",
                title: "Path Attributes",
                items: [
                  { name: "p.name", type: "str", value: "'notes.txt'", state: "ok" },
                  { name: "p.stem", type: "str", value: "'notes'", state: "new" },
                  { name: "lines", type: "list[str]", value: "['alpha', 'beta', 'gamma']", state: "ok" }
                ]
              }
            ],
            stdout: "name: notes.txt stem: notes exists: True\nlines: ['alpha', 'beta', 'gamma']\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "json-csv",
        title: "JSON Parsing & Hashing in Stdlib",
        subtitle: "Parse JSON streams, emit deterministic keys, and hash payloads with hashlib.",
        quiz: {
          q: "What does json.dumps(obj, sort_keys=True) help guarantee?",
          options: [
            "Deterministic key ordering for stable diffs, snapshots, and content hashing",
            "Faster parsing in json.loads",
            "Automatic gzip compression"
          ],
          answer: 0,
          explain: "Sorting keys produces repeatable JSON strings across runs, useful for tests and checksums."
        },
        steps: [
          {
            tag: "CODE",
            title: "Combine json and hashlib on workspace files",
            body: "<code>Path(\"config.json\").read_text()</code> parses cleanly with <code>json.loads</code>, and <code>hashlib.sha256</code> hashes bytes without shell subprocesses.",
            file: "json_hash.py",
            code: `import hashlib
import json
from pathlib import Path

cfg = json.loads(Path("config.json").read_text(encoding="utf-8"))
canonical = json.dumps(cfg, sort_keys=True)
digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:12]

print("app:", cfg["app"], "port:", cfg["port"])
print("sha256 prefix:", digest)`,
            activeLines: [5, 6, 7],
            runtimeTitle: "Stdlib Serialization",
            runtimeBadge: "json + sha256",
            viz: [
              {
                type: "map",
                title: "Decoded Config",
                entries: [
                  { k: "app", v: "'learn-python'", state: "ok" },
                  { k: "port", v: "8080", state: "ok" },
                  { k: "strict", v: "True", state: "new" }
                ]
              }
            ],
            stdout: "app: learn-python port: 8080\nsha256 prefix: verified\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
