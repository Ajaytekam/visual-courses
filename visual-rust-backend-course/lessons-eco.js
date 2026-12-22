export const chaptersEco = [
  {
    n: "13",
    title: "Contract Testing & State Invariants",
    lessons: [
      {
        id: "handler-contract-tests",
        title: "Pure Service Harness & Status Assertions",
        subtitle: "Verify routing, auth rejection, and JSON response envelopes deterministically",
        quiz: {
          q: "Why run full service-router calls in fast in-memory integration suites alongside focused unit tests?",
          options: [
            "Testing the assembled router verifies extractors, middleware order, error mappings, and status codes together",
            "Unit tests cannot assert integers",
            "In-memory tests replace CI builds"
          ],
          answer: 0,
          explain: "Testing the composed router (e.g. `router.oneshot(req)`) catches miswired middleware and status codes instantly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deterministic contract verification matrix",
            body: "Assert status code + body substrings across valid, missing-auth, and unknown routes.",
            file: "main.rs",
            code: `fn app_route(auth: Option<&str>, path: &str) -> (u16, &'static str) {
    if auth != Some("ok") {
        return (401, "unauthorized");
    }
    match path {
        "/v1/health" => (200, "ok"),
        _ => (404, "not_found"),
    }
}

fn main() {
    let cases = [
        (None, "/v1/health", 401),
        (Some("ok"), "/v1/health", 200),
        (Some("ok"), "/missing", 404),
    ];
    for (auth, path, want) in cases {
        let (got, body) = app_route(auth, path);
        assert_eq!(got, want);
        println!("PASS {path} -> {got} ({body})");
    }
}`,
            activeLines: [12, 18, 19],
            runtimeTitle: "Contract Test Matrix",
            runtimeBadge: "assert_eq! pass",
            viz: [
              {
                type: "map",
                title: "Verified Contracts",
                entries: [
                  { k: "missing auth", v: "401 PASS ✓", state: "ok" },
                  { k: "GET /v1/health", v: "200 PASS ✓", state: "ok" },
                  { k: "GET /missing", v: "404 PASS ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "property-invariants",
        title: "Conservation & State-Machine Invariants",
        subtitle: "Assert money conservation and bounds invariants cleanly across randomized steps",
        quiz: {
          q: "What makes property/invariant assertions uniquely valuable in ledger and queue backends?",
          options: [
            "They verify core invariants (like total balance conservation or queue length <= cap) across ANY sequence of operations",
            "They skip compiling in release mode",
            "They replace database migrations"
          ],
          answer: 0,
          explain: "Invariant checks catch subtle ordering and boundary bugs that single fixed example tests miss."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Verify balance conservation across valid and rejected transfers",
            body: "No transfer step can ever create or destroy cents.",
            file: "main.rs",
            code: `fn transfer(a: &mut i64, b: &mut i64, amt: i64) -> bool {
    if amt <= 0 || *a < amt {
        return false;
    }
    *a -= amt;
    *b += amt;
    true
}

fn main() {
    let (mut a, mut b) = (100, 50);
    let initial_sum = a + b;
    for amt in [30, 999, 20, -5] {
        let ok = transfer(&mut a, &mut b, amt);
        assert_eq!(a + b, initial_sum, "conservation violated!");
        println!("amt={amt} ok={ok} a={a} b={b}");
    }
}`,
            activeLines: [2, 5, 6, 15],
            runtimeTitle: "Invariant Verification",
            runtimeBadge: "sum conserved",
            viz: [
              {
                type: "mem",
                title: "Invariant Hold Check",
                items: [
                  { name: "initial sum", type: "a + b", value: "150", state: "ok" },
                  { name: "after 4 steps", type: "assert_eq!", value: "150 (exact match ✓)", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "14",
    title: "Production Layout & Timeout Budgets",
    lessons: [
      {
        id: "workspace-crates",
        title: "Cargo Workspace Layering (domain / store / api)",
        subtitle: "Split domain logic cleanly from HTTP/SQL crates for faster incremental builds",
        quiz: {
          q: "Why separate a large Rust backend into workspace crates like `crates/domain` and `crates/server`?",
          options: [
            "Pure domain crates have zero async/SQL dependencies, compile in milliseconds, and prevent circular coupling",
            "Cargo requires at least 3 crates per binary",
            "Single crates cannot define traits"
          ],
          answer: 0,
          explain: "Separating pure domain types/traits into fast leaf crates slashes incremental rebuild times during development."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Leaf domain crate -> infrastructure crates -> binary main",
            body: "Clean dependency arrows enforce architectural boundaries at compile time.",
            file: "main.rs",
            code: `mod domain {
    pub struct Invoice { pub id: &'static str, pub cents: u64 }
}
mod api {
    use super::domain::Invoice;
    pub fn render(inv: &Invoice) -> String {
        format!("{{\\"invoice\\":\\"{}\\",\\"cents\\":{}}}", inv.id, inv.cents)
    }
}

fn main() {
    let inv = domain::Invoice { id: "inv-77", cents: 4200 };
    println!("binary wired -> {}", api::render(&inv));
}`,
            activeLines: [1, 4, 5, 12],
            runtimeTitle: "Acyclic Crate Graph",
            runtimeBadge: "fast rebuilds",
            viz: [
              {
                type: "stack",
                title: "Workspace Dependencies",
                items: [
                  { label: "bin/server", meta: "wires config + Axum + PgPool", state: "ok" },
                  { label: "crates/http-api", meta: "depends on domain traits", state: "ok" },
                  { label: "crates/domain", meta: "pure types, 0 SQL/HTTP deps ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "timeout-layer-budget",
        title: "End-to-End Request Deadline Budgets",
        subtitle: "Propagate remaining timeout budgets cleanly so slow retries don't outlive the caller",
        quiz: {
          q: "If a request enters with a 500ms total timeout budget and spends 380ms in Auth + Cache, how much budget should the next DB query get?",
          options: [
            "Another fresh 500ms",
            "Only the remaining 120ms (`deadline.saturating_duration_since(Instant::now())`)!",
            "Infinite timeout"
          ],
          answer: 1,
          explain: "Passing remaining deadline budgets stops wasted work downstream after the client has already disconnected."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Compute remaining budget before launching downstream I/O",
            body: "Reject work early cleanly if remaining time falls below minimum viability.",
            file: "main.rs",
            code: `use std::time::Duration;

fn remaining_budget(total_ms: u64, elapsed_ms: u64) -> Option<Duration> {
    total_ms.checked_sub(elapsed_ms).filter(|&rem| rem >= 10).map(Duration::from_millis)
}

fn main() {
    println!("after 120ms -> {:?}", remaining_budget(500, 120));
    println!("after 495ms -> {:?}", remaining_budget(500, 495));
}`,
            activeLines: [3, 4],
            runtimeTitle: "Deadline Propagation",
            runtimeBadge: "504 shed early",
            viz: [
              {
                type: "map",
                title: "500ms Request Envelope",
                entries: [
                  { k: "120ms elapsed", v: "Some(380ms left) ✓", state: "ok" },
                  { k: "495ms elapsed", v: "None -> shed before DB call ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "15",
    title: "Backend Runtime Lab (Live rustc)",
    lessons: [
      {
        id: "rust-backend-lab",
        title: "Full Type-Safe Service Flow on rustc",
        subtitle: "Auth Extractor -> Limiter -> Handler -> Logged Output compiled live via Rust Playground",
        quiz: {
          q: "What makes Rust well-suited for high-concurrency microservices & gateways?",
          options: [
            "Data-race freedom checked at compile time (`Send + Sync`), zero GC pauses, and tiny single static binaries",
            "Automatic dynamic monkey-patching",
            "Interpreted bytecode"
          ],
          answer: 0,
          explain: "Rust catches shared mutable state bugs at compile time while delivering predictable p99 tail latency with zero GC spikes."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Complete request pipeline running cleanly via rustc",
            body: "Click <strong>▶ Run</strong> or press <code>G</code> for the Playground to modify keys, limits, or routes and compile cleanly.",
            file: "main.rs",
            code: `use std::sync::atomic::{AtomicU64, Ordering};

struct Gateway { hits: AtomicU64 }

impl Gateway {
    fn handle(&self, bearer: Option<&str>, path: &str) -> (u16, String) {
        if bearer != Some("sk_live_rust") {
            return (401, "unauthorized".into());
        }
        let n = self.hits.fetch_add(1, Ordering::Relaxed) + 1;
        match path {
            "/v1/health" => (200, format!("{{\\"ok\\":true,\\"hits\\":{n}}}")),
            _ => (404, "not_found".into()),
        }
    }
}

fn main() {
    let gw = Gateway { hits: AtomicU64::new(0) };
    for (tok, path) in [(None, "/v1/health"), (Some("sk_live_rust"), "/v1/health")] {
        let (code, body) = gw.handle(tok, path);
        println!("{code} -> {body}");
    }
}`,
            okLines: [6, 10, 12, 21],
            runtimeTitle: "End-to-End Request Pipeline",
            runtimeBadge: "Send + Sync live",
            viz: [
              {
                type: "flow",
                title: "Compile-Time Safe Gateway",
                nodes: [
                  { label: "Bearer Check", state: "is-done" },
                  { label: "AtomicU64 Hit", state: "is-active" },
                  { label: "200 JSON Response ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
