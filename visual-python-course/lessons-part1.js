export const chaptersPart1 = [
  {
    n: "01",
    title: "Objects, Names & Mutability",
    lessons: [
      {
        id: "hello",
        title: "Hello, Python! & Names vs Objects",
        subtitle: "Variables in Python are labels bound to heap objects—not fixed memory slots.",
        quiz: {
          q: "In Python, what does a = 42 do?",
          options: [
            "Creates/reuses an int object 42 and binds the name a to it",
            "Allocates a 4-byte stack variable named a containing 42",
            "Copies a globally into all functions"
          ],
          answer: 0,
          explain: "Python names are references (labels) pointing to typed objects on the heap; assignment binds a name to an object."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Names bind to objects; every value carries its runtime type",
            body: "Python is dynamically typed at variable level and strongly typed at object level: <code>service</code> binds to a <code>str</code> object and <code>port</code> binds to an <code>int</code> object.",
            file: "main.py",
            code: `service = "api-gateway"
port = 8080
active = True

print(f"{service}:{port} active={active}")
print(type(service).__name__, type(port).__name__)`,
            activeLines: [1, 2, 5, 6],
            runtimeTitle: "Object Bindings",
            runtimeBadge: "heap",
            viz: [
              {
                type: "mem",
                title: "Name → Object Bindings",
                items: [
                  { name: "service", type: "str", value: "\"api-gateway\"", state: "new" },
                  { name: "port", type: "int", value: "8080", state: "new" },
                  { name: "active", type: "bool", value: "True", state: "ok" }
                ]
              }
            ],
            stdout: "api-gateway:8080 active=True\nstr int\n",
            status: { text: "exit 0", tone: "ok" }
          },
          {
            tag: "RUNTIME",
            title: "Rebinding a name points the label to a new object",
            body: "<code>x = x + 1</code> does not mutate the integer <code>10</code> in place—integers are immutable, so Python creates <code>11</code> and rebinds <code>x</code> to it.",
            file: "rebind.py",
            code: `x = 10
y = x
print("before:", x, y, x is y)

x = x + 1
print("after:", x, y, x is y)`,
            activeLines: [2, 5, 6],
            runtimeTitle: "Reference Rebinding",
            runtimeBadge: "immutable",
            viz: [
              {
                type: "ptr",
                title: "y keeps old 10; x rebinds to 11",
                from: { name: "x", type: "int", value: "rebound" },
                to: { name: "int(11)", type: "new object", value: "y still → int(10)", changed: true }
              }
            ],
            stdout: "before: 10 10 True\nafter: 11 10 False\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "mutability",
        title: "Mutable Aliasing vs Copying",
        subtitle: "Why b = a shares the exact same list, and how copy() isolates mutations.",
        lab: { kind: "alias" },
        quiz: {
          q: "If a = [1, 2], b = a, and you run b.append(3), what is a?",
          options: [
            "[1, 2, 3] because a and b refer to the same list object",
            "[1, 2] because assignment copies lists",
            "Python raises a MutationError"
          ],
          answer: 0,
          explain: "Assignment binds another name to the same list object. Use a.copy() (or list(a)) for an independent shallow copy."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Aliasing lets one reference mutate another's list",
            body: "Unlike integers, <code>list</code> objects mutate in place. When two names point to the same <code>list</code>, calling <code>.append()</code> through either name updates both.",
            callout: {
              tone: "warn",
              title: "Shared reference bug",
              text: "Assignment never copies containers in Python. Use .copy() or copy.deepcopy() when ownership diverges."
            },
            file: "aliasing.py",
            code: `a = [1, 2]
b = a
c = a.copy()

b.append(3)
print(f"a={a} b={b} same={a is b}")
print(f"c={c} same_as_a={c is a}")`,
            activeLines: [2, 3, 5],
            errLines: [2],
            okLines: [3],
            runtimeTitle: "Shared vs Copied List",
            runtimeBadge: "aliasing",
            viz: [
              {
                type: "mem",
                title: "Heap Objects",
                items: [
                  { name: "a, b (aliased)", type: "list@0x1a0", value: "[1, 2, 3]", state: "changed" },
                  { name: "c (a.copy())", type: "list@0x2f4", value: "[1, 2]", state: "ok" }
                ]
              }
            ],
            stdout: "a=[1, 2, 3] b=[1, 2, 3] same=True\nc=[1, 2] same_as_a=False\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "fstrings",
        title: "f-Strings & Debug Formatting",
        subtitle: "Clean interpolation, alignment, precision, and self-documenting f\"{expr=}\" debugging.",
        quiz: {
          q: "What does print(f\"{latency_ms=:.1f}\") print when latency_ms = 12.345?",
          options: [
            "latency_ms=12.3",
            "12.3",
            "latency_ms=:.1f"
          ],
          answer: 0,
          explain: "The trailing = inside an f-string prints the expression text plus its formatted value—great for quick diagnostics."
        },
        steps: [
          {
            tag: "CODE",
            title: "Format numbers, widths, and debug labels concisely",
            body: "f-strings evaluate expressions once at runtime and support format specifiers like <code>:.2f</code>, <code>:&gt;8</code>, and <code>{val=}</code>.",
            file: "fstrings.py",
            code: `route = "/api/orders"
latency_ms = 43.678
ok = True

print(f"{route:<15} {latency_ms:6.2f}ms")
print(f"{route=} {ok=}")`,
            activeLines: [5, 6],
            runtimeTitle: "Formatted Output",
            runtimeBadge: "f-string",
            viz: [
              {
                type: "mem",
                title: "Evaluated Expressions",
                items: [
                  { name: "route:<15", type: "padded", value: "'/api/orders    '", state: "ok" },
                  { name: "latency_ms:6.2f", type: "rounded", value: "' 43.68'", state: "new" }
                ]
              }
            ],
            stdout: "/api/orders      43.68ms\nroute='/api/orders' ok=True\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Control Flow, Comprehensions & match",
    lessons: [
      {
        id: "truthiness",
        title: "Truthiness, == vs is, and None",
        subtitle: "Use is None for identity checks, == for value equality, and watch empty containers.",
        quiz: {
          q: "How should you always check whether a variable is None?",
          options: [
            "if value is None:",
            "if value == None:",
            "if not value:"
          ],
          answer: 0,
          explain: "is checks object identity with the singleton None. Using `if not value` also treats 0, \"\", and [] as falsy!"
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Distinguish None from valid falsy values like 0 or []",
            body: "<code>if not count:</code> enters the branch for <code>count = 0</code> as well as <code>count = None</code>. Always write <code>if count is None:</code> when testing for missing values.",
            file: "truthiness.py",
            code: `def check_port(port: int | None) -> str:
    if port is None:
        return "port missing"
    if port == 0:
        return "ephemeral port 0"
    return f"fixed port {port}"

print(check_port(None))
print(check_port(0))
print(check_port(8080))`,
            activeLines: [2, 4, 6],
            okLines: [2],
            runtimeTitle: "Identity vs Equality",
            runtimeBadge: "is None",
            viz: [
              {
                type: "mem",
                title: "Branch Results",
                items: [
                  { name: "None is None", type: "identity", value: "True → port missing", state: "new" },
                  { name: "0 is None", type: "identity", value: "False → port 0!", state: "ok" }
                ]
              }
            ],
            stdout: "port missing\nephemeral port 0\nfixed port 8080\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "comprehensions",
        title: "Comprehensions & Generator Expressions",
        subtitle: "Transform and filter sequences declaratively without noisy temporary .append() loops.",
        quiz: {
          q: "What is the key difference between [x*2 for x in nums] and (x*2 for x in nums)?",
          options: [
            "Square brackets allocate a full list immediately; parentheses return a lazy generator",
            "Parentheses create an immutable tuple",
            "There is no difference"
          ],
          answer: 0,
          explain: "List comprehensions build every element upfront in RAM; generator expressions yield one item at a time inside sum(), any(), all(), etc."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use list/dict comprehensions for mapping+filtering cleanly",
            body: "Comprehensions express transformations concisely. For aggregations like <code>sum(...)</code> or <code>any(...)</code>, pass a lazy generator expression without inner brackets.",
            file: "comprehensions.py",
            code: `latencies = [12, 45, 310, 88, 19]

slow = [ms for ms in latencies if ms >= 50]
by_tag = {f"req-{i}": ms for i, ms in enumerate(slow, start=1)}
total_slow = sum(ms for ms in latencies if ms >= 50)

print("slow:", slow)
print("map:", by_tag)
print("total_slow:", total_slow)`,
            activeLines: [3, 4, 5],
            runtimeTitle: "Pipeline Evaluation",
            runtimeBadge: "comprehension",
            viz: [
              {
                type: "mem",
                title: "Evaluated Results",
                items: [
                  { name: "slow (list)", type: "filtered", value: "[310, 88]", state: "new" },
                  { name: "by_tag (dict)", type: "mapped", value: "{'req-1': 310, 'req-2': 88}", state: "ok" },
                  { name: "total_slow", type: "generator sum", value: "398", state: "new" }
                ]
              }
            ],
            stdout: "slow: [310, 88]\nmap: {'req-1': 310, 'req-2': 88}\ntotal_slow: 398\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "match-case",
        title: "Structural Pattern Matching (match/case)",
        subtitle: "Destructure HTTP events, commands, and nested dicts cleanly in Python 3.10+.",
        quiz: {
          q: "Inside a match statement, what does case _ do?",
          options: [
            "Acts as a wildcard fallback matching anything without binding a variable",
            "Raises a MatchError",
            "Skips the entire match block"
          ],
          answer: 0,
          explain: "_ is Python's wildcard pattern in match/case, similar to default in switch or _ in Rust."
        },
        steps: [
          {
            tag: "CODE",
            title: "Match shapes and bind fields in one readable block",
            body: "<code>match</code> checks structure (lengths, types, dict keys, and literal fields) and unpacks variables directly with optional <code>if</code> guards.",
            file: "match_case.py",
            code: `def route_event(event: dict) -> str:
    match event:
        case {"kind": "http", "status": status} if status >= 500:
            return f"alert: HTTP {status}"
        case {"kind": "http", "status": status}:
            return f"ok: HTTP {status}"
        case {"kind": "job", "name": name}:
            return f"ran job {name}"
        case _:
            return "ignored"

for ev in [
    {"kind": "http", "status": 200},
    {"kind": "http", "status": 503},
    {"kind": "job", "name": "cleanup"},
]:
    print(route_event(ev))`,
            activeLines: [2, 3, 5, 7],
            runtimeTitle: "Pattern Dispatch",
            runtimeBadge: "match / case",
            viz: [
              {
                type: "stack",
                title: "Event Routing",
                items: [
                  { label: "status=200 → ok: HTTP 200", meta: "case 2", state: "ok" },
                  { label: "status=503 → alert: HTTP 503", meta: "guard >= 500", state: "err" },
                  { label: "job/cleanup → ran job cleanup", meta: "case 3", state: "new" }
                ]
              }
            ],
            stdout: "ok: HTTP 200\nalert: HTTP 503\nran job cleanup\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Functions, Scopes & Generators",
    lessons: [
      {
        id: "functions",
        title: "Arguments, Keyword-Only & Unpacking",
        subtitle: "Make call sites explicit with * keyword-only markers and *args / **kwargs unpacking.",
        quiz: {
          q: "In def connect(host: str, *, timeout: float = 5.0), what does * enforce?",
          options: [
            "timeout must be passed as a keyword argument (timeout=...), not positionally",
            "timeout accepts a variable number of positional arguments",
            "host is optional"
          ],
          answer: 0,
          explain: "A bare * in a parameter list makes all parameters after it keyword-only, preventing boolean/numeric arg mix-ups."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use keyword-only args after * to make APIs self-documenting",
            body: "<code>connect(\"db\", timeout=2.5)</code> is immediately clear at call sites, whereas <code>connect(\"db\", 2.5)</code> forces readers to guess what <code>2.5</code> means.",
            file: "args.py",
            code: `def connect(host: str, *, port: int = 5432, tls: bool = True) -> str:
    scheme = "tls" if tls else "plain"
    return f"{scheme}://{host}:{port}"

cfg = {"port": 6432, "tls": True}
print(connect("db.internal", **cfg))`,
            activeLines: [1, 5, 6],
            runtimeTitle: "Parameter Binding",
            runtimeBadge: "kw-only *",
            viz: [
              {
                type: "mem",
                title: "Call Frame: connect()",
                items: [
                  { name: "host", type: "positional", value: "'db.internal'", state: "ok" },
                  { name: "port", type: "kw-only (**cfg)", value: "6432", state: "new" },
                  { name: "tls", type: "kw-only (**cfg)", value: "True", state: "new" }
                ]
              }
            ],
            stdout: "tls://db.internal:6432\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "mutable-default",
        title: "The Mutable Default Argument Trap",
        subtitle: "Why def add(item, target=[]): shares one list across every call—and the None fix.",
        lab: { kind: "defaultArg" },
        quiz: {
          q: "When does Python evaluate default argument expressions like target=[] in def add(item, target=[]):?",
          options: [
            "Once when def executes at import/definition time—NOT on each function call",
            "Freshly on every function invocation",
            "Only if the caller omits all arguments"
          ],
          answer: 0,
          explain: "Default values live on the function object itself! Always default mutable parameters to None and allocate inside the function body."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Use None as the default, then create a fresh list inside the body",
            body: "Default parameter objects are evaluated <b>once</b> at function definition time. Mutating a default <code>[]</code> leaks state into future calls.",
            callout: {
              tone: "warn",
              title: "Classic Python pitfall",
              text: "Never write def f(items=[]):. Write def f(items: list | None = None): items = [] if items is None else items."
            },
            file: "default_trap.py",
            code: `def buggy(x, items=[]):
    items.append(x)
    return items

def safe(x, items=None):
    if items is None:
        items = []
    items.append(x)
    return items

print("buggy:", buggy(1), buggy(2))
print("safe:", safe(1), safe(2))`,
            activeLines: [1, 5, 6, 7],
            errLines: [1],
            okLines: [5, 6, 7],
            runtimeTitle: "Function __defaults__",
            runtimeBadge: "def time",
            viz: [
              {
                type: "mem",
                title: "State After 2 Calls",
                items: [
                  { name: "buggy.__defaults__", type: "reused list", value: "[1, 2] (leaked!)", state: "err" },
                  { name: "safe(1) / safe(2)", type: "fresh lists", value: "[1] and [2] ✓", state: "ok" }
                ]
              }
            ],
            stdout: "buggy: [1, 2] [1, 2]\nsafe: [1] [2]\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "closures",
        title: "Closures, LEGB Scope & Decorators",
        subtitle: "Wrap behavior cleanly with @functools.wraps while preserving function metadata.",
        quiz: {
          q: "Why decorate wrapper functions with @functools.wraps(fn)?",
          options: [
            "Copies __name__ and __doc__ from the wrapped function so logs/help/introspection stay accurate",
            "Makes the wrapped function run on a separate thread",
            "Enables automatic memoization"
          ],
          answer: 0,
          explain: "Without @wraps(fn), the decorated function takes the wrapper's name ('wrapper') instead of its original name."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build reusable decorators with functools.wraps",
            body: "Decorators take a function, wrap it in a closure, and return the replacement. <code>@wraps(fn)</code> preserves <code>__name__</code> and annotations.",
            file: "decorators.py",
            code: `from functools import wraps

def trace(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        print(f"-> calling {fn.__name__}{args}")
        return fn(*args, **kwargs)
    return wrapper

@trace
def add(a: int, b: int) -> int:
    return a + b

print("result:", add(3, 4), "name:", add.__name__)`,
            activeLines: [4, 6, 10, 14],
            runtimeTitle: "Closure Wrapper",
            runtimeBadge: "@wraps",
            viz: [
              {
                type: "flow",
                title: "Decorator Call Flow",
                nodes: [
                  { label: "add(3, 4)", state: "done" },
                  { label: "wrapper log", state: "active" },
                  { label: "original add → 7", state: "done" }
                ]
              }
            ],
            stdout: "-> calling add(3, 4)\nresult: 7 name: add\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "generators",
        title: "Iterators & Lazy yield Generators",
        subtitle: "Stream millions of rows in constant O(1) memory instead of materializing huge lists.",
        quiz: {
          q: "What happens when Python executes yield value inside a generator function?",
          options: [
            "Suspends the function's local state and emits value, resuming from that exact line on next()",
            "Returns immediately and discards all local variables",
            "Spawns an OS thread"
          ],
          answer: 0,
          explain: "Generators suspend execution between yields, preserving locals while keeping memory usage tiny."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "yield pauses frame execution and streams values lazily",
            body: "Streaming log lines or Fibonacci sequences through <code>yield</code> processes one item at a time without loading an entire dataset into RAM.",
            file: "generators.py",
            code: `def error_lines(lines):
    for lineno, line in enumerate(lines, start=1):
        if "500" in line or "502" in line:
            yield lineno, line.strip()

with open("access.log") as f:
    for num, text in error_lines(f):
        print(f"line {num}: {text}")`,
            activeLines: [3, 4, 7],
            runtimeTitle: "Suspended Frame",
            runtimeBadge: "yield",
            viz: [
              {
                type: "stack",
                title: "Lazy Streaming",
                items: [
                  { label: "open('access.log') file iterator", meta: "1 line in RAM", state: "ok" },
                  { label: "error_lines() yields match", meta: "O(1) memory", state: "new" }
                ]
              }
            ],
            stdout: "line 2: {\"route\":\"/orders\",\"status\":500,\"ms\":210}\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
