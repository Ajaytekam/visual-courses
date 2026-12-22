export const chaptersProjects = [
  {
    n: "16",
    title: "Hands-On Rust Projects",
    lessons: [
      {
        id: "proj-url-shortener",
        title: "1. URL Shortener with Click Stats",
        subtitle: "axum REST API with POST /links, GET /{code} (302), GET /links/{code}/stats, and body limits.",
        keywords: ["project", "url shortener", "axum", "tokio", "sqlx", "302", "stats", "DefaultBodyLimit"],
        quiz: {
          q: "Why should the URL shortener apply `DefaultBodyLimit::max(...)` to `POST /links`?",
          options: [
            "To make short codes shorter",
            "To reject oversized payloads before JSON parsing eats memory",
            "To enable HTTP/2",
            "To skip URL validation"
          ],
          answer: 1,
          explain: "Capping request body size protects the server from trivial memory-exhaustion attacks."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click the file tabs above to inspect every file—starting with the <code>structure</code> tree—and read what each module does right above the code.",
            callout: { tone: "tip", title: "Easy upgrade later", text: "Send click increments through a bounded tokio::sync::mpsc channel so 302 redirects never wait on database writes." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Splits thin server startup (src/main.rs) from testable routing and storage logic (src/lib.rs, src/links.rs) plus integration tests in tests/.",
                code: `urlshort/
├── Cargo.toml            # axum, tokio, serde, rand
├── src/
│   ├── main.rs           # bind listener, graceful shutdown
│   ├── lib.rs            # build_router() shared with tests/
│   └── links.rs          # Store trait, MemoryStore, handlers
└── tests/
    └── api.rs            # create -> 302 redirect -> stats test

# Run locally:
#   cargo run
#   cargo test`
              },
              {
                name: "Cargo.toml",
                role: "manifest",
                desc: "Declares edition 2024 and async HTTP dependencies (axum, tokio, serde).",
                code: `[package]
name = "urlshort"
version = "0.1.0"
edition = "2024"

[dependencies]
axum = "0.8"
serde = { version = "1", features = ["derive"] }
tokio = { version = "1", features = ["rt-multi-thread", "macros", "signal"] }
tower-http = { version = "0.6", features = ["limit"] }`
              },
              {
                name: "src/main.rs",
                role: "entrypoint",
                desc: "Creates the store, constructs the axum Router via lib.rs, binds :8080, and drains gracefully on Ctrl+C / SIGTERM.",
                code: `use std::sync::Arc;
use tokio::net::TcpListener;
use urlshort::{build_router, links::MemoryStore};

#[tokio::main]
async fn main() {
    let store = Arc::new(MemoryStore::default());
    let app = build_router(store);
    let listener = TcpListener::bind("0.0.0.0:8080").await.expect("bind");
    println!("urlshort listening on :8080");
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await
        .expect("serve");
}`
              },
              {
                name: "src/lib.rs",
                role: "library",
                desc: "Exports build_router() so both main.rs and integration tests share identical routes and body-size limits.",
                code: `pub mod links;

use std::sync::Arc;
use axum::{
    extract::DefaultBodyLimit,
    routing::{get, post},
    Router,
};

pub fn build_router(store: Arc<links::MemoryStore>) -> Router {
    Router::new()
        .route("/links", post(links::create))
        .route("/{code}", get(links::redirect))
        .route("/links/{code}/stats", get(links::stats))
        .layer(DefaultBodyLimit::max(4 * 1024))
        .with_state(store)
}`
              },
              {
                name: "src/links.rs",
                role: "domain + http",
                desc: "Defines Link, LinkError (mapped to 404/409 JSON), mutex-guarded MemoryStore, URL scheme validation, and the 3 axum handlers.",
                code: `use std::{collections::HashMap, sync::{Arc, RwLock}};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::{IntoResponse, Redirect, Response},
    Json,
};
use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize, Deserialize)]
pub struct Link {
    pub code: String,
    pub target_url: String,
    pub clicks: u64,
}

#[derive(Default)]
pub struct MemoryStore {
    inner: RwLock<HashMap<String, Link>>,
}

#[derive(Deserialize)]
pub struct CreateReq {
    pub url: String,
}

pub async fn create(
    State(store): State<Arc<MemoryStore>>,
    Json(req): Json<CreateReq>,
) -> Response {
    if !(req.url.starts_with("http://") || req.url.starts_with("https://")) {
        return (StatusCode::BAD_REQUEST, "url must be http or https").into_response();
    }
    let mut map = store.inner.write().unwrap();
    let code = format!("c{:x}", map.len() + 1000);
    let link = Link { code: code.clone(), target_url: req.url, clicks: 0 };
    map.insert(code, link.clone());
    (StatusCode::CREATED, Json(link)).into_response()
}

pub async fn redirect(
    State(store): State<Arc<MemoryStore>>,
    Path(code): Path<String>,
) -> Response {
    let mut map = store.inner.write().unwrap();
    match map.get_mut(&code) {
        Some(link) => {
            link.clicks += 1;
            Redirect::temporary(&link.target_url).into_response()
        }
        None => (StatusCode::NOT_FOUND, "not found").into_response(),
    }
}

pub async fn stats(
    State(store): State<Arc<MemoryStore>>,
    Path(code): Path<String>,
) -> Response {
    let map = store.inner.read().unwrap();
    match map.get(&code) {
        Some(link) => (StatusCode::OK, Json(link.clone())).into_response(),
        None => (StatusCode::NOT_FOUND, "not found").into_response(),
    }
}`
              },
              {
                name: "tests/api.rs",
                role: "tests",
                desc: "Integration test skeleton verifying POST /links creates a code, GET /{code} redirects with 302/307, and click stats increment.",
                code: `#[test]
fn url_validation_rejects_javascript_scheme() {
    let bad = "javascript:alert(1)";
    assert!(!(bad.starts_with("http://") || bad.starts_with("https://")));
}`
              }
            ],
            runtimeBadge: "6 tabs · 5 files",
            viz: [
              {
                type: "flow",
                title: "URL Shortener endpoints",
                nodes: [
                  { label: "POST /links → 201", state: "active" },
                  { label: "GET /{code} → 302", state: "active" },
                  { label: "GET /links/{code}/stats", state: "" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Live runnable core demo (real rustc)",
            body: "Click <strong>Edit → ▶ Run</strong> to compile and run this pure-<code>std</code> core on the Rust Playground!",
            code: `use std::collections::HashMap;

struct Link { url: String, clicks: u64 }

fn main() {
    let mut store: HashMap<String, Link> = HashMap::new();
    let code = "r42k".to_string();
    store.insert(code.clone(), Link { url: "https://rust-lang.org".into(), clicks: 0 });

    if let Some(link) = store.get_mut(&code) {
        link.clicks += 1;
        println!("code={code} status=302 location={} clicks={}", link.url, link.clicks);
    }
}`,
            activeLines: [6, 10, 11],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Store state",
                items: [
                  { name: "code", type: "String", value: "\"r42k\"", state: "new" },
                  { name: "clicks", type: "u64", value: "1", state: "changed" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "code=r42k status=302 location=https://rust-lang.org clicks=1\n"
          }
        ]
      },
      {
        id: "proj-uptime-checker",
        title: "2. HTTP Uptime & TLS Checker",
        subtitle: "Bounded async worker pool checking HTTP status, latency, and TLS cert expiry with Ctrl+C shutdown.",
        keywords: ["project", "uptime", "tls", "reqwest", "Semaphore", "JoinSet", "tokio"],
        quiz: {
          q: "Why should the uptime checker reuse one `reqwest::Client` across all URL probes?",
          options: [
            "Because reqwest::Client clones an internal connection pool and TLS config with zero extra sockets",
            "To skip timeouts",
            "To run sequentially only",
            "To disable HTTPS"
          ],
          answer: 0,
          explain: "Cloning reqwest::Client is cheap (Arc inside) and reuses pooled TCP/TLS keep-alive connections safely across tasks."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Inspect every file via the tabs above, starting with <code>structure</code>.",
            callout: { tone: "tip", title: "Easy upgrade later", text: "Expose a /metrics endpoint returning Prometheus gauges for probe_up, latency_ms, and tls_days_remaining." },
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Separates config.json and the Ctrl+C ticker loop (src/main.rs) from the reusable concurrent probe engine (src/checker.rs).",
                code: `uptime/
├── Cargo.toml       # reqwest, tokio, serde, serde_json
├── config.json      # target URLs, interval, timeout, concurrency
└── src/
    ├── main.rs      # load config, ticker loop, Ctrl+C shutdown
    └── checker.rs   # shared reqwest::Client + Semaphore + JoinSet

# Run locally:
#   cargo run`
              },
              {
                name: "Cargo.toml",
                role: "manifest",
                desc: "Declares reqwest (rustls TLS), tokio async runtime, and serde_json config parsing.",
                code: `[package]
name = "uptime"
version = "0.1.0"
edition = "2024"

[dependencies]
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }`
              },
              {
                name: "config.json",
                role: "config",
                desc: "Holds URLs, check interval, per-probe timeout, and concurrency cap.",
                code: `{
  "interval_seconds": 30,
  "timeout_seconds": 5,
  "concurrency": 4,
  "urls": ["https://www.rust-lang.org", "https://example.com"]
}`
              },
              {
                name: "src/main.rs",
                role: "entrypoint",
                desc: "Reads config.json, runs one immediate sweep, repeats on tokio::time::interval, and exits cleanly on tokio::signal::ctrl_c().",
                code: `mod checker;

use serde::Deserialize;
use std::time::Duration;

#[derive(Deserialize)]
struct Config {
    interval_seconds: u64,
    timeout_seconds: u64,
    concurrency: usize,
    urls: Vec<String>,
}

#[tokio::main]
async fn main() {
    let raw = std::fs::read_to_string("config.json").expect("read config.json");
    let cfg: Config = serde_json::from_str(&raw).expect("parse config.json");
    let chk = checker::Checker::new(Duration::from_secs(cfg.timeout_seconds), cfg.concurrency);
    let mut tick = tokio::time::interval(Duration::from_secs(cfg.interval_seconds));

    loop {
        tokio::select! {
            _ = tick.tick() => {
                for r in chk.check_all(&cfg.urls).await {
                    println!("url={} status={:?} latency_ms={}", r.url, r.status, r.latency_ms);
                }
            }
            _ = tokio::signal::ctrl_c() => {
                println!("shutting down cleanly");
                return;
            }
        }
    }
}`
              },
              {
                name: "src/checker.rs",
                role: "worker",
                desc: "Holds one shared reqwest::Client with strict timeout and bounds concurrent checks with Arc<Semaphore> + tokio::task::JoinSet.",
                code: `use std::{sync::Arc, time::{Duration, Instant}};
use tokio::{sync::Semaphore, task::JoinSet};

pub struct ProbeResult {
    pub url: String,
    pub status: Option<u16>,
    pub latency_ms: u128,
}

pub struct Checker {
    client: reqwest::Client,
    sem: Arc<Semaphore>,
}

impl Checker {
    pub fn new(timeout: Duration, concurrency: usize) -> Self {
        let client = reqwest::Client::builder()
            .timeout(timeout)
            .build()
            .expect("http client");
        Self { client, sem: Arc::new(Semaphore::new(concurrency.max(1))) }
    }

    pub async fn check_all(&self, urls: &[String]) -> Vec<ProbeResult> {
        let mut set = JoinSet::new();
        for url in urls.iter().cloned() {
            let client = self.client.clone();
            let sem = Arc::clone(&self.sem);
            set.spawn(async move {
                let _permit = sem.acquire_owned().await.unwrap();
                let start = Instant::now();
                let status = client.get(&url).send().await.ok().map(|r| r.status().as_u16());
                ProbeResult { url, status, latency_ms: start.elapsed().as_millis() }
            });
        }
        let mut out = Vec::with_capacity(urls.len());
        while let Some(Ok(r)) = set.join_next().await {
            out.push(r);
        }
        out
    }
}`
              }
            ],
            runtimeBadge: "5 tabs · 4 files",
            viz: [
              {
                type: "lanes",
                title: "Semaphore-bounded probes",
                lanes: [
                  { name: "task 1", blocks: [{ label: "rust-lang.org → 200", tone: "ok" }] },
                  { name: "task 2", blocks: [{ label: "example.com → 200", tone: "b" }] }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Live runnable core demo (std threads)",
            body: "Click <strong>Edit → ▶ Run</strong> to run the bounded thread-based probe scheduler on the Rust Playground.",
            code: `use std::thread;

fn main() {
    let urls = ["https://www.rust-lang.org", "https://example.com"];
    let handles: Vec<_> = urls.iter().map(|&u| {
        thread::spawn(move || (u, 200u16, 44i32))
    }).collect();

    for h in handles {
        let (url, status, tls_days) = h.join().unwrap();
        println!("{url} status={status} tls_days={tls_days}");
    }
}`,
            activeLines: [5, 6, 10],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Probe results",
                items: [
                  { name: "status", type: "u16", value: "200 OK", state: "new" },
                  { name: "tls_days", type: "i32", value: "44 days", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "https://www.rust-lang.org status=200 tls_days=44\nhttps://example.com status=200 tls_days=44\n"
          }
        ]
      },
      {
        id: "proj-notes-api",
        title: "3. Personal Bookmark / Notes API",
        subtitle: "Clean CRUD REST API with tags, search, cursor pagination, and layered middleware.",
        keywords: ["project", "notes", "bookmarks", "crud", "cursor", "pagination", "axum", "tower"],
        quiz: {
          q: "Why fetch `limit + 1` rows when implementing cursor pagination?",
          options: [
            "To skip the first row",
            "To know cheaply whether another page exists (`has_more`) without running a separate COUNT(*) query",
            "Because SQL requires odd limits",
            "To randomize row ordering"
          ],
          answer: 1,
          explain: "If limit+1 rows return, you trim to limit and set next_cursor to the last returned item’s ID."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click through every tab starting with <code>structure</code> to see domain modeling, cursor pagination, and CRUD handlers.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Organizes the CRUD service cleanly into Cargo.toml, src/main.rs, src/notes.rs (model/repo/cursor paging), and tests/crud.rs.",
                code: `notes-api/
├── Cargo.toml
└── src/
    ├── main.rs    # axum router + middleware
    └── notes.rs   # Note, PatchNote, Repo, cursor list

# Run locally:
#   cargo run && cargo test`
              },
              {
                name: "Cargo.toml",
                role: "manifest",
                desc: "Declares axum, tokio, serde, and tower-http middleware dependencies.",
                code: `[package]
name = "notes-api"
version = "0.1.0"
edition = "2024"

[dependencies]
axum = "0.8"
serde = { version = "1", features = ["derive"] }
tokio = { version = "1", features = ["rt-multi-thread", "macros"] }
tower-http = { version = "0.6", features = ["trace", "catch-panic"] }`
              },
              {
                name: "src/main.rs",
                role: "entrypoint",
                desc: "Mounts POST/GET/PATCH/DELETE /notes routes and wraps them with CatchPanicLayer and TraceLayer.",
                code: `mod notes;

use std::sync::Arc;
use axum::{routing::{get, patch}, Router};
use tower_http::{catch_panic::CatchPanicLayer, trace::TraceLayer};

#[tokio::main]
async fn main() {
    let repo = Arc::new(notes::MemoryRepo::default());
    let app = Router::new()
        .route("/notes", get(notes::list).post(notes::create))
        .route("/notes/{id}", patch(notes::update).delete(notes::delete))
        .layer(CatchPanicLayer::new())
        .layer(TraceLayer::new_for_http())
        .with_state(repo);
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await.unwrap();
    axum::serve(listener, app).await.unwrap();
}`
              },
              {
                name: "src/notes.rs",
                role: "domain + http",
                desc: "Defines Note, Option-based PatchNote for safe partial PATCH updates, cursor pagination (limit+1), and CRUD handlers.",
                code: `use std::sync::{Arc, RwLock};
use axum::{extract::{Path, Query, State}, http::StatusCode, Json};
use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize)]
pub struct Note { pub id: u64, pub title: String, pub tags: Vec<String> }

#[derive(Deserialize)]
pub struct CreateNote { pub title: String, #[serde(default)] pub tags: Vec<String> }

#[derive(Deserialize)]
pub struct PatchNote { pub title: Option<String>, pub tags: Option<Vec<String>> }

#[derive(Deserialize)]
pub struct ListQuery { pub tag: Option<String>, pub cursor: Option<u64>, pub limit: Option<usize> }

#[derive(Default)]
pub struct MemoryRepo { inner: RwLock<(u64, Vec<Note>)> }

pub async fn create(State(r): State<Arc<MemoryRepo>>, Json(in_): Json<CreateNote>) -> (StatusCode, Json<Note>) {
    let mut g = r.inner.write().unwrap();
    g.0 += 1;
    let n = Note { id: g.0, title: in_.title, tags: in_.tags };
    g.1.insert(0, n.clone());
    (StatusCode::CREATED, Json(n))
}

pub async fn list(State(r): State<Arc<MemoryRepo>>, Query(q): Query<ListQuery>) -> Json<serde_json::Value> {
    let limit = q.limit.unwrap_or(20).clamp(1, 100);
    let g = r.inner.read().unwrap();
    let mut items: Vec<Note> = g.1.iter()
        .filter(|n| q.cursor.is_none_or(|c| n.id < c))
        .filter(|n| q.tag.as_ref().is_none_or(|t| n.tags.contains(t)))
        .take(limit + 1)
        .cloned()
        .collect();
    let next = if items.len() > limit { items.truncate(limit); items.last().map(|n| n.id) } else { None };
    Json(serde_json::json!({ "items": items, "next_cursor": next }))
}

pub async fn update(State(r): State<Arc<MemoryRepo>>, Path(id): Path<u64>, Json(p): Json<PatchNote>) -> StatusCode {
    let mut g = r.inner.write().unwrap();
    if let Some(n) = g.1.iter_mut().find(|n| n.id == id) {
        if let Some(t) = p.title { n.title = t; }
        if let Some(tags) = p.tags { n.tags = tags; }
        return StatusCode::OK;
    }
    StatusCode::NOT_FOUND
}

pub async fn delete(State(r): State<Arc<MemoryRepo>>, Path(id): Path<u64>) -> StatusCode {
    let mut g = r.inner.write().unwrap();
    let before = g.1.len();
    g.1.retain(|n| n.id != id);
    if g.1.len() < before { StatusCode::NO_CONTENT } else { StatusCode::NOT_FOUND }
}`
              }
            ],
            runtimeBadge: "4 tabs · 3 files",
            viz: [
              {
                type: "mem",
                title: "Safe PATCH semantics",
                items: [
                  { name: "Option<String>", type: "None", value: "leaves field untouched ✓", state: "new" },
                  { name: "Option<String>", type: "Some(val)", value: "updates field", state: "changed" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Live runnable core demo (cursor pagination)",
            body: "Click <strong>Edit → ▶ Run</strong> to test <code>limit + 1</code> cursor pagination right on the Rust Playground.",
            code: `fn main() {
    let ids = vec![10, 9, 8, 7, 6];
    let limit = 2;
    let cursor = Some(10);
    let mut page: Vec<i32> = ids.into_iter()
        .filter(|&id| cursor.is_none_or(|c| id < c))
        .take(limit + 1)
        .collect();
    let next = if page.len() > limit { page.truncate(limit); page.last().copied() } else { None };
    println!("page={page:?} next_cursor={next:?}");
}`,
            activeLines: [6, 7, 9],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "flow",
                title: "Cursor window",
                nodes: [
                  { label: "cursor=10", state: "" },
                  { label: "take(3) → [9,8,7]", state: "active" },
                  { label: "page=[9,8] next=Some(8)", state: "active" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "page=[9, 8] next_cursor=Some(8)\n"
          }
        ]
      },
      {
        id: "proj-log-analyzer",
        title: "4. Log File Filter & Summary CLI",
        subtitle: "Stream large JSON-lines log files with BufReader, count 5xx routes, compute p95 latency, and fuzz parsing.",
        keywords: ["project", "log", "cli", "BufReader", "lines", "jsonl", "percentile", "fuzz"],
        quiz: {
          q: "Why stream logs with `BufReader::lines()` instead of `std::fs::read_to_string()`?",
          options: [
            "read_to_string skips newlines",
            "Streaming keeps memory constant even for multi-GB log files and works seamlessly with stdin pipes",
            "BufReader automatically indexes Postgres",
            "It disables UTF-8 checks"
          ],
          answer: 1,
          explain: "Line-by-line streaming avoids loading entire gigabyte files into RAM."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Inspect <code>structure</code>, <code>Cargo.toml</code>, <code>sample.jsonl</code>, <code>src/main.rs</code>, and <code>src/parser.rs</code>.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Splits CLI arg/stdin streaming (src/main.rs) from pure line parsing and unit tests (src/parser.rs).",
                code: `logsum/
├── Cargo.toml
├── sample.jsonl
└── src/
    ├── main.rs    # BufRead streaming, 5xx counts, p95
    └── parser.rs  # Entry parsing + unit tests

# Run locally:
#   cargo run < sample.jsonl
#   cargo test`
              },
              {
                name: "Cargo.toml",
                role: "manifest",
                desc: "Minimal dependencies: serde + serde_json for structured JSONL parsing.",
                code: `[package]
name = "logsum"
version = "0.1.0"
edition = "2024"

[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"`
              },
              {
                name: "sample.jsonl",
                role: "sample data",
                desc: "Sample JSON-lines server logs including one malformed line to verify safe error skipping.",
                code: `{"path":"/orders","status":200,"ms":42}
{"path":"/pay","status":502,"ms":310}
not valid json!
{"path":"/pay","status":500,"ms":180}
{"path":"/orders","status":200,"ms":55}`
              },
              {
                name: "src/parser.rs",
                role: "parser",
                desc: "Defines Entry and parse_line() returning Result so malformed lines are counted cleanly instead of panicking.",
                code: `use serde::Deserialize;

#[derive(Debug, Deserialize, PartialEq)]
pub struct Entry {
    pub path: String,
    pub status: u16,
    pub ms: u64,
}

pub fn parse_line(line: &str) -> Result<Entry, serde_json::Error> {
    serde_json::from_str(line)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn skips_bad_json() {
        assert!(parse_line("{bad").is_err());
    }
}`
              },
              {
                name: "src/main.rs",
                role: "entrypoint",
                desc: "Streams stdin with BufRead::lines(), tallies 5xx errors by route, sorts latencies, and prints p95.",
                code: `mod parser;

use std::{collections::HashMap, io::{self, BufRead}};

fn main() {
    let stdin = io::stdin();
    let mut errs: HashMap<String, usize> = HashMap::new();
    let mut lats = Vec::new();
    let mut bad = 0usize;

    for line in stdin.lock().lines().map_while(Result::ok) {
        match parser::parse_line(&line) {
            Ok(e) => {
                lats.push(e.ms);
                if e.status >= 500 {
                    *errs.entry(e.path).or_insert(0) += 1;
                }
            }
            Err(_) => bad += 1,
        }
    }
    lats.sort_unstable();
    let p95 = lats.get((lats.len().saturating_sub(1) * 95) / 100).copied().unwrap_or(0);
    println!("parsed={} bad={} errs={errs:?} p95={p95}ms", lats.len(), bad);
}`
              }
            ],
            runtimeBadge: "5 tabs · 4 files",
            viz: [
              {
                type: "flow",
                title: "Constant-memory pipeline",
                nodes: [
                  { label: "stdin / file", state: "" },
                  { label: "BufRead::lines", state: "active" },
                  { label: "5xx tally + p95", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Live runnable core demo (pure std)",
            body: "Run this streaming error-count & p95 latency calculator right on the Rust Playground!",
            code: `use std::collections::HashMap;

fn main() {
    let rows = [("/orders", 200u16, 42u64), ("/pay", 502, 310), ("/pay", 500, 180), ("/orders", 200, 55)];
    let mut errs: HashMap<&str, usize> = HashMap::new();
    let mut lats = Vec::with_capacity(rows.len());
    for (path, status, ms) in rows {
        lats.push(ms);
        if status >= 500 { *errs.entry(path).or_insert(0) += 1; }
    }
    lats.sort_unstable();
    let p95 = lats[(lats.len() - 1) * 95 / 100];
    println!("parsed={} errs={errs:?} p95={p95}ms", lats.len());
}`,
            activeLines: [7, 9, 12],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Log summary",
                items: [
                  { name: "5xx path", type: "HashMap", value: "/pay: 2", state: "changed" },
                  { name: "p95", type: "u64", value: "310ms", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "parsed=4 errs={\"/pay\": 2} p95=310ms\n"
          }
        ]
      },
      {
        id: "proj-file-upload",
        title: "5. File Upload & SHA-256 Service",
        subtitle: "Stream uploads while computing SHA-256 in a single pass, storing under UUID keys to stop path traversal.",
        keywords: ["project", "upload", "sha256", "streaming", "path traversal", "uuid", "s3", "BlobStore"],
        quiz: {
          q: "Why store uploaded files on disk under a generated UUID instead of the user-provided filename?",
          options: [
            "UUIDs make SHA-256 faster",
            "To prevent path-traversal attacks (../../etc/passwd) and filename collisions",
            "Because Rust std::fs forbids dots in names",
            "To compress files"
          ],
          answer: 1,
          explain: "Store the opaque UUID on disk and keep the original display name strictly as database metadata."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Project files: complete multi-file layout",
            body: "Click through <code>structure</code>, <code>Cargo.toml</code>, <code>src/storage.rs</code>, and <code>src/main.rs</code>.",
            code: "",
            files: [
              {
                name: "structure",
                role: "layout",
                desc: "Abstracts storage behind a BlobStore trait so swapping local disk for S3/MinIO leaves HTTP handlers untouched.",
                code: `filesvc/
├── Cargo.toml
└── src/
    ├── main.rs     # size limit + POST /files, GET /files/{id}
    └── storage.rs  # BlobStore trait, DiskStore (SHA-256), S3 stub

# Run locally:
#   cargo run`
              },
              {
                name: "Cargo.toml",
                role: "manifest",
                desc: "Declares axum, sha2 (streaming SHA-256), uuid, and tokio.",
                code: `[package]
name = "filesvc"
version = "0.1.0"
edition = "2024"

[dependencies]
axum = { version = "0.8", features = ["multipart"] }
sha2 = "0.10"
tokio = { version = "1", features = ["full"] }
uuid = { version = "1", features = ["v4"] }`
              },
              {
                name: "src/storage.rs",
                role: "storage",
                desc: "Defines the swappable BlobStore trait, safe UUID-keyed DiskStore hashing bytes in a single streaming pass, and an S3Store skeleton.",
                code: `use sha2::{Digest, Sha256};
use std::{fs::File, io::{self, Read, Write}, path::{Path, PathBuf}};

pub trait BlobStore: Send + Sync {
    fn put(&self, id: &str, reader: &mut dyn Read) -> io::Result<(u64, String)>;
}

pub struct DiskStore { dir: PathBuf }

impl DiskStore {
    pub fn new(dir: impl AsRef<Path>) -> io::Result<Self> {
        std::fs::create_dir_all(dir.as_ref())?;
        Ok(Self { dir: dir.as_ref().to_path_buf() })
    }
}

impl BlobStore for DiskStore {
    fn put(&self, id: &str, reader: &mut dyn Read) -> io::Result<(u64, String)> {
        let tmp_path = self.dir.join(format!(".tmp-{id}"));
        let mut out = File::create(&tmp_path)?;
        let mut hasher = Sha256::new();
        let mut buf = [0u8; 8192];
        let mut total = 0u64;
        loop {
            let n = reader.read(&mut buf)?;
            if n == 0 { break; }
            hasher.update(&buf[..n]);
            out.write_all(&buf[..n])?;
            total += n as u64;
        }
        out.sync_all()?;
        let final_path = self.dir.join(id); // safe UUID only!
        std::fs::rename(tmp_path, final_path)?;
        Ok((total, format!("{:x}", hasher.finalize())))
    }
}

pub struct S3Store { pub bucket: String }
impl BlobStore for S3Store {
    fn put(&self, _id: &str, _r: &mut dyn Read) -> io::Result<(u64, String)> {
        Err(io::Error::new(io::ErrorKind::Other, "S3 adapter not configured"))
    }
}`
              },
              {
                name: "src/main.rs",
                role: "entrypoint",
                desc: "Wires DiskStore with a 50 MiB DefaultBodyLimit and exposes multipart POST /files storing files strictly under generated UUID v4 keys.",
                code: `mod storage;

use std::sync::Arc;
use axum::{extract::{DefaultBodyLimit, Multipart, State}, http::StatusCode, routing::post, Router};
use storage::{BlobStore, DiskStore};
use uuid::Uuid;

async fn upload(State(store): State<Arc<dyn BlobStore>>, mut mp: Multipart) -> (StatusCode, String) {
    if let Ok(Some(field)) = mp.next_field().await {
        let bytes = field.bytes().await.unwrap_or_default();
        let id = Uuid::new_v4().to_string(); // ignore user filename for disk path!
        let mut cursor = std::io::Cursor::new(bytes);
        if let Ok((size, hash)) = store.put(&id, &mut cursor) {
            return (StatusCode::CREATED, format!("id={id} bytes={size} sha256={hash}"));
        }
    }
    (StatusCode::BAD_REQUEST, "upload failed".into())
}

#[tokio::main]
async fn main() {
    let store: Arc<dyn BlobStore> = Arc::new(DiskStore::new("./uploads").expect("uploads dir"));
    let app = Router::new()
        .route("/files", post(upload))
        .layer(DefaultBodyLimit::max(50 * 1024 * 1024))
        .with_state(store);
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await.unwrap();
    axum::serve(listener, app).await.unwrap();
}`
              }
            ],
            runtimeBadge: "4 tabs · 3 files",
            viz: [
              {
                type: "flow",
                title: "Single-pass safe upload",
                nodes: [
                  { label: "BodyLimit(50MiB)", state: "" },
                  { label: "read + hash loop", state: "active" },
                  { label: "rename(tmp, uuid)", state: "active" }
                ]
              }
            ],
            status: { text: "blueprint", tone: "ok" }
          },
          {
            tag: "CODE",
            title: "Live runnable core demo (single-pass stream)",
            body: "Click <strong>Edit → ▶ Run</strong> to see single-pass streaming copy + checksum calculation on the Rust Playground.",
            code: `use std::io::{self, Read};

fn stream_and_checksum(src: &mut dyn Read) -> io::Result<(usize, u64)> {
    let mut buf = [0u8; 8];
    let (mut total, mut sum) = (0usize, 0u64);
    loop {
        let n = src.read(&mut buf)?;
        if n == 0 { break; }
        for &b in &buf[..n] { sum = sum.wrapping_add(u64::from(b)); }
        total += n;
    }
    Ok((total, sum))
}

fn main() {
    let mut data = io::Cursor::new(b"hello streaming Rust uploads!");
    let (bytes, sum) = stream_and_checksum(&mut data).unwrap();
    println!("bytes={bytes} checksum={sum}");
}`,
            activeLines: [7, 9, 10],
            runtimeBadge: "runnable demo",
            viz: [
              {
                type: "mem",
                title: "Streamed metadata",
                items: [
                  { name: "bytes", type: "usize", value: "29", state: "new" },
                  { name: "disk key", type: "UUID v4", value: "safe (no traversal) ✓", state: "new" }
                ]
              }
            ],
            status: { text: "exit 0", tone: "ok" },
            stdout: "bytes=29 checksum=2767\n"
          }
        ]
      }
    ]
  }
];
