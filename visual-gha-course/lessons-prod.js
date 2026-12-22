export const chaptersProd = [
  {
    n: "09",
    title: "Pull Request Security & Auto-Merge",
    lessons: [
      {
        id: "pr-target",
        title: "pull_request vs pull_request_target Trap",
        subtitle: "Why checking out fork PR HEAD inside pull_request_target leaks secrets",
        quiz: {
          q: "When is `pull_request_target` dangerous?",
          options: [
            "Whenever you run `actions/checkout` checking out `github.event.pull_request.head.sha` (untrusted fork code running with write tokens & secrets)",
            "When used without a matrix",
            "On private repositories only"
          ],
          answer: 0,
          explain: "`pull_request_target` runs in the base repo's privileged context. Checking out and running code/tests from the fork's PR head grants untrusted code access to secrets and write tokens."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Separate privileged PR metadata ops from untrusted code builds",
            body: "<code>pull_request</code> strips secrets and gives read-only tokens to forks. If you need <code>pull_request_target</code> to label PRs, <strong>never execute checked-out fork scripts</strong> in that workflow.",
            file: ".github/workflows/pr-safe.yml",
            code: `name: Safe PR Validation
on:
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  untrusted_pr_tests:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - name: Run sandboxed PR checks
        run: echo "pull_request runs with fork-safe read-only token ✓"`,
            okLines: [3, 7, 14, 16],
            runtimeTitle: "Fork Trust Boundary",
            runtimeBadge: "sandboxed PR",
            viz: [
              {
                type: "ptr",
                title: "Fork PR -> Safe Read-Only Context",
                from: { name: "Fork PR Code", type: "pull_request", value: "secrets hidden" },
                to: { name: "GITHUB_TOKEN", type: "read-only", value: "cannot push or approve ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "checks-gate",
        title: "Required Status Checks & Path Filtering",
        subtitle: "Use an aggregator ci-gate job so skipped path-filtered jobs don't stall PRs",
        quiz: {
          q: "Why do teams add a single `ci-gate` summary job in branch protection instead of requiring individual path-filtered jobs?",
          options: [
            "GitHub treats a skipped required check cleanly inside an aggregator using `always()`, avoiding forever-Pending PR blocks",
            "Branch protection only allows 1 job in a YAML file",
            "Skipped jobs automatically fail otherwise"
          ],
          answer: 0,
          explain: "A path-filtered job skipped on a doc change leaves a required check stuck in Pending unless an aggregator `ci-gate` job uses `if: always()` to inspect `needs.*.result`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "One branch-protection check name regardless of which paths changed",
            body: "Mark <code>ci-gate</code> as the sole required status check in branch rulesets. Check <code>needs.*.result</code> cleanly with <code>if: always()</code>.",
            file: ".github/workflows/ci-gate.yml",
            code: `name: Required Gate Pattern
on:
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  api_tests:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: echo "api suite passed"

  ui_tests:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: echo "ui suite passed"

  ci_gate:
    needs: [api_tests, ui_tests]
    if: always()
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Aggregate required results
        run: echo "all required suites ok or cleanly skipped ✓"`,
            okLines: [22, 23, 24, 29],
            runtimeTitle: "Aggregator Gate",
            runtimeBadge: "Branch Ruleset Target",
            viz: [
              {
                type: "flow",
                title: "Selective Fan-In Gate",
                nodes: [
                  { label: "api_tests (ok/skip)", state: "is-done" },
                  { label: "ui_tests (ok/skip)", state: "is-done" },
                  { label: "ci_gate ✓", state: "is-active" }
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
    title: "Release Engineering & Containers",
    lessons: [
      {
        id: "semver-release",
        title: "Tag Releases, Changelogs & Checksums",
        subtitle: "Automate immutable checksum generation on v* tags with contents: write",
        quiz: {
          q: "Which minimum token permission is required by `gh release create` to publish GitHub Release notes and upload assets?",
          options: [
            "contents: read",
            "contents: write",
            "id-token: write"
          ],
          answer: 1,
          explain: "Creating tags, releases, and attaching release binary assets requires `contents: write` scoped strictly to the release job."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Verify tag format + emit SHA-256 manifest before release upload",
            body: "Grant <code>contents: write</code> only to the release job triggered on version tags (<code>v*.*.*</code>), never on unreviewed PR runs.",
            file: ".github/workflows/release.yml",
            code: `name: Tag Release Train
on:
  push:
    tags: ["v*.*.*"]

permissions:
  contents: read

jobs:
  release:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@v4
      - name: Package & generate checksums
        run: |
          tag="\${{ github.ref_name }}"
          printf "packaged %s -> SHA256SUMS generated\\n" "$tag"`,
            okLines: [4, 13, 14, 19],
            runtimeTitle: "Signed Release Artifact Flow",
            runtimeBadge: "tags: v*",
            viz: [
              {
                type: "mem",
                title: "Release Outputs",
                items: [
                  { name: "app_linux_amd64.tar.gz", type: "tarball", value: "compiled + stripped", state: "ok" },
                  { name: "SHA256SUMS", type: "checksums", value: "verified by installers ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "multiarch-docker",
        title: "Multi-Arch Container Builds & GHA Cache",
        subtitle: "Use Buildx + type=gha layer caching and push images without Docker passwords via OIDC",
        quiz: {
          q: "What does `cache-from: type=gha` + `cache-to: type=gha,mode=max` store?",
          options: [
            "Only final runtime layers",
            "All intermediate multi-stage builder layers inside GitHub Actions Cache API",
            "Container secrets inside the image config"
          ],
          answer: 1,
          explain: "`mode=max` exports intermediate build stage layers (compilers, deps) to Actions cache so subsequent builds hit cached Go/Rust/Node layers."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build linux/amd64 + linux/arm64 images with Buildx cache",
            body: "Set <code>packages: write</code> scoped solely to the publish job so PR verification builds set <code>push: false</code> safely.",
            file: ".github/workflows/container.yml",
            code: `name: Multi-Arch Container
on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  docker:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - name: Simulate Buildx GHA cache push
        run: |
          echo "platforms=linux/amd64,linux/arm64 cache=type=gha,mode=max"
          echo "pushed ghcr.io/org/service:\${{ github.sha }}"`,
            okLines: [15, 18, 21, 22],
            runtimeTitle: "Multi-Arch Manifest List",
            runtimeBadge: "amd64 + arm64",
            viz: [
              {
                type: "ptr",
                title: "OCI Image Index -> Arch Manifests",
                from: { name: "ghcr.io/org/app", type: "manifest list", value: "multi-arch tag" },
                to: { name: "Buildx Layers", type: "type=gha", value: "amd64 + arm64 cached ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Cost, Speed & Concurrency Optimization",
    lessons: [
      {
        id: "fast-feedback",
        title: "Fail-Fast Pipelines & Test Sharding",
        subtitle: "Put 15-second lint/type checks in Wave 1 and shard heavy integration suites",
        quiz: {
          q: "Why run fast static checks BEFORE launching an expensive 8-leg matrix?",
          options: [
            "Syntax or lint failures abort immediately in 15s instead of burning 8 runner VMs",
            "Matrices cannot run in Wave 1",
            "GitHub charges extra for Wave 2 jobs"
          ],
          answer: 0,
          explain: "Pre-flight cheap validation (`needs: preflight`) protects runner minutes and gives developers sub-minute feedback on typos."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pre-flight lint gate -> parallel 4-way test shard matrix",
            body: "Every job keeps an explicit <code>timeout-minutes</code> so hung test containers never burn 6 hours of runner quota.",
            file: ".github/workflows/sharding.yml",
            code: `name: Fast Feedback & Sharding
on: [push]
permissions:
  contents: read

jobs:
  preflight:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: echo "fast fmt + lint passed in 12s ✓"

  integration_shard:
    needs: preflight
    runs-on: ubuntu-latest
    timeout-minutes: 15
    strategy:
      fail-fast: true
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      - run: printf "running integration shard %s of 4\\n" "\${{ matrix.shard }}"`,
            activeLines: [7, 14, 18, 20, 22],
            runtimeTitle: "Sharded Speedup",
            runtimeBadge: "4 parallel shards",
            viz: [
              {
                type: "lanes",
                title: "Pre-Flight Gate -> 4x Shards",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "preflight (12s)", tone: "g" }] },
                  { name: "Wave 2", blocks: [{ label: "shard 1", tone: "b" }, { label: "shard 2", tone: "b" }, { label: "shard 3", tone: "b" }, { label: "shard 4", tone: "b" }] }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "self-hosted",
        title: "Ephemeral Self-Hosted Runners & Labels",
        subtitle: "Target custom ARM/GPU runners safely while avoiding persistent disk contamination",
        quiz: {
          q: "Why should self-hosted runners ALWAYS run in ephemeral (`--ephemeral`) single-job VMs/pods for public or multi-team repos?",
          options: [
            "Persistent runners leak previous jobs' SSH keys, ~/.netrc files, and cached secrets across unrelated runs",
            "Non-ephemeral runners cannot execute Docker builds",
            "GitHub disables `runs-on` arrays without `--ephemeral`"
          ],
          answer: 0,
          explain: "Actions Runner Controller (ARC) creates one Pod per job and tears it down immediately, eliminating cross-job credential/artifact persistence."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Route heavy workloads with label selectors on ephemeral ARC pods",
            body: "Match multiple labels in <code>runs-on: [self-hosted, linux, arm64]</code> to target dedicated bare-metal or Kubernetes ARC runner scalesets.",
            file: ".github/workflows/self-hosted.yml",
            code: `name: Self-Hosted Ephemeral Runner
on: [workflow_dispatch]
permissions:
  contents: read

jobs:
  bench:
    runs-on: [self-hosted, linux, arm64]
    timeout-minutes: 20
    steps:
      - name: Verify ephemeral runner isolation
        run: echo "running on fresh single-use ARC pod [self-hosted, linux, arm64] ✓"`,
            activeLines: [8, 9, 11],
            runtimeTitle: "Label-Matched Runner Group",
            runtimeBadge: "ephemeral VM/Pod",
            viz: [
              {
                type: "flow",
                title: "Actions Runner Controller (ARC) Lifecycle",
                nodes: [
                  { label: "Webhook Queue", state: "is-done" },
                  { label: "Spawn Fresh Pod", state: "is-active" },
                  { label: "Execute 1 Job", state: "is-done" },
                  { label: "Destroy Pod ✓", state: "is-done" }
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
    title: "Observability, Debugging & Dynamic Steps",
    lessons: [
      {
        id: "step-summary",
        title: "$GITHUB_STEP_SUMMARY & Workflow Annotations",
        subtitle: "Render rich Markdown tables and inline PR diff annotations from any step",
        quiz: {
          q: "Where do Markdown lines appended to `$GITHUB_STEP_SUMMARY` appear?",
          options: [
            "Committed automatically to README.md",
            "Rendered as a permanent rich summary card on the GitHub Actions workflow run page",
            "Sent only as raw stderr"
          ],
          answer: 1,
          explain: "Appending GitHub-Flavored Markdown to `$GITHUB_STEP_SUMMARY` displays build metrics, links, and diff tables directly in the Actions UI."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Emit actionable PR annotations & run summary cards",
            body: "Write Markdown tables to <code>$GITHUB_STEP_SUMMARY</code> and use <code>::notice</code> or <code>::warning file=...,line=...::msg</code> for inline diff feedback.",
            file: ".github/workflows/summary.yml",
            code: `name: Summaries & Annotations
on: [push]
permissions:
  contents: read

jobs:
  report:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Emit step summary & notice
        run: |
          {
            echo "### Build Metrics"
            echo "| Binary | Size |"
            echo "| --- | --- |"
            echo "| api-server | 11.2 MB |"
          } >> "$GITHUB_STEP_SUMMARY"
          echo "::notice title=Bundle Check::api-server under 15 MB budget ✓"
          echo "written rich summary to $GITHUB_STEP_SUMMARY"`,
            activeLines: [13, 18, 19],
            runtimeTitle: "Actions UI Rendering",
            runtimeBadge: "GFM Summary",
            viz: [
              {
                type: "mem",
                title: "Rendered UI Artifacts",
                items: [
                  { name: "$GITHUB_STEP_SUMMARY", type: "Markdown table", value: "api-server | 11.2 MB ✓", state: "ok" },
                  { name: "::notice annotation", type: "PR diff badge", value: "under 15 MB budget ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "dynamic-matrix",
        title: "Dynamic JSON Matrix with fromJson()",
        subtitle: "Compute selective matrix targets in a plan job and fan out downstream",
        quiz: {
          q: "What happens if the JSON string passed to `fromJson()` is an empty array `[]` on a downstream matrix?",
          options: [
            "GitHub Actions errors with empty matrix syntax",
            "Guard the downstream job with `if: needs.plan.outputs.services != '[]'` so it skips cleanly when nothing changed",
            "All jobs in the workflow run twice"
          ],
          answer: 1,
          explain: "An empty matrix fails validation unless guarded by an `if:` check verifying non-empty outputs."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Plan changed components -> fan out only affected services",
            body: "Store a serialized JSON array in <code>$GITHUB_OUTPUT</code>, guard against <code>[]</code>, and hydrate <code>matrix.service: \${{ fromJson(...) }}</code>.",
            file: ".github/workflows/dynamic-matrix.yml",
            code: `name: Dynamic Plan -> Matrix
on: [push]
permissions:
  contents: read

jobs:
  plan:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      services: \${{ steps.changed.outputs.services }}
    steps:
      - id: changed
        run: |
          echo 'services=["auth","billing"]' >> "$GITHUB_OUTPUT"

  build_changed:
    needs: plan
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: echo "planned services -> \${{ needs.plan.outputs.services }}"`,
            activeLines: [11, 15, 18, 22],
            runtimeTitle: "Dynamic Fan-Out",
            runtimeBadge: "fromJson()",
            viz: [
              {
                type: "flow",
                title: "Runtime Graph Generation",
                nodes: [
                  { label: "plan emits JSON", state: "is-done" },
                  { label: '["auth","billing"]', state: "is-active" },
                  { label: "fan-out only affected ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
