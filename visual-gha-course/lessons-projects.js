export const chaptersProjects = [
  {
    n: "16",
    title: "Real-World CI/CD Projects",
    lessons: [
      {
        id: "proj-go-ci",
        title: "Project 1 · Hardened Go Microservice CI/CD",
        subtitle: "Multi-file pipeline combining minimal permissions, composite tooling & release tags",
        quiz: {
          q: "In Project 1, why does `ci.yml` keep top-level `permissions: contents: read` while `release.yml` grants `contents: write` only in the `release` job?",
          options: [
            "PR builds never hold write credentials; only tag-triggered release jobs can attach assets",
            "Go modules require contents: write",
            "Composite actions ignore permissions"
          ],
          answer: 0,
          explain: "Separating read-only PR CI from write-scoped tag releases prevents fork or PR compromises from publishing artifacts."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Project file architecture & job boundaries",
            body: "Inspect every file tab above: <code>ci.yml</code> handles PR checks, <code>release.yml</code> cuts versioned checksums, and <code>.github/actions/setup-tools/action.yml</code> standardizes tool installs.",
            runtimeTitle: "CI/CD Repo Layout",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "flow",
                title: "Workflow + Composite Architecture",
                nodes: [
                  { label: "PR -> ci.yml (read)", state: "is-done" },
                  { label: "uses setup-tools", state: "is-active" },
                  { label: "Tag -> release.yml (write)", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Repository Tree",
                desc: "Recommended .github layout isolating PR checks, tag releases, and shared composite actions.",
                code: `.github/
├── actions/
│   └── setup-tools/
│       └── action.yml    # Composite Go toolchain & cache setup
└── workflows/
    ├── ci.yml            # Fast PR lint, race test & artifact upload
    └── release.yml       # Tag-triggered build, SHA256SUMS & SLSA attestation`
              },
              {
                name: ".github/workflows/ci.yml",
                role: "PR & Main CI",
                desc: "Runs fast static checks before race-enabled test suites using minimal contents:read scope.",
                code: `name: Service CI
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  lint_and_vet:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: ./.github/actions/setup-tools
        with:
          go-version: "1.25"
      - name: Run vet & lint
        run: echo "go vet + golangci-lint passed ✓"

  test_race:
    needs: lint_and_vet
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - name: Run test suite with -race
        run: echo "go test -race ./... (42 passed) ✓"`
              },
              {
                name: ".github/workflows/release.yml",
                role: "Release Pipeline",
                desc: "Triggered strictly on v* tags; signs checksums with elevated release permissions.",
                code: `name: Service Release
on:
  push:
    tags: ["v*.*.*"]

permissions:
  contents: read

jobs:
  publish:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    permissions:
      contents: write
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - name: Package release binaries
        run: |
          printf "released %s with SHA256SUMS ✓\\n" "\${{ github.ref_name }}"`
              },
              {
                name: ".github/actions/setup-tools/action.yml",
                role: "Composite Action",
                desc: "Shared Go bootstrap reused by both ci.yml and release.yml.",
                code: `name: Setup Service Tools
description: Install Go toolchain consistently
inputs:
  go-version:
    required: true
    default: "1.25"
runs:
  using: composite
  steps:
    - name: Verify Go version
      shell: bash
      run: printf "configured go=%s\\n" "\${{ inputs.go-version }}"`
              }
            ]
          }
        ]
      },
      {
        id: "proj-container",
        title: "Project 2 · Multi-Arch Container & Attestation",
        subtitle: "PR verify build without push -> main push multi-arch OCI manifest + scan",
        quiz: {
          q: "In Project 2, why are image builds gated on `github.event_name == 'push'` before pushing to GHCR?",
          options: [
            "Untrusted PRs validate the Dockerfile build cleanly (`push: false`) without publishing unreviewed images",
            "GHCR blocks amd64 images on pushes",
            "Trivy scans only run on PRs"
          ],
          answer: 0,
          explain: "Fork PRs verify buildability cleanly without write tokens; only protected branch merges receive `packages: write` to push."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build once, scan digest & publish OCI attestations",
            body: "Explore the container workflow alongside its local vulnerability-scan composite action.",
            runtimeTitle: "Container Delivery Flow",
            runtimeBadge: "2 files",
            viz: [
              {
                type: "flow",
                title: "Image Delivery Pipeline",
                nodes: [
                  { label: "Buildx amd64+arm64", state: "is-done" },
                  { label: "Composite CVE Scan", state: "is-active" },
                  { label: "GHCR Push + Attest ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Project Layout",
                desc: "Container CI/CD workflow paired with reusable security scanning composite action.",
                code: `.github/
├── actions/
│   └── scan-image/
│       └── action.yml    # Severity gate for HIGH/CRITICAL CVEs
└── workflows/
    └── docker.yml        # Buildx multi-arch + GHA cache + GHCR`
              },
              {
                name: ".github/workflows/docker.yml",
                role: "Main Container Workflow",
                desc: "Builds linux/amd64 and linux/arm64 images with GHA layer cache.",
                code: `name: Multi-Arch Docker CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  image:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: docker/setup-buildx-action@v3
      - name: Build multi-arch manifest
        run: echo "built linux/amd64,linux/arm64 via type=gha cache ✓"
      - uses: ./.github/actions/scan-image
        with:
          severity: CRITICAL`
              },
              {
                name: ".github/actions/scan-image/action.yml",
                role: "Security Gate",
                desc: "Composite vulnerability scanner gate blocking critical CVEs before publish.",
                code: `name: Scan Container Image
description: Fail build on critical OS/app CVEs
inputs:
  severity:
    required: true
    default: "HIGH,CRITICAL"
runs:
  using: composite
  steps:
    - name: Execute Trivy policy check
      shell: bash
      run: printf "0 %s vulnerabilities found ✓\\n" "\${{ inputs.severity }}"`
              }
            ]
          }
        ]
      },
      {
        id: "proj-monorepo",
        title: "Project 3 · Dynamic Monorepo Fan-Out",
        subtitle: "Plan changed services in Wave 1 -> call reusable per-service test template",
        quiz: {
          q: "What makes pairing a dynamic plan job with a reusable workflow (`workflow_call`) ideal for monorepos?",
          options: [
            "Every service shares one hardened CI definition instead of drifting 20 duplicate workflow files",
            "It merges all services into a single binary automatically",
            "Reusable workflows run without permissions"
          ],
          answer: 0,
          explain: "Centralizing build/test/security steps in `reusable-service.yml` keeps 20+ services consistent with zero copy-paste."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Selective planning meets standardized service CI",
            body: "<code>monorepo.yml</code> detects affected components and invokes <code>reusable-service.yml</code> with a matrix of changed targets.",
            runtimeTitle: "Monorepo Orchestration",
            runtimeBadge: "2 workflows",
            viz: [
              {
                type: "lanes",
                title: "Dynamic Monorepo Fan-Out",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "plan (git diff)", tone: "b" }] },
                  { name: "Wave 2", blocks: [{ label: "service: auth", tone: "g" }, { label: "service: edge", tone: "g" }] }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Workflow Graph",
                desc: "Coordinator workflow invoking a reusable per-service template.",
                code: `.github/workflows/
├── monorepo.yml            # Detects changed paths and triggers fan-out
└── reusable-service.yml    # Parameterized workflow_call unit/lint template`
              },
              {
                name: ".github/workflows/monorepo.yml",
                role: "Coordinator Workflow",
                desc: "Computes affected service matrix and delegates to reusable template.",
                code: `name: Monorepo Selective CI
on:
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  plan:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      services: \${{ steps.detect.outputs.services }}
    steps:
      - id: detect
        run: echo 'services=["auth","edge"]' >> "$GITHUB_OUTPUT"

  verify_services:
    needs: plan
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - run: printf "fanned out services=%s ✓\\n" "\${{ needs.plan.outputs.services }}"`
              },
              {
                name: ".github/workflows/reusable-service.yml",
                role: "Reusable Template",
                desc: "Called with service directory input for standardized verification.",
                code: `name: Reusable Service Check
on:
  workflow_call:
    inputs:
      service:
        required: true
        type: string

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - run: printf "verified service=%s ✓\\n" "\${{ inputs.service }}"`
              }
            ]
          }
        ]
      },
      {
        id: "proj-terraform",
        title: "Project 4 · Secretless OIDC Terraform GitOps",
        subtitle: "Read-only plan on PRs + approval-gated apply on main using OIDC",
        quiz: {
          q: "How does Project 4 eliminate static cloud keys while preventing concurrent apply races?",
          options: [
            "OIDC `id-token: write` short-lived IAM roles + `concurrency` with `cancel-in-progress: false` + `environment: production` approval",
            "Storing AWS keys in git hooks",
            "Running apply inside pull_request_target"
          ],
          answer: 0,
          explain: "Combining OIDC, queued concurrency, and protected environments provides cryptographic identity, lock safety, and human review."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Plan vs Apply separation of duties",
            body: "<code>tf-plan.yml</code> uses a read-only IAM role on PRs; <code>tf-apply.yml</code> waits for environment reviewers before applying.",
            runtimeTitle: "IaC Separation of Duties",
            runtimeBadge: "OIDC + Queued",
            viz: [
              {
                type: "ptr",
                title: "Plan Role vs Apply Role",
                from: { name: "PR: tf-plan.yml", type: "read-only role", value: "terraform plan" },
                to: { name: "Main: tf-apply.yml", type: "env approved", value: "terraform apply ✓", changed: true }
              }
            ],
            files: [
              {
                name: "structure",
                role: "GitOps Structure",
                desc: "Two separate workflows isolating read-only PR planning from gated production applies.",
                code: `.github/workflows/
├── tf-plan.yml     # PR read-only OIDC plan (cancel stale PRs)
└── tf-apply.yml    # Protected main deploy (queue applies, never cancel)`
              },
              {
                name: ".github/workflows/tf-plan.yml",
                role: "PR Plan Workflow",
                desc: "Cancels outdated PR plans rapidly while assuming read-only cloud role.",
                code: `name: Terraform PR Plan
on:
  pull_request:
    paths: ["infra/**"]

permissions:
  contents: read
  id-token: write

concurrency:
  group: tf-plan-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  plan:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - run: echo "OIDC read-only role -> terraform fmt/validate/plan clean ✓"`
              },
              {
                name: ".github/workflows/tf-apply.yml",
                role: "Main Apply Workflow",
                desc: "Requires production environment approval and serializes concurrent merges.",
                code: `name: Terraform Apply
on:
  push:
    branches: [main]
    paths: ["infra/**"]

permissions:
  contents: read
  id-token: write

concurrency:
  group: tf-prod-state
  cancel-in-progress: false

jobs:
  apply:
    runs-on: ubuntu-latest
    timeout-minutes: 25
    environment: production
    steps:
      - uses: actions/checkout@v4
      - run: echo "environment approved -> terraform apply complete ✓"`
              }
            ]
          }
        ]
      },
      {
        id: "proj-release",
        title: "Project 5 · Org-Wide Release Train",
        subtitle: "Reusable org release workflow + caller repository + checksum composite action",
        quiz: {
          q: "In Project 5, how does `caller.yml` invoke the reusable org release pipeline safely?",
          options: [
            "Using job-level `uses: ./.github/workflows/reusable-release.yml` with pinned ref and explicit permissions",
            "Copy-pasting the whole release YAML",
            "Running scripts as root on a shared non-ephemeral runner"
          ],
          answer: 0,
          explain: "Delegating release mechanics to a single reusable template ensures consistent checksums, SLSA attestations, and minimal permissions across repos."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Standardize build, checksums, and release notes across all org repos",
            body: "Inspect all three files to trace how caller repositories parameterize inputs and delegate signing to one audited release workflow.",
            runtimeTitle: "Reusable Release Architecture",
            runtimeBadge: "3 files",
            viz: [
              {
                type: "flow",
                title: "Caller -> Reusable Release -> Signing Action",
                nodes: [
                  { label: "caller.yml (v*)", state: "is-done" },
                  { label: "reusable-release", state: "is-active" },
                  { label: "sign-checksums ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Release Train Files",
                desc: "Caller trigger, shared reusable release workflow, and checksum composite action.",
                code: `.github/
├── actions/
│   └── sign-checksums/
│       └── action.yml            # Emits deterministic SHA256SUMS manifest
└── workflows/
    ├── caller.yml                # Tag trigger passing binary name
    └── reusable-release.yml      # Org-standard build + release publisher`
              },
              {
                name: ".github/workflows/caller.yml",
                role: "Tag Trigger Entrypoint",
                desc: "Tiny caller file maintained in product repositories.",
                code: `name: App Release Entrypoint
on:
  push:
    tags: ["v*"]

permissions:
  contents: write
  id-token: write

jobs:
  release:
    uses: ./.github/workflows/reusable-release.yml
    with:
      binary-name: gateway-api`
              },
              {
                name: ".github/workflows/reusable-release.yml",
                role: "Org Release Template",
                desc: "Cross-compiles, invokes checksum composite action, and publishes release notes.",
                code: `name: Reusable Release Workflow
on:
  workflow_call:
    inputs:
      binary-name:
        required: true
        type: string

permissions:
  contents: write
  id-token: write

jobs:
  build_release:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - uses: ./.github/actions/sign-checksums
        with:
          target: \${{ inputs.binary-name }}
      - run: printf "published release for %s ✓\\n" "\${{ inputs.binary-name }}"`
              },
              {
                name: ".github/actions/sign-checksums/action.yml",
                role: "Checksum Action",
                desc: "Composite action producing verifiable artifact hashes.",
                code: `name: Sign Release Checksums
description: Generate SHA256SUMS manifest
inputs:
  target:
    required: true
    default: "app"
runs:
  using: composite
  steps:
    - name: Generate SHA-256 manifest
      shell: bash
      run: printf "sha256sum generated for %s ✓\\n" "\${{ inputs.target }}"`
              }
            ]
          }
        ]
      }
    ]
  }
];
