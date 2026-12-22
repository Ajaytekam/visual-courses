export const chaptersPart1 = [
  {
    n: "01",
    title: "Basics & Types",
    lessons: [
      {
        id: "hello",
        title: "Hello, Go!",
        subtitle: "How every runnable Go program starts: package, imports, and func main().",
        keywords: ["hello", "world", "main", "package", "fmt", "println", "import", "start"],
        quiz: {
          q: "What two things does Go require to build an executable program?",
          options: [
            "package main and func main()",
            "import \"os\" and func start()",
            "A class named Main with a constructor",
            "Any package name with func init()"
          ],
          answer: 0,
          explain: "The Go compiler only produces a runnable binary from package main containing a parameterless func main()."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Start at package main",
            body: "Every Go file begins with a <code>package</code> declaration. Naming it <code>main</code> tells the compiler: build an executable command, not a reusable library.",
            callout: { tone: "tip", title: "Mental model", text: "One folder = one package. All files in that folder share the same package name." },
            code: `package main

import "fmt"

func main() {
    fmt.Println("Hello, Go!")
}`,
            activeLines: [1],
            runtimeBadge: "compile",
            viz: [
              {
                type: "flow",
                title: "Build pipeline",
                nodes: [
                  { label: "main.go", state: "active" },
                  { label: "go build", state: "" },
                  { label: "binary", state: "" },
                  { label: "run main()", state: "" }
                ]
              },
              {
                type: "mem",
                title: "Package metadata",
                items: [
                  { name: "package", type: "kind", value: "main", state: "new" },
                  { name: "output", type: "target", value: "executable" }
                ]
              }
            ],
            status: { text: "building", tone: "wait" },
            stdout: "",
            card: { title: "Command", text: "Run this file locally with: go run main.go" }
          },
          {
            tag: "CODE",
            title: "Import only what you use",
            body: "<code>import \"fmt\"</code> brings in Go’s standard formatting package. Go refuses to compile if you leave an unused import behind.",
            callout: { tone: "warn", title: "Strict by design", text: "Unused imports and unused local variables are compile errors in Go, keeping code clean automatically." },
            code: `package main

import "fmt"

func main() {
    fmt.Println("Hello, Go!")
}`,
            activeLines: [3],
            runtimeBadge: "link stdlib",
            viz: [
              {
                type: "flow",
                title: "Build pipeline",
                nodes: [
                  { label: "main.go", state: "" },
                  { label: "import \"fmt\"", state: "active" },
                  { label: "binary", state: "" },
                  { label: "run main()", state: "" }
                ]
              },
              {
                type: "mem",
                title: "Imported symbols",
                items: [
                  { name: "fmt", type: "stdlib", value: "format & print", state: "new" },
                  { name: "Println", type: "func", value: "writes line + \\n" }
                ]
              }
            ],
            status: { text: "linked", tone: "wait" },
            stdout: ""
          },
          {
            tag: "RUNTIME",
            title: "Execution enters func main()",
            body: "When the binary launches, the Go runtime initializes packages and calls <code>main()</code> with no arguments and no return value.",
            code: `package main

import "fmt"

func main() {
    fmt.Println("Hello, Go!")
}`,
            activeLines: [5, 6],
            runtimeBadge: "stack",
            viz: [
              {
                type: "flow",
                title: "Build pipeline",
                nodes: [
                  { label: "main.go", state: "" },
                  { label: "go build", state: "" },
                  { label: "binary", state: "" },
                  { label: "run main()", state: "active" }
                ]
              },
              {
                type: "stack",
                title: "Call stack",
                items: [
                  { label: "main()", meta: "entry frame", state: "top" },
                  { label: "fmt.Println(\"Hello, Go!\")", meta: "writes stdout", state: "top" }
                ]
              }
            ],
            status: { text: "running", tone: "wait" },
            stdout: "Hello, Go!\n"
          },
          {
            tag: "OUTPUT",
            title: "Clean exit with code 0",
            body: "Once <code>main()</code> reaches its closing brace <code>}</code>, the program exits immediately with status <code>0</code>.",
            code: `package main

import "fmt"

func main() {
    fmt.Println("Hello, Go!")
}`,
            okLines: [5, 6, 7],
            runtimeBadge: "done",
            viz: [
              {
                type: "mem",
                title: "Process state",
                items: [
                  { name: "goroutines", type: "active", value: "0" },
                  { name: "exit code", type: "int", value: "0 (ok)", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Hello, Go!\n",
            card: { title: "Why Go feels fast", text: "Go compiles directly to a single native binary—no VM or interpreter needed to run." }
          }
        ]
      },
      {
        id: "variables",
        title: "Variables & Zero Values",
        subtitle: "Every Go variable starts with a safe, predictable zero value—never garbage memory.",
        keywords: ["var", "short declaration", ":=", "zero value", "unused", "string", "int", "bool"],
        quiz: {
          q: "What value does `var ready bool` hold before you assign to it?",
          options: ["nil", "undefined", "false", "It fails to compile"],
          answer: 2,
          explain: "Go initializes uninitialized variables to their zero value: 0 for numbers, false for bool, \"\" for strings, and nil for pointers/slices/maps."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Zero values prevent uninitialized bugs",
            body: "Declaring variables with <code>var</code> allocates memory and immediately sets them to their type’s zero value: <code>0</code>, <code>\"\"</code>, or <code>false</code>.",
            code: `package main

import "fmt"

func main() {
    var count int
    var name string
    var ready bool

    fmt.Println(count, name, ready)
}`,
            activeLines: [6, 7, 8],
            runtimeBadge: "stack",
            viz: [
              {
                type: "mem",
                title: "Stack frame: main()",
                items: [
                  { name: "count", type: "int", value: "0", addr: "0xc00010", state: "new" },
                  { name: "name", type: "string", value: "\"\"", addr: "0xc00018", state: "new" },
                  { name: "ready", type: "bool", value: "false", addr: "0xc00028", state: "new" }
                ]
              }
            ],
            status: { text: "running", tone: "wait" },
            stdout: ""
          },
          {
            tag: "PATTERN",
            title: "Short declaration with :=",
            body: "Inside functions, <code>:=</code> declares a variable and infers its type from the right-hand side. Use <code>=</code> (no colon) to reassign it later.",
            callout: { tone: "tip", title: "Rule of thumb", text: "Use := when you have an initial value. Use var when you want the zero value." },
            code: `package main

import "fmt"

func main() {
    count := 3          // inferred as int
    name := "Gopher"    // inferred as string
    count = count + 2   // reassign with =

    fmt.Println(name, count)
}`,
            activeLines: [6, 7, 8],
            runtimeBadge: "stack",
            viz: [
              {
                type: "mem",
                title: "Stack frame: main()",
                items: [
                  { name: "count", type: "int", value: "5", addr: "0xc00010", state: "changed" },
                  { name: "name", type: "string", value: "\"Gopher\"", addr: "0xc00018", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Gopher 5\n"
          },
          {
            tag: "WATCH OUT",
            title: "Unused local variables won’t compile",
            body: "If you declare <code>score</code> inside a function and never read it, the Go compiler stops with an error. Delete it or discard it with <code>_</code>.",
            callout: { tone: "warn", title: "Compile error", text: "declared and not used: score" },
            code: `package main

import "fmt"

func main() {
    name := "Gopher"
    score := 42  // never read!
    fmt.Println(name)
}`,
            errLines: [7],
            runtimeBadge: "compile error",
            viz: [
              {
                type: "mem",
                title: "Compiler symbol check",
                tone: "err",
                items: [
                  { name: "name", type: "string", value: "read on line 8", state: "new" },
                  { name: "score", type: "int", value: "NEVER READ ✗", state: "err" }
                ]
              }
            ],
            status: { text: "build failed", tone: "err" },
            stderr: "./main.go:7:5: declared and not used: score"
          }
        ]
      },
      {
        id: "types-constants",
        title: "Types, Conversions & iota",
        subtitle: "Go never silently mixes numeric types—conversions are always explicit.",
        keywords: ["type", "int", "float64", "conversion", "const", "iota", "cast"],
        quiz: {
          q: "In Go, what happens when you write `var a int = 5; var b float64 = a`?",
          options: [
            "b becomes 5.0 automatically",
            "Compile error: cannot use a (int) as float64",
            "Runtime panic",
            "a is converted to float64 in place"
          ],
          answer: 1,
          explain: "Go has no implicit numeric conversions. You must write float64(a) explicitly."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "No implicit type mixing",
            body: "Even though <code>int</code> and <code>float64</code> are both numbers, Go treats them as distinct types so precision loss or overflow never sneaks in silently.",
            code: `package main

func main() {
    qty := 3         // int
    price := 4.50    // float64
    total := qty * price
    _ = total
}`,
            errLines: [6],
            runtimeBadge: "type check",
            viz: [
              {
                type: "mem",
                title: "Type mismatch",
                tone: "err",
                items: [
                  { name: "qty", type: "int", value: "3", state: "dim" },
                  { name: "price", type: "float64", value: "4.50", state: "dim" },
                  { name: "qty * price", type: "error", value: "mismatched types", state: "err" }
                ]
              }
            ],
            status: { text: "build failed", tone: "err" },
            stderr: "./main.go:6:14: invalid operation: qty * price (mismatched types int and float64)"
          },
          {
            tag: "PATTERN",
            title: "Convert explicitly with T(value)",
            body: "Wrap <code>qty</code> in <code>float64(qty)</code>. The original <code>qty</code> stays an <code>int</code>; a new <code>float64</code> value is produced for the multiplication.",
            code: `package main

import "fmt"

func main() {
    qty := 3
    price := 4.50
    total := float64(qty) * price
    fmt.Printf("%.2f\\n", total)
}`,
            activeLines: [8],
            okLines: [9],
            runtimeBadge: "stack",
            viz: [
              {
                type: "mem",
                title: "Stack frame: main()",
                items: [
                  { name: "qty", type: "int", value: "3" },
                  { name: "float64(qty)", type: "temp float64", value: "3.0", state: "changed" },
                  { name: "price", type: "float64", value: "4.50" },
                  { name: "total", type: "float64", value: "13.5", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "13.50\n"
          },
          {
            tag: "CONCEPT",
            title: "Enumerations with const + iota",
            body: "Inside a <code>const</code> block, <code>iota</code> starts at <code>0</code> and increments by <code>1</code> on each line—ideal for lightweight status codes or enums.",
            code: `package main

import "fmt"

const (
    StatusPending = iota // 0
    StatusPaid           // 1
    StatusShipped        // 2
)

func main() {
    fmt.Println(StatusPending, StatusPaid, StatusShipped)
}`,
            activeLines: [5, 6, 7, 8, 9],
            runtimeBadge: "compile-time",
            viz: [
              {
                type: "mem",
                title: "Constants (baked into binary)",
                items: [
                  { name: "StatusPending", type: "const", value: "0 (iota=0)", state: "new" },
                  { name: "StatusPaid", type: "const", value: "1 (iota=1)", state: "new" },
                  { name: "StatusShipped", type: "const", value: "2 (iota=2)", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "0 1 2\n"
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Control Flow & Functions",
    lessons: [
      {
        id: "if-switch",
        title: "If, Init Statements & Switch",
        subtitle: "Cleaner branching without parentheses and without accidental switch fallthrough.",
        keywords: ["if", "else", "switch", "case", "fallthrough", "scope", "branch"],
        quiz: {
          q: "How does Go's `switch` behave by default when a `case` finishes?",
          options: [
            "It falls through to the next case unless you write break",
            "It breaks automatically after the matching case",
            "It evaluates every case in order",
            "It requires a default branch"
          ],
          answer: 1,
          explain: "Go cases break automatically, eliminating accidental fallthrough bugs."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Scope variables to the if block",
            body: "Go lets you run a short statement right inside <code>if</code>. Here, <code>n</code> only exists inside the <code>if/else</code> block—you’ll see this everywhere with <code>if err := ...; err != nil</code>.",
            code: `package main

import "fmt"

func main() {
    if n := len("gopher"); n > 5 {
        fmt.Println("long:", n)
    } else {
        fmt.Println("short:", n)
    }
    // n is out of scope here!
}`,
            activeLines: [6, 7],
            runtimeBadge: "scope",
            viz: [
              {
                type: "mem",
                title: "Block scope: if { ... }",
                tone: "b",
                items: [
                  { name: "n", type: "int (scoped)", value: "6", state: "new" },
                  { name: "n > 5", type: "bool", value: "true ✓", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "long: 6\n"
          },
          {
            tag: "CONCEPT",
            title: "Switch breaks automatically",
            body: "No <code>break</code> keyword needed! Go runs only the first matching <code>case</code> and jumps out. You can also list multiple values in one case.",
            code: `package main

import "fmt"

func main() {
    day := "Sat"
    switch day {
    case "Sat", "Sun":
        fmt.Println("weekend")
    case "Fri":
        fmt.Println("almost!")
    default:
        fmt.Println("workday")
    }
}`,
            activeLines: [7, 8, 9],
            runtimeBadge: "branch",
            viz: [
              {
                type: "flow",
                title: "Case matching",
                nodes: [
                  { label: "day = \"Sat\"", state: "" },
                  { label: "case \"Sat\", \"Sun\"", state: "active" },
                  { label: "exit switch", state: "" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "weekend\n"
          },
          {
            tag: "PATTERN",
            title: "Tagless switch replaces if/else chains",
            body: "Omitting the expression after <code>switch</code> turns it into a clean top-to-bottom condition table.",
            code: `package main

import "fmt"

func main() {
    score := 84
    switch {
    case score >= 90:
        fmt.Println("A")
    case score >= 80:
        fmt.Println("B")
    default:
        fmt.Println("C")
    }
}`,
            activeLines: [7, 10, 11],
            runtimeBadge: "branch",
            viz: [
              {
                type: "mem",
                title: "Evaluated top-to-bottom",
                items: [
                  { name: "score >= 90", type: "84 >= 90", value: "false", state: "dim" },
                  { name: "score >= 80", type: "84 >= 80", value: "true ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "B\n"
          }
        ]
      },
      {
        id: "loops",
        title: "The for Loop (Go’s Only Loop)",
        subtitle: "Classic counter, while-style condition, and range iteration—all using one keyword.",
        keywords: ["for", "loop", "while", "range", "slice", "copy", "index", "value"],
        quiz: {
          q: "If you write `for _, v := range nums { v *= 2 }`, what happens to `nums`?",
          options: [
            "Every element in nums is doubled",
            "nums is unchanged because v is a copy",
            "It panics on mutation",
            "Compile error: v is read-only"
          ],
          answer: 1,
          explain: "range yields a copy of each element. To modify the slice in place, write nums[i] *= 2 using the index."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Classic 3-part for loop",
            body: "Go has no <code>while</code> or <code>do-while</code>. A standard loop looks familiar—just without parentheses around the header.",
            code: `package main

import "fmt"

func main() {
    sum := 0
    for i := 1; i <= 3; i++ {
        sum += i
    }
    fmt.Println("sum:", sum)
}`,
            activeLines: [7, 8],
            runtimeBadge: "iter 3",
            viz: [
              {
                type: "mem",
                title: "Loop progress",
                items: [
                  { name: "i=1", type: "step 1", value: "sum = 1" },
                  { name: "i=2", type: "step 2", value: "sum = 3" },
                  { name: "i=3", type: "step 3", value: "sum = 6", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "sum: 6\n"
          },
          {
            tag: "PATTERN",
            title: "While-style loop (just a condition)",
            body: "Drop the init and post statements to loop while a condition holds. Drop everything (<code>for {}</code>) for an infinite loop.",
            code: `package main

import "fmt"

func main() {
    n := 1
    for n < 10 {
        n *= 2
    }
    fmt.Println("first >= 10:", n)
}`,
            activeLines: [7, 8],
            runtimeBadge: "while",
            viz: [
              {
                type: "mem",
                title: "Value trace of n",
                items: [
                  { name: "start", type: "n < 10", value: "1" },
                  { name: "iter 1..3", type: "×2", value: "2 → 4 → 8" },
                  { name: "iter 4", type: "16 < 10 is false", value: "16 (stop)", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "first >= 10: 16\n"
          },
          {
            tag: "WATCH OUT",
            title: "range gives you a COPY of each value",
            body: "Modifying <code>v</code> only updates the temporary loop variable, leaving the original slice untouched. Use <code>nums[i]</code> to mutate the slice itself.",
            callout: { tone: "warn", title: "Classic beginner trap", text: "Always index into the slice (nums[i] *= 2) if you want changes to stick." },
            code: `package main

import "fmt"

func main() {
    nums := []int{10, 20, 30}
    for _, v := range nums {
        v *= 2 // modifies the copy only!
    }
    fmt.Println(nums)
}`,
            errLines: [8],
            runtimeBadge: "copy trap",
            viz: [
              {
                type: "mem",
                title: "Slice vs loop copy",
                tone: "err",
                items: [
                  { name: "v (copy)", type: "temp int", value: "60", state: "changed" },
                  { name: "nums", type: "[]int", value: "[10, 20, 30]", state: "err" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "[10 20 30]\n"
          }
        ]
      },
      {
        id: "functions",
        title: "Functions & Multiple Returns",
        subtitle: "Go functions routinely return a value and an error together—no hidden exceptions.",
        keywords: ["func", "return", "multiple", "blank identifier", "_", "parameters", "divide"],
        quiz: {
          q: "Why does Go use multiple return values so frequently?",
          options: [
            "Because Go does not support structs",
            "To return both a result and an explicit error value",
            "To avoid writing function names",
            "For faster garbage collection"
          ],
          answer: 1,
          explain: "Returning (result, error) makes failure paths explicit and visible right at the call site."
        },
        steps: [
          {
            tag: "CODE",
            title: "Declare multiple return types in parentheses",
            body: "Here <code>divide</code> returns both an <code>int</code> quotient and an <code>error</code>. Notice how consecutive parameters of the same type can share one type: <code>a, b int</code>.",
            code: `package main

import (
    "errors"
    "fmt"
)

func divide(a, b int) (int, error) {
    if b == 0 {
        return 0, errors.New("divide by zero")
    }
    return a / b, nil
}

func main() {
    q, err := divide(10, 2)
    fmt.Println(q, err)
}`,
            activeLines: [8, 12],
            runtimeBadge: "call",
            viz: [
              {
                type: "stack",
                title: "Call stack",
                items: [
                  { label: "main()", meta: "caller" },
                  { label: "divide(10, 2)", meta: "returns (5, nil)", state: "top" }
                ]
              }
            ],
            status: { text: "running", tone: "wait" },
            stdout: ""
          },
          {
            tag: "RUNTIME",
            title: "Return values unpack into caller variables",
            body: "The returned pair <code>(5, nil)</code> lands directly in <code>q</code> and <code>err</code>. Then <code>divide</code>’s stack frame disappears.",
            code: `package main

import (
    "errors"
    "fmt"
)

func divide(a, b int) (int, error) {
    if b == 0 {
        return 0, errors.New("divide by zero")
    }
    return a / b, nil
}

func main() {
    q, err := divide(10, 2)
    fmt.Println(q, err)
}`,
            activeLines: [16, 17],
            okLines: [16],
            runtimeBadge: "stack",
            viz: [
              {
                type: "mem",
                title: "Stack frame: main()",
                items: [
                  { name: "q", type: "int", value: "5", state: "new" },
                  { name: "err", type: "error", value: "nil", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "5 <nil>\n"
          },
          {
            tag: "PATTERN",
            title: "Ignore a return value explicitly with _",
            body: "Because unused variables fail to compile, use the blank identifier <code>_</code> when you intentionally discard a return value (though rarely for errors in real apps!).",
            callout: { tone: "amber", title: "Production tip", text: "Always check err != nil in production code instead of writing _." },
            code: `package main

import "fmt"

func coords() (int, int) {
    return 12, 34
}

func main() {
    x, _ := coords()
    fmt.Println("x:", x)
}`,
            activeLines: [10],
            runtimeBadge: "discard",
            viz: [
              {
                type: "mem",
                title: "Unpacked returns",
                items: [
                  { name: "x", type: "int", value: "12", state: "new" },
                  { name: "_", type: "discarded", value: "34", state: "dim" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "x: 12\n"
          }
        ]
      }
    ]
  }
];
