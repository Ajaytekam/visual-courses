export const chaptersCargo = [
  {
    n: "14",
    title: "Cargo, Workspaces & Supply Chain",
    lessons: [
      {
        id: "cargo-toml-lock",
        title: "Cargo.toml, Cargo.lock & Features",
        subtitle: "Manage dependencies cleanly, commit Cargo.lock for apps, and keep features strictly additive.",
        keywords: ["Cargo.toml", "Cargo.lock", "features", "semver", "additive", "cargo add"],
        quiz: {
          q: "What is the golden rule for Cargo feature flags?",
          options: [
            "Features should be mutually exclusive",
            "Features must be additive—enabling a feature must never break or disable existing behavior",
            "Features should only work in debug mode",
            "Never document feature flags"
          ],
          answer: 1,
          explain: "Cargo unifies features across the whole dependency graph. Non-additive features break downstream builds whenever two crates request different combinations."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Cargo.toml declares ranges; Cargo.lock pins exact builds",
            body: "Commit <code>Cargo.lock</code> for <strong>binary apps</strong> so every build is reproducible (and check <code>--locked</code> in CI). Keep Cargo features strictly <strong>additive</strong>!",
            callout: { tone: "tip", title: "Pin your toolchain", text: "Add a rust-toolchain.toml file specifying the exact Rust channel/version so laptops and CI compile identically." },
            code: `# Cargo.toml
[package]
name = "orders-api"
version = "0.1.0"
edition = "2024"

[dependencies]
serde = { version = "1", features = ["derive"] }
tokio = { version = "1", features = ["rt-multi-thread", "macros", "signal"] }

# rust-toolchain.toml
# [toolchain]
# channel = "1.96.0"
# components = ["rustfmt", "clippy"]`,
            activeLines: [5, 8, 9, 13],
            runtimeBadge: "Cargo.toml",
            viz: [
              {
                type: "mem",
                title: "Key Cargo files",
                items: [
                  { name: "Cargo.toml", type: "manifest", value: "deps, features, profiles", state: "new" },
                  { name: "Cargo.lock", type: "lockfile", value: "exact versions + hashes", state: "new" },
                  { name: "rust-toolchain.toml", type: "pin", value: "exact rustc version" }
                ]
              }
            ],
            status: { text: "manifest", tone: "ok" }
          }
        ]
      },
      {
        id: "cargo-workspaces",
        title: "Cargo Workspaces & Dependency Sharing",
        subtitle: "Coordinate multiple crates in one repo with a single Cargo.lock, shared target/, and workspace.dependencies.",
        keywords: ["workspace", "Cargo.toml", "workspace.dependencies", "members", "resolver"],
        quiz: {
          q: "What is a major benefit of combining related Rust crates inside a Cargo workspace?",
          options: [
            "It disables the borrow checker",
            "All member crates share one Cargo.lock and target/ build cache, avoiding duplicate compilation",
            "It automatically publishes to crates.io",
            "It removes Cargo.toml from sub-crates"
          ],
          answer: 1,
          explain: "Sharing target/ and Cargo.lock ensures consistent dependency versions and dramatically faster builds across multi-crate repos."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Centralize versions with [workspace.dependencies]",
            body: "Define dependency versions once at the workspace root and inherit them inside member crates using <code>serde.workspace = true</code>.",
            callout: { tone: "tip", title: "Run across workspace", text: "Use `cargo test --workspace` and `cargo build -p orders-api` to target everything or one crate." },
            code: `# Root Cargo.toml
[workspace]
resolver = "3"
members = ["crates/api", "crates/domain", "crates/worker"]

[workspace.dependencies]
serde = { version = "1", features = ["derive"] }
tokio = { version = "1", features = ["full"] }

# In crates/api/Cargo.toml:
# [dependencies]
# serde.workspace = true
# domain = { path = "../domain" }`,
            activeLines: [2, 3, 4, 6, 12],
            runtimeBadge: "workspace",
            viz: [
              {
                type: "flow",
                title: "Shared workspace graph",
                nodes: [
                  { label: "root Cargo.toml", state: "active" },
                  { label: "crates/api", state: "" },
                  { label: "crates/domain", state: "active" },
                  { label: "shared target/", state: "active" }
                ]
              }
            ],
            status: { text: "unified", tone: "ok" }
          }
        ]
      },
      {
        id: "cargo-supply-chain",
        title: "Vendoring, Private Registries & Supply Chain",
        subtitle: "Offline builds with cargo vendor, auditing CVEs with cargo-audit, and enforcing policies via cargo-deny.",
        keywords: ["vendor", "cargo-audit", "cargo-deny", "registry", "locked", "supply chain"],
        quiz: {
          q: "What does passing `--locked` to `cargo build --release --locked` guarantee in CI?",
          options: [
            "It encrypts the compiled binary",
            "It fails if Cargo.lock would need to be modified, proving the build matches the committed lockfile",
            "It skips running build.rs",
            "It enables nightly features"
          ],
          answer: 1,
          explain: "--locked prevents silent dependency drift during CI/release builds."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Verify licenses, CVEs & offline builds",
            body: "Use <code>cargo audit</code> for RustSec vulnerabilities, <code>cargo deny check</code> for licenses/duplicate crates, and <code>cargo vendor</code> for air-gapped CI environments.",
            callout: { tone: "warn", title: "Audit build.rs crates", text: "Remember build scripts run arbitrary code on the build machine—review new dependencies carefully before adding them." },
            code: `# Enforce lockfile + security checks in CI:
$ cargo build --release --locked
$ cargo audit
$ cargo deny check

# Vendor dependencies for offline builds:
$ cargo vendor > .cargo/config.toml`,
            activeLines: [2, 3, 4, 7],
            runtimeBadge: "supply chain",
            viz: [
              {
                type: "flow",
                title: "PR security gate",
                nodes: [
                  { label: "--locked", state: "" },
                  { label: "cargo audit", state: "active" },
                  { label: "cargo deny", state: "active" }
                ]
              }
            ],
            status: { text: "verified", tone: "ok" }
          }
        ]
      }
    ]
  }
];
