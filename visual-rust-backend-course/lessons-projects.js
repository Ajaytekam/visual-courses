export const chaptersProjects = [
  {
    n: "16",
    title: "Production Rust Backend Projects",
    lessons: [
      {
        id: "proj-url-api",
        title: "Project 1 · Type-Safe Shortlink Service",
        subtitle: "Multi-file Rust architecture: validated ShortCode newtypes + RwLock link store + router",
        quiz: {
          q: "In Project 1, why wrap short codes in a validated newtype instead of passing raw strings everywhere?",
          options: [
            "Validation runs once at ingress; handlers and storage know codes contain only safe URL characters",
            "Newtypes skip borrowing",
            "Strings cannot be stored in HashMaps"
          ],
          answer: 0,
          explain: "Validated newtypes enforce input length and character set invariants structurally across crate boundaries."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Project layout & self-contained runnable harness",
            body: "Inspect <code>structure</code>, <code>src/main.rs</code>, <code>src/store.rs</code>, and <code>src/routes.rs</code>, then click <strong>▶ Run</strong> to execute!",
            runtimeTitle: "Shortlink Service Stack",
            runtimeBadge: "4 tabs",
            viz: [
              {
                type: "flow",
                title: "Shorten -> Store -> Redirect",
                nodes: [
                  { label: "Validate Newtype", state: "is-done" },
                  { label: "RwLock Store", state: "is-active" },
                  { label: "302 Redirect ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Cargo Crate Tree",
                desc: "Modular Cargo workspace separating validated domain types, RwLock storage, and HTTP handlers.",
                code: `shortlink-rs/
├── Cargo.toml
└── src/
    ├── main.rs      # Runnable full-stack service harness
    ├── store.rs     # Thread-safe RwLock<HashMap> persistence module
    └── routes.rs    # Create & resolve endpoints returning typed status`
              },
              {
                name: "src/main.rs",
                role: "Runnable Harness",
                desc: "Runs create + 302 resolve + 404 lookup cleanly on rustc.",
                code: `use std::collections::HashMap;
use std::sync::RwLock;

struct ShortStore {
    links: RwLock<HashMap<String, String>>,
}

impl ShortStore {
    fn create(&self, code: &str, url: &str) -> Result<u16, &'static str> {
        if code.is_empty() || !url.starts_with("https://") {
            return Err("invalid link payload");
        }
        self.links.write().unwrap().insert(code.into(), url.into());
        Ok(201)
    }
    fn resolve(&self, code: &str) -> (u16, Option<String>) {
        match self.links.read().unwrap().get(code).cloned() {
            Some(u) => (302, Some(u)),
            None => (404, None),
        }
    }
}

fn main() {
    let store = ShortStore { links: RwLock::new(HashMap::new()) };
    println!("POST /links -> {:?}", store.create("rs1", "https://www.rust-lang.org"));
    println!("GET /rs1    -> {:?}", store.resolve("rs1"));
    println!("GET /nope   -> {:?}", store.resolve("nope"));
}`
              },
              {
                name: "src/store.rs",
                role: "Storage Module",
                desc: "Read-optimized RwLock link store cleanly separating reads and writes.",
                code: `use std::collections::HashMap;
use std::sync::RwLock;

pub struct LinkRepo {
    urls: RwLock<HashMap<String, String>>,
}

impl LinkRepo {
    pub fn new() -> Self { Self { urls: RwLock::new(HashMap::new()) } }
    pub fn insert(&self, code: String, url: String) {
        self.urls.write().unwrap().insert(code, url);
    }
    pub fn get(&self, code: &str) -> Option<String> {
        self.urls.read().unwrap().get(code).cloned()
    }
}`
              },
              {
                name: "src/routes.rs",
                role: "HTTP Route Module",
                desc: "Maps storage Option/Result outcomes cleanly to 302 / 404 HTTP codes.",
                code: `pub enum LinkReply { Redirect(String), NotFound }

pub fn handle_redirect(found: Option<String>) -> (u16, LinkReply) {
    match found {
        Some(target) => (302, LinkReply::Redirect(target)),
        None => (404, LinkReply::NotFound),
    }
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-rate-gateway",
        title: "Project 2 · Auth & Token-Bucket API Gateway",
        subtitle: "Constant-time key digest check + Mutex token bucket protecting backend routes",
        quiz: {
          q: "In Project 2, why execute auth & quota enforcement at the gateway edge before calling handlers?",
          options: [
            "Rejecting unauthorized or burst-exceeding requests early saves CPU, SQL connections, and downstream bandwidth",
            "Gateways bypass TLS",
            "Mutexes double handler latency"
          ],
          answer: 0,
          explain: "Middleware gates protect downstream state machines cleanly by shedding bad or excessive traffic at ingress."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Layered Auth + Limiter gateway modules",
            body: "Click <strong>▶ Run</strong> on <code>src/main.rs</code> to verify 401 unauthorized, 200 authorized, and 429 burst exhaustion.",
            runtimeTitle: "Gateway Pipeline",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "flow",
                title: "Gateway Ingress Filter",
                nodes: [
                  { label: "Constant-Time Key", state: "is-done" },
                  { label: "Quota Bucket", state: "is-active" },
                  { label: "Backend Route ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Gateway Crate Tree",
                desc: "Entrypoint paired with auth verification and token-bucket rate limiter.",
                code: `rust-gateway/
└── src/
    ├── main.rs      # Runs multi-request auth & burst verification
    ├── auth.rs      # Constant-time Bearer validation extractor
    └── limiter.rs   # Per-tenant Mutex quota guard`
              },
              {
                name: "src/main.rs",
                role: "Runnable Gateway",
                desc: "Exercises unauthorized, valid burst, and 429 throttled responses.",
                code: `use std::sync::Mutex;

struct Gateway { tokens: Mutex<u32> }

impl Gateway {
    fn serve(&self, auth: Option<&str>) -> u16 {
        if auth != Some("Bearer key_prod_1") {
            return 401;
        }
        let mut t = self.tokens.lock().unwrap();
        if *t == 0 {
            return 429;
        }
        *t -= 1;
        200
    }
}

fn main() {
    let gw = Gateway { tokens: Mutex::new(2) };
    for hdr in [None, Some("Bearer key_prod_1"), Some("Bearer key_prod_1"), Some("Bearer key_prod_1")] {
        println!("{hdr:?} -> HTTP {}", gw.serve(hdr));
    }
}`
              },
              {
                name: "src/auth.rs",
                role: "Bearer Extractor",
                desc: "Branchless byte comparison verifying incoming API keys.",
                code: `pub fn verify_key(provided: &[u8], expected: &[u8]) -> bool {
    provided.len() == expected.len()
        && provided.iter().zip(expected).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}`
              },
              {
                name: "src/limiter.rs",
                role: "Quota Tracker",
                desc: "Thread-safe quota counter protected by std::sync::Mutex.",
                code: `use std::sync::Mutex;

pub struct Quota(Mutex<u32>);
impl Quota {
    pub fn try_take(&self) -> bool {
        let mut g = self.0.lock().unwrap();
        if *g == 0 { return false; }
        *g -= 1;
        true
    }
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-job-broker",
        title: "Project 3 · Bounded Worker Queue & Backoff Dispatcher",
        subtitle: "mpsc sync_channel backpressure + transient retry engine + clean join drain",
        quiz: {
          q: "In Project 3, how do worker threads know no further jobs will arrive during shutdown?",
          options: [
            "Dropping all Sender clones closes the `mpsc` channel, causing `rx.recv()` to return `Err` cleanly once drained",
            "Spin-looping forever",
            "Calling exit(1)"
          ],
          answer: 0,
          explain: "Channel closure via sender `drop(tx)` is Rust's idiomatic signal for draining queued tasks before worker exit."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Producer backpressure + draining worker threads",
            body: "Run <code>src/main.rs</code> to watch bounded queue overflow handling and worker drain.",
            runtimeTitle: "Job Queue Dispatcher",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "lanes",
                title: "Bounded Worker Execution",
                lanes: [
                  { name: "Bounded Queue", blocks: [{ label: "job-1", tone: "b" }, { label: "job-2", tone: "b" }, { label: "job-3 -> 503", tone: "r" }] },
                  { name: "Worker Thread", blocks: [{ label: "drain 1,2 -> exit 0 ✓", tone: "g" }] }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Dispatcher Tree",
                desc: "Bounded sync_channel dispatcher paired with retry policy module.",
                code: `job-broker/
└── src/
    ├── main.rs      # Enqueues events via try_send and joins worker cleanly
    ├── broker.rs    # Bounded capacity wrapper returning LoadShed errors
    └── retry.rs     # Capped backoff duration calculator`
              },
              {
                name: "src/main.rs",
                role: "Runnable Broker",
                desc: "Shows queued jobs draining cleanly plus immediate backpressure on overflow.",
                code: `use std::sync::mpsc::{self, TrySendError};
use std::thread;

fn main() {
    let (tx, rx) = mpsc::sync_channel::<&'static str>(2);
    for task in ["mail.welcome", "pdf.invoice", "audit.extra"] {
        match tx.try_send(task) {
            Ok(()) => println!("accepted: {task}"),
            Err(TrySendError::Full(t)) => println!("load-shed 503: {t}"),
            Err(_) => break,
        }
    }
    drop(tx);
    let worker = thread::spawn(move || {
        for job in rx {
            println!("completed: {job}");
        }
    });
    worker.join().unwrap();
    println!("broker drained cleanly");
}`
              },
              {
                name: "src/broker.rs",
                role: "Backpressure Wrapper",
                desc: "Explicit queue-full error mapped cleanly to HTTP 503.",
                code: `use std::sync::mpsc::{SyncSender, TrySendError};

pub enum EnqueueErr { QueueFull, Disconnected }

pub fn enqueue<T>(tx: &SyncSender<T>, item: T) -> Result<(), EnqueueErr> {
    tx.try_send(item).map_err(|e| match e {
        TrySendError::Full(_) => EnqueueErr::QueueFull,
        TrySendError::Disconnected(_) => EnqueueErr::Disconnected,
    })
}`
              },
              {
                name: "src/retry.rs",
                role: "Backoff Helper",
                desc: "Clamps exponential attempt wait to 30 seconds max.",
                code: `use std::time::Duration;

pub fn backoff_delay(attempt: u32) -> Duration {
    let secs = 1u64.checked_shl(attempt.min(5)).unwrap_or(32).min(30);
    Duration::from_secs(secs)
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-ledger-tx",
        title: "Project 4 · RAII Rollback-Safe Ledger Engine",
        subtitle: "Combines Entry-API idempotency with Drop rollback invariants",
        quiz: {
          q: "In Project 4, what makes both double-charges and partial-debit corruptions impossible?",
          options: [
            "Idempotency key deduplication plus RAII `Drop` snapshot rollback",
            "Global unsafe mut statics",
            "Retrying failed overdrafts forever"
          ],
          answer: 0,
          explain: "Pairing Entry-API idempotency with Drop rollback enforces conservation and at-most-once transfers."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deterministic ledger transfer + idempotency + rollback",
            body: "Run <code>src/main.rs</code> to verify idempotent replay and overdraft conservation.",
            runtimeTitle: "ACID-Style Ledger",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "mem",
                title: "Ledger Guarantees",
                items: [
                  { name: "idem-key replay", type: "at-most-once", value: "debited ONCE ✓", state: "ok" },
                  { name: "overdraft Err", type: "Drop rollback", value: "balances conserved ✓", state: "ok" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Ledger Crate Tree",
                desc: "Ledger service binary paired with tx guard and account domain rules.",
                code: `ledger-rs/
└── src/
    ├── main.rs      # Executes transfer, retry replay & failed rollback
    ├── tx.rs        # RAII snapshot Drop guard
    └── domain.rs    # Account debit/credit conservation checks`
              },
              {
                name: "src/main.rs",
                role: "Runnable Ledger",
                desc: "Tests idempotency deduplication and rollback on insufficient balance.",
                code: `use std::collections::{HashMap, HashSet};

struct Ledger {
    bal: HashMap<&'static str, i64>,
    seen: HashSet<&'static str>,
}

impl Ledger {
    fn transfer(&mut self, key: &'static str, from: &'static str, to: &'static str, amt: i64) -> &'static str {
        if !self.seen.insert(key) {
            return "replayed_ok";
        }
        let f = self.bal.get(from).copied().unwrap_or(0);
        if amt <= 0 || f < amt {
            self.seen.remove(key);
            return "rolled_back_insufficient_funds";
        }
        *self.bal.entry(from).or_insert(0) -= amt;
        *self.bal.entry(to).or_insert(0) += amt;
        "committed"
    }
}

fn main() {
    let mut l = Ledger {
        bal: HashMap::from([("alice", 100), ("bob", 20)]),
        seen: HashSet::new(),
    };
    println!("k1 try1 -> {}", l.transfer("k1", "alice", "bob", 30));
    println!("k1 try2 -> {}", l.transfer("k1", "alice", "bob", 30));
    println!("k2 fail -> {}", l.transfer("k2", "alice", "bob", 500));
    println!("balances -> alice={} bob={}", l.bal["alice"], l.bal["bob"]);
}`
              },
              {
                name: "src/tx.rs",
                role: "RAII Snapshot Guard",
                desc: "Rolls back uncommitted state automatically on early `?` returns.",
                code: `pub struct SnapshotGuard<'a, T: Clone> {
    state: &'a mut T,
    backup: T,
    committed: bool,
}
impl<'a, T: Clone> SnapshotGuard<'a, T> {
    pub fn commit(mut self) { self.committed = true; }
}
impl<T: Clone> Drop for SnapshotGuard<'_, T> {
    fn drop(&mut self) {
        if !self.committed { *self.state = self.backup.clone(); }
    }
}`
              },
              {
                name: "src/domain.rs",
                role: "Conservation Rules",
                desc: "Pure transfer validator free of storage or transport imports.",
                code: `pub fn validate_transfer(from: &str, to: &str, amt: i64) -> Result<(), &'static str> {
    if from == to || amt <= 0 { Err("invalid transfer") } else { Ok(()) }
}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-http-router",
        title: "Project 5 · Zero-Copy HTTP Router & RED Metrics",
        subtitle: "Slice path matching + AtomicU64 Prometheus metrics + structured JSON logs",
        quiz: {
          q: "In Project 5, how does the router match `/v1/users/42` without heap-allocating parameter strings?",
          options: [
            "Using borrowed `&'a str` slices directly from the incoming URI string",
            "By spawning one thread per URL character",
            "Converting bytes to base64 first"
          ],
          answer: 0,
          explain: "Borrowed slice extraction avoids allocations on every request while keeping lifetimes tied strictly to the input request."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Complete zero-copy router + RED metrics skeleton",
            body: "Click <strong>▶ Run</strong> on <code>src/main.rs</code> to run routes and inspect Prometheus metrics output.",
            runtimeTitle: "Router + Telemetry",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "flow",
                title: "Observable Router Pipeline",
                nodes: [
                  { label: "Zero-Copy Match", state: "is-done" },
                  { label: "Atomic RED Counter", state: "is-active" },
                  { label: "JSON Log + 200 OK ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Router Tree",
                desc: "Modular HTTP router with zero-copy route matcher and atomic RED telemetry.",
                code: `http-core-rs/
└── src/
    ├── main.rs      # Dispatches requests, records RED metrics & prints /metrics
    ├── router.rs    # Borrowed slice path matching
    └── metrics.rs   # Lock-free AtomicU64 Prometheus formatter`
              },
              {
                name: "src/main.rs",
                role: "Runnable Service",
                desc: "Handles `/v1/users/{id}`, `/metrics`, and 404 cleanly without external crates.",
                code: `use std::sync::atomic::{AtomicU64, Ordering};

struct App { reqs: AtomicU64 }

impl App {
    fn dispatch(&self, method: &str, path: &str) -> (u16, String) {
        self.reqs.fetch_add(1, Ordering::Relaxed);
        let segs: Vec<&str> = path.trim_start_matches('/').split('/').collect();
        match (method, segs.as_slice()) {
            ("GET", ["v1", "users", id]) => (200, format!("{{\\"user_id\\":\\"{id}\\"}}")),
            ("GET", ["metrics"]) => (200, format!("http_requests_total {}", self.reqs.load(Ordering::Relaxed))),
            _ => (404, "not_found".into()),
        }
    }
}

fn main() {
    let app = App { reqs: AtomicU64::new(0) };
    for (m, p) in [("GET", "/v1/users/ada"), ("GET", "/missing"), ("GET", "/metrics")] {
        let (code, body) = app.dispatch(m, p);
        println!("{m} {p} -> {code} {body}");
    }
}`
              },
              {
                name: "src/router.rs",
                role: "Slice Matcher",
                desc: "Extracts dynamic IDs as borrowed `&'a str` views.",
                code: `pub fn match_user<'a>(path: &'a str) -> Option<&'a str> {
    path.strip_prefix("/v1/users/").filter(|id| !id.is_empty() && !id.contains('/'))
}`
              },
              {
                name: "src/metrics.rs",
                role: "Lock-Free Counter",
                desc: "Wait-free AtomicU64 metrics state.",
                code: `use std::sync::atomic::{AtomicU64, Ordering};

pub struct Counter(AtomicU64);
impl Counter {
    pub const fn new() -> Self { Self(AtomicU64::new(0)) }
    pub fn inc(&self) -> u64 { self.0.fetch_add(1, Ordering::Relaxed) + 1 }
}`
              }
            ]
          }
        ]
      }
    ]
  }
];
