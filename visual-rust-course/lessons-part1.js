export const chaptersPart1 = [
  {
    n: "01",
    title: "Basics, Types & Mutability",
    lessons: [
      {
        id: "hello",
        title: "Hello, Rust!",
        subtitle: "Entry point fn main(), the println! macro, and cargo run.",
        keywords: ["hello", "main", "println!", "macro", "cargo", "rustc", "start"],
        quiz: {
          q: "What does the `!` at the end of `println!(\"Hello\")` mean in Rust?",
          options: [
            "It throws an exception on error",
            "It is a macro (expanded at compile time), not a regular function",
            "It mutates the string in place",
            "It runs asynchronously"
          ],
          answer: 1,
          explain: "The ! marks a macro call. Macros like println! check format strings and types at compile time!"
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Start at fn main()",
            body: "Every binary crate enters at <code>fn main()</code>. Unlike functions, <code>println!</code> ends with <code>!</code> because it is a <strong>macro</strong> that validates format placeholders at compile time.",
            callout: { tone: "tip", title: "Try running live!", text: "Click Edit → ▶ Run (⌘Enter) on any runnable lesson to execute with real rustc via the Rust Playground API." },
            code: `fn main() {
    println!("Hello, Rust!");
}`,
            activeLines: [1, 2],
            runtimeBadge: "compile",
            viz: [
              {
                type: "flow",
                title: "Build pipeline",
                nodes: [
                  { label: "main.rs", state: "active" },
                  { label: "rustc (borrow check)", state: "" },
                  { label: "native binary", state: "" },
                  { label: "fn main()", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Hello, Rust!\n",
            card: { title: "Local command", text: "Create and run a project with: cargo new hello && cd hello && cargo run" }
          },
          {
            tag: "OUTPUT",
            title: "Zero runtime, direct native binary",
            body: "Rust compiles straight to machine code with no garbage collector or VM. Memory cleanup happens deterministically when variables leave scope.",
            code: `fn main() {
    let lang = "Rust";
    println!("Hello, {lang}!");
}`,
            okLines: [2, 3],
            runtimeBadge: "done",
            viz: [
              {
                type: "mem",
                title: "Process state",
                items: [
                  { name: "lang", type: "&str", value: "\"Rust\"", state: "new" },
                  { name: "GC", type: "runtime", value: "none (zero-cost)" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Hello, Rust!\n"
          }
        ]
      },
      {
        id: "variables",
        title: "let, mut & Shadowing",
        subtitle: "Variables are immutable by default—opt into mutation explicitly with mut.",
        keywords: ["let", "mut", "immutable", "shadowing", "E0384", "variable"],
        quiz: {
          q: "What is the key difference between `mut` and shadowing (`let x = ...; let x = ...;`)?",
          options: [
            "They are identical",
            "Shadowing creates a new variable (and can even change its type) while staying immutable",
            "mut is only allowed inside loops",
            "Shadowing leaks the old variable"
          ],
          answer: 1,
          explain: "Shadowing binds a brand-new variable with the same name—allowing type transformations like &str -> usize without mutating the original value."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Immutable by default (E0384)",
            body: "Reassigning a plain <code>let</code> binding fails at compile time. Making immutability the default helps both readers and the optimizer reason about state safely.",
            callout: { tone: "warn", title: "Compiler error E0384", text: "cannot assign twice to immutable variable `count`." },
            code: `fn main() {
    let count = 1;
    count = 2; // E0384!
    println!("{count}");
}`,
            errLines: [3],
            runtimeBadge: "E0384",
            viz: [
              {
                type: "mem",
                title: "Binding check",
                tone: "err",
                items: [{ name: "count", type: "i32 (immutable)", value: "1", state: "err" }]
              }
            ],
            status: { text: "compile error", tone: "err" },
            stderr: "error[E0384]: cannot assign twice to immutable variable `count`"
          },
          {
            tag: "PATTERN",
            title: "Add mut to update, or shadow to transform type",
            body: "Use <code>let mut</code> when updating the same slot. Use <strong>shadowing</strong> (<code>let spaces = spaces.len();</code>) to transform a value into a new type cleanly.",
            code: `fn main() {
    let mut count = 1;
    count += 2;

    let spaces = "   ";
    let spaces = spaces.len(); // shadowed as usize!
    println!("count={count} spaces={spaces}");
}`,
            activeLines: [2, 3, 5, 6],
            runtimeBadge: "stack",
            viz: [
              {
                type: "mem",
                title: "Stack frame: main()",
                items: [
                  { name: "count", type: "mut i32", value: "3", state: "changed" },
                  { name: "spaces", type: "usize (shadow)", value: "3", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "count=3 spaces=3\n"
          }
        ]
      },
      {
        id: "types-conversions",
        title: "Scalar Types, const & Conversions",
        subtitle: "Explicit numeric types (i32, u64, f64, usize) with no silent coercions.",
        keywords: ["type", "i32", "usize", "f64", "as", "From", "Into", "const", "static"],
        quiz: {
          q: "Which trait pair is preferred for lossless type conversions in idiomatic Rust?",
          options: ["unsafe transmute", "From / Into", "Clone / Copy", "Drop / Default"],
          answer: 1,
          explain: "From and Into express explicit, lossless conversions cleanly (and implementing From automatically gives you Into)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Convert explicitly with From / f64::from()",
            body: "Rust never silently mixes <code>i32</code> and <code>f64</code>. Prefer <code>f64::from(qty)</code> for lossless conversions and <code>as</code> only when you intentionally accept truncation.",
            callout: { tone: "tip", title: "const vs static", text: "const is inlined at compile time with no fixed address. static lives at a single memory address for the entire program ('static)." },
            code: `const TAX_RATE: f64 = 0.08;

fn main() {
    let qty: i32 = 3;
    let price: f64 = 4.50;
    let subtotal = f64::from(qty) * price;
    let total = subtotal * (1.0 + TAX_RATE);
    println!("{total:.2}");
}`,
            activeLines: [1, 6, 7],
            runtimeBadge: "typed math",
            viz: [
              {
                type: "mem",
                title: "Values",
                items: [
                  { name: "qty", type: "i32", value: "3" },
                  { name: "f64::from(qty)", type: "f64", value: "3.0", state: "new" },
                  { name: "total", type: "f64", value: "14.58", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "14.58\n"
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Control Flow & Expressions",
    lessons: [
      {
        id: "if-expressions",
        title: "if, loop & Expressions",
        subtitle: "Nearly everything in Rust evaluates to a value—no ternary operator needed.",
        keywords: ["if", "else", "expression", "loop", "break", "while", "for", "range"],
        quiz: {
          q: "What happens if you put a semicolon `;` at the end of the last line in a function returning `i32`?",
          options: [
            "It still returns the integer",
            "It turns the expression into a statement returning (), causing a type mismatch error",
            "It speeds up execution",
            "It converts the return type to Option<i32>"
          ],
          answer: 1,
          explain: "In Rust, omitting the semicolon returns the expression's value. Adding `;` discards it and yields the unit type `()`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "if & loop both return values",
            body: "<code>if</code> works like an expression (both branches must share a type), and <code>break value</code> returns directly out of a <code>loop</code>.",
            callout: { tone: "tip", title: "Ranges", text: "Use 1..4 (exclusive: 1, 2, 3) or 1..=4 (inclusive: 1, 2, 3, 4) in for loops." },
            code: `fn main() {
    let score = 84;
    let grade = if score >= 90 { "A" } else if score >= 80 { "B" } else { "C" };

    let mut n = 1;
    let first_big = loop {
        if n >= 10 { break n; }
        n *= 2;
    };
    println!("grade={grade} first_big={first_big}");
}`,
            activeLines: [3, 6, 7],
            runtimeBadge: "expressions",
            viz: [
              {
                type: "mem",
                title: "Evaluated values",
                items: [
                  { name: "grade", type: "&str", value: "\"B\"", state: "new" },
                  { name: "first_big", type: "i32", value: "16", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "grade=B first_big=16\n"
          }
        ]
      },
      {
        id: "functions-semicolon",
        title: "Functions & the Semicolon Trap",
        subtitle: "Statements end in `;`; the final expression without `;` is the return value.",
        keywords: ["fn", "return", "semicolon", "unit", "()", "statement", "expression"],
        quiz: {
          q: "What is the type of `{ let x = 5; x + 1; }` in Rust?",
          options: ["i32", "()", "usize", "bool"],
          answer: 1,
          explain: "The trailing semicolon turns `x + 1` into a statement, so the block evaluates to the unit type `()`."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Trailing semicolon changes the return type to ()",
            body: "Every Rust beginner hits this once: writing <code>a + b;</code> returns the empty tuple <code>()</code> instead of <code>i32</code>.",
            code: `fn add(a: i32, b: i32) -> i32 {
    a + b; // ERROR: returns () instead of i32!
}

fn main() { println!("{}", add(2, 3)); }`,
            errLines: [2],
            runtimeBadge: "E0308",
            viz: [
              {
                type: "mem",
                title: "Type mismatch",
                tone: "err",
                items: [
                  { name: "expected", type: "signature", value: "i32" },
                  { name: "found", type: "with ';'", value: "() (unit) ✗", state: "err" }
                ]
              }
            ],
            status: { text: "compile error", tone: "err" },
            stderr: "error[E0308]: mismatched types\n  expected `i32`, found `()`"
          },
          {
            tag: "PATTERN",
            title: "Remove the semicolon to return cleanly",
            body: "Leave off the trailing semicolon for the idiomatic implicit tail return. Reserve explicit <code>return</code> for early exits.",
            code: `fn add(a: i32, b: i32) -> i32 {
    a + b
}

fn main() {
    println!("{}", add(2, 3));
}`,
            okLines: [2],
            runtimeBadge: "i32",
            viz: [
              {
                type: "mem",
                title: "Return value",
                items: [{ name: "add(2, 3)", type: "i32", value: "5 ✓", state: "new" }]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "5\n"
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Ownership, Borrowing & Lifetimes",
    lessons: [
      {
        id: "ownership",
        title: "Ownership & Move Semantics",
        subtitle: "Every value has exactly one owner; assigning a String moves it instead of copying heap data.",
        keywords: ["ownership", "move", "E0382", "clone", "copy", "drop", "heap", "stack"],
        lab: { kind: "ownership" },
        quiz: {
          q: "What happens when you assign `let s2 = s1;` where `s1` is a `String`?",
          options: [
            "Both s1 and s2 share ownership via garbage collection",
            "Ownership moves to s2 and s1 becomes invalid (no double-free!)",
            "The heap string is deeply copied automatically",
            "s1 becomes null"
          ],
          answer: 1,
          explain: "Moving copies only the 3-word header and invalidates s1 at compile time, preventing double-free bugs with zero runtime cost."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Move invalidates the previous owner (E0382)",
            body: "Because <code>String</code> owns heap memory, <code>let s2 = s1</code> <strong>moves</strong> ownership to <code>s2</code>. Reading <code>s1</code> afterward is rejected at compile time—eliminating double-free bugs forever.",
            callout: { tone: "warn", title: "Try the lab above!", text: "Toggle between Move and Clone to see how the heap buffer behaves." },
            code: `fn main() {
    let s1 = String::from("hello");
    let s2 = s1; // moved! s1 is now invalid
    println!("{s1} {s2}"); // E0382!
}`,
            errLines: [3, 4],
            runtimeBadge: "E0382 moved",
            viz: [
              {
                type: "ptr",
                err: true,
                label: "moved →",
                from: { name: "s1", type: "INVALID", value: "moved out" },
                to: { name: "s2", type: "String (owner)", value: "\"hello\" @ 0x90a0" }
              }
            ],
            status: { text: "compile error", tone: "err" },
            stderr: "error[E0382]: borrow of moved value: `s1`"
          },
          {
            tag: "PATTERN",
            title: "Use .clone() when you truly need two owners",
            body: "<code>i32</code> implements <code>Copy</code> (stack-only, trivial bit copy). Heap-owning types like <code>String</code>/<code>Vec</code> require explicit <code>.clone()</code>—or better yet, borrowing with <code>&amp;s1</code>!",
            code: `fn main() {
    let s1 = String::from("hello");
    let s2 = s1.clone(); // explicit deep copy
    println!("{s1} {s2}");
}`,
            okLines: [3],
            runtimeBadge: "2 owners",
            viz: [
              {
                type: "mem",
                title: "Two independent heap allocations",
                items: [
                  { name: "s1", type: "String", value: "\"hello\" @ 0x90a0", state: "new" },
                  { name: "s2", type: "String", value: "\"hello\" @ 0x92c0", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "hello hello\n"
          }
        ]
      },
      {
        id: "borrowing",
        title: "Borrowing (&T vs &mut T)",
        subtitle: "Aliasing XOR mutability: many shared readers OR one exclusive writer—never both at once.",
        keywords: ["borrow", "reference", "&T", "&mut T", "E0502", "aliasing", "borrow checker"],
        lab: { kind: "borrow" },
        quiz: {
          q: "Which borrowing rule does Rust’s borrow checker enforce at compile time?",
          options: [
            "At most one &T reader at a time",
            "Any number of &T readers OR exactly one &mut T writer (never both active at once)",
            "References cannot exist inside functions",
            "Only Copy types can be borrowed"
          ],
          answer: 1,
          explain: "Aliasing XOR mutability prevents iterator invalidation and data races at compile time—no runtime lock required."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Can't hold &T and &mut T simultaneously (E0502)",
            body: "If <code>r</code> borrows an element of <code>s</code> while <code>s.push_str()</code> reallocates the buffer, <code>r</code> would dangle. Rust catches it at compile time.",
            code: `fn main() {
    let mut s = String::from("hello");
    let r = &s;        // shared borrow starts
    s.push_str("!");   // ERROR E0502: mutable borrow while r is used!
    println!("{r}");
}`,
            errLines: [4],
            runtimeBadge: "E0502",
            viz: [
              {
                type: "mem",
                title: "Conflicting borrows",
                tone: "err",
                items: [
                  { name: "r (&s)", type: "shared read", value: "active until line 5", state: "new" },
                  { name: "s.push_str", type: "&mut s", value: "CONFLICT ✗", state: "err" }
                ]
              }
            ],
            status: { text: "compile error", tone: "err" },
            stderr: "error[E0502]: cannot borrow `s` as mutable because it is also borrowed as immutable"
          },
          {
            tag: "PATTERN",
            title: "Non-Lexical Lifetimes (NLL) end borrows at last use",
            body: "Finish reading <code>r</code> <strong>before</strong> mutating <code>s</code>. The borrow ends right after <code>println!(\"{r}\")</code>, so <code>s.push_str</code> compiles cleanly!",
            code: `fn main() {
    let mut s = String::from("hello");
    let r = &s;
    println!("before: {r}"); // last use of r!
    s.push_str("!");         // safe now ✓
    println!("after:  {s}");
}`,
            okLines: [4, 5],
            runtimeBadge: "NLL ok",
            viz: [
              {
                type: "lanes",
                title: "Non-overlapping borrows",
                lanes: [
                  { name: "r (&s)", blocks: [{ label: "borrow → println!", tone: "b" }] },
                  { name: "s (&mut)", blocks: [{ label: "push_str(\"!\") ✓", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "before: hello\nafter:  hello!\n"
          }
        ]
      },
      {
        id: "slices-str",
        title: "Slices, String & &str",
        subtitle: "String is an owned heap buffer (ptr, len, cap); &str is a borrowed fat pointer (ptr, len).",
        keywords: ["String", "&str", "slice", "fat pointer", "utf8", "borrow"],
        quiz: {
          q: "Why should functions that only read text usually take `&str` instead of `&String`?",
          options: [
            "&String fails to compile",
            "&str accepts string literals, String slices, AND &String via deref coercion",
            "&str allocates faster on the heap",
            "&str allows mutating UTF-8 bytes"
          ],
          answer: 1,
          explain: "Accepting &str is strictly more flexible—callers can pass \"hi\", &my_string, or &my_string[0..2] with zero allocations."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "String owns the heap bytes; &str borrows a window",
            body: "<code>String</code> is a 3-word header (<code>ptr, len, cap</code>). A slice <code>&amp;s[0..5]</code> is a 2-word fat pointer (<code>ptr, len</code>) borrowing straight into the same UTF-8 buffer—zero copying!",
            code: `fn first_word(s: &str) -> &str {
    &s[..s.find(' ').unwrap_or(s.len())]
}

fn main() {
    let owned = String::from("hello rust");
    let slice: &str = first_word(&owned);
    println!("{slice}");
}`,
            activeLines: [1, 2, 7],
            runtimeBadge: "fat pointer",
            viz: [
              {
                type: "slice",
                title: "String vs &str slice",
                headers: [
                  { name: "owned", kind: "String", ptr: "0xa100", len: 10, cap: 10, tone: "b" },
                  { name: "slice", kind: "&str", ptr: "0xa100", len: 5, cap: "—", tone: "a" }
                ],
                arrayLabel: "UTF-8 bytes @ 0xa100",
                cells: [
                  { idx: 0, val: "h", state: "in-shared" },
                  { idx: 1, val: "e", state: "in-shared" },
                  { idx: 2, val: "l", state: "in-shared" },
                  { idx: 3, val: "l", state: "in-shared" },
                  { idx: 4, val: "o", state: "in-shared" },
                  { idx: 5, val: " ", state: "in-len" },
                  { idx: "6..9", val: "rust", state: "in-len" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "hello\n"
          }
        ]
      },
      {
        id: "lifetimes",
        title: "Lifetimes ('a) & Elision",
        subtitle: "Lifetimes don’t extend how long data lives—they prove references never outlive what they point to.",
        keywords: ["lifetime", "'a", "elision", "dangling", "static", "borrow checker"],
        quiz: {
          q: "What does `fn longest<'a>(x: &'a str, y: &'a str) -> &'a str` tell the compiler?",
          options: [
            "x and y must be allocated on the heap",
            "The returned reference stays valid for at most the overlap (shorter) of x's and y's lifetimes",
            "It extends x's lifetime forever",
            "It forces cloning both strings"
          ],
          answer: 1,
          explain: "Lifetime annotations connect input and output reference scopes so the compiler can verify no dangling reference can escape."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Link input and output borrows with 'a",
            body: "When a function returns a reference chosen from two borrowed inputs, Rust asks you to relate them with <code>'a</code>: the return value cannot outlive the <strong>shorter</strong> input.",
            callout: { tone: "tip", title: "Lifetime elision", text: "Single-input functions like fn first(s: &str) -> &str omit 'a—Rust infers it automatically." },
            code: `fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let x = String::from("ferris");
    let y = String::from("go");
    println!("longest: {}", longest(&x, &y));
}`,
            activeLines: [1, 2, 8],
            runtimeBadge: "'a linked",
            viz: [
              {
                type: "lanes",
                title: "Returned &str stays inside overlap of x & y",
                lanes: [
                  { name: "x (String)", blocks: [{ label: "alive entire main()", tone: "b" }] },
                  { name: "y (String)", blocks: [{ label: "alive entire main()", tone: "b" }] },
                  { name: "return &'a", blocks: [{ label: "valid ≤ min(x, y) ✓", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "longest: ferris\n"
          }
        ]
      }
    ]
  }
];
