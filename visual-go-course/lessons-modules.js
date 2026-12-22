export const chaptersModules = [
  {
    n: "14",
    title: "Go Modules & Tooling",
    lessons: [
      {
        id: "mod-init",
        title: "go.mod, go.sum & go mod tidy",
        subtitle: "Initialize a module, track dependencies cleanly, and understand why go.sum stores checksums—not a lockfile.",
        keywords: ["go.mod", "go.sum", "go mod init", "go mod tidy", "go get", "indirect", "checksum", "modules"],
        quiz: {
          q: "What is the main purpose of `go.sum`?",
          options: [
            "It stores the source code of all dependencies",
            "It holds cryptographic SHA-256 checksums to verify downloaded module versions haven’t been tampered with",
            "It replaces go.mod completely",
            "It configures HTTP timeouts"
          ],
          answer: 1,
          explain: "go.sum is a cryptographic integrity record (not just a version list). Always commit both go.mod and go.sum to version control."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Start every project with go mod init",
            body: "A <strong>Go module</strong> is a directory tree rooted at a <code>go.mod</code> file. The <code>module</code> line declares the canonical import prefix for every package inside that repo.",
            callout: { tone: "tip", title: "Naming convention", text: "Use your repository path (e.g., github.com/acme/orders) so internal imports stay globally unique." },
            code: `# Create a new Go module:
$ go mod init github.com/acme/orders

// Generated go.mod:
module github.com/acme/orders

go 1.25.1`,
            activeLines: [2, 5, 7],
            runtimeBadge: "module root",
            viz: [
              {
                type: "flow",
                title: "Module root layout",
                nodes: [
                  { label: "orders/", state: "active" },
                  { label: "go.mod", state: "active" },
                  { label: "cmd/api/main.go", state: "" },
                  { label: "internal/...", state: "" }
                ]
              }
            ],
            status: { text: "initialized", tone: "ok" },
            stdout: "go: creating new go.mod: module github.com/acme/orders\n",
            card: { title: "Internal imports", text: "Inside this module, packages import each other as github.com/acme/orders/internal/billing—never relative paths like ../billing." }
          },
          {
            tag: "PATTERN",
            title: "go get adds direct & indirect dependencies",
            body: "Running <code>go get</code> updates the <code>require</code> block in <code>go.mod</code> and records SHA-256 hashes (both the module zip and its <code>go.mod</code>) inside <code>go.sum</code>. Dependencies pulled in transitively are marked <code>// indirect</code>.",
            callout: { tone: "amber", title: "Two hashes per version", text: "go.sum contains one hash for the module contents (`v1.2.0 h1:...`) and one for its `go.mod` file (`v1.2.0/go.mod h1:...`)." },
            code: `# Add a dependency:
$ go get github.com/google/uuid@v1.6.0

// go.mod
module github.com/acme/orders

go 1.25.1

require (
    github.com/google/uuid v1.6.0
    golang.org/x/sys v0.25.0 // indirect
)

// go.sum (committed to git—never hand-edit!)
github.com/google/uuid v1.6.0 h1:NIvaJDMOsjHA8n1jAhLSgzrAzy1Hgr+hNrb57e+94F0=
github.com/google/uuid v1.6.0/go.mod h1:TIyPZe4MgqvfeYDBFedMoGGpEw/LqOeaOT+nhxU+yHo=`,
            activeLines: [2, 10, 11, 15, 16],
            runtimeBadge: "checksums",
            viz: [
              {
                type: "mem",
                title: "Two files, two jobs",
                items: [
                  { name: "go.mod", type: "requirements", value: "module path + min versions", state: "new" },
                  { name: "go.sum", type: "integrity", value: "SHA-256 checksums", state: "new" }
                ]
              }
            ],
            status: { text: "verified", tone: "ok" },
            card: { title: "Why commit go.sum?", text: "If an upstream tag is ever overwritten or tampered with, Go fails loudly because the hash won't match go.sum." }
          },
          {
            tag: "WATCH OUT",
            title: "Keep files clean with go mod tidy",
            body: "After deleting an import or switching branches, run <code>go mod tidy</code>. It adds any missing dependencies, removes unused ones, and syncs <code>go.sum</code> so builds never drift.",
            callout: { tone: "warn", title: "CI drift check", text: "Run `go mod tidy -diff` in CI (Go 1.23+) to fail a PR immediately if someone forgot to tidy go.mod or go.sum." },
            code: `# Sync go.mod and go.sum with actual imports:
$ go mod tidy

# Fail CI if go.mod or go.sum would change:
$ go mod tidy -diff`,
            activeLines: [2, 5],
            runtimeBadge: "tidy",
            viz: [
              {
                type: "flow",
                title: "What go mod tidy does",
                nodes: [
                  { label: "scan imports", state: "" },
                  { label: "add missing", state: "active" },
                  { label: "prune unused", state: "active" },
                  { label: "update go.sum", state: "active" }
                ]
              }
            ],
            status: { text: "clean", tone: "ok" },
            card: { title: "Never edit go.sum manually", text: "Treat go.sum as machine-managed; let go get and go mod tidy update it for you." }
          }
        ]
      },
      {
        id: "semver-mvs",
        title: "Semantic Versioning & MVS",
        subtitle: "Learn how Minimal Version Selection chooses deterministic builds and why v2+ needs a path suffix.",
        keywords: ["semver", "MVS", "minimal version selection", "v2", "v3", "major version", "import path", "coexist"],
        quiz: {
          q: "Package A requires `lib v1.2.0` and Package B requires `lib v1.4.0` (and `v1.9.0` exists upstream). Which version does Go pick using MVS?",
          options: [
            "v1.9.0 (latest available)",
            "v1.2.0 (lowest listed)",
            "v1.4.0 (minimum version that satisfies all requirements)",
            "Build fails with a version conflict"
          ],
          answer: 2,
          explain: "Minimal Version Selection (MVS) picks the smallest version that is >= every declared requirement—making builds 100% deterministic without surprise upgrades to v1.9.0."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Minimal Version Selection (MVS)",
            body: "Unlike managers that jump to the newest compatible release automatically, Go picks the <strong>minimum</strong> version satisfying every <code>require</code> in the dependency graph. Today’s build equals tomorrow’s build.",
            callout: { tone: "tip", title: "Why MVS is awesome", text: "Releasing lib v1.9.0 on GitHub will NEVER silently break your CI build until you explicitly run go get." },
            code: `// Dependency graph requirements:
//   your-app  ──> lib v1.2.0
//   dep-b     ──> lib v1.4.0
//   upstream also published: lib v1.9.0 (NOT selected!)
//
// MVS picks: max(v1.2.0, v1.4.0) = v1.4.0

$ go list -m all
github.com/acme/orders
github.com/example/lib v1.4.0`,
            activeLines: [6, 10],
            runtimeBadge: "MVS",
            viz: [
              {
                type: "mem",
                title: "Version selection",
                items: [
                  { name: "your-app", type: "requires", value: "v1.2.0", state: "dim" },
                  { name: "dep-b", type: "requires", value: "v1.4.0 ✓ SELECTED", state: "new" },
                  { name: "upstream latest", type: "ignored", value: "v1.9.0 (not chosen)", state: "dim" }
                ]
              }
            ],
            status: { text: "deterministic", tone: "ok" },
            card: { title: "Upgrade deliberately", text: "Want v1.9.0? Run `go get github.com/example/lib@v1.9.0` and review the diff + test suite." }
          },
          {
            tag: "WATCH OUT",
            title: "Semantic Import Versioning: v2+ adds /v2 to the path",
            body: "For breaking changes (<code>v2.0.0+</code>), Go requires adding <code>/v2</code> (or <code>/v3</code>, etc.) to both the <code>module</code> line in <code>go.mod</code> and every <code>import</code> path. That lets <code>v1</code> and <code>v2</code> coexist peacefully inside the same binary!",
            callout: { tone: "warn", title: "Common v2 bug", text: "Tagging v2.0.0 on GitHub without adding `/v2` to go.mod makes Go show it as `v2.0.0+incompatible`." },
            code: `// Both major versions can live side by side in ONE Go program!
package main

import (
    libv1 "github.com/example/lib"     // v1.x.x
    libv2 "github.com/example/lib/v2"  // v2.x.x
)

func main() {
    libv1.OldAPI()
    libv2.NewAPI()
}`,
            activeLines: [5, 6],
            runtimeBadge: "v1 + v2 coexist",
            viz: [
              {
                type: "flow",
                title: "Distinct import paths = zero diamond conflicts",
                nodes: [
                  { label: "main.go", state: "active" },
                  { label: "lib (v1.4.0)", state: "" },
                  { label: "lib/v2 (v2.1.0)", state: "active" }
                ]
              }
            ],
            status: { text: "no conflict", tone: "ok" },
            card: { title: "Smooth migrations", text: "Large repos can migrate one package at a time from v1 to v2 instead of doing a risky big-bang upgrade." }
          }
        ]
      },
      {
        id: "workspaces",
        title: "Multi-Module Workspaces (go.work)",
        subtitle: "Edit an app and its sibling library simultaneously locally—without temporary replace hacks.",
        keywords: ["go.work", "workspace", "go work init", "go work use", "multi-module", "monorepo", "replace"],
        quiz: {
          q: "Should you normally commit `go.work` when CI/production must test against released module versions?",
          options: [
            "Yes, Go won't compile without go.work",
            "Usually no—add go.work and go.work.sum to .gitignore so local overrides don’t leak into CI",
            "Only if it contains secret tokens",
            "Yes, it replaces go.sum"
          ],
          answer: 1,
          explain: "go.work is typically a local developer convenience for editing multiple modules together. Ignoring it in git ensures CI builds against the real versions in go.mod."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Develop across local modules with go.work",
            body: "When fixing a bug spanning <code>./api</code> and <code>./shared-lib</code>, run <code>go work init ./api ./shared-lib</code>. Go automatically resolves imports between them using your local folders instead of remote tags.",
            callout: { tone: "tip", title: "Zero editing of go.mod", text: "Unlike temporary `replace` lines inside go.mod, go.work never dirties your module file." },
            code: `# Parent directory containing two separate modules:
$ go work init ./api ./shared-lib

// Generated go.work:
go 1.25.1

use (
    ./api
    ./shared-lib
)

# Add another module later:
$ go work use ./worker`,
            activeLines: [2, 7, 8, 9, 13],
            runtimeBadge: "workspace",
            viz: [
              {
                type: "flow",
                title: "Local workspace resolution",
                nodes: [
                  { label: "go.work", state: "active" },
                  { label: "./api (local)", state: "active" },
                  { label: "./shared-lib (local)", state: "active" },
                  { label: "./worker (local)", state: "" }
                ]
              }
            ],
            status: { text: "local dev", tone: "ok" },
            card: { title: "Disable temporarily", text: "Test how CI sees your module anytime by running `GOWORK=off go test ./...`." }
          },
          {
            tag: "WATCH OUT",
            title: "Keep go.work out of git for library/app repos",
            body: "If a single repo houses unrelated services that release independently, add <code>go.work</code> and <code>go.work.sum</code> to <code>.gitignore</code> so each module stays self-contained in CI.",
            callout: { tone: "warn", title: "Verify before releasing", text: "Always run `GOWORK=off go test ./...` after publishing your library tag and updating the consumer's go.mod." },
            code: `# .gitignore (for typical local workspace usage)
go.work
go.work.sum

# Verify CI build ignores local workspace:
$ GOWORK=off go build ./...`,
            activeLines: [2, 3, 6],
            runtimeBadge: "GOWORK=off",
            viz: [
              {
                type: "mem",
                title: "Local vs CI resolution",
                items: [
                  { name: "local dev", type: "go.work active", value: "reads ./shared-lib", state: "new" },
                  { name: "CI build", type: "GOWORK=off", value: "reads tagged release ✓", state: "changed" }
                ]
              }
            ],
            status: { text: "safe", tone: "ok" },
            card: { title: "When to commit go.work?", text: "Only commit go.work in tightly coupled monorepos where every service is always built and deployed from the same commit." }
          }
        ]
      },
      {
        id: "workspace-workflows",
        title: "Go Workspace Commands & go work sync",
        subtitle: "Master recursive discovery, unified MVS builds, go work sync, go work vendor, and debugging GOWORK.",
        keywords: ["go work", "go work sync", "go work use -r", "go work edit", "go work vendor", "GOWORK", "workspace", "monorepo"],
        quiz: {
          q: "What does `go work sync` do inside a Go workspace?",
          options: [
            "It pushes your local code to GitHub",
            "It syncs the workspace's unified MVS build list back into each module's go.mod file",
            "It deletes go.work and go.sum",
            "It installs a new version of the Go compiler"
          ],
          answer: 1,
          explain: "go work sync writes the minimal versions selected across all workspace modules back into the individual go.mod files so each module stays consistent even with GOWORK=off."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Auto-discover modules with go work use -r & edit",
            body: "In a multi-module repository, <code>go work use -r .</code> recursively scans subdirectories and adds every module containing a <code>go.mod</code>. Use <code>go work edit</code> to add/drop modules or apply a temporary fork <code>replace</code> without touching individual <code>go.mod</code> files.",
            callout: { tone: "tip", title: "Find the active workspace", text: "Ever surprised why Go picks a local folder? Run `go env GOWORK`—Go walks up parent directories looking for the nearest go.work file." },
            code: `# Recursively register all nested modules:
$ go work init
$ go work use -r .

# Add/drop a module or apply a workspace-only replace:
$ go work edit -dropuse=./old-service
$ go work edit -replace=github.com/acme/fork=../fork

# Check which go.work file is currently active:
$ go env GOWORK`,
            activeLines: [3, 6, 7, 10],
            runtimeBadge: "go work edit",
            viz: [
              {
                type: "flow",
                title: "Go walks upward to locate go.work",
                nodes: [
                  { label: "repo/services/api", state: "" },
                  { label: "repo/go.work ✓", state: "active" },
                  { label: "overrides require", state: "active" }
                ]
              }
            ],
            status: { text: "workspace", tone: "ok" },
            card: { title: "Override per command", text: "Use `GOWORK=/path/to/go.work` to test against another workspace, or `GOWORK=off` to ignore all workspaces completely." }
          },
          {
            tag: "CONCEPT",
            title: "Unified MVS & go work sync",
            body: "When multiple modules live in one workspace, Go merges every module’s <code>require</code> list into a <strong>single</strong> MVS build list. Running <code>go work sync</code> pushes those unified versions back into each module’s <code>go.mod</code> so standalone builds match workspace builds.",
            callout: { tone: "amber", title: "Why sync matters", text: "Without go work sync, tests can pass inside the workspace (using v1.6.0 from ./worker) and break in CI where ./api only lists v1.3.0!" },
            code: `// Workspace merges requirements across all modules:
//   ./api     requires uuid v1.3.0
//   ./worker  requires uuid v1.6.0
//   workspace MVS uses: uuid v1.6.0 for BOTH!

# Push unified versions back to each go.mod:
$ go work sync

# Verify standalone CI behavior afterward:
$ GOWORK=off go test ./...`,
            activeLines: [4, 7, 10],
            runtimeBadge: "unified MVS",
            viz: [
              {
                type: "mem",
                title: "Before vs after go work sync",
                items: [
                  { name: "./api (before)", type: "go.mod", value: "uuid v1.3.0", state: "changed" },
                  { name: "./worker", type: "go.mod", value: "uuid v1.6.0", state: "new" },
                  { name: "./api (synced)", type: "after sync", value: "uuid v1.6.0 ✓", state: "new" }
                ]
              }
            ],
            status: { text: "synced", tone: "ok" },
            card: { title: "go.work.sum", text: "When workspace modules need extra transitive checksums not yet in individual go.sum files, Go records them in go.work.sum." }
          },
          {
            tag: "WATCH OUT",
            title: "Docker, CI & go work vendor",
            body: "Go 1.22+ supports <code>go work vendor</code> to vendor all workspace dependencies into a single root <code>./vendor/</code> folder for offline multi-module builds. In Dockerfiles, remember that copying only <code>./api/go.mod</code> won’t match a local workspace unless <code>go.work</code> (or released tags) are handled explicitly.",
            callout: { tone: "warn", title: "Classic container failure", text: "If `go build` works on your laptop and fails with `module not found` in Docker, check `go env GOWORK`—your laptop may be using a sibling folder via go.work!" },
            code: `# Vendor all workspace modules into root ./vendor/ (Go 1.22+):
$ go work vendor

# Build offline inside the workspace:
$ go build -mod=vendor ./api/...

# In CI/Docker for a single service, disable workspaces explicitly:
$ GOWORK=off go test ./...`,
            activeLines: [2, 5, 8],
            runtimeBadge: "go work vendor",
            viz: [
              {
                type: "flow",
                title: "Multi-module offline build",
                nodes: [
                  { label: "go.work", state: "" },
                  { label: "go work vendor", state: "active" },
                  { label: "root ./vendor/", state: "active" },
                  { label: "offline build ✓", state: "active" }
                ]
              }
            ],
            status: { text: "verified", tone: "ok" },
            card: { title: "Go version rule", text: "The `go` line in go.work must be >= the highest `go` line among all modules listed in its `use` block." }
          }
        ]
      },
      {
        id: "private-proxy",
        title: "GOPROXY, Checksum DB & Private Repos",
        subtitle: "Understand how Go downloads modules securely and configure GOPRIVATE for company code.",
        keywords: ["GOPROXY", "GOSUMDB", "GOPRIVATE", "GONOPROXY", "private", "mirror", "proxy.golang.org", "replace", "retract"],
        quiz: {
          q: "What does setting `GOPRIVATE=github.com/acme/*` configure automatically?",
          options: [
            "It encrypts all Go source files on disk",
            "It tells Go to bypass both the public GOPROXY and GOSUMDB for matching module paths",
            "It makes your GitHub repo public",
            "It disables go test -race"
          ],
          answer: 1,
          explain: "GOPRIVATE acts as a shortcut setting both GONOPROXY and GONOSUMDB so private company module paths are never sent to public proxy or checksum servers."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "How Go fetches & verifies public modules",
            body: "By default, <code>go get</code> downloads immutable zipped modules from <code>proxy.golang.org</code> and verifies their hashes against the transparent append-only log at <code>sum.golang.org</code>.",
            callout: { tone: "tip", title: "Fast & tamper-evident", text: "Even if a maintainer deletes or force-pushes a GitHub tag, the cached proxy copy keeps your builds alive." },
            code: `# Inspect your module proxy settings:
$ go env GOPROXY GOSUMDB GOPRIVATE

GOPROXY="https://proxy.golang.org,direct"
GOSUMDB="sum.golang.org"
GOPRIVATE=""`,
            activeLines: [4, 5],
            runtimeBadge: "proxy + sumdb",
            viz: [
              {
                type: "flow",
                title: "Public module fetch flow",
                nodes: [
                  { label: "go get", state: "" },
                  { label: "proxy.golang.org", state: "active" },
                  { label: "sum.golang.org ✓", state: "active" },
                  { label: "GOMODCACHE", state: "" }
                ]
              }
            ],
            status: { text: "verified", tone: "ok" },
            card: { title: "Where are modules cached?", text: "Run `go env GOMODCACHE` to inspect the shared local cache directory used across all your Go projects." }
          },
          {
            tag: "PATTERN",
            title: "Configure GOPRIVATE for internal repos",
            body: "For private GitHub/GitLab modules, set <code>GOPRIVATE</code> so Go fetches directly via your SSH/token Git credentials without leaking internal module names to public servers.",
            callout: { tone: "warn", title: "Docker private builds", text: "Use BuildKit secret mounts (`--mount=type=secret`) for Git tokens—never bake SSH keys or tokens into Dockerfile ENV/ARG layers!" },
            code: `# Bypass public proxy & sumdb for private modules:
$ go env -w GOPRIVATE="github.com/acme/*"

# Optional Git HTTPS rewrite when using a CI token:
$ git config --global \\
    url."https://x-access-token:\${TOKEN}@github.com/".insteadOf \\
    "https://github.com/"`,
            activeLines: [2, 5, 6],
            runtimeBadge: "GOPRIVATE",
            viz: [
              {
                type: "flow",
                title: "Private module fetch flow",
                nodes: [
                  { label: "github.com/acme/auth", state: "active" },
                  { label: "matches GOPRIVATE", state: "active" },
                  { label: "direct git fetch ✓", state: "active" }
                ]
              }
            ],
            status: { text: "private", tone: "ok" },
            card: { title: "GONOPROXY / GONOSUMDB", text: "If your company runs an internal Athens/Artifactory proxy, set GOPROXY to it and customize GONOSUMDB separately." }
          }
        ]
      },
      {
        id: "mod-maintenance",
        title: "Upgrading, go mod why & Vendoring",
        subtitle: "Inspect why a package is in your graph, safely apply patch updates, and vendor for offline builds.",
        keywords: ["go mod why", "go mod vendor", "go mod verify", "upgrade", "replace", "retract", "offline", "patch"],
        quiz: {
          q: "Which command shows the exact import chain explaining why a transitive module appears in `go.mod`?",
          options: [
            "go fmt -why",
            "go mod why -m <module>",
            "go doc -graph",
            "go env WHY"
          ],
          answer: 1,
          explain: "go mod why -m prints the shortest dependency path from your main module to the specified transitive dependency."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Inspect & upgrade dependencies safely",
            body: "Check available updates with <code>go list -m -u all</code>, trace unexpected transitive deps using <code>go mod why -m</code>, apply low-risk patch upgrades with <code>go get -u=patch</code>, and verify integrity with <code>go mod verify</code>.",
            callout: { tone: "tip", title: "Always re-run tidy & tests", text: "After any upgrade, run `go mod tidy`, `go test -race ./...`, and `govulncheck ./...` together." },
            code: `# 1. See available minor/patch updates:
$ go list -m -u all

# 2. Ask why a module is in your graph:
$ go mod why -m golang.org/x/text

# 3. Apply patch-only upgrades (safer than -u):
$ go get -u=patch ./...

# 4. Verify local cache matches go.sum:
$ go mod verify`,
            activeLines: [2, 5, 8, 11],
            runtimeBadge: "maintenance",
            viz: [
              {
                type: "mem",
                title: "Useful go.mod directives",
                items: [
                  { name: "replace", type: "override", value: "swap fork / local path", state: "changed" },
                  { name: "retract", type: "library author", value: "warn off broken tags", state: "new" },
                  { name: "exclude", type: "rare", value: "skip single bad version" },
                  { name: "toolchain", type: "pin", value: "exact Go compiler", state: "new" }
                ]
              }
            ],
            status: { text: "healthy", tone: "ok" },
            card: { title: "Reproducible patch bumps", text: "Use `go get -u=patch` before jumping to broader `go get -u` minor upgrades so diffs stay small and easy to review." }
          },
          {
            tag: "PATTERN",
            title: "Offline / hermetic builds with go mod vendor",
            body: "<code>go mod vendor</code> copies every required dependency source file into <code>./vendor/</code> so CI or air-gapped environments can build with zero network access.",
            callout: { tone: "amber", title: "Keep vendor in sync", text: "Whenever go.mod changes, re-run `go mod vendor`—otherwise Go detects mismatch and refuses to build with `-mod=vendor`." },
            code: `# Copy all dependency sources into ./vendor/:
$ go mod vendor

# Build strictly offline using ./vendor/:
$ go build -mod=vendor ./...
$ go test -mod=vendor ./...`,
            activeLines: [2, 5, 6],
            runtimeBadge: "-mod=vendor",
            viz: [
              {
                type: "flow",
                title: "Air-gapped build flow",
                nodes: [
                  { label: "go mod vendor", state: "" },
                  { label: "./vendor/ committed", state: "active" },
                  { label: "go build -mod=vendor ✓", state: "active" }
                ]
              }
            ],
            status: { text: "offline ok", tone: "ok" },
            card: { title: "Note for apps vs libraries", text: "Vendoring is sometimes used for critical production binaries or offline builds—never vendor dependencies inside reusable Go libraries." }
          }
        ]
      }
    ]
  }
];
