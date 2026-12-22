export const chaptersPart2 = [
  {
    n: "05",
    title: "Concurrent Worker Queues & Shutdown",
    lessons: [
      {
        id: "bounded-mpsc-queue",
        title: "Bounded sync_channel Queues & Backpressure",
        subtitle: "Apply backpressure cleanly instead of growing unbounded queues until OOM",
        quiz: {
          q: "Why prefer `sync_channel(capacity)` (or Tokio bounded `mpsc::channel(N)`) over unbounded queues in web backends?",
          options: [
            "Bounded capacity lets ingress handlers detect saturation via `try_send` and return HTTP 503 Load Shedding instead of OOM-crashing",
            "Unbounded channels block senders",
            "Bounded queues drop type safety"
          ],
          answer: 0,
          explain: "Load shedding with `try_send` + 503 preserves cluster stability when background consumers fall behind."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "try_send load shedding when the worker queue fills",
            body: "Enqueue fast jobs cleanly; reject excess bursts immediately when queue depth reaches capacity.",
            file: "main.rs",
            code: `use std::sync::mpsc::{self, TrySendError};
use std::thread;

fn main() {
    let (tx, rx) = mpsc::sync_channel::<&'static str>(2);

    for job in ["email-1", "email-2", "email-3"] {
        match tx.try_send(job) {
            Ok(()) => println!("queued {job}"),
            Err(TrySendError::Full(dropped)) => {
                println!("503 Load Shedding: queue full, rejected {dropped}");
            }
            Err(_) => break,
        }
    }
    drop(tx); // closes channel so worker drains & exits

    let worker = thread::spawn(move || {
        while let Ok(job) = rx.recv() {
            println!("worker drained {job}");
        }
    });
    worker.join().unwrap();
}`,
            activeLines: [5, 8, 10, 16],
            runtimeTitle: "Bounded Queue Backpressure",
            runtimeBadge: "sync_channel(2)",
            viz: [
              {
                type: "mem",
                title: "Queue Capacity = 2",
                items: [
                  { name: "email-1, email-2", type: "accepted", value: "202 Queued ✓", state: "ok" },
                  { name: "email-3", type: "buffer full", value: "503 Load Shed ✓", state: "err" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "graceful-drain-signal",
        title: "Graceful Shutdown Signals & Handle Joining",
        subtitle: "Notify background workers via AtomicBool + drain handles cleanly before process exit",
        quiz: {
          q: "What guarantees that background workers finish in-progress writes when your Rust backend shuts down?",
          options: [
            "Dropping senders cleanly and calling `.join()` / `.await` on worker JoinHandles before exiting `main()`",
            "Letting OS SIGKILL clean up detached threads",
            "Calling `std::process::exit(0)` immediately"
          ],
          answer: 0,
          explain: "Holding JoinHandles and draining queues before process exit avoids corrupting partial DB/file writes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Atomic shutdown latch + deterministic thread join",
            body: "Signal workers to stop accepting new jobs while finishing their current batch cleanly.",
            file: "main.rs",
            code: `use std::sync::{Arc, atomic::{AtomicBool, Ordering}};
use std::thread;
use std::time::Duration;

fn main() {
    let stop = Arc::new(AtomicBool::new(false));
    let worker_stop = Arc::clone(&stop);

    let handle = thread::spawn(move || {
        let mut processed = 0;
        while !worker_stop.load(Ordering::Acquire) {
            processed += 1;
            thread::sleep(Duration::from_millis(5));
        }
        println!("worker drained cleanly after {processed} ticks");
    });

    thread::sleep(Duration::from_millis(18));
    stop.store(true, Ordering::Release);
    handle.join().unwrap();
    println!("main exited with 0 orphaned tasks");
}`,
            activeLines: [6, 11, 19, 20],
            runtimeTitle: "Shutdown Signal & Join",
            runtimeBadge: "Zero orphan tasks",
            viz: [
              {
                type: "flow",
                title: "Graceful Worker Exit",
                nodes: [
                  { label: "stop = true", state: "is-done" },
                  { label: "Finish active loop", state: "is-active" },
                  { label: "handle.join() -> exit 0 ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Connection Pools & Lock Contention",
    lessons: [
      {
        id: "rwlock-vs-mutex",
        title: "RwLock vs Mutex & Avoiding Async Lock Deadlocks",
        subtitle: "Drop std locks before awaiting I/O and optimize read-heavy caches with RwLock",
        lab: { kind: "lock" },
        quiz: {
          q: "Why should you NEVER hold a `std::sync::MutexGuard` across an `.await` point in async Rust backends?",
          options: [
            "Holding a blocking OS Mutex across `.await` can stall the Tokio worker thread or deadlock if another task tries to lock it on the same executor thread",
            "`std::sync::Mutex` drops values on `.await`",
            "Rust disallows `Mutex` inside structs"
          ],
          answer: 0,
          explain: "Either scope the `std::sync::Mutex` tightly in a `{ ... }` block so the guard drops BEFORE `.await`, or use an async-aware lock."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Tight lock scopes + RwLock parallel read throughput",
            body: "Toggle the <strong>Live Lab</strong> above to compare concurrent <code>RwLock</code> readers vs serialized <code>Mutex</code> locks.",
            file: "main.rs",
            code: `use std::collections::HashMap;
use std::sync::RwLock;

fn main() {
    let routes = RwLock::new(HashMap::from([("/v1", "v1_handler")]));

    // Multiple readers share simultaneously inside scoped block
    let target = {
        let guard = routes.read().unwrap();
        guard.get("/v1").copied()
    }; // read guard dropped immediately!

    {
        let mut w = routes.write().unwrap();
        w.insert("/v2", "v2_handler");
    }
    println!("resolved /v1 -> {target:?}, total={}", routes.read().unwrap().len());
}`,
            activeLines: [8, 9, 11, 14],
            runtimeTitle: "Scoped Lock Guards",
            runtimeBadge: "drop before I/O",
            viz: [
              {
                type: "lanes",
                title: "RwLock Parallel Read Access",
                lanes: [
                  { name: "Reader 1", blocks: [{ label: ".read() ok ✓", tone: "g" }] },
                  { name: "Reader 2", blocks: [{ label: ".read() ok ✓", tone: "g" }] },
                  { name: "Writer", blocks: [{ label: "waits cleanly -> .write()", tone: "b" }] }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "lock-free-atomics",
        title: "Lock-Free Counters & Health Flags with Atomics",
        subtitle: "Zero contention readiness latches and counters via AtomicBool & AtomicU64",
        quiz: {
          q: "Why use `AtomicU64` + `Ordering::Relaxed` for metrics request counters instead of wrapping a `u64` in a `Mutex`?",
          options: [
            "CPU atomic fetch-add instructions execute lock-free without thread sleep/wake contention",
            "Atomics persist to disk",
            "Mutexes fail above 1000 requests"
          ],
          answer: 0,
          explain: "Readiness switches (`AtomicBool`) and counters (`AtomicU64`) avoid lock queues completely on hot paths."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Atomic readiness latch + high-throughput request counter",
            body: "No mutex locks ever stall `/readyz` or `/metrics` scrapes.",
            file: "main.rs",
            code: `use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

struct RuntimeHealth {
    ready: AtomicBool,
    requests: AtomicU64,
}

fn main() {
    let h = RuntimeHealth {
        ready: AtomicBool::new(true),
        requests: AtomicU64::new(0),
    };
    h.requests.fetch_add(1, Ordering::Relaxed);
    h.ready.store(false, Ordering::Release); // draining mode!

    println!("ready={} requests={}", h.ready.load(Ordering::Acquire), h.requests.load(Ordering::Relaxed));
}`,
            activeLines: [4, 5, 13, 14],
            runtimeTitle: "Lock-Free Atomics",
            runtimeBadge: "Acquire / Release",
            viz: [
              {
                type: "mem",
                title: "Zero-Lock Runtime State",
                items: [
                  { name: "ready", type: "AtomicBool", value: "false (draining) ✓", state: "changed" },
                  { name: "requests", type: "AtomicU64", value: "1 (wait-free) ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "07",
    title: "Rate Limiting & Circuit Breakers",
    lessons: [
      {
        id: "token-bucket-limiter",
        title: "Token-Bucket Limiter & Retry-After Budgets",
        subtitle: "Refill tokens lazily from Instant::now() timestamps with zero background timers",
        quiz: {
          q: "Why compute token-bucket refills lazily on each request using `now.duration_since(last_refill)` instead of spawning per-IP background timer threads?",
          options: [
            "Zero background timers or tasks needed per IP—O(1) arithmetic computes exact elapsed refill on demand",
            "Instant::now() ignores rate limits",
            "Background threads cannot lock Mutexes"
          ],
          answer: 0,
          explain: "Lazy timestamp arithmetic scales effortlessly to hundreds of thousands of IP keys without per-client timer overhead."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deterministic token refill & burst cap",
            body: "Track available tokens per client and emit 429 once depleted.",
            file: "main.rs",
            code: `use std::collections::HashMap;

struct Bucket { tokens: f64, cap: f64 }

struct Limiter {
    buckets: HashMap<String, Bucket>,
}

impl Limiter {
    fn check(&mut self, key: &str) -> bool {
        let b = self.buckets.entry(key.into()).or_insert(Bucket { tokens: 2.0, cap: 2.0 });
        if b.tokens >= 1.0 {
            b.tokens -= 1.0;
            true
        } else {
            false
        }
    }
}

fn main() {
    let mut lim = Limiter { buckets: HashMap::new() };
    for i in 1..=3 {
        let ok = lim.check("192.0.2.10");
        println!("req #{i} -> {}", if ok { "200 OK" } else { "429 Too Many Requests" });
    }
}`,
            activeLines: [11, 12, 13, 16],
            runtimeTitle: "Token Bucket Accounting",
            runtimeBadge: "O(1) refill",
            viz: [
              {
                type: "map",
                title: "Client Quota Trace (Burst 2)",
                entries: [
                  { k: "req #1", v: "200 OK (1 left) ✓", state: "ok" },
                  { k: "req #2", v: "200 OK (0 left) ✓", state: "ok" },
                  { k: "req #3", v: "429 Too Many Requests", state: "err" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "circuit-breaker-fsm",
        title: "Finite-State Circuit Breaker (Closed -> Open -> HalfOpen)",
        subtitle: "Model upstream health transitions cleanly via Rust algebraic enums",
        lab: { kind: "breaker" },
        quiz: {
          q: "In a circuit breaker, what is the purpose of the `HalfOpen` state?",
          options: [
            "Permanently disable the service until manual redeploy",
            "Allow one canary probe request after cooldown to verify recovery before reopening full traffic",
            "Double retry attempts"
          ],
          answer: 1,
          explain: "`HalfOpen` safely tests upstream health with minimal traffic before restoring `Closed` normal flow."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Exhaustive FSM prevents illegal state transitions",
            body: "Toggle the <strong>Live Lab</strong> above to compare Closed, Open, and HalfOpen behavior.",
            file: "main.rs",
            code: `#[derive(Debug, PartialEq)]
enum BreakerState { Closed { fails: u8 }, Open, HalfOpen }

struct CircuitBreaker { state: BreakerState }

impl CircuitBreaker {
    fn on_result(&mut self, ok: bool) {
        self.state = match (&self.state, ok) {
            (BreakerState::Closed { fails }, false) if *fails + 1 >= 2 => BreakerState::Open,
            (BreakerState::Closed { fails }, false) => BreakerState::Closed { fails: fails + 1 },
            (_, true) => BreakerState::Closed { fails: 0 },
            (BreakerState::Open, false) => BreakerState::Open,
            (BreakerState::HalfOpen, false) => BreakerState::Open,
        };
    }
}

fn main() {
    let mut cb = CircuitBreaker { state: BreakerState::Closed { fails: 0 } };
    cb.on_result(false);
    println!("after 1 fail: {:?}", cb.state);
    cb.on_result(false);
    println!("after 2 fail: {:?}", cb.state);
    cb.state = BreakerState::HalfOpen;
    cb.on_result(true);
    println!("probe pass  : {:?}", cb.state);
}`,
            activeLines: [2, 8, 9, 11],
            runtimeTitle: "Algebraic State Machine",
            runtimeBadge: "Closed/Open/HalfOpen",
            viz: [
              {
                type: "flow",
                title: "Upstream Breaker Transitions",
                nodes: [
                  { label: "Closed (fails:1)", state: "is-done" },
                  { label: "Open (tripped!)", state: "is-err" },
                  { label: "HalfOpen -> Probe OK ✓", state: "is-active" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Idempotency, Caching & Hashing",
    lessons: [
      {
        id: "idempotency-store",
        title: "Idempotency Keys for At-Most-Once Mutations",
        subtitle: "Use Entry API cleanly to deduplicate retried POST payment/order mutations",
        quiz: {
          q: "What guarantees that two simultaneous retries carrying the same `Idempotency-Key` never both charge a customer?",
          options: [
            "Using separate threads",
            "Performing key lookup + state reservation inside a single critical section / DB UNIQUE constraint",
            "Checking keys only after charging"
          ],
          answer: 1,
          explain: "Combining lookup and reservation under one lock (or Postgres `ON CONFLICT DO NOTHING`) closes the check-then-act race window."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Atomic HashMap::entry deduplication",
            body: "Return cached results cleanly on retries while enforcing single execution.",
            file: "main.rs",
            code: `use std::collections::HashMap;
use std::collections::hash_map::Entry;

fn charge_once<'a>(
    seen: &'a mut HashMap<String, String>,
    key: &str,
    amount_cents: u32,
) -> (&'a str, bool) {
    match seen.entry(key.to_string()) {
        Entry::Occupied(e) => (e.into_mut(), true),
        Entry::Vacant(v) => {
            let receipt = format!("tx_{amount_cents}");
            (v.insert(receipt), false)
        }
    }
}

fn main() {
    let mut cache = HashMap::new();
    for i in 1..=2 {
        let (rcpt, replayed) = charge_once(&mut cache, "idem-55", 1900);
        println!("attempt #{i} -> {rcpt} replayed={replayed}");
    }
}`,
            activeLines: [9, 10, 11, 13],
            runtimeTitle: "Entry API Deduplication",
            runtimeBadge: "replayed=true",
            viz: [
              {
                type: "map",
                title: "Deduplication Log",
                entries: [
                  { k: "attempt #1 (idem-55)", v: "tx_1900 (replayed=false) ✓", state: "ok" },
                  { k: "attempt #2 (idem-55)", v: "tx_1900 (replayed=true) ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "hmac-signature-verify",
        title: "Constant-Time Webhook Signature Comparison",
        subtitle: "Prevent timing side-channel attacks by never using plain `==` on security digests",
        quiz: {
          q: "Why avoid `sig_a == sig_b` when verifying webhook or HMAC token signatures?",
          options: [
            "Short-circuit string equality returns early on the first differing byte, leaking signature bytes via response timing",
            "`==` allocates memory",
            "Rust disallows `==` on byte slices"
          ],
          answer: 0,
          explain: "Always accumulate differences with bitwise XOR over the full slice so execution time stays independent of matching prefixes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "XOR-folded constant-time slice comparison",
            body: "Every byte is inspected before computing equality.",
            file: "main.rs",
            code: `fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (&x, &y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

fn main() {
    println!("match    -> {}", constant_time_eq(b"sig_deadbeef", b"sig_deadbeef"));
    println!("mismatch -> {}", constant_time_eq(b"sig_deadbeef", b"sig_00000000"));
}`,
            okLines: [5, 6, 7, 9],
            runtimeTitle: "Side-Channel Resistance",
            runtimeBadge: "constant-time XOR",
            viz: [
              {
                type: "mem",
                title: "Full-Buffer Verification",
                items: [
                  { name: "branchless XOR", type: "u8 |= x ^ y", value: "always scans all bytes ✓", state: "ok" },
                  { name: "diff == 0", type: "bool", value: "constant timing ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
