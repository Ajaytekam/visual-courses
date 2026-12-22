export const chaptersPart1 = [
  {
    n: "01",
    title: "Workflow Anatomy & Triggers",
    lessons: [
      {
        id: "hello",
        title: "First Workflow & Event Triggers",
        subtitle: "YAML workflows in .github/workflows/ respond to repository webhook events",
        lab: { kind: "event" },
        quiz: {
          q: "Where do GitHub Actions discover runnable workflow YAML files?",
          options: [
            "At the root CI.yml file of the repository",
            "Under .github/workflows/*.yml or *.yaml on the default/triggering ref",
            "Inside .github/actions/*.yml"
          ],
          answer: 1,
          explain: "Workflows always live directly inside .github/workflows/ (subdirectories are ignored); .github/actions/ stores reusable composite or JS actions."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "on: binds events, jobs: allocates ephemeral VMs",
            body: "Every workflow declares <strong>what webhook starts it</strong> (<code>on:</code>), <strong>least-privilege token scopes</strong> (<code>permissions:</code>), and one or more <strong>jobs</strong> that run in fresh VMs.",
            file: ".github/workflows/ci.yml",
            code: `name: CI Pipeline
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  greet:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Checkout source
        uses: actions/checkout@v4
      - name: Inspect trigger context
        run: |
          printf "event=%s ref=%s\\n" "\${{ github.event_name }}" "\${{ github.ref_name }}"
          printf "actor=%s sha=%s\\n" "\${{ github.actor }}" "\${{ github.sha }}"`,
            activeLines: [2, 3, 5, 9, 13, 14],
            runtimeTitle: "Event Trigger & VM Dispatch",
            runtimeBadge: "push / PR",
            viz: [
              {
                type: "ptr",
                title: "GitHub Webhook -> Runner VM",
                from: { name: "Webhook Event", type: "on:", value: "push (main) / pull_request" },
                to: { name: "greet job", type: "ubuntu-latest", value: "GITHUB_TOKEN (contents:read)", changed: true }
              },
              {
                type: "mem",
                title: "Workflow Contract",
                items: [
                  { name: "permissions", type: "GITHUB_TOKEN", value: "contents: read", state: "ok" },
                  { name: "timeout-minutes", type: "safety cap", value: "10m (not default 360m)", state: "ok" }
                ]
              }
            ],
            callout: {
              tone: "tip",
              title: "Explicit permissions + timeout-minutes",
              text: "Default GITHUB_TOKEN scopes vary by org settings and jobs default to a 360-minute (6h) timeout. Always pin both explicitly."
            }
          },
          {
            tag: "OUTPUT",
            title: "Toggle Live Event Lab or Simulate in WASM",
            body: "Click the <strong>Live Lab</strong> pills above to switch <code>github.event_name</code>, or click <strong>▶ Simulate</strong> to parse the YAML and execute the shell step inside WebAssembly.",
            file: ".github/workflows/ci.yml",
            code: `name: CI Pipeline
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  greet:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Checkout source
        uses: actions/checkout@v4
      - name: Inspect trigger context
        run: |
          printf "event=%s ref=%s\\n" "\${{ github.event_name }}" "\${{ github.ref_name }}"
          printf "actor=%s sha=%s\\n" "\${{ github.actor }}" "\${{ github.sha }}"`,
            okLines: [17, 19, 20],
            runtimeTitle: "Step Execution",
            runtimeBadge: "bash",
            viz: [
              {
                type: "flow",
                title: "Job Execution Flow",
                nodes: [
                  { label: "on: push", state: "is-done" },
                  { label: "actions/checkout@v4", state: "is-done" },
                  { label: "printf context", state: "is-active" },
                  { label: "exit 0 ✓", state: "is-done" }
                ]
              }
            ],
            stdout: "Wave 1 · ▶ greet [ubuntu-latest]\n  ✓ Checkout source (actions/checkout@v4)\n  ✓ Inspect trigger context\n      event=push ref=main\n      actor=developer sha=a1b2c3d\n",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      },
      {
        id: "runners",
        title: "Runners, Jobs & Steps",
        subtitle: "Jobs run in parallel on separate VMs; steps run sequentially on one VM",
        quiz: {
          q: "Can step 2 in Job A read local files created on disk by step 1 in Job B?",
          options: [
            "Yes, all jobs share the same runner disk",
            "No—each job gets a brand-new runner VM; share via artifacts or caches",
            "Only if both jobs use runs-on: ubuntu-latest"
          ],
          answer: 1,
          explain: "Steps inside one job share $GITHUB_WORKSPACE and filesystem state. Distinct jobs run on isolated ephemeral VMs."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Jobs are isolated VMs; steps share $GITHUB_WORKSPACE",
            body: "Files written in Step 1 remain visible in Step 2 of the <em>same</em> job. Two jobs without <code>needs:</code> launch simultaneously on independent hosts.",
            file: ".github/workflows/runners.yml",
            code: `name: Jobs vs Steps
on: [push]
permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    defaults:
      run:
        shell: bash
    steps:
      - id: prep
        name: Produce local step output
        run: |
          echo "version=v1.4.0" >> "$GITHUB_OUTPUT"
      - name: Read within same runner VM
        run: |
          ver="\${{ steps.prep.outputs.version }}"
          printf "shared workspace version=%s\\n" "$ver"

  lint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Independent runner VM
        run: echo "lint checks running in parallel with build"`,
            activeLines: [7, 15, 19, 23],
            runtimeTitle: "Runner Isolation Model",
            runtimeBadge: "2 VMs in Wave 1",
            viz: [
              {
                type: "lanes",
                title: "Parallel Job VMs",
                lanes: [
                  { name: "VM 1 · build", blocks: [{ label: "step 1 write", tone: "b" }, { label: "step 2 read same disk", tone: "g" }] },
                  { name: "VM 2 · lint", blocks: [{ label: "step 1 parallel check", tone: "b" }] }
                ]
              }
            ],
            stdout: "Wave 1 · ▶ build [ubuntu-latest]\n  ✓ Produce local artifact\n  ✓ Read within same runner VM\n      shared workspace version=v1.4.0\nWave 1 · ▶ lint [ubuntu-latest]\n  ✓ Independent runner VM\n      lint checks running in parallel with build\n",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      },
      {
        id: "events-filter",
        title: "Event Filtering, Concurrency & Cancel",
        subtitle: "Skip noisy doc-only triggers and cancel superseded PR runs automatically",
        quiz: {
          q: "What happens when a contributor pushes 3 rapid commits to PR #42 with cancel-in-progress: true?",
          options: [
            "All 3 workflows run to completion simultaneously",
            "Previous pending/in-progress runs in the same concurrency group are cancelled immediately",
            "GitHub merges the 3 commits into one commit automatically"
          ],
          answer: 1,
          explain: "Setting concurrency.group to the workflow + ref and cancel-in-progress: true cancels stale PR runs, cutting queue times and runner waste."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Cancel stale PR runs, NEVER cancel production deploys",
            body: "Use <code>paths-ignore</code> to avoid CI on Markdown edits, and enable <code>cancel-in-progress</code> only on PR branches—never mid-deployment.",
            file: ".github/workflows/concurrency.yml",
            code: `name: Smart Trigger & Concurrency
on:
  pull_request:
    branches: [main]
    paths-ignore:
      - "docs/**"
      - "*.md"

permissions:
  contents: read

concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: \${{ github.ref != 'refs/heads/main' }}

jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: |
          printf "group=%s-%s\\n" "\${{ github.workflow }}" "\${{ github.ref }}"
          echo "queued cleanly without stale duplicate runs"`,
            okLines: [5, 12, 13, 14],
            runtimeTitle: "Concurrency Queue",
            runtimeBadge: "cancel-in-progress",
            viz: [
              {
                type: "flow",
                title: "Same PR Concurrency Group",
                nodes: [
                  { label: "commit #1 (running)", state: "is-dim" },
                  { label: "commit #2 pushed", state: "is-active" },
                  { label: "#1 cancelled · #2 runs ✓", state: "is-done" }
                ]
              }
            ],
            stdout: "Wave 1 · ▶ verify [ubuntu-latest]\n  ✓ Run step 1\n      group=Smart Trigger & Concurrency-refs/heads/main\n      queued cleanly without stale duplicate runs\n",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Contexts, Expressions & Shell Steps",
    lessons: [
      {
        id: "contexts",
        title: "github, env, vars & secrets Contexts",
        subtitle: "Precedence rules for environment variables and automatic log masking",
        quiz: {
          q: "When workflow env, job env, and step env all define PORT, which value wins inside the step?",
          options: [
            "Workflow env",
            "Job env",
            "Step env (narrowest scope always wins)"
          ],
          answer: 2,
          explain: "GitHub Actions merges env maps with step > job > workflow precedence."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Scope narrowing: Workflow -> Job -> Step",
            body: "<code>vars.*</code> stores non-sensitive org/repo config, while <code>secrets.*</code> redacts values in logs. Explicit <code>env:</code> blocks override outer scopes predictably.",
            file: ".github/workflows/contexts.yml",
            code: `name: Context Precedence
on: [push]
permissions:
  contents: read

env:
  SERVICE_ENV: staging
  LOG_LEVEL: info

jobs:
  inspect:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    env:
      LOG_LEVEL: debug
    steps:
      - name: Print merged env
        env:
          LOG_LEVEL: trace
        run: |
          printf "SERVICE_ENV=%s LOG_LEVEL=%s\\n" "$SERVICE_ENV" "$LOG_LEVEL"`,
            activeLines: [7, 8, 15, 19, 21],
            runtimeTitle: "Env Merge Stack",
            runtimeBadge: "step > job > workflow",
            viz: [
              {
                type: "stack",
                title: "Environment Variable Resolution",
                items: [
                  { label: "step.env.LOG_LEVEL = trace", meta: "wins ✓", state: "ok" },
                  { label: "job.env.LOG_LEVEL = debug", meta: "overridden", state: "muted" },
                  { label: "workflow.env.LOG_LEVEL = info", meta: "overridden", state: "muted" }
                ]
              }
            ],
            stdout: "Wave 1 · ▶ inspect [ubuntu-latest]\n  ✓ Print merged env\n      SERVICE_ENV=staging LOG_LEVEL=trace\n",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      },
      {
        id: "outputs",
        title: "$GITHUB_OUTPUT, $GITHUB_ENV & Job Outputs",
        subtitle: "Modern file-based commands replace deprecated ::set-output",
        quiz: {
          q: "Why did GitHub deprecate ::set-output stdout commands in favor of writing to $GITHUB_OUTPUT?",
          options: [
            "Writing to $GITHUB_OUTPUT avoids stdout log injection attacks from untrusted tool output",
            "::set-output only worked on macOS runners",
            "$GITHUB_OUTPUT automatically encrypts values in git"
          ],
          answer: 0,
          explain: "Any dependency printing untrusted text to stdout could spoof ::set-output commands; $GITHUB_OUTPUT is an explicit file descriptor."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Emit step output -> map to job outputs -> consume in needs",
            body: "Append <code>key=value</code> to <code>$GITHUB_OUTPUT</code>, expose it at the job level via <code>outputs:</code>, and read <code>needs.&lt;job&gt;.outputs.&lt;key&gt;</code> downstream.",
            file: ".github/workflows/outputs.yml",
            code: `name: Cross-Job Outputs
on: [push]
permissions:
  contents: read

jobs:
  meta:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      version: \${{ steps.ver.outputs.tag }}
    steps:
      - id: ver
        name: Compute version tag
        run: |
          echo "tag=v2.8.0" >> "$GITHUB_OUTPUT"

  publish:
    needs: meta
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Consume upstream output
        run: |
          printf "publishing version=%s\\n" "\${{ needs.meta.outputs.version }}"`,
            activeLines: [10, 11, 13, 16, 19, 25],
            runtimeTitle: "Output Propagation",
            runtimeBadge: "GITHUB_OUTPUT",
            viz: [
              {
                type: "flow",
                title: "Step -> Job -> Downstream Job",
                nodes: [
                  { label: "steps.ver.outputs.tag", state: "is-done" },
                  { label: "meta.outputs.version", state: "is-active" },
                  { label: "needs.meta.outputs.version", state: "is-done" }
                ]
              }
            ],
            stdout: "Wave 1 · ▶ meta [ubuntu-latest]\n  ✓ Compute version tag\n\nWave 2 · ▶ publish [ubuntu-latest]\n  ✓ Consume upstream output\n      publishing version=v2.8.0\n",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      },
      {
        id: "conditionals",
        title: "Expressions, if: & Status Functions",
        subtitle: "Guard cleanup and notification steps with success(), failure(), and always()",
        quiz: {
          q: "What happens if a cleanup step uses `if: always()` instead of default `success()`?",
          options: [
            "It only runs when all prior steps succeeded",
            "It runs even if previous steps failed or were cancelled (except hard runner kill)",
            "It forces the job exit code to become 0 even after failures"
          ],
          answer: 1,
          explain: "`always()` ensures diagnostics or teardown still execute on failure without masking the failed job status."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Branch safely on ref and prior step status",
            body: "Top-level <code>if:</code> expressions omit <code>\${{ }}</code> automatically, though explicit expressions keep conditions clear across jobs and steps.",
            file: ".github/workflows/conditionals.yml",
            code: `name: Conditional Execution
on: [push]
permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Run unit suite
        run: echo "suite passed cleanly"
      - name: Failure log dump
        if: failure()
        run: echo "diagnostics dumped only on failure"
      - name: Guaranteed cleanup
        if: always()
        run: echo "temporary files cleaned up"

  deploy_preview:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: echo "main branch verified -> preview updated"`,
            activeLines: [13, 14, 16, 17, 22],
            runtimeTitle: "Status Check Evaluation",
            runtimeBadge: "if: guards",
            viz: [
              {
                type: "map",
                title: "Evaluated Step Guards",
                entries: [
                  { k: "Run unit suite", v: "ran (success)", state: "ok" },
                  { k: "if: failure()", v: "skipped ✓", state: "muted" },
                  { k: "if: always()", v: "ran ✓", state: "ok" },
                  { k: "deploy_preview", v: "main -> ran ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Wave 1 · ▶ test [ubuntu-latest]\n  ✓ Run unit suite\n      suite passed cleanly\n  - Failure log dump (skipped by if: failure())\n  ✓ Guaranteed cleanup\n      temporary files cleaned up\n\nWave 2 · ▶ deploy_preview [ubuntu-latest]\n  ✓ Run step 1\n      main branch verified -> preview updated\n",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "DAGs, Artifacts & Dependency Caching",
    lessons: [
      {
        id: "dag-needs",
        title: "Job DAGs with needs & Fan-In/Out",
        subtitle: "Wave-based topological scheduling across lint, test, build, and deploy",
        quiz: {
          q: "In a DAG where package has `needs: [lint, unit]`, when does package start?",
          options: [
            "Immediately after lint passes, while unit runs",
            "Only after BOTH lint and unit succeed",
            "After either lint or unit finishes regardless of pass/fail"
          ],
          answer: 1,
          explain: "By default every job has an implicit success() condition over all jobs listed in its `needs:` array."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Topological waves maximize CI throughput",
            body: "Independent checks (<code>lint</code>, <code>unit</code>) run in Wave 1. Downstream packaging waits in Wave 2 via <code>needs: [lint, unit]</code>, followed by deployment in Wave 3.",
            file: ".github/workflows/dag.yml",
            code: `name: Build & Deploy DAG
on: [push]
permissions:
  contents: read

jobs:
  lint:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: echo "lint ok"

  unit:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: echo "unit suite ok"

  package:
    needs: [lint, unit]
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: echo "built release bundle"

  deploy:
    needs: package
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: echo "deployed verified release"`,
            activeLines: [7, 13, 20, 27],
            runtimeTitle: "Topological Execution Waves",
            runtimeBadge: "3 waves · 4 jobs",
            viz: [
              {
                type: "lanes",
                title: "Scheduler Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "lint", tone: "g" }, { label: "unit", tone: "b" }] },
                  { name: "Wave 2", blocks: [{ label: "package (needs: lint+unit)", tone: "o" }] },
                  { name: "Wave 3", blocks: [{ label: "deploy (needs: package)", tone: "g" }] }
                ]
              }
            ],
            stdout: "Wave 1 · lint & unit -> Wave 2 · package -> Wave 3 · deploy",
            status: { text: "workflow ok", tone: "ok" }
          }
        ]
      },
      {
        id: "cache",
        title: "actions/cache@v4 & Cache Keys",
        subtitle: "Immutable hashFiles() keys with ordered restore-keys prefix fallbacks",
        quiz: {
          q: "Why are GitHub Actions cache entries immutable once written for a key?",
          options: [
            "To prevent race conditions across concurrent builds and preserve reproducibility",
            "Because caches can never expire",
            "Because only admins can read cache entries"
          ],
          answer: 0,
          explain: "Cache keys are write-once; hashing lockfiles (like hashFiles('**/go.sum')) automatically rotates keys whenever dependencies change."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Exact hash match first, then restore-keys prefix fallback",
            body: "If <code>go.sum</code> changes, the exact key misses, <code>restore-keys</code> warms 95% of modules from the closest prior build, and post-job saves the new key.",
            file: ".github/workflows/cache.yml",
            code: `name: Dependency Caching
on: [push]
permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - name: Restore Go module cache
        id: cache-go
        uses: actions/cache@v4
        with:
          path: ~/go/pkg/mod
          key: \${{ runner.os }}-go-\${{ hashFiles('**/go.sum') }}
          restore-keys: |
            \${{ runner.os }}-go-
      - name: Report cache outcome
        run: echo "build running with warmed module cache"`,
            activeLines: [14, 16, 17, 18, 19],
            runtimeTitle: "Cache Lookup Tiers",
            runtimeBadge: "hit / fallback",
            viz: [
              {
                type: "flow",
                title: "Cache Resolution Order",
                nodes: [
                  { label: "1. Exact key match?", state: "is-active" },
                  { label: "2. restore-keys prefix", state: "is-done" },
                  { label: "3. Save new key on exit 0", state: "is-done" }
                ]
              }
            ],
            callout: {
              tone: "tip",
              title: "PR Cache Isolation",
              text: "Fork PRs can read caches created on the base branch (main), but writes stay scoped to the PR branch so untrusted PRs cannot poison main's cache."
            }
          }
        ]
      },
      {
        id: "artifacts",
        title: "Uploading & Downloading Build Artifacts",
        subtitle: "Build once, then download the compiled binary across test and release jobs",
        quiz: {
          q: "What is the key difference between caches and workflow artifacts?",
          options: [
            "Artifacts persist outputs from a specific workflow run for downstream jobs or user download; caches accelerate repeated runs",
            "Caches are downloadable from the GitHub Releases page",
            "Artifacts expire immediately when the producing step ends"
          ],
          answer: 0,
          explain: "Artifacts attach binaries, test reports, or SBOMs to a specific workflow run; caches speed up dependencies across different runs."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build binary once, verify & release without rebuilding",
            body: "<code>actions/upload-artifact@v4</code> uses immutable ZIP uploads that are 10× faster than v3. Set <code>retention-days</code> to avoid unnecessary storage billing.",
            file: ".github/workflows/artifacts.yml",
            code: `name: Build Once Artifacts
on: [push]
permissions:
  contents: read

jobs:
  compile:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - run: echo "compiled ./dist/server"
      - uses: actions/upload-artifact@v4
        with:
          name: server-binary
          path: dist/server
          retention-days: 7
          if-no-files-found: error

  verify:
    needs: compile
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/download-artifact@v4
        with:
          name: server-binary
          path: ./bin
      - run: echo "smoke tested ./bin/server"`,
            activeLines: [13, 15, 17, 18, 25],
            runtimeTitle: "Artifact Handoff",
            runtimeBadge: "upload -> download",
            viz: [
              {
                type: "ptr",
                title: "Immutable Run Storage",
                from: { name: "compile job", type: "upload@v4", value: "server-binary (7d)" },
                to: { name: "verify job", type: "download@v4", value: "./bin/server ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "04",
    title: "Strategy Matrix & Containers",
    lessons: [
      {
        id: "matrix",
        title: "strategy.matrix, include, exclude & fail-fast",
        subtitle: "Fan out OS and toolchain versions dynamically from one job definition",
        lab: { kind: "matrix" },
        quiz: {
          q: "If matrix defines `os: [ubuntu-latest, macos-latest]` and `go: ['1.24', '1.25']` with 1 `exclude`, how many jobs run?",
          options: ["4 jobs", "3 jobs", "2 jobs"],
          answer: 1,
          explain: "The Cartesian product is 2 × 2 = 4 combinations, minus 1 excluded combination = 3 matrix legs."
        },
        steps: [
          {
            tag: "CODE",
            title: "Cartesian expansion with exclude & include",
            body: "Click the <strong>Live Lab</strong> toggle to compare <code>fail-fast: true</code> vs <code>false</code>, or hit <strong>▶ Simulate</strong> to watch WASM expand every combination.",
            file: ".github/workflows/matrix.yml",
            code: `name: Cross-Platform Matrix
on: [push]
permissions:
  contents: read

jobs:
  test:
    runs-on: \${{ matrix.os }}
    timeout-minutes: 15
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, macos-latest]
        go: ["1.24", "1.25"]
        exclude:
          - os: macos-latest
            go: "1.24"
        include:
          - os: ubuntu-latest
            go: "1.25"
            race: "-race"
    steps:
      - uses: actions/checkout@v4
      - name: Run matrix target
        run: |
          printf "testing os=%s go=%s flags=%s\\n" "\${{ matrix.os }}" "\${{ matrix.go }}" "\${{ matrix.race }}"`,
            activeLines: [10, 11, 13, 14, 15, 18],
            runtimeTitle: "Expanded Matrix Legs",
            runtimeBadge: "4 total combinations",
            viz: [
              {
                type: "map",
                title: "Expanded strategy.matrix",
                entries: [
                  { k: "ubuntu-latest × 1.24", v: "ran", state: "ok" },
                  { k: "ubuntu-latest × 1.25", v: "ran (+race)", state: "ok" },
                  { k: "macos-latest × 1.24", v: "excluded ✕", state: "muted" },
                  { k: "macos-latest × 1.25", v: "ran", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "services",
        title: "Service Containers & Job containers",
        subtitle: "Spin up ephemeral Postgres/Redis sidecars with health checks for integration tests",
        quiz: {
          q: "When running a step directly on the VM host (not in a job `container:`) alongside a `services: postgres` container mapping `5432:5432`, what hostname reaches Postgres?",
          options: [
            "postgres",
            "localhost",
            "10.0.0.1"
          ],
          answer: 1,
          explain: "Steps on the host VM reach mapped service ports at localhost:<hostPort>; steps inside a Docker `container:` share a bridge network and use the service key name (postgres)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Health-checked service sidecars prevent flaky startup races",
            body: "Configure <code>--health-cmd</code> options on Postgres or Redis so Actions waits for readiness before starting your first step.",
            file: ".github/workflows/services.yml",
            code: `name: Integration Service Sidecar
on: [push]
permissions:
  contents: read

jobs:
  integration:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_PASSWORD: ci_test_password
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    steps:
      - uses: actions/checkout@v4
      - name: Run DB suite
        run: echo "connected to healthy postgres:16-alpine on localhost:5432"`,
            activeLines: [10, 11, 15, 17],
            runtimeTitle: "Runner Network Topology",
            runtimeBadge: "localhost:5432",
            viz: [
              {
                type: "ptr",
                title: "Runner VM <-> Service Sidecar",
                from: { name: "Step Process", type: "host VM", value: "localhost:5432" },
                to: { name: "postgres:16-alpine", type: "healthy ✓", value: "port 5432 bridged", changed: true }
              }
            ]
          }
        ]
      }
    ]
  }
];
