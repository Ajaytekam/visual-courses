export const chaptersPart1 = [
  {
    n: "01",
    title: "Type-Safe Request & Response Modeling",
    lessons: [
      {
        id: "req-resp-enums",
        title: "Type-Safe HTTP Requests & Responses",
        subtitle: "Eliminate invalid status/body states at compile time using Rust enums and structs",
        quiz: {
          q: "Why do Rust web frameworks (like axum) model responses with `IntoResponse` traits and enums instead of mutable ResponseWriter hooks?",
          options: [
            "Wait-free response building prevents double writes or sending headers after body bytes at compile time",
            "Rust cannot write to TCP sockets",
            "Enums disable keep-alive"
          ],
          answer: 0,
          explain: "Returning a typed response value by ownership guarantees a single status code, header set, and body per request."
        },
        steps: [
          {
            tag: "CODE",
            title: "Exhaustive match converts domain outcomes cleanly into HTTP responses",
            body: "No forgotten status codes or partial double writes: every handler branch returns one owned <code>HttpResponse</code>.",
            file: "main.rs",
            code: `#[derive(Debug)]
enum Method { Get, Post }

struct Request {
    method: Method,
    path: String,
    body: String,
}

struct Response {
    status: u16,
    body: String,
}

fn route(req: Request) -> Response {
    match (&req.method, req.path.as_str()) {
        (Method::Get, "/healthz") => Response { status: 200, body: "ok".into() },
        (Method::Post, "/items") if !req.body.is_empty() => {
            Response { status: 201, body: format!("created:{}", req.body) }
        }
        _ => Response { status: 404, body: "not found".into() },
    }
}

fn main() {
    for req in [
        Request { method: Method::Get, path: "/healthz".into(), body: String::new() },
        Request { method: Method::Post, path: "/items".into(), body: "sku-9".into() },
    ] {
        let res = route(req);
        println!("{} -> {}", res.status, res.body);
    }
}`,
            activeLines: [15, 16, 17, 18, 21],
            runtimeTitle: "Exhaustive Route Dispatch",
            runtimeBadge: "owned Response",
            viz: [
              {
                type: "map",
                title: "Typed Route Outcomes",
                entries: [
                  { k: "GET /healthz", v: "200 ok ✓", state: "ok" },
                  { k: "POST /items", v: "201 created:sku-9 ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "typed-route-match",
        title: "Zero-Allocation Slice Routing & Path Params",
        subtitle: "Match URL segments using string slices (&str) before allocating domain types",
        quiz: {
          q: "Why split request paths using `.split('/')` yielding `&str` slices instead of allocating a `Vec<String>` per HTTP request?",
          options: [
            "`&str` borrows directly from the hyper/TCP buffer with zero heap allocations on hot paths",
            "Vec<String> cannot be matched cleanly",
            "&str bypasses UTF-8 validation"
          ],
          answer: 0,
          explain: "Borrowing slices across the request buffer keeps hot-path routing allocation-free."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Slice-pattern matching over path segments",
            body: "Match fixed prefix + dynamic parameter in one zero-allocation expression.",
            file: "main.rs",
            code: `fn dispatch<'a>(path: &'a str) -> (&'static str, Option<&'a str>) {
    let segs: Vec<&str> = path.trim_start_matches('/').split('/').collect();
    match segs.as_slice() {
        ["v1", "orders", id] if !id.is_empty() => ("order_detail", Some(*id)),
        ["v1", "orders"] => ("order_list", None),
        _ => ("not_found", None),
    }
}

fn main() {
    for p in ["/v1/orders", "/v1/orders/ord_77", "/unknown"] {
        let (handler, id) = dispatch(p);
        println!("{p} -> handler={handler} id={id:?}");
    }
}`,
            activeLines: [1, 4, 5, 6],
            runtimeTitle: "Borrowed Slice Pattern",
            runtimeBadge: "zero-copy &str",
            viz: [
              {
                type: "ptr",
                title: "Borrowed Path Segment",
                from: { name: "URI path", type: "&str", value: '"/v1/orders/ord_77"' },
                to: { name: "id slice", type: "&'a str", value: 'Some("ord_77") ✓', changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "validation-newtypes",
        title: "Validated Newtypes (Parse, Don't Validate)",
        subtitle: "Guarantee emails, tenant IDs, and money stay valid everywhere after ingress",
        quiz: {
          q: "What bug class does wrapping raw `String` inputs into `Email(String)` at the HTTP ingress eliminate?",
          options: [
            "Every downstream service function accepts `&Email` knowing validation already passed—never duplicating checks",
            "Newtypes compress RAM size by 50%",
            "Newtypes disable JSON serialization"
          ],
          answer: 0,
          explain: "By making `Email`'s inner field private with `TryFrom<&str>`, unvalidated strings cannot reach domain logic."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Private inner field + TryFrom boundary constructor",
            body: "Construct validated domain primitives once at HTTP deserialization time.",
            file: "main.rs",
            code: `mod domain {
    #[derive(Debug)]
    pub struct Email(String);

    impl Email {
        pub fn parse(raw: &str) -> Result<Self, &'static str> {
            let trimmed = raw.trim();
            if trimmed.contains('@') && trimmed.len() >= 5 {
                Ok(Self(trimmed.to_string()))
            } else {
                Err("invalid email address")
            }
        }
        pub fn as_str(&self) -> &str { &self.0 }
    }
}

fn send_receipt(to: &domain::Email) {
    println!("dispatching receipt to {}", to.as_str());
}

fn main() {
    match domain::Email::parse("  ada@example.com ") {
        Ok(email) => send_receipt(&email),
        Err(e) => println!("422 Unprocessable: {e}"),
    }
    println!("bad input -> {:?}", domain::Email::parse("nope"));
}`,
            activeLines: [3, 6, 8, 18],
            runtimeTitle: "Ingress Type Boundary",
            runtimeBadge: "parse don't validate",
            viz: [
              {
                type: "flow",
                title: "Parse Once at Edge",
                nodes: [
                  { label: "Raw JSON &str", state: "is-done" },
                  { label: "Email::parse()", state: "is-active" },
                  { label: "Guaranteed Valid ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Extractor & Middleware Pipelines",
    lessons: [
      {
        id: "middleware-chain",
        title: "Middleware Wrapping & Short-Circuit Control",
        subtitle: "Compose pre/post hooks cleanly around inner handlers with Fn signatures",
        quiz: {
          q: "In a Rust backend middleware wrapper, how does an auth or rate-limit layer stop a bad request from reaching the handler?",
          options: [
            "It returns an early Response (401/429) cleanly instead of calling `next(req)`",
            "It calls panic!()",
            "It strips the URL path"
          ],
          answer: 0,
          explain: "Middleware holds `next`, inspects headers/state, and either returns an early error response or invokes `next(req)` and decorates its Response."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Wrap handlers for timing headers & short-circuit security",
            body: "Inspect ingress headers BEFORE calling <code>next</code> and inject response headers AFTER <code>next</code> finishes.",
            file: "main.rs",
            code: `struct Req<'a> { path: &'a str, req_id: &'a str }
struct Resp { status: u16, body: &'static str, req_id: String }

fn with_request_id(req: Req<'_>, next: fn(Req<'_>) -> Resp) -> Resp {
    let mut resp = next(req);
    resp.req_id = format!("trace-{}", resp.req_id);
    resp
}

fn handler(req: Req<'_>) -> Resp {
    Resp { status: 200, body: "pong", req_id: req.req_id.to_string() }
}

fn main() {
    let res = with_request_id(Req { path: "/ping", req_id: "901a" }, handler);
    println!("status={} body={} x-req-id={}", res.status, res.body, res.req_id);
}`,
            activeLines: [4, 5, 6, 15],
            runtimeTitle: "Layered Middleware Flow",
            runtimeBadge: "pre / post",
            viz: [
              {
                type: "flow",
                title: "Ingress -> Handler -> Response Tagging",
                nodes: [
                  { label: "with_request_id", state: "is-done" },
                  { label: "handler (/ping)", state: "is-active" },
                  { label: "x-req-id attached ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "request-id-trace",
        title: "Correlation IDs & Extension Maps",
        subtitle: "Carry typed request extensions cleanly across middleware and handlers",
        quiz: {
          q: "Why attach a generated or upstream correlation `RequestId` on every inbound request?",
          options: [
            "So logs, downstream RPC headers, and user 500 error reports share one searchable trace identifier",
            "To skip TLS",
            "To replace database primary keys"
          ],
          answer: 0,
          explain: "Correlation IDs let engineers trace a single request across microservices in milliseconds."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Preserve valid incoming X-Request-Id or mint a new ID at edge",
            body: "Sanitize untrusted header lengths before propagating downstream.",
            file: "main.rs",
            code: `fn resolve_request_id(incoming: Option<&str>, seq: u64) -> String {
    match incoming {
        Some(id) if !id.is_empty() && id.len() <= 64 && id.is_ascii() => id.to_string(),
        _ => format!("req-{seq:06}"),
    }
}

fn main() {
    println!("valid header -> {}", resolve_request_id(Some("abc-123"), 1));
    println!("missing      -> {}", resolve_request_id(None, 42));
}`,
            activeLines: [1, 3, 4],
            runtimeTitle: "Edge Trace Sanitization",
            runtimeBadge: "X-Request-Id",
            viz: [
              {
                type: "mem",
                title: "Sanitized Correlation Output",
                items: [
                  { name: "Some(abc-123)", type: "ASCII <= 64", value: "abc-123 ✓", state: "ok" },
                  { name: "None / Oversize", type: "fallback", value: "req-000042 ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "auth-extractor",
        title: "Fail-Closed Auth Extractors Before Handlers Run",
        subtitle: "Parse Bearer credentials via a typed Extractor so protected handlers receive a verified Principal",
        quiz: {
          q: "Why make protected handlers accept `(principal: AuthUser, ...)` instead of checking `headers.get(\"Authorization\")` manually in every function?",
          options: [
            "The framework refuses to invoke the handler at all unless authentication succeeds cleanly first",
            "It disables 401 errors",
            "Headers can only be read once per TCP session"
          ],
          answer: 0,
          explain: "Typed Extractors (`FromRequestParts`) enforce fail-closed authentication structurally—you cannot accidentally forget an auth check inside the handler."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Extract -> Verify -> Invoke handler only with verified Principal",
            body: "No token -> handler never runs at all.",
            file: "main.rs",
            code: `#[derive(Debug)]
struct AuthUser { tenant_id: String }

fn extract_user(auth_header: Option<&str>) -> Result<AuthUser, (u16, &'static str)> {
    let raw = auth_header.ok_or((401, "missing Authorization header"))?;
    let token = raw.strip_prefix("Bearer ").ok_or((401, "invalid scheme"))?;
    if token == "live_secret_9" {
        Ok(AuthUser { tenant_id: "acme".into() })
    } else {
        Err((403, "invalid token"))
    }
}

fn billing_handler(user: AuthUser) -> String {
    format!("200 OK tenant={}", user.tenant_id)
}

fn main() {
    for hdr in [None, Some("Bearer bad"), Some("Bearer live_secret_9")] {
        match extract_user(hdr) {
            Ok(user) => println!("{}", billing_handler(user)),
            Err((code, msg)) => println!("{code} Rejected: {msg}"),
        }
    }
}`,
            activeLines: [4, 5, 6, 14, 20],
            runtimeTitle: "Structural Auth Gate",
            runtimeBadge: "FromRequestParts",
            viz: [
              {
                type: "map",
                title: "Extractor Verdict Table",
                entries: [
                  { k: "None", v: "401 missing Authorization ✓", state: "err" },
                  { k: "Bearer bad", v: "403 invalid token ✓", state: "err" },
                  { k: "Bearer live_secret_9", v: "200 OK tenant=acme ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Typed Domain Errors & HTTP Mapping",
    lessons: [
      {
        id: "api-error-enum",
        title: "Mapping Domain Error Enums cleanly to HTTP",
        subtitle: "Implement From/Display to turn internal failures into safe client JSON without leaking SQL",
        quiz: {
          q: "What should happen when a database driver returns `UnexpectedConnectionError` inside an `ApiError::Internal` variant?",
          options: [
            "Log the internal details server-side and return an opaque `500 Internal Server Error` message to the HTTP caller",
            "Print SQL table schemas directly in the HTTP 500 JSON",
            "Return 200 OK"
          ],
          answer: 0,
          explain: "Never expose internal stack traces or DB schemas to HTTP clients; log privately and return opaque 500 error codes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Centralized status_and_body(&ApiError) mapping",
            body: "Domain repositories stay HTTP-agnostic while transport mapping stays exhaustive.",
            file: "main.rs",
            code: `enum DomainErr {
    NotFound(&'static str),
    Conflict(&'static str),
    DatabaseDown(String),
}

fn to_http(err: &DomainErr) -> (u16, String) {
    match err {
        DomainErr::NotFound(res) => (404, format!(r#"{{"error":"{res}_not_found"}}"#)),
        DomainErr::Conflict(res) => (409, format!(r#"{{"error":"{res}_exists"}}"#)),
        DomainErr::DatabaseDown(internal) => {
            println!("[internal log redacted from client]: {internal}");
            (500, r#"{"error":"internal_error"}"#.into())
        }
    }
}

fn main() {
    for err in [
        DomainErr::NotFound("order"),
        DomainErr::Conflict("email"),
        DomainErr::DatabaseDown("pg password auth failed on 10.0.2.8".into()),
    ] {
        let (code, body) = to_http(&err);
        println!("HTTP {code}: {body}");
    }
}`,
            activeLines: [7, 8, 9, 10, 12],
            runtimeTitle: "Safe Transport Error Translation",
            runtimeBadge: "No schema leak",
            viz: [
              {
                type: "ptr",
                title: "Internal Failure Sanitizing",
                from: { name: "DatabaseDown", type: "internal log", value: "pg 10.0.2.8 details" },
                to: { name: "HTTP 500 Body", type: "client safe", value: '{"error":"internal_error"} ✓', changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "question-mark-boundary",
        title: "Clean Handler Flows with the ? Operator",
        subtitle: "Chain validation, auth, repo query, and serialization cleanly without nested pyramids",
        quiz: {
          q: "How does `?` simplify HTTP handler code in Rust?",
          options: [
            "It propagates `Err(e)` automatically via `From::from`, returning cleanly at the first failure",
            "It panics on Err",
            "It converts Result into bool"
          ],
          answer: 0,
          explain: "Implementing `From<RepoErr> for ApiErr` lets handlers write linear happy paths with `?`."
        },
        steps: [
          {
            tag: "CODE",
            title: "Zero-nesting linear service orchestration via From + ?",
            body: "Each `?` short-circuits directly to your unified transport responder.",
            file: "main.rs",
            code: `#[derive(Debug)]
enum ApiErr { BadInput(&'static str), Missing }

struct RepoErr;
impl From<RepoErr> for ApiErr {
    fn from(_: RepoErr) -> Self { ApiErr::Missing }
}

fn parse_id(s: &str) -> Result<u64, ApiErr> {
    s.parse::<u64>().map_err(|_| ApiErr::BadInput("id must be integer"))
}

fn load_item(id: u64) -> Result<&'static str, RepoErr> {
    if id == 42 { Ok("laptop") } else { Err(RepoErr) }
}

fn handle(raw_id: &str) -> Result<String, ApiErr> {
    let id = parse_id(raw_id)?;
    let item = load_item(id)?;
    Ok(format!("200 OK: {item}"))
}

fn main() {
    for input in ["abc", "99", "42"] {
        println!("{input} -> {:?}", handle(input));
    }
}`,
            activeLines: [5, 18, 19, 20],
            runtimeTitle: "Linear ? Propagation",
            runtimeBadge: "From + Result",
            viz: [
              {
                type: "flow",
                title: "Short-Circuit Error Conversion",
                nodes: [
                  { label: "parse_id ?", state: "is-done" },
                  { label: "load_item ? (From)", state: "is-active" },
                  { label: "200 OK / Typed Err ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "04",
    title: "Shared State, Arc & Zero-Cost Config",
    lessons: [
      {
        id: "validated-config",
        title: "Immutable Validated Config & Secret Redaction",
        subtitle: "Validate ports and URLs on startup; implement custom Debug to hide API keys",
        quiz: {
          q: "Why implement `fmt::Debug` manually on a `Config` struct holding `db_password` or `jwt_secret`?",
          options: [
            "So accidentally printing `{cfg:?}` in startup logs outputs `[REDACTED]` instead of plaintext secrets",
            "Because Rust refuses to compile Config otherwise",
            "Manual Debug makes hashing faster"
          ],
          answer: 0,
          explain: "Deriving `Debug` prints every field verbatim; overriding `fmt::Debug` protects secrets across all tracing/panic output."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Custom Debug redacts sensitive fields structurally",
            body: "Fail fast on boot if required fields are invalid or missing.",
            file: "main.rs",
            code: `use std::fmt;

struct AppConfig {
    port: u16,
    database_url: String,
}

impl fmt::Debug for AppConfig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("AppConfig")
            .field("port", &self.port)
            .field("database_url", &"[REDACTED]")
            .finish()
    }
}

fn load_config(port: &str, url: &str) -> Result<AppConfig, String> {
    let p: u16 = port.parse().map_err(|_| format!("invalid port: {port}"))?;
    if p == 0 || url.is_empty() {
        return Err("port > 0 and database_url required".into());
    }
    Ok(AppConfig { port: p, database_url: url.into() })
}

fn main() {
    let cfg = load_config("8080", "postgres://prod:supersecret@db/app").unwrap();
    println!("booting with {:?}", cfg);
    println!("bad config -> {:?}", load_config("0", ""));
}`,
            activeLines: [8, 12, 17, 27],
            runtimeTitle: "Fail-Fast + Redacted Config",
            runtimeBadge: "fmt::Debug guard",
            viz: [
              {
                type: "mem",
                title: "Safe Boot Log Output",
                items: [
                  { name: "port", type: "u16", value: "8080 ✓", state: "ok" },
                  { name: "database_url", type: "redacted", value: "[REDACTED] ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "arc-state-di",
        title: "Sharing AppState via Arc across Threads & Handlers",
        subtitle: "Cheap reference-counted state clones share DB pools & metrics zero-copy across handlers",
        quiz: {
          q: "What does calling `state.clone()` on an `Arc<AppState>` do under the hood?",
          options: [
            "Deep-copies every HashMap and connection inside AppState",
            "Atomically increments one integer reference counter pointing to the same shared heap allocation",
            "Locks a global mutex"
          ],
          answer: 1,
          explain: "`Arc::clone` is O(1) and shares immutable config, connection pools, and synchronized primitives safely across worker threads."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Arc<AppState> guarantees Send + Sync across multi-threaded executors",
            body: "Each worker thread owns a cheap <code>Arc</code> handle without cloning underlying pools.",
            file: "main.rs",
            code: `use std::sync::{Arc, atomic::{AtomicUsize, Ordering}};
use std::thread;

struct AppState {
    service_name: String,
    hits: AtomicUsize,
}

fn main() {
    let state = Arc::new(AppState {
        service_name: "catalog-api".into(),
        hits: AtomicUsize::new(0),
    });

    let mut handles = Vec::new();
    for worker in 0..3 {
        let st = Arc::clone(&state);
        handles.push(thread::spawn(move || {
            let n = st.hits.fetch_add(1, Ordering::Relaxed) + 1;
            println!("worker {worker} on {} -> hit #{n}", st.service_name);
        }));
    }
    for h in handles { h.join().unwrap(); }
    println!("total hits = {}", state.hits.load(Ordering::Acquire));
}`,
            activeLines: [10, 17, 19, 24],
            runtimeTitle: "Zero-Copy Multi-Thread State",
            runtimeBadge: "Arc + AtomicUsize",
            viz: [
              {
                type: "ptr",
                title: "Shared Heap AppState",
                from: { name: "3 Threads", type: "Arc::clone", value: "3 pointer handles" },
                to: { name: "AppState", type: "Send + Sync", value: "total hits = 3 ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  }
];
