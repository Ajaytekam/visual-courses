export const chaptersPart2 = [
  {
    n: "03",
    title: "Slices, Maps & Strings",
    lessons: [
      {
        id: "arrays-slices",
        title: "Arrays vs Slices",
        subtitle: "A slice is a tiny 3-word window (ptr, len, cap) over a backing array.",
        keywords: ["array", "slice", "backing array", "ptr", "len", "cap", "shared", "mutation"],
        quiz: {
          q: "What happens when you modify an element of a sub-slice `sub := s[1:3]`?",
          options: [
            "Only sub changes because sub-slices copy data",
            "Both sub and s see the change (shared backing array)",
            "Go throws a runtime panic",
            "s is automatically reallocated"
          ],
          answer: 1,
          explain: "Sub-slicing creates a new 3-word header pointing into the SAME backing array, so mutating through one mutates both."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "A slice header points to a backing array",
            body: "Unlike fixed-size arrays (<code>[4]int</code>), a slice (<code>[]int</code>) is a small header storing a <strong>pointer</strong>, <strong>length</strong> (<code>len</code>), and <strong>capacity</strong> (<code>cap</code>).",
            callout: { tone: "tip", title: "Mental model", text: "A slice header is only 24 bytes (on 64-bit systems)—passing a slice to a function copies the tiny header, NOT the elements." },
            card: { title: "Array vs Slice", text: "[4]int has a fixed length baked into its type. []int is a dynamic window over an array and is what Go code uses almost everywhere." },
            code: `package main

import "fmt"

func main() {
    s := []int{10, 20, 30, 40}
    fmt.Println(len(s), cap(s))
}`,
            activeLines: [6],
            runtimeBadge: "slice header",
            viz: [
              {
                type: "slice",
                title: "Header → Backing Array",
                headers: [{ name: "s", ptr: "0xc040", len: 4, cap: 4, tone: "b" }],
                arrayLabel: "backing array @ 0xc040",
                cells: [
                  { idx: 0, val: 10, state: "in-len" },
                  { idx: 1, val: 20, state: "in-len" },
                  { idx: 2, val: 30, state: "in-len" },
                  { idx: 3, val: 40, state: "in-len" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "4 4\n"
          },
          {
            tag: "RUNTIME",
            title: "Sub-slicing does NOT copy elements",
            body: "<code>sub := s[1:3]</code> is cheap—it creates a new header whose pointer starts at index <code>1</code> (<code>0xc048</code>). Its capacity still runs to the end of the backing array (<code>3</code>).",
            callout: { tone: "tip", title: "Full slice expression", text: "Use s[1:3:3] to cap the sub-slice so calling append() on it allocates a new array instead of overwriting s[3]." },
            code: `package main

import "fmt"

func main() {
    s := []int{10, 20, 30, 40}
    sub := s[1:3]
    fmt.Println(sub, len(sub), cap(sub))
}`,
            activeLines: [7],
            runtimeBadge: "shared array",
            viz: [
              {
                type: "slice",
                title: "Two headers, ONE array",
                headers: [
                  { name: "s", ptr: "0xc040", len: 4, cap: 4, tone: "b" },
                  { name: "sub", ptr: "0xc048", len: 2, cap: 3, tone: "a" }
                ],
                arrayLabel: "shared backing array @ 0xc040",
                cells: [
                  { idx: 0, val: 10, state: "in-len" },
                  { idx: 1, val: 20, state: "in-shared" },
                  { idx: 2, val: 30, state: "in-shared" },
                  { idx: 3, val: 40, state: "in-len" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "[20 30] 2 3\n"
          },
          {
            tag: "WATCH OUT",
            title: "Mutating sub silently mutates s!",
            body: "Setting <code>sub[0] = 999</code> writes straight into index <code>1</code> of the shared array, so <code>s[1]</code> changes too.",
            callout: { tone: "warn", title: "Classic Go bug", text: "To get an independent slice, allocate with make() and copy() into it." },
            code: `package main

import "fmt"

func main() {
    s := []int{10, 20, 30, 40}
    sub := s[1:3]
    sub[0] = 999
    fmt.Println("s:", s)
    fmt.Println("sub:", sub)
}`,
            errLines: [8],
            runtimeBadge: "aliasing!",
            viz: [
              {
                type: "slice",
                title: "Both slices see 999",
                tone: "err",
                headers: [
                  { name: "s", ptr: "0xc040", len: 4, cap: 4, tone: "b" },
                  { name: "sub", ptr: "0xc048", len: 2, cap: 3, tone: "a" }
                ],
                arrayLabel: "mutated backing array @ 0xc040",
                cells: [
                  { idx: 0, val: 10, state: "in-len" },
                  { idx: 1, val: 999, state: "is-mut" },
                  { idx: 2, val: 30, state: "in-shared" },
                  { idx: 3, val: 40, state: "in-len" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "s: [10 999 30 40]\nsub: [999 30]\n"
          }
        ]
      },
      {
        id: "append-copy",
        title: "append, Capacity & make",
        subtitle: "Watch how Go doubles backing-array capacity automatically when a slice fills up.",
        keywords: ["append", "make", "copy", "capacity", "cap", "reallocate", "grow"],
        lab: { kind: "append" },
        quiz: {
          q: "Why must you always assign the result of `append` back to a variable (`s = append(s, x)`)?",
          options: [
            "append returns a bool indicating success",
            "append may allocate a brand-new backing array and return a new header",
            "append modifies only global variables",
            "It is optional—the original header updates automatically"
          ],
          answer: 1,
          explain: "When len == cap, append allocates a larger array and returns a new slice header pointing to it. Ignoring the return value loses the new header."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pre-allocate with make([]int, len, cap)",
            body: "Here <code>s</code> starts with length <code>2</code> and room for <code>4</code> elements. That leaves two spare slots ready for cheap appends.",
            code: `package main

import "fmt"

func main() {
    s := make([]int, 2, 4)
    s[0], s[1] = 1, 2
    fmt.Println(len(s), cap(s))
}`,
            activeLines: [6, 7],
            runtimeBadge: "make",
            viz: [
              {
                type: "slice",
                title: "Spare capacity ready",
                headers: [{ name: "s", ptr: "0xc100", len: 2, cap: 4, tone: "b" }],
                arrayLabel: "array @ 0xc100",
                cells: [
                  { idx: 0, val: 1, state: "in-len" },
                  { idx: 1, val: 2, state: "in-len" },
                  { idx: 2, val: "_", state: "in-cap" },
                  { idx: 3, val: "_", state: "in-cap" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "2 4\n"
          },
          {
            tag: "RUNTIME",
            title: "Within capacity: fast O(1) append",
            body: "Appending <code>3</code> and <code>4</code> fills the spare slots inside the <strong>same</strong> backing array—no allocation or copying occurs.",
            callout: { tone: "tip", title: "Always reassign append", text: "Write s = append(s, x). Ignoring the return value loses the new header whenever the backing array reallocates." },
            code: `package main

import "fmt"

func main() {
    s := make([]int, 2, 4)
    s[0], s[1] = 1, 2
    s = append(s, 3, 4)
    fmt.Println(len(s), cap(s))
}`,
            activeLines: [8],
            runtimeBadge: "no realloc",
            viz: [
              {
                type: "slice",
                title: "Same address 0xc100 (full!)",
                headers: [{ name: "s", ptr: "0xc100", len: 4, cap: 4, tone: "b" }],
                arrayLabel: "array @ 0xc100",
                cells: [
                  { idx: 0, val: 1, state: "in-len" },
                  { idx: 1, val: 2, state: "in-len" },
                  { idx: 2, val: 3, state: "is-mut" },
                  { idx: 3, val: 4, state: "is-mut" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "4 4\n"
          },
          {
            tag: "WATCH OUT",
            title: "Overflow triggers allocation & copy!",
            body: "Appending <code>5</code> exceeds <code>cap=4</code>. Go allocates a brand-new array of capacity <code>8</code> at <code>0xc200</code>, copies the old values, appends <code>5</code>, and updates <code>s</code>.",
            callout: { tone: "tip", title: "Try the lab above!", text: "Click “Append +1” in the interactive bar to watch capacity grow live." },
            code: `package main

import "fmt"

func main() {
    s := make([]int, 2, 4)
    s[0], s[1] = 1, 2
    s = append(s, 3, 4)
    s = append(s, 5) // reallocates!
    fmt.Println(len(s), cap(s))
}`,
            activeLines: [9],
            runtimeBadge: "reallocated!",
            viz: [
              {
                type: "slice",
                title: "New array @ 0xc200 (cap doubled)",
                tone: "a",
                headers: [{ name: "s", ptr: "0xc200", len: 5, cap: 8, tone: "a" }],
                arrayLabel: "new array @ 0xc200 (copied from 0xc100)",
                cells: [
                  { idx: 0, val: 1, state: "in-len" },
                  { idx: 1, val: 2, state: "in-len" },
                  { idx: 2, val: 3, state: "in-len" },
                  { idx: 3, val: 4, state: "in-len" },
                  { idx: 4, val: 5, state: "is-mut" },
                  { idx: 5, val: "_", state: "in-cap" },
                  { idx: 6, val: "_", state: "in-cap" },
                  { idx: 7, val: "_", state: "in-cap" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "5 8\n"
          }
        ]
      },
      {
        id: "maps",
        title: "Maps & the Comma-Ok Idiom",
        subtitle: "Key-value lookups, missing keys, and why writing to a nil map panics.",
        keywords: ["map", "hash", "comma ok", "delete", "nil map", "panic", "lookup"],
        lab: { kind: "map" },
        quiz: {
          q: "What happens when you write `var m map[string]int; m[\"go\"] = 1`?",
          options: [
            "Go initializes the map automatically",
            "Runtime panic: assignment to entry in nil map",
            "m[\"go\"] stays 0 silently",
            "Compile error"
          ],
          answer: 1,
          explain: "Reading from a nil map safely returns the zero value, but writing to a nil map panics. Always initialize with make(map[string]int) or a literal."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Initialize with a literal or make()",
            body: "A map stores unordered key→value pairs in hash buckets. Creating it with a literal allocates the backing hash table immediately.",
            callout: { tone: "amber", title: "Unordered iteration", text: "Go intentionally randomizes map iteration order on every run so code never accidentally relies on key order." },
            card: { title: "Delete safely", text: "Calling delete(ages, \"missing\") is a safe no-op—it never panics even on a nil map." },
            code: `package main

import "fmt"

func main() {
    ages := map[string]int{
        "Ada": 36,
        "Go":  15,
    }
    ages["Ken"] = 81
    fmt.Println(ages["Ada"])
}`,
            activeLines: [6, 7, 8, 9, 10],
            runtimeBadge: "hash map",
            viz: [
              {
                type: "map",
                title: "ages (map[string]int)",
                entries: [
                  { k: "\"Ada\"", v: "36", state: "hit" },
                  { k: "\"Go\"", v: "15" },
                  { k: "\"Ken\"", v: "81", state: "hit" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "36\n"
          },
          {
            tag: "WATCH OUT",
            title: "Missing keys return the zero value—use comma-ok!",
            body: "<code>ages[\"Bob\"]</code> returns <code>0</code> without error! To tell “missing” apart from “stored as 0”, use <code>age, ok := ages[\"Bob\"]</code>.",
            code: `package main

import "fmt"

func main() {
    ages := map[string]int{"Ada": 36, "Bob": 0}
    age, ok := ages["Zoe"]
    fmt.Println("Zoe:", age, "found:", ok)
}`,
            activeLines: [7],
            runtimeBadge: "lookup",
            viz: [
              {
                type: "map",
                title: "ages lookup for \"Zoe\"",
                entries: [
                  { k: "\"Ada\"", v: "36" },
                  { k: "\"Bob\"", v: "0" },
                  { k: "\"Zoe\"", v: "MISS → 0, false", state: "miss" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Zoe: 0 found: false\n"
          },
          {
            tag: "WATCH OUT",
            title: "Writing to a nil map panics at runtime",
            body: "<code>var m map[string]int</code> has no allocated hash table. Reading returns <code>0</code>, but writing crashes the program immediately.",
            callout: { tone: "warn", title: "Runtime panic", text: "Fix: m := make(map[string]int) before inserting keys." },
            code: `package main

func main() {
    var scores map[string]int // nil!
    scores["Ada"] = 100       // BOOM!
}`,
            errLines: [5],
            runtimeBadge: "PANIC",
            viz: [
              {
                type: "mem",
                title: "Nil map write",
                tone: "err",
                items: [
                  { name: "scores", type: "map[string]int", value: "nil (no bucket table)", state: "err" }
                ]
              }
            ],
            status: { text: "panic", tone: "err" },
            stderr: "panic: assignment to entry in nil map\n\ngoroutine 1 [running]:\nmain.main()\n    ./main.go:5"
          }
        ]
      }
    ]
  },
  {
    n: "04",
    title: "Structs, Pointers & Interfaces",
    lessons: [
      {
        id: "structs",
        title: "Structs & Methods",
        subtitle: "Group related fields together and attach behavior with receiver methods.",
        keywords: ["struct", "method", "receiver", "value", "type", "fields"],
        quiz: {
          q: "What happens when a method has a value receiver `func (u User) Rename(s string)`?",
          options: [
            "It mutates the caller's User",
            "It operates on a COPY of u, so caller's User is unchanged",
            "It causes a compile error",
            "It moves u to the heap permanently"
          ],
          answer: 1,
          explain: "Value receivers get a copy of the struct. Use a pointer receiver (u *User) when the method needs to modify the struct."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Structs pack fields side by side",
            body: "Go has no classes—instead you define a <code>struct</code> type and initialize it using named fields (unlisted fields get their zero values).",
            callout: { tone: "tip", title: "Zero-value structs", text: "Go favors designing structs whose zero value is immediately usable (like bytes.Buffer or sync.Mutex) without needing a constructor." },
            card: { title: "Consistency rule", text: "If any method on a struct needs a pointer receiver (*User), usually give all methods on that struct pointer receivers." },
            code: `package main

import "fmt"

type User struct {
    Name string
    Age  int
}

func main() {
    u := User{Name: "Maya", Age: 27}
    fmt.Println(u.Name, u.Age)
}`,
            activeLines: [5, 6, 7, 8, 11],
            runtimeBadge: "value",
            viz: [
              {
                type: "mem",
                title: "Struct value u @ 0xc300",
                items: [
                  { name: "u.Name", type: "string", value: "\"Maya\"", state: "new" },
                  { name: "u.Age", type: "int", value: "27", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Maya 27\n"
          },
          {
            tag: "WATCH OUT",
            title: "A value receiver works on a copy",
            body: "<code>func (u User) HaveBirthday()</code> receives a <strong>duplicate</strong> of <code>u</code>. Incrementing <code>u.Age</code> changes the copy, which vanishes when the method returns.",
            code: `package main

import "fmt"

type User struct {
    Name string
    Age  int
}

func (u User) HaveBirthday() {
    u.Age++ // modifies copy!
}

func main() {
    u := User{Name: "Maya", Age: 27}
    u.HaveBirthday()
    fmt.Println(u.Age) // still 27!
}`,
            errLines: [11],
            runtimeBadge: "copied",
            viz: [
              {
                type: "mem",
                title: "Caller vs copied receiver",
                tone: "err",
                items: [
                  { name: "main.u.Age", type: "@ 0xc300", value: "27 (unchanged)", state: "err" },
                  { name: "copy.u.Age", type: "@ 0xc340", value: "28 (discarded)", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "27\n"
          },
          {
            tag: "PATTERN",
            title: "Use a pointer receiver to mutate",
            body: "Adding <code>*</code> in <code>(u *User)</code> passes the address of <code>u</code> instead of copying it, so <code>u.Age++</code> updates the caller’s struct.",
            code: `package main

import "fmt"

type User struct {
    Name string
    Age  int
}

func (u *User) HaveBirthday() {
    u.Age++ // mutates caller's User!
}

func main() {
    u := User{Name: "Maya", Age: 27}
    u.HaveBirthday()
    fmt.Println(u.Age) // 28!
}`,
            activeLines: [10, 11],
            okLines: [17],
            runtimeBadge: "mutated",
            viz: [
              {
                type: "ptr",
                from: { name: "u (receiver)", type: "*User", value: "0xc300" },
                to: { name: "main.u", type: "User @ 0xc300", value: "{Maya, Age: 28}" }
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "28\n"
          }
        ]
      },
      {
        id: "pointers",
        title: "Pointers (& and *)",
        subtitle: "Store an address with &, read or write the target value with *.",
        keywords: ["pointer", "address", "&", "*", "dereference", "nil", "panic", "memory"],
        lab: { kind: "pointer" },
        quiz: {
          q: "What does `&x` evaluate to in Go?",
          options: [
            "A copy of x's value",
            "The memory address (pointer) of x",
            "A boolean checking if x is nil",
            "The size of x in bytes"
          ],
          answer: 1,
          explain: "& takes the address of a variable (creating *T), while * dereferences a pointer to read or write the value stored at that address."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Take an address with &",
            body: "<code>x := 10</code> stores <code>10</code> at address <code>0xc010</code>. <code>p := &x</code> stores that <strong>address</strong> inside <code>p</code> (type <code>*int</code>).",
            callout: { tone: "tip", title: "No pointer arithmetic", text: "Unlike C/C++, Go pointers cannot be incremented (p++ is illegal), preventing buffer overflows and dangling pointer math." },
            card: { title: "Read & vs *", text: "&x means “address of x”. *p means “the value living at address p”." },
            code: `package main

import "fmt"

func main() {
    x := 10
    p := &x
    fmt.Println("addr:", p, "val:", *p)
}`,
            activeLines: [6, 7],
            runtimeBadge: "address",
            viz: [
              {
                type: "ptr",
                from: { name: "p", type: "*int", value: "0xc010" },
                to: { name: "x", type: "int @ 0xc010", value: "10" }
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "addr: 0xc010 val: 10\n"
          },
          {
            tag: "RUNTIME",
            title: "Write through the pointer with *",
            body: "<code>*p = 42</code> follows the arrow from <code>p</code> to <code>0xc010</code> and overwrites <code>x</code> directly—without pointer arithmetic (Go keeps pointers memory-safe!).",
            code: `package main

import "fmt"

func main() {
    x := 10
    p := &x
    *p = 42
    fmt.Println("x is now:", x)
}`,
            activeLines: [8],
            runtimeBadge: "deref write",
            viz: [
              {
                type: "ptr",
                from: { name: "p", type: "*int", value: "0xc010" },
                to: { name: "x", type: "int @ 0xc010", value: "42 (updated!)", changed: true }
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "x is now: 42\n"
          },
          {
            tag: "WATCH OUT",
            title: "Dereferencing a nil pointer panics",
            body: "An uninitialized pointer starts as <code>nil</code> (points nowhere). Reading or writing <code>*p</code> crashes immediately—always check <code>if p != nil</code> when a pointer may be absent.",
            callout: { tone: "warn", title: "Nil pointer dereference", text: "Unlike C, Go crashes loudly instead of corrupting random memory." },
            code: `package main

import "fmt"

func main() {
    var p *int // nil!
    fmt.Println(*p)
}`,
            errLines: [7],
            runtimeBadge: "PANIC",
            viz: [
              {
                type: "ptr",
                err: true,
                from: { name: "p", type: "*int", value: "nil" },
                to: { name: "(no address)", type: "invalid", value: "PANIC ✗" }
              }
            ],
            status: { text: "panic", tone: "err" },
            stderr: "panic: runtime error: invalid memory address or nil pointer dereference"
          }
        ]
      },
      {
        id: "interfaces",
        title: "Interfaces (Implicit Satisfaction)",
        subtitle: "No implements keyword: any type with the right methods satisfies an interface.",
        keywords: ["interface", "polymorphism", "implicit", "method", "type assertion", "duck typing"],
        quiz: {
          q: "How does a struct declare that it implements an interface in Go?",
          options: [
            "Using the implements keyword",
            "Using extends on the struct header",
            "Implicitly—just define all the methods listed in the interface",
            "By registering it inside init()"
          ],
          answer: 2,
          explain: "Interfaces are satisfied implicitly in Go. Any type implementing the required method signatures works automatically."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Interfaces describe behavior, not inheritance",
            body: "<code>Speaker</code> requires just one method: <code>Speak() string</code>. <code>Dog</code> never mentions <code>Speaker</code>, yet it satisfies it automatically.",
            callout: { tone: "tip", title: "any is just interface{}", text: "Since Go 1.18, `any` is a built-in alias for the empty interface `interface{}`—prefer `any` for cleaner readability." },
            card: { title: "Keep interfaces small", text: "The bigger the interface, the weaker the abstraction. Standard library favorites like io.Reader have just 1 method." },
            code: `package main

import "fmt"

type Speaker interface {
    Speak() string
}

type Dog struct{ Name string }
func (d Dog) Speak() string { return "Woof!" }

func greet(s Speaker) {
    fmt.Println(s.Speak())
}

func main() {
    greet(Dog{Name: "Rex"})
}`,
            activeLines: [5, 6, 7, 10, 17],
            runtimeBadge: "implicit",
            viz: [
              {
                type: "mem",
                title: "Interface value s (2-word box)",
                tone: "b",
                items: [
                  { name: "dynamic type", type: "word 1", value: "main.Dog", state: "new" },
                  { name: "concrete value", type: "word 2", value: "Dog{Name: \"Rex\"}", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "Woof!\n"
          },
          {
            tag: "PATTERN",
            title: "Type assert safely with comma-ok",
            body: "When you have an interface value and want the concrete type back, use <code>d, ok := s.(Dog)</code>. Without <code>ok</code>, a wrong assertion panics.",
            code: `package main

import "fmt"

func inspect(s any) {
    if str, ok := s.(string); ok {
        fmt.Println("text:", str)
    } else {
        fmt.Println("not a string")
    }
}

func main() {
    inspect("hello")
    inspect(42)
}`,
            activeLines: [6],
            runtimeBadge: "assertion",
            viz: [
              {
                type: "mem",
                title: "Checking dynamic type",
                items: [
                  { name: "inspect(\"hello\")", type: "string == string", value: "ok = true", state: "new" },
                  { name: "inspect(42)", type: "int != string", value: "ok = false", state: "dim" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "text: hello\nnot a string\n"
          }
        ]
      }
    ]
  }
];
