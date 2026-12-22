export const chaptersProd = [
  {
    n: "09",
    title: "Repository Traits & Unit-of-Work",
    lessons: [
      {
        id: "repo-trait-fakes",
        title: "Repository Traits & Swappable Storage Fakes",
        subtitle: "Decouple HTTP handlers from SQLx/Postgres cleanly behind focused storage traits",
        quiz: {
          q: "Why keep repository traits focused on specific domain queries rather than one generic CRUD God-trait?",
          options: [
            "Narrow traits stay trivial to implement cleanly for both Postgres adapters and fast in-memory unit fakes",
            "Rust disallows generic traits",
            "Small traits skip Send bounds"
          ],
          answer: 0,
          explain: "Focused domain traits minimize boilerplate and make testing handlers without Docker fast and deterministic."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Static dispatch generics (`R: OrderRepo`) over dynamic boxing",
            body: "Pass concrete stores monomorphically in production and test fakes in CI.",
            file: "main.rs",
            code: `use std::collections::HashMap;

trait OrderRepo {
    fn find(&self, id: &str) -> Option<u32>;
}

struct InMemRepo { items: HashMap<&'static str, u32> }
impl OrderRepo for InMemRepo {
    fn find(&self, id: &str) -> Option<u32> { self.items.get(id).copied() }
}

fn quote<R: OrderRepo>(repo: &R, id: &str) -> String {
    match repo.find(id) {
        Some(cents) => format!("200 OK total={cents}c"),
        None => "404 Not Found".into(),
    }
}

fn main() {
    let repo = InMemRepo { items: HashMap::from([("ord-1", 2500)]) };
    println!("{}", quote(&repo, "ord-1"));
    println!("{}", quote(&repo, "ord-9"));
}`,
            activeLines: [3, 8, 12, 20],
            runtimeTitle: "Zero-Overhead Trait Dispatch",
            runtimeBadge: "monomorphized",
            viz: [
              {
                type: "ptr",
                title: "Service -> Storage Seam",
                from: { name: "quote::<R>()", type: "handler", value: "calls OrderRepo" },
                to: { name: "InMemRepo", type: "test / Postgres", value: "zero vtable overhead ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "rollback-on-drop",
        title: "RAII Transaction Guard (Rollback on Drop)",
        subtitle: "Make uncommitted transaction leaks impossible via Rust Drop semantics",
        lab: { kind: "rollback" },
        quiz: {
          q: "What happens if an early `?` error or panic exits a scope holding an uncommitted `TxGuard<'a>`?",
          options: [
            "The connection leaks with an open uncommitted transaction lock!",
            "`Drop::drop` runs deterministically at scope exit and restores the pre-transaction state automatically",
            "Rust refuses to compile `?` inside blocks"
          ],
          answer: 1,
          explain: "RAII `Drop` guarantees cleanup even on early `?` returns—this is how `sqlx::Transaction` prevents dangling locks automatically."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Drop rolls back automatically unless commit() consumes the guard",
            body: "Toggle the <strong>Live Lab</strong> above or run the code to watch an early error unwind rollback automatically.",
            file: "main.rs",
            code: `struct TxGuard<'a> {
    target: &'a mut i64,
    snapshot: i64,
    committed: bool,
}

impl<'a> TxGuard<'a> {
    fn begin(target: &'a mut i64) -> Self {
        let snapshot = *target;
        Self { target, snapshot, committed: false }
    }
    fn commit(mut self) {
        self.committed = true;
    }
}

impl Drop for TxGuard<'_> {
    fn drop(&mut self) {
        if !self.committed {
            *self.target = self.snapshot;
        }
    }
}

fn try_debit(balance: &mut i64, amt: i64) -> Result<(), &'static str> {
    let tx = TxGuard::begin(balance);
    *tx.target -= amt;
    if *tx.target < 0 {
        return Err("insufficient funds"); // tx drops uncommitted -> rollback!
    }
    tx.commit();
    Ok(())
}

fn main() {
    let mut acct = 50;
    println!("overdraft -> {:?}, balance after Drop = {acct}", try_debit(&mut acct, 80));
    println!("valid     -> {:?}, balance after Commit = {acct}", try_debit(&mut acct, 20));
}`,
            activeLines: [12, 18, 29, 31],
            runtimeTitle: "Deterministic RAII Rollback",
            runtimeBadge: "Drop guard",
            viz: [
              {
                type: "flow",
                title: "Scoped Transaction Safety",
                nodes: [
                  { label: "TxGuard::begin (50)", state: "is-done" },
                  { label: "-80 < 0 -> Err ?", state: "is-err" },
                  { label: "Drop restores 50 ✓", state: "is-active" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Zero-Copy Framing & Cursor Pagination",
    lessons: [
      {
        id: "zero-copy-slices",
        title: "Zero-Copy Line/Header Parsing with Slices",
        subtitle: "Parse HTTP request lines cleanly via split_once() without heap string copies",
        quiz: {
          q: "What does `line.split_once(\": \")` return when parsing HTTP headers from a request buffer?",
          options: [
            "`Option<(&str, &str)>` referencing slices inside the original buffer cleanly",
            "Two newly heap-allocated `String` clones",
            "A regex match iterator"
          ],
          answer: 0,
          explain: "`split_once` yields borrowed `&str` views with zero allocation and zero panics on missing colons."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Parse request lines and headers in zero heap allocations",
            body: "Borrowing slices directly from the socket read buffer maximizes requests per core.",
            file: "main.rs",
            code: `fn parse_header(line: &str) -> Option<(&str, &str)> {
    let (name, val) = line.split_once(':')?;
    Some((name.trim(), val.trim()))
}

fn main() {
    let raw = "Host: api.example.com\\r\\nX-Tenant: acme\\r\\nBrokenLine";
    for line in raw.lines() {
        println!("{line:?} -> {:?}", parse_header(line));
    }
}`,
            activeLines: [1, 2, 3],
            runtimeTitle: "Zero-Allocation Borrowed Parsing",
            runtimeBadge: "split_once()",
            viz: [
              {
                type: "ptr",
                title: "Header Slice Views",
                from: { name: "raw wire buffer", type: "&str", value: '"X-Tenant: acme"' },
                to: { name: "(&str, &str)", type: "0 heap allocs", value: '("X-Tenant", "acme") ✓', changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "cursor-pagination-token",
        title: "Opaque Keyset Cursor Tokens & Bounds Guards",
        subtitle: "Clamp requested page limits cleanly and paginate indexed slices in O(1)",
        quiz: {
          q: "Why clamp user-supplied `?limit=` parameters on the server (`limit.clamp(1, 100)`)?",
          options: [
            "So a caller passing `?limit=999999999` cannot trigger massive DB scans or JSON OOM spikes",
            "To skip sorting rows",
            "Because HTTP limits payloads to 100 bytes"
          ],
          answer: 0,
          explain: "Always bound query limits server-side before issuing SQL queries or allocating response vectors."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bounds-checked limit + cursor offset window",
            body: "Compute <code>next_cursor</code> only when more rows remain beyond the current page.",
            file: "main.rs",
            code: `fn page<'a>(items: &'a [&'a str], after: Option<usize>, raw_limit: usize) -> (&'a [&'a str], Option<usize>) {
    let limit = raw_limit.clamp(1, 100);
    let start = after.unwrap_or(0).min(items.len());
    let end = (start + limit).min(items.len());
    let next = if end < items.len() { Some(end) } else { None };
    (&items[start..end], next)
}

fn main() {
    let rows = ["ev1", "ev2", "ev3", "ev4", "ev5"];
    let (p1, c1) = page(&rows, None, 2);
    let (p2, c2) = page(&rows, c1, 2);
    println!("p1={p1:?} next={c1:?} | p2={p2:?} next={c2:?}");
}`,
            activeLines: [2, 3, 4, 5],
            runtimeTitle: "Clamped Cursor Window",
            runtimeBadge: "clamp(1, 100)",
            viz: [
              {
                type: "mem",
                title: "Page Slices",
                items: [
                  { name: "Page 1", type: "next=Some(2)", value: '["ev1", "ev2"] ✓', state: "ok" },
                  { name: "Page 2", type: "next=Some(4)", value: '["ev3", "ev4"] ✓', state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "TCP/HTTP Wire Primitives & Probes",
    lessons: [
      {
        id: "tcp-http-parser",
        title: "HTTP Request Frame & Content-Length Validation",
        subtitle: "Validate Content-Length budgets early cleanly before reading bodies from TCP streams",
        quiz: {
          q: "What should an HTTP server do before buffering a request declaring `Content-Length: 500000000` (500 MB) on a 1 MB JSON route?",
          options: [
            "Allocate a 500 MB Vec immediately",
            "Reject upfront with `413 Payload Too Large` before allocating or reading bytes",
            "Truncate silently at 500 KB"
          ],
          answer: 1,
          explain: "Checking declared body sizes AND using `AsyncRead::take(limit)` protects server RAM from unbounded allocations."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Parse request line + enforce strict max_body cap before allocation",
            body: "Reject oversized payloads immediately at the wire boundary.",
            file: "main.rs",
            code: `fn inspect_request(line: &str, content_len: usize, max_bytes: usize) -> Result<(&str, &str), u16> {
    let mut parts = line.split_whitespace();
    let method = parts.next().ok_or(400u16)?;
    let path = parts.next().ok_or(400u16)?;
    if content_len > max_bytes {
        return Err(413);
    }
    Ok((method, path))
}

fn main() {
    println!("valid    -> {:?}", inspect_request("POST /v1/pay HTTP/1.1", 512, 1_048_576));
    println!("too huge -> {:?}", inspect_request("POST /v1/pay HTTP/1.1", 99_000_000, 1_048_576));
}`,
            activeLines: [5, 6],
            runtimeTitle: "Wire Body Budget Gate",
            runtimeBadge: "413 Payload Too Large",
            viz: [
              {
                type: "map",
                title: "Pre-Allocation Frame Checks",
                entries: [
                  { k: "512 bytes", v: "Ok((POST, /v1/pay)) ✓", state: "ok" },
                  { k: "99 MB (>1MB cap)", v: "Err(413 Rejected) ✓", state: "err" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "health-readiness-gate",
        title: "Lock-Free /livez vs Dependency-Checked /readyz",
        subtitle: "Flip readiness false immediately on SIGTERM while keeping liveness green",
        quiz: {
          q: "During graceful rolling deployment, which probe stops receiving Kubernetes Service traffic without causing kubelet restarts?",
          options: [
            "/livez",
            "/readyz returning 503 Service Unavailable while draining",
            "/metrics"
          ],
          answer: 1,
          explain: "Setting readiness=false pulls the Pod out of Service Endpoints during drain while `/livez` lets in-flight requests finish cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate process heartbeat from dependency + drain readiness",
            body: "Atomic boolean checks respond in nanoseconds with zero contention.",
            file: "main.rs",
            code: `use std::sync::atomic::{AtomicBool, Ordering};

struct Probes { draining: AtomicBool, db_ok: AtomicBool }

impl Probes {
    fn livez(&self) -> (u16, &'static str) { (200, "alive") }
    fn readyz(&self) -> (u16, &'static str) {
        if self.draining.load(Ordering::Acquire) || !self.db_ok.load(Ordering::Acquire) {
            (503, "not_ready")
        } else {
            (200, "ready")
        }
    }
}

fn main() {
    let p = Probes { draining: AtomicBool::new(false), db_ok: AtomicBool::new(true) };
    println!("healthy  -> live={:?} ready={:?}", p.livez(), p.readyz());
    p.draining.store(true, Ordering::Release);
    println!("draining -> live={:?} ready={:?}", p.livez(), p.readyz());
}`,
            activeLines: [6, 8, 9, 19],
            runtimeTitle: "Kubernetes Probe Contract",
            runtimeBadge: "/livez + /readyz",
            viz: [
              {
                type: "mem",
                title: "Draining State Matrix",
                items: [
                  { name: "/livez", type: "process ok", value: "200 alive ✓", state: "ok" },
                  { name: "/readyz", type: "draining=true", value: "503 not_ready ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Structured Telemetry & RED Metrics",
    lessons: [
      {
        id: "structured-json-log",
        title: "Structured JSON Span Logging with Escaping",
        subtitle: "Emit consistent key-value JSON logs without formatting injection vulnerabilities",
        quiz: {
          q: "Why escape quotes and control characters (`\\n`, `\"`) when logging user-controlled fields (like path or user-agent) into JSON logs?",
          options: [
            "Prevents log line injection/forging cleanly and guarantees valid single-line JSON for log shippers",
            "Makes timestamps UTC",
            "Reduces disk IOPS"
          ],
          answer: 0,
          explain: "Never concatenate raw untrusted strings into JSON templates; always escape strings or serialize structured fields cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deterministic JSON event emission with request correlation",
            body: "Every request emits a single parseable JSON object with method, path, status, and duration.",
            file: "main.rs",
            code: `fn log_event(level: &str, req_id: &str, method: &str, path: &str, status: u16, ms: u64) {
    println!(
        "{{\\"level\\":\\"{level}\\",\\"req_id\\":\\"{req_id}\\",\\"method\\":\\"{method}\\",\\"path\\":\\"{}\\",\\"status\\":{status},\\"ms\\":{ms}}}",
        path.escape_default()
    );
}

fn main() {
    log_event("INFO", "req-007", "POST", "/v1/checkout", 201, 14);
    log_event("WARN", "req-008", "GET", "/bad\\"line\\ninject", 404, 2);
}`,
            activeLines: [2, 4, 9, 10],
            runtimeTitle: "Escaped JSON Event Stream",
            runtimeBadge: "escape_default()",
            viz: [
              {
                type: "ptr",
                title: "Log Forging Prevention",
                from: { name: "Untrusted URI", type: "contains \\n / \"", value: '/bad"line\\ninject' },
                to: { name: "JSON Line", type: "escaped", value: "valid single JSON object ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "atomic-red-metrics",
        title: "Lock-Free RED Metrics Registry",
        subtitle: "Track Rate, Errors, and Latency microseconds atomically across every worker",
        quiz: {
          q: "In Prometheus text exposition format, what metric type represents cumulative request totals?",
          options: ["Counter (`_total` monotonically increasing)", "Gauge", "Label"],
          answer: 0,
          explain: "Counters increase monotonically (`requests_total`, `errors_total`) so Prometheus calculates accurate `rate()` over resets."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Track requests, 5xx errors, and latency sum atomically",
            body: "Emit clean Prometheus text metrics without lock contention on request hot paths.",
            file: "main.rs",
            code: `use std::sync::atomic::{AtomicU64, Ordering};

#[derive(Default)]
struct RedMetrics {
    requests: AtomicU64,
    errors_5xx: AtomicU64,
    latency_ms_sum: AtomicU64,
}

impl RedMetrics {
    fn record(&self, status: u16, ms: u64) {
        self.requests.fetch_add(1, Ordering::Relaxed);
        self.latency_ms_sum.fetch_add(ms, Ordering::Relaxed);
        if status >= 500 {
            self.errors_5xx.fetch_add(1, Ordering::Relaxed);
        }
    }
    fn export_prom(&self) -> String {
        format!(
            "http_requests_total {}\\nhttp_errors_total {}\\nhttp_duration_ms_sum {}",
            self.requests.load(Ordering::Relaxed),
            self.errors_5xx.load(Ordering::Relaxed),
            self.latency_ms_sum.load(Ordering::Relaxed),
        )
    }
}

fn main() {
    let m = RedMetrics::default();
    m.record(200, 12);
    m.record(503, 45);
    println!("{}", m.export_prom());
}`,
            activeLines: [12, 13, 14, 18],
            runtimeTitle: "Lock-Free Metrics Registry",
            runtimeBadge: "Prometheus text",
            viz: [
              {
                type: "mem",
                title: "Exported Counters",
                items: [
                  { name: "http_requests_total", type: "Counter", value: "2 ✓", state: "ok" },
                  { name: "http_errors_total", type: "5xx", value: "1", state: "err" },
                  { name: "http_duration_ms_sum", type: "Latency sum", value: "57ms ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
