export const chaptersPart2 = [
  {
    n: "04",
    title: "Structs, Enums, Matching & Traits",
    lessons: [
      {
        id: "structs-impl",
        title: "Structs & impl Methods",
        subtitle: "Attach methods via impl blocks with explicit &self, &mut self, or self receivers.",
        keywords: ["struct", "impl", "&self", "&mut self", "self", "derive", "Debug"],
        quiz: {
          q: "When should a method take `&mut self` instead of `&self`?",
          options: [
            "Whenever it returns a String",
            "When it needs to modify fields on the struct",
            "When it only reads fields",
            "Never—use self everywhere"
          ],
          answer: 1,
          explain: "&self borrows read-only, &mut self borrows exclusively to mutate, and self consumes (moves) ownership of the struct."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Three explicit receiver modes",
            body: "Rust makes every method’s ownership contract crystal clear in its signature: <code>&amp;self</code> reads, <code>&amp;mut self</code> mutates, and <code>self</code> consumes.",
            callout: { tone: "tip", title: "Derive common traits", text: "Add #[derive(Debug, Clone, PartialEq)] to get printing, cloning, and equality for free." },
            code: `#[derive(Debug)]
struct User { name: String, age: u32 }

impl User {
    fn birthday(&mut self) { self.age += 1; }
    fn label(&self) -> String { format!("{} ({})", self.name, self.age) }
}

fn main() {
    let mut u = User { name: "Maya".into(), age: 27 };
    u.birthday();
    println!("{}", u.label());
}`,
            activeLines: [5, 6, 11],
            runtimeBadge: "impl block",
            viz: [
              {
                type: "mem",
                title: "User struct",
                items: [
                  { name: "name", type: "String", value: "\"Maya\"" },
                  { name: "age", type: "u32", value: "28 (mutated via &mut self)", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Maya (28)\n"
          }
        ]
      },
      {
        id: "enums-match",
        title: "Enums & Exhaustive match",
        subtitle: "Algebraic data types let invalid states become unrepresentable at compile time.",
        keywords: ["enum", "match", "exhaustive", "if let", "let else", "ADT"],
        quiz: {
          q: "What happens if you add a new variant to an enum and forget to handle it in a `match`?",
          options: [
            "It silently falls through",
            "It fails to compile until every variant is handled",
            "It panics at startup",
            "It logs a warning only"
          ],
          answer: 1,
          explain: "Exhaustive matching forces you to handle every enum variant whenever a type evolves—eliminating whole classes of missed-case bugs."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Attach payloads directly to enum variants",
            body: "Unlike C enums, Rust enum variants carry their own typed data—and <code>match</code> refuses to compile unless every case is covered.",
            callout: { tone: "tip", title: "Ergonomic shorthands", text: "Use `if let Some(x) = opt` when you only care about one variant, or `let Ok(v) = res else { return ... };` for early exits." },
            code: `enum Event {
    Click { x: i32, y: i32 },
    Quit,
}

fn handle(ev: Event) -> String {
    match ev {
        Event::Click { x, y } => format!("click at ({x}, {y})"),
        Event::Quit => "bye!".into(),
    }
}

fn main() {
    println!("{}", handle(Event::Click { x: 10, y: 20 }));
}`,
            activeLines: [1, 2, 7, 8, 9],
            runtimeBadge: "tagged union",
            viz: [
              {
                type: "mem",
                title: "Event memory layout",
                items: [
                  { name: "tag", type: "discriminant", value: "Click (0)", state: "new" },
                  { name: "payload", type: "{x, y}", value: "{ 10, 20 }", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "click at (10, 20)\n"
          }
        ]
      },
      {
        id: "traits-generics",
        title: "Traits, Bounds & Generics",
        subtitle: "Zero-cost static dispatch with impl Trait / <T: Trait>, or runtime dyn Trait objects.",
        keywords: ["trait", "generics", "impl Trait", "dyn Trait", "monomorphization", "where"],
        quiz: {
          q: "What is the key difference between `impl Speaker` (static) and `&dyn Speaker` (dynamic)?",
          options: [
            "impl Speaker is monomorphized at compile time (zero vtable); &dyn Speaker dispatches via a vtable at runtime",
            "dyn Speaker is always faster",
            "impl Speaker only works on integers",
            "There is no difference"
          ],
          answer: 0,
          explain: "Generics/impl Trait generate specialized code per concrete type (inlinable, zero overhead). Trait objects (&dyn Trait) enable heterogeneous collections like Vec<Box<dyn Speaker>>."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Static dispatch via trait bounds",
            body: "Traits define shared behavior. Accepting <code>&amp;impl Speaker</code> specializes fast code at compile time with zero runtime vtable lookup.",
            code: `trait Speaker {
    fn speak(&self) -> &'static str;
}

struct Dog;
impl Speaker for Dog {
    fn speak(&self) -> &'static str { "Woof!" }
}

fn greet(s: &impl Speaker) {
    println!("{}", s.speak());
}

fn main() {
    greet(&Dog);
}`,
            activeLines: [1, 6, 10, 15],
            runtimeBadge: "static dispatch",
            viz: [
              {
                type: "flow",
                title: "Monomorphized at compile time",
                nodes: [
                  { label: "greet(&impl Speaker)", state: "" },
                  { label: "greet::<Dog>", state: "active" },
                  { label: "inlined \"Woof!\" ✓", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Woof!\n"
          }
        ]
      }
    ]
  },
  {
    n: "05",
    title: "Error Handling",
    lessons: [
      {
        id: "option-result",
        title: "Option, Result & the ? Operator",
        subtitle: "No nulls and no hidden exceptions—missing values and failures live right in the type system.",
        keywords: ["Option", "Some", "None", "Result", "Ok", "Err", "?", "unwrap"],
        lab: { kind: "option" },
        quiz: {
          q: "What does the `?` operator do when applied to `Err(e)` inside a function returning `Result<T, E>`?",
          options: [
            "It panics immediately",
            "It returns Err(e.into()) early from the current function",
            "It retries the call 3 times",
            "It converts Err(e) to None silently"
          ],
          answer: 1,
          explain: "? keeps happy-path code flat by unwrapping Ok(v) or returning early on Err(e) (converting via From if needed)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Propagate errors cleanly with ?",
            body: "<code>Option&lt;T&gt;</code> replaces null; <code>Result&lt;T, E&gt;</code> replaces exceptions. The <code>?</code> operator returns early on <code>Err</code> (or <code>None</code>) without nested boilerplate.",
            callout: { tone: "warn", title: "Avoid .unwrap() in production", text: "Use ?, match, unwrap_or_default(), or expect(\"reason\") strictly for proven invariants—never blindly unwrap user input." },
            code: `fn parse_port(s: &str) -> Result<u16, std::num::ParseIntError> {
    let port: u16 = s.parse()?; // early-returns Err if invalid!
    Ok(port)
}

fn main() {
    println!("ok:  {:?}", parse_port("8080"));
    println!("err: {:?}", parse_port("abc"));
}`,
            activeLines: [2, 3],
            runtimeBadge: "Result<u16, E>",
            viz: [
              {
                type: "mem",
                title: "Explicit failure values",
                items: [
                  { name: "\"8080\"", type: "Result", value: "Ok(8080) ✓", state: "new" },
                  { name: "\"abc\"", type: "Result", value: "Err(InvalidDigit)", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "ok:  Ok(8080)\nerr: Err(ParseIntError { kind: InvalidDigit })\n"
          }
        ]
      },
      {
        id: "thiserror-anyhow",
        title: "thiserror vs anyhow & panic!",
        subtitle: "Use typed errors (thiserror) in libraries and context-rich errors (anyhow) in applications.",
        keywords: ["thiserror", "anyhow", "panic!", "catch_unwind", "context", "error"],
        quiz: {
          q: "What is the idiomatic split between `thiserror` and `anyhow` in the Rust ecosystem?",
          options: [
            "thiserror for libraries (structured error enums); anyhow for binary apps (ergonomic error context)",
            "anyhow for libraries; thiserror for apps",
            "Both replace Result with exceptions",
            "Only use String for errors"
          ],
          answer: 0,
          explain: "Libraries return structured enums (thiserror) callers can match on; applications wrap failures with human context using anyhow::Context."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Structured enums for callers, context for operators",
            body: "Reserve <code>panic!</code> strictly for unrecoverable bugs/invariants—never for expected I/O failures. Wrap application boundaries with <code>catch_unwind</code> only if hosting plugins or HTTP recovery guards.",
            code: `// Library crate (Cargo.toml: thiserror = "2")
// #[derive(Debug, thiserror::Error)]
// pub enum AppError {
//     #[error("user {0} not found")]
//     NotFound(u64),
//     #[error("database error")]
//     Db(#[from] sqlx::Error),
// }
//
// Binary crate (Cargo.toml: anyhow = "1")
// let cfg = std::fs::read_to_string(path)
//     .with_context(|| format!("reading config {path}"))?;`,
            activeLines: [4, 6, 12],
            runtimeBadge: "idiomatic errors",
            viz: [
              {
                type: "mem",
                title: "Which tool?",
                items: [
                  { name: "thiserror", type: "libraries", value: "matchable enum errors ✓", state: "new" },
                  { name: "anyhow", type: "binaries", value: "context chain + backtrace", state: "new" }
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
    title: "Collections, Strings & Iterators",
    lessons: [
      {
        id: "vec-hashmap",
        title: "Vec<T>, with_capacity & HashMap",
        subtitle: "Watch Vec grow on the heap and use HashMap’s Entry API to avoid double lookups.",
        keywords: ["Vec", "with_capacity", "push", "HashMap", "entry", "or_insert"],
        lab: { kind: "vec" },
        quiz: {
          q: "Why does `map.entry(key).or_insert(0)` beat `if !map.contains_key(&key) { map.insert(key, 0); }`?",
          options: [
            "It hashes the key only once (no double lookup) and satisfies the borrow checker cleanly",
            "It sorts the map alphabetically",
            "It skips hashing entirely",
            "It makes the map lock-free"
          ],
          answer: 0,
          explain: "The Entry API performs a single bucket lookup and returns a mutable reference directly to the slot."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Preallocate Vec & update maps with entry()",
            body: "Use <code>Vec::with_capacity(n)</code> when size is known to prevent repeated reallocations. Use <code>counts.entry(word).or_insert(0)</code> for single-lookup map updates.",
            callout: { tone: "tip", title: "Try the lab above!", text: "Click “Push +1” to watch Vec capacity double live!" },
            code: `use std::collections::HashMap;

fn main() {
    let mut v = Vec::with_capacity(4);
    v.extend([10, 20]);
    println!("len={} cap={}", v.len(), v.capacity());

    let mut counts = HashMap::new();
    for w in ["rust", "go", "rust"] {
        *counts.entry(w).or_insert(0) += 1;
    }
    println!("{counts:?}");
}`,
            activeLines: [4, 5, 10],
            runtimeBadge: "Vec + Entry",
            viz: [
              {
                type: "slice",
                title: "Vec<i32> buffer",
                headers: [{ name: "v", kind: "Vec<i32>", ptr: "0xd400", len: 2, cap: 4, tone: "b" }],
                arrayLabel: "heap buffer @ 0xd400",
                cells: [
                  { idx: 0, val: 10, state: "in-len" },
                  { idx: 1, val: 20, state: "in-len" },
                  { idx: 2, val: "_", state: "in-cap" },
                  { idx: 3, val: "_", state: "in-cap" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "len=2 cap=4\n{\"rust\": 2, \"go\": 1}\n"
          }
        ]
      },
      {
        id: "utf8-iterators",
        title: "UTF-8 Strings & Zero-Cost Iterators",
        subtitle: "Strings cannot be indexed by byte directly—use .chars() and lazy iterator chains.",
        keywords: ["utf8", "chars", "bytes", "iterator", "map", "filter", "collect", "zero-cost"],
        quiz: {
          q: "Why does Rust forbid indexing a `String` with `s[0]`?",
          options: [
            "Strings are stored on disk",
            "Strings are UTF-8 encoded, so a single character can take 1–4 bytes and slicing mid-character would corrupt UTF-8",
            "Rust strings only hold ASCII",
            "It is only allowed on &'static str"
          ],
          answer: 1,
          explain: "Preventing raw byte indexing guarantees valid UTF-8 and forces you to be explicit between .chars() and .bytes()."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Lazy iterator pipelines compile to tight loops",
            body: "Iterators in Rust do zero work until consumed (<code>sum</code>, <code>collect</code>) and allocate no intermediate <code>Vec</code>s for <code>filter</code>/<code>map</code> steps!",
            code: `fn main() {
    let total: i32 = [1, 2, 3, 4, 5, 6]
        .into_iter()
        .filter(|n| n % 2 == 0)
        .map(|n| n * 10)
        .sum();
    let emoji = "🦀";
    println!("total={total} bytes={} chars={}", emoji.len(), emoji.chars().count());
}`,
            activeLines: [2, 4, 5, 6, 8],
            runtimeBadge: "0 intermediate allocs",
            viz: [
              {
                type: "flow",
                title: "Fused zero-cost pipeline",
                nodes: [
                  { label: "into_iter()", state: "" },
                  { label: "filter(even)", state: "active" },
                  { label: "map(*10)", state: "active" },
                  { label: "sum() = 120", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "total=120 bytes=4 chars=1\n"
          }
        ]
      }
    ]
  }
];
