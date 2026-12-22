export const chaptersPart3 = [
  {
    n: "07",
    title: "Smart Pointers & Memory Internals",
    lessons: [
      {
        id: "box-rc-arc",
        title: "Box, Rc & Arc",
        subtitle: "Heap indirection with Box, single-thread ref-counting with Rc, and thread-safe Arc.",
        keywords: ["Box", "Rc", "Arc", "RefCell", "smart pointer", "heap", "refcount"],
        quiz: {
          q: "Which smart pointer lets multiple OS threads safely share read-only ownership of a value?",
          options: ["Rc<T>", "Arc<T>", "RefCell<T>", "Box<T>"],
          answer: 1,
          explain: "Arc uses atomic reference counting (Send + Sync when T allows). Rc uses non-atomic counts for single-threaded speed."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Pick the lightest smart pointer that fits",
            body: "<code>Box&lt;T&gt;</code> gives single-owner heap allocation (great for recursive types/trait objects). <code>Rc&lt;T&gt;</code> shares within one thread. <code>Arc&lt;T&gt;</code> shares safely across threads using atomic refcounts.",
            callout: { tone: "tip", title: "Avoid reference cycles", text: "Use Weak<T> (Rc::downgrade / Arc::downgrade) for parent/back-references so refcounts reach 0 and drop cleanly." },
            code: `use std::sync::Arc;

fn main() {
    let data = Arc::new(vec![1, 2, 3]);
    let a = Arc::clone(&data);
    let b = Arc::clone(&data);
    println!("strong_count={}", Arc::strong_count(&data));
    drop(a);
    println!("after drop(a): {}", Arc::strong_count(&b));
}`,
            activeLines: [4, 5, 6, 8],
            runtimeBadge: "Arc refcount",
            viz: [
              {
                type: "mem",
                title: "Atomic strong count",
                items: [
                  { name: "after clones", type: "data + a + b", value: "3 refs", state: "new" },
                  { name: "after drop(a)", type: "data + b", value: "2 refs", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "strong_count=3\nafter drop(a): 2\n"
          }
        ]
      },
      {
        id: "cow-drop-layout",
        title: "Cow<'a, str>, Drop Order & Layout",
        subtitle: "Borrow when possible with Cow, rely on deterministic LIFO Drop, and check size_of::<T>().",
        keywords: ["Cow", "Drop", "LIFO", "RAII", "size_of", "layout", "alignment"],
        quiz: {
          q: "In what order are local variables dropped when a Rust scope ends?",
          options: [
            "Alphabetical order",
            "Reverse declaration order (LIFO)",
            "Random order",
            "By a background GC thread"
          ],
          answer: 1,
          explain: "Rust drops local bindings deterministically in reverse order of declaration (LIFO)—just like RAII destructors in C++."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deterministic LIFO Drop & Cow zero-alloc",
            body: "<code>Drop</code> runs automatically at scope exit (closing files, unlocking mutexes). <code>Cow&lt;'a, str&gt;</code> borrows input with zero allocation unless mutation is actually needed.",
            callout: { tone: "tip", title: "Inspect struct sizes", text: "Use std::mem::size_of::<T>() to catch oversized enum variants—Box the huge variant if one variant bloats every value." },
            code: `use std::borrow::Cow;

fn normalize<'a>(s: &'a str) -> Cow<'a, str> {
    if s.contains(' ') {
        Cow::Owned(s.replace(' ', "_"))
    } else {
        Cow::Borrowed(s) // 0 heap allocations!
    }
}

fn main() {
    println!("{:?}", normalize("rust"));
    println!("{:?}", normalize("hello rust"));
}`,
            activeLines: [3, 5, 7],
            runtimeBadge: "Cow zero-alloc",
            viz: [
              {
                type: "stack",
                title: "LIFO Drop order",
                items: [
                  { label: "1st declared (dropped 2nd)", meta: "db_pool", state: "popped" },
                  { label: "2nd declared (dropped 1st)", meta: "tx_guard", state: "top" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "\"rust\"\n\"hello_rust\"\n"
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Concurrency & Async (Tokio)",
    lessons: [
      {
        id: "send-sync-threads",
        title: "Send, Sync & Fearless Concurrency",
        subtitle: "The compiler blocks data races before your program ever runs.",
        keywords: ["Send", "Sync", "thread", "move", "Mutex", "RwLock", "atomic"],
        quiz: {
          q: "What does it mean if a type `T` implements `Send`?",
          options: [
            "It can be serialized to JSON",
            "Ownership of T can be safely transferred across thread boundaries",
            "It is always Copy",
            "It uses async/await"
          ],
          answer: 1,
          explain: "Send means ownership can move between threads; Sync means &T can be safely shared across threads. Rc<T> is neither, so Rust blocks sending it to another thread at compile time!"
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Arc<Mutex<T>> & scoped threads",
            body: "<code>Mutex&lt;T&gt;</code> wraps the <strong>data itself</strong>—you literally cannot touch the inner value without locking first! For short-lived counters, prefer <code>AtomicUsize</code>.",
            callout: { tone: "warn", title: "Don't hold locks across .await", text: "In async code, holding a std::sync::MutexGuard across an .await point can deadlock or fail Send checks—drop it before awaiting!" },
            code: `use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let total = Arc::new(Mutex::new(0));
    let mut handles = vec![];

    for _ in 0..4 {
        let t = Arc::clone(&total);
        handles.push(thread::spawn(move || {
            *t.lock().unwrap() += 1;
        }));
    }
    for h in handles { h.join().unwrap(); }
    println!("total={}", *total.lock().unwrap());
}`,
            activeLines: [5, 10, 11, 14],
            runtimeBadge: "data-race free",
            viz: [
              {
                type: "lanes",
                title: "4 threads incrementing Mutex<i32>",
                lanes: [
                  { name: "t1..t2", blocks: [{ label: "lock → +1 → drop", tone: "b" }] },
                  { name: "t3..t4", blocks: [{ label: "wait", tone: "c" }, { label: "lock → +1 → drop", tone: "ok" }] }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "total=4\n"
          }
        ]
      },
      {
        id: "mpsc-channels",
        title: "Channels (mpsc) & Backpressure",
        subtitle: "Use bounded sync_channel / tokio::sync::mpsc for safe backpressure between tasks.",
        keywords: ["mpsc", "channel", "sync_channel", "backpressure", "bounded", "select"],
        quiz: {
          q: "Why prefer bounded channels over unbounded channels in production services?",
          options: [
            "Bounded channels apply backpressure so slow consumers can't cause unbounded memory growth (OOM)",
            "Unbounded channels fail to compile on Linux",
            "Bounded channels drop all errors",
            "Unbounded channels block senders immediately"
          ],
          answer: 0,
          explain: "Bounded channels cap queued messages in memory, forcing producers to slow down or shed load under backpressure."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bounded sync_channel handoff",
            body: "Closing the last sender (dropping <code>tx</code>) automatically ends the receiver loop cleanly—no sentinel poison pills required.",
            code: `use std::sync::mpsc;
use std::thread;

fn main() {
    let (tx, rx) = mpsc::sync_channel(2);
    thread::spawn(move || {
        for job in [101, 102] {
            tx.send(job).unwrap();
        }
    });
    for job in rx {
        println!("got job {job}");
    }
}`,
            activeLines: [5, 8, 11],
            runtimeBadge: "bounded cap=2",
            viz: [
              {
                type: "channel",
                title: "mpsc::sync_channel(2)",
                slots: [{ val: "101", filled: true }, { val: "102", filled: true }],
                note: "tx dropped at thread exit → rx loop ends cleanly"
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "got job 101\ngot job 102\n"
          }
        ]
      },
      {
        id: "tokio-async",
        title: "async/.await, Tokio & Cancellation",
        subtitle: "Structured concurrency with JoinSet, Semaphore, tokio::select!, and spawn_blocking.",
        keywords: ["async", "await", "tokio", "JoinSet", "select!", "Semaphore", "spawn_blocking", "cancellation"],
        quiz: {
          q: "What should you do when an async Tokio task needs to run heavy CPU work or blocking file I/O?",
          options: [
            "Run it straight inside the async fn",
            "Offload it via tokio::task::spawn_blocking so worker threads aren’t starved",
            "Call std::thread::sleep",
            "Disable the runtime"
          ],
          answer: 1,
          explain: "Blocking a Tokio worker thread stalls all other tasks sharing that thread. Use spawn_blocking or a dedicated thread pool."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bounded async tasks with JoinSet + Semaphore",
            body: "Rust futures are <strong>lazy</strong>—they do nothing until polled or awaited. Use <code>JoinSet</code> to own spawned tasks and <code>tokio::sync::Semaphore</code> to bound concurrency cleanly.",
            callout: { tone: "warn", title: "Cancellation safety", text: "Dropping a Future (e.g., losing branch of tokio::select!) cancels it immediately at the next .await point—watch out for partial state updates!" },
            code: `// Requires Cargo.toml: tokio = { version = "1", features = ["full"] }
// #[tokio::main]
// async fn main() {
//     let sem = Arc::new(tokio::sync::Semaphore::new(5));
//     let mut set = tokio::task::JoinSet::new();
//     for url in urls {
//         let permit = sem.clone().acquire_owned().await.unwrap();
//         set.spawn(async move {
//             let _p = permit; // released automatically on Drop!
//             fetch(&url).await
//         });
//     }
//     while let Some(res) = set.join_next().await { /* handle */ }
// }`,
            activeLines: [4, 5, 7, 9, 13],
            runtimeBadge: "Tokio pattern",
            viz: [
              {
                type: "flow",
                title: "Structured async ownership",
                nodes: [
                  { label: "Semaphore(5)", state: "" },
                  { label: "JoinSet.spawn", state: "active" },
                  { label: "permit Drop", state: "active" },
                  { label: "join_next()", state: "" }
                ]
              }
            ],
            status: { text: "pattern", tone: "ok" },
            card: { title: "External crate", text: "tokio is shown as a pattern here; add it in Cargo.toml when building async services locally." }
          }
        ]
      }
    ]
  }
];
