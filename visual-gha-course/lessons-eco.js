export const chaptersEco = [
  {
    n: "13",
    title: "Monorepo & Terraform GitOps",
    lessons: [
      {
        id: "monorepo-matrix",
        title: "Path-Scoped Monorepo Workflows",
        subtitle: "Isolate services cleanly while sharing org-wide templates & caches",
        quiz: {
          q: "How can a single monorepo prevent editing `/services/billing` from re-building `/services/web`?",
          options: [
            "Filter triggers with `on.push.paths: ['services/billing/**']` or compute a dynamic `matrix` from git diff",
            "Split every directory into separate GitHub accounts",
            "Use cron triggers only"
          ],
          answer: 0,
          explain: "Per-service workflows using `paths:` or a root `paths-filter` plan job keep builds proportional to what actually changed."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Per-service workflow scoped by paths + working-directory",
            body: "Set <code>defaults.run.working-directory</code> once at the job level instead of repeating <code>cd</code> in every step.",
            file: ".github/workflows/billing-ci.yml",
            code: `name: Billing Service CI
on:
  push:
    branches: [main]
    paths:
      - "services/billing/**"
      - ".github/workflows/billing-ci.yml"

permissions:
  contents: read

jobs:
  billing:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - name: Run service suite
        run: echo "services/billing tests & lint passed ✓"`,
            okLines: [5, 6, 7, 19],
            runtimeTitle: "Path Filter Routing",
            runtimeBadge: "monorepo-safe",
            viz: [
              {
                type: "map",
                title: "Diff Path Matching",
                entries: [
                  { k: "services/billing/tax.go", v: "triggers billing-ci ✓", state: "ok" },
                  { k: "services/web/App.tsx", v: "skipped by billing-ci", state: "muted" },
                  { k: "workflows/billing-ci.yml", v: "self-tests CI changes ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "terraform-pr",
        title: "Terraform Plan on PR + Serialized Apply",
        subtitle: "Never allow concurrent applies against the same remote state lock",
        quiz: {
          q: "Why should a Terraform apply workflow set `cancel-in-progress: false` inside its `concurrency:` group?",
          options: [
            "Cancelling an active `terraform apply` mid-flight risks partial infrastructure writes or stale DynamoDB/GCS locks",
            "cancel-in-progress: true skips authentication",
            "Terraform ignores concurrency blocks"
          ],
          answer: 0,
          explain: "Queueing (`cancel-in-progress: false`) ensures apply runs finish cleanly one-by-one without leaving orphaned state locks."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Plan on PR (read-only), Apply on main (queued + OIDC)",
            body: "Lock concurrency on the target state workspace with <code>cancel-in-progress: false</code> so simultaneous merges serialize smoothly.",
            file: ".github/workflows/terraform.yml",
            code: `name: Terraform GitOps
on:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write

concurrency:
  group: terraform-prod
  cancel-in-progress: false

jobs:
  apply:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - name: Serialized plan & apply
        run: echo "acquired OIDC creds -> verified plan -> applied cleanly ✓"`,
            okLines: [10, 11, 12, 18, 21],
            runtimeTitle: "Serialized IaC Queue",
            runtimeBadge: "no state corruption",
            viz: [
              {
                type: "flow",
                title: "Concurrency Queue (cancel-in-progress: false)",
                nodes: [
                  { label: "Apply #1 (running)", state: "is-active" },
                  { label: "Apply #2 (queued safely)", state: "is-done" },
                  { label: "State consistent ✓", state: "is-done" }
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
    title: "Go, Rust, Node & Python CI",
    lessons: [
      {
        id: "go-rust-ci",
        title: "Go & Rust Caching, Race Tests & Cross-Compile",
        subtitle: "Built-in setup-go caching + rust-cache patterns with strict vet/clippy gates",
        quiz: {
          q: "What caching behavior does `actions/setup-go@v5` provide automatically by default?",
          options: [
            "None—requires manual actions/cache",
            "Automatic module & build cache keyed on go.sum when `cache: true` (default when go.sum exists)",
            "Only caches stdlib"
          ],
          answer: 1,
          explain: "`actions/setup-go@v5` caches both GOMODCACHE and GOCACHE automatically when `go.sum` is present."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deterministic Go/Rust CI checks with race detection",
            body: "Run <code>go test -race ./...</code> / <code>cargo clippy -D warnings</code> after checking out cleanly and caching toolchains.",
            file: ".github/workflows/go-rust.yml",
            code: `name: Systems CI (Go + Rust)
on: [push, pull_request]
permissions:
  contents: read

jobs:
  go_suite:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with:
          go-version-file: go.mod
          cache: true
      - name: Vet & race suite
        run: echo "go vet + go test -race ./... passed ✓"

  rust_suite:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: Swatinem/rust-cache@v2
      - name: Clippy & tests
        run: echo "cargo clippy -- -D warnings && cargo test passed ✓"`,
            activeLines: [12, 14, 15, 24],
            runtimeTitle: "Ecosystem Toolchain Caching",
            runtimeBadge: "go.mod + Cargo.lock",
            viz: [
              {
                type: "lanes",
                title: "Parallel Systems Suites",
                lanes: [
                  { name: "Go 1.25", blocks: [{ label: "setup-go cache", tone: "g" }, { label: "go test -race", tone: "b" }] },
                  { name: "Rust", blocks: [{ label: "rust-cache@v2", tone: "g" }, { label: "clippy -D warnings", tone: "b" }] }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "node-python-ci",
        title: "Node & Python Lockfiles, Ruff & Vitest",
        subtitle: "Deterministic installs with npm ci and uv sync --frozen in CI",
        quiz: {
          q: "Why run `npm ci` (or `uv sync --frozen`) in GitHub Actions instead of `npm install`?",
          options: [
            "Enforces exact lockfile hashes cleanly and fails fast if package.json drifted out of sync",
            "`npm install` is banned on Linux",
            "`npm ci` skips running tests"
          ],
          answer: 0,
          explain: "Frozen lockfile installs guarantee reproducible dependency graphs and catch forgotten lockfile commits during PR review."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Frozen lockfiles + built-in setup-node cache",
            body: "Configure <code>cache: npm</code> inside <code>actions/setup-node@v4</code> and pass <code>--frozen</code> for fast deterministic Python/Node builds.",
            file: ".github/workflows/node-python.yml",
            code: `name: Web & Python CI
on: [pull_request]
permissions:
  contents: read

jobs:
  frontend:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"
      - run: echo "npm ci && npm run build && vitest run ✓"

  python_api:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: astral-sh/setup-uv@v4
        with:
          enable-cache: true
      - run: echo "uv sync --frozen && ruff check && pytest -q ✓"`,
            okLines: [12, 15, 22, 24],
            runtimeTitle: "Lockfile-Verified CI",
            runtimeBadge: "reproducible deps",
            viz: [
              {
                type: "mem",
                title: "CI Determinism Guards",
                items: [
                  { name: "npm ci", type: "package-lock.json", value: "exact SHA integrity ✓", state: "ok" },
                  { name: "uv --frozen", type: "uv.lock", value: "zero silent upgrades ✓", state: "ok" }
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
    title: "Custom Actions & WASM Lab",
    lessons: [
      {
        id: "js-action",
        title: "Reusable Custom Action Metadata (action.yml)",
        subtitle: "Design clean input/output contracts with branding icons and composite composition",
        quiz: {
          q: "What makes a composite action easier to maintain than copy-pasting 15-line bash steps across 12 workflows?",
          options: [
            "Typed inputs/outputs + single versioned source of truth under .github/actions/ or a dedicated repo",
            "Composite actions bypass runner timeouts",
            "Inputs become global environment variables automatically"
          ],
          answer: 0,
          explain: "Typed inputs (`inputs:`) and mapped `outputs:` give callers a self-documenting contract across every workflow."
        },
        steps: [
          {
            tag: "CODE",
            title: "Build a versioned composite check action",
            body: "Try editing the inputs/steps and clicking <strong>▶ Simulate</strong>: <code>gha.wasm</code> inspects <code>runs.using: composite</code> directly.",
            file: ".github/actions/policy-check/action.yml",
            code: `name: Release Readiness Check
description: Verify changelog and tag hygiene
inputs:
  release-tag:
    description: Git tag being released
    required: true
    default: "v1.0.0"
outputs:
  approved:
    description: Readiness status
    value: \${{ steps.gate.outputs.ok }}

runs:
  using: composite
  steps:
    - id: gate
      name: Validate semantic tag
      shell: bash
      run: |
        printf "validating tag=%s\\n" "\${{ inputs.release-tag }}"
        echo "ok=true" >> "$GITHUB_OUTPUT"`,
            activeLines: [3, 8, 14, 21],
            runtimeTitle: "Action Contract",
            runtimeBadge: "mode: action",
            viz: [
              {
                type: "ptr",
                title: "Caller Input -> Composite Output",
                from: { name: "inputs.release-tag", type: "string", value: "v1.0.0" },
                to: { name: "outputs.approved", type: "string", value: "true ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "action-wasm",
        title: "In-Browser Workflow & Action Simulator",
        subtitle: "How gha.wasm schedules DAG waves, expands matrices, and runs bash in WASM",
        quiz: {
          q: "Which Go packages power this course's in-browser GitHub Actions Simulator?",
          options: [
            "gopkg.in/yaml.v3 + custom DAG/matrix expander + mvdan.cc/sh/v3 bash interpreter",
            "Docker-in-Docker inside WebAssembly",
            "Node.js eval() only"
          ],
          answer: 0,
          explain: "Every YAML edit is parsed by yaml.v3, sorted into topological `needs:` waves, expanded across `strategy.matrix`, checked for script injection, and executed in mvdan.cc/sh/v3."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Inside gha.wasm: Parse -> Topology Sort -> Matrix -> Shell",
            body: "No external container or API call happens when you click <strong>▶ Simulate</strong>: the entire GitHub Actions execution engine lives inside a 7.2 MB Go WebAssembly worker.",
            file: ".github/workflows/wasm-lab.yml",
            code: `name: Local WASM Sandbox Lab
on: [push, pull_request]

permissions:
  contents: read

jobs:
  prep:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      sha_short: \${{ steps.tag.outputs.sha }}
    steps:
      - id: tag
        name: Compute build metadata
        run: |
          echo "sha=e4f89a2" >> "$GITHUB_OUTPUT"

  verify:
    needs: prep
    runs-on: \${{ matrix.os }}
    timeout-minutes: 5
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest]
    steps:
      - uses: actions/checkout@v4
      - name: Print matrix + upstream output
        run: |
          printf "os=%s build=%s\\n" "\${{ matrix.os }}" "\${{ needs.prep.outputs.sha_short }}"`,
            okLines: [12, 17, 20, 25, 30],
            runtimeTitle: "WASM Engine Pipeline",
            runtimeBadge: "gha.wasm (in-browser)",
            viz: [
              {
                type: "flow",
                title: "Web Worker WASM Execution Stage",
                nodes: [
                  { label: "yaml.v3 Unmarshal", state: "is-done" },
                  { label: "needs: Wave Sort", state: "is-done" },
                  { label: "Matrix Expand", state: "is-active" },
                  { label: "mvdan/sh + Lint ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
