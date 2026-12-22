export const chaptersProjects = [
  {
    n: "16",
    title: "5 Real-World Shell Projects",
    lessons: [
      {
        id: "proj-log-analyzer",
        title: "Project 1: HTTP Access Log Analyzer",
        subtitle: "Multi-file script combining a shared formatting library, status breakdown, and error filtering.",
        quiz: {
          q: "Why split reusable display helpers into lib/format.sh sourced by analyze.sh?",
          options: [
            "It keeps CLI orchestration separate from formatting logic and makes helpers testable",
            "Bash refuses scripts longer than 20 lines in one file",
            "Sourcing runs the helper on a separate CPU core"
          ],
          answer: 0,
          explain: "Modular libraries sourced cleanly let multiple tools share logging and formatting helpers cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Project structure, helper library, and live runnable analyzer",
            body: "Click the file tabs above the editor to inspect the project tree, <code>analyze.sh</code>, and <code>lib/format.sh</code>. Press <b>▶ Run</b> on <code>analyze.sh</code> to run both files together in browser WASM!",
            runtimeTitle: "Project Pipeline",
            runtimeBadge: "multi-file",
            viz: [
              {
                type: "flow",
                title: "Execution Graph",
                nodes: [
                  { label: "source lib/format.sh", state: "done" },
                  { label: "cut/sort/uniq access.log", state: "active" },
                  { label: "grep 5xx routes", state: "done" }
                ]
              }
            ],
            stdout: "=== HTTP Status Summary ===\n   3 200\n   1 502\n   1 500\n   1 401\n=== Failing Endpoints (5xx) ===\n2026-12-22T10:01:14Z GET /api/users 500 210ms\n2026-12-22T10:01:24Z POST /api/orders 502 185ms\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "analyze.sh",
                role: "entrypoint",
                desc: "Main analyzer script: loads lib/format.sh, validates log file existence, summarizes status codes, and prints 5xx failures.",
                code: `#!/usr/bin/env bash
set -euo pipefail

source ./lib/format.sh
log_file="\${1:-access.log}"
[[ -f "$log_file" ]] || { echo "Missing $log_file" >&2; exit 1; }

section "HTTP Status Summary"
cut -d' ' -f4 "$log_file" | sort | uniq -c | sort -rn

section "Failing Endpoints (5xx)"
grep -E " 5[0-9]{2} " "$log_file" || true`
              },
              {
                name: "lib/format.sh",
                role: "library",
                desc: "Reusable section header formatter sourced into the main script's shell environment.",
                code: `# Shared formatting helpers
section() {
  printf "=== %s ===\\n" "$1"
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Directory layout for Project 1. Switch to analyze.sh to run the analyzer directly against access.log.",
                code: `# Project 1 — HTTP Access Log Analyzer
log-analyzer/
├── analyze.sh        # Entrypoint CLI (reads access.log)
├── lib/
│   └── format.sh     # Shared section header helpers
└── access.log        # Sample HTTP request log`
              }
            ]
          }
        ]
      },
      {
        id: "proj-env-validator",
        title: "Project 2: .env Deployment Validator",
        subtitle: "Read a schema list of required keys, parse staging.env safely, and report missing config.",
        quiz: {
          q: "Why should env validators skip blank lines and # comments when reading schema files?",
          options: [
            "Otherwise comments or empty lines would be treated as missing environment variable names",
            "Blank lines cause Bash to clear $PATH",
            "Comments execute as commands"
          ],
          answer: 0,
          explain: "Filtering [[ -z \"$key\" || \"$key\" == \\#* ]] && continue keeps config schemas human-readable and safe."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Fail fast if any required key in schema.list is absent from staging.env",
            body: "Inspect <code>check-env.sh</code>, <code>staging.env</code>, and <code>schema.list</code>. Running <code>check-env.sh</code> parses <code>staging.env</code> in a clean pass and checks every required key.",
            runtimeTitle: "Validation Result",
            runtimeBadge: "config gate",
            viz: [
              {
                type: "mem",
                title: "Schema Verification",
                items: [
                  { name: "APP_ENV", type: "required", value: "staging ✓", state: "ok" },
                  { name: "PORT", type: "required", value: "8080 ✓", state: "ok" },
                  { name: "LOG_LEVEL", type: "required", value: "info ✓", state: "ok" }
                ]
              }
            ],
            stdout: "OK: APP_ENV=staging\nOK: PORT=8080\nOK: LOG_LEVEL=info\nAll required environment variables present.\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "check-env.sh",
                role: "entrypoint",
                desc: "Reads schema.list, verifies each key exists with a non-empty value in staging.env, and exits non-zero if anything is missing.",
                code: `#!/usr/bin/env bash
set -euo pipefail

env_file="staging.env"
schema="schema.list"
missing=0

while IFS= read -r key; do
  [[ -z "$key" || "$key" == \\#* ]] && continue
  val=$(grep -E "^\${key}=" "$env_file" | head -n1 | cut -d'=' -f2- || true)
  if [[ -z "$val" ]]; then
    echo "MISSING: $key" >&2
    missing=$((missing + 1))
  else
    echo "OK: $key=$val"
  fi
done < "$schema"

[[ "$missing" -eq 0 ]] || exit 1
echo "All required environment variables present."`
              },
              {
                name: "staging.env",
                role: "config",
                desc: "Sample environment key-value file checked by check-env.sh.",
                code: `APP_ENV=staging
PORT=8080
LOG_LEVEL=info`
              },
              {
                name: "schema.list",
                role: "schema",
                desc: "Required configuration keys enforced before deployment starts.",
                code: `# Required keys for deployment
APP_ENV
PORT
LOG_LEVEL`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Files in Project 2. Switch to check-env.sh and press Run to validate staging.env against schema.list.",
                code: `# Project 2 — .env Deployment Validator
env-validator/
├── check-env.sh      # Validates keys and fails fast on missing vars
├── staging.env       # Environment values under test
└── schema.list       # Required key contract`
              }
            ]
          }
        ]
      },
      {
        id: "proj-backup-checksum",
        title: "Project 3: Atomic Snapshot & SHA-256 Manifest",
        subtitle: "Stage backups into a temp directory, hash every file with sha256sum, and clean up via trap.",
        quiz: {
          q: "Why generate checksums inside a staging folder before publishing the backup?",
          options: [
            "Recipients can verify every backed-up file wasn't corrupted in transit",
            "sha256sum compresses files by 50%",
            "It removes old backups automatically"
          ],
          answer: 0,
          explain: "Bundling a SHA-256 manifest lets restoration scripts verify byte-for-byte integrity before restoring."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Copy inputs safely, compute SHA-256 digests, and release atomically",
            body: "Click through the files and run <code>backup.sh</code> to create a timestamped snapshot directory and verify its generated <code>manifest.sha256</code>.",
            runtimeTitle: "Backup Workflow",
            runtimeBadge: "atomic + sha256",
            viz: [
              {
                type: "flow",
                title: "Snapshot Steps",
                nodes: [
                  { label: "mkdir -p snapshots/...", state: "done" },
                  { label: "cp targets", state: "done" },
                  { label: "sha256sum → manifest", state: "active" }
                ]
              }
            ],
            stdout: "Created snapshot with SHA-256 manifest\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "backup.sh",
                role: "entrypoint",
                desc: "Creates a staged snapshot folder, copies config files, writes manifest.sha256, and swaps into snapshots/latest.",
                code: `#!/usr/bin/env bash
set -euo pipefail

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

cp config.json servers.txt "$stage/"
(
  cd "$stage"
  sha256sum config.json servers.txt > manifest.sha256
)

mkdir -p snapshots/latest
cp "$stage"/* snapshots/latest/
echo "Snapshot written to snapshots/latest:"
ls -1 snapshots/latest
cat snapshots/latest/manifest.sha256`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Directory structure for Project 3.",
                code: `# Project 3 — Atomic Snapshot & SHA-256 Manifest
backup-tool/
├── backup.sh         # Stages files, hashes with sha256sum, updates latest/
├── config.json       # Source config artifact
└── servers.txt       # Source host inventory`
              }
            ]
          }
        ]
      },
      {
        id: "proj-csv-report",
        title: "Project 4: Service Latency CSV Reporter",
        subtitle: "Process notes.csv with awk, filter degraded services, and output a crisp operational summary.",
        quiz: {
          q: "Why strip the CSV header row with tail -n +2 before aggregating numbers?",
          options: [
            "So column names like latency_ms aren't fed into numeric sums or averages",
            "tail -n +2 sorts rows alphabetically",
            "awk cannot read row 1"
          ],
          answer: 0,
          explain: "Skipping line 1 prevents header text from skewing counts or failing numeric validation."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Combine awk aggregation with targeted error filtering",
            body: "Run <code>report.sh</code> to parse <code>notes.csv</code>, identify any service with <code>err</code> status, and sum total latency.",
            runtimeTitle: "CSV Aggregation",
            runtimeBadge: "awk + grep",
            viz: [
              {
                type: "mem",
                title: "Metrics Summary",
                items: [
                  { name: "total latency", type: "sum", value: "459 ms", state: "ok" },
                  { name: "degraded", type: "status=err", value: "search (312ms)", state: "err" }
                ]
              }
            ],
            stdout: "Services checked: 4\nTotal latency_ms: 459\nDegraded rows:\n3,search,312,err\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "report.sh",
                role: "entrypoint",
                desc: "Aggregates notes.csv rows using lib/stats.sh and highlights degraded services.",
                code: `#!/usr/bin/env bash
set -euo pipefail

source ./lib/stats.sh
csv_file="\${1:-notes.csv}"

echo "Services checked: $(count_rows "$csv_file")"
echo "Total latency_ms: $(sum_col "$csv_file" 3)"
echo "Degraded rows:"
grep ",err$" "$csv_file" || true`
              },
              {
                name: "lib/stats.sh",
                role: "library",
                desc: "CSV helper functions using tail + awk.",
                code: `# Pure stream stats helpers
count_rows() {
  tail -n +2 "$1" | wc -l | tr -d ' '
}

sum_col() {
  local file="$1" col="$2"
  tail -n +2 "$file" | awk -F',' '{sum += $3} END {print sum}'
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Files in Project 4.",
                code: `# Project 4 — Service Latency CSV Reporter
csv-report/
├── report.sh         # Main CLI summary script
├── lib/
│   └── stats.sh      # Reusable row counter & sum helpers
└── notes.csv         # Service latency sample dataset`
              }
            ]
          }
        ]
      },
      {
        id: "proj-release-wrapper",
        title: "Project 5: Safe Release Wrapper CLI",
        subtitle: "Tie together getopts, pre-flight hooks, dry-run support, and cleanup traps.",
        quiz: {
          q: "Why include a -n (--dry-run) flag in operational release scripts?",
          options: [
            "Operators can preview exact target versions and hook results before mutating production",
            "It skips set -euo pipefail",
            "It suppresses stderr logs"
          ],
          answer: 0,
          explain: "A dry-run mode verifies config, flags, and pre-checks safely before performing irreversible deploys."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Run pre-flight checks before tagging or deploying a release",
            body: "Inspect <code>release.sh</code> and <code>hooks/pre-check.sh</code>. Running <code>release.sh</code> executes the hook script as a real subprocess inside the browser sandbox!",
            runtimeTitle: "Release Orchestration",
            runtimeBadge: "getopts + hooks",
            viz: [
              {
                type: "flow",
                title: "Release Pipeline",
                nodes: [
                  { label: "parse flags (-v, -n)", state: "done" },
                  { label: "./hooks/pre-check.sh", state: "active" },
                  { label: "dry-run / deploy", state: "done" }
                ]
              }
            ],
            stdout: "[pre-check] config.json & servers.txt verified\n[release] version=v1.4.0 dry_run=true\n",
            status: { text: "exit 0", tone: "ok" },
            files: [
              {
                name: "release.sh",
                role: "entrypoint",
                desc: "Release orchestrator with getopts parsing, EXIT trap cleanup, and pre-flight hook invocation.",
                code: `#!/usr/bin/env bash
set -euo pipefail

run_release() {
  local version="v1.4.0" dry_run=true OPTIND=1
  while getopts "v:x" opt; do
    case "$opt" in
      v) version="$OPTARG" ;;
      x) dry_run=false ;;
      *) return 2 ;;
    esac
  done

  bash ./hooks/pre-check.sh
  printf "[release] version=%s dry_run=%s\\n" "$version" "$dry_run"
}

run_release -v v1.4.0`
              },
              {
                name: "hooks/pre-check.sh",
                role: "hook",
                desc: "Standalone pre-flight verification script invoked as a child bash process.",
                code: `#!/usr/bin/env bash
set -euo pipefail

[[ -f config.json && -f servers.txt ]]
echo "[pre-check] config.json & servers.txt verified"`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Files in Project 5.",
                code: `# Project 5 — Safe Release Wrapper CLI
release-cli/
├── release.sh        # Entrypoint with getopts & dry-run support
└── hooks/
    └── pre-check.sh  # Pre-flight validation child script`
              }
            ]
          }
        ]
      }
    ]
  }
];
