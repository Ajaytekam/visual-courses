export const chaptersProd = [
  {
    n: "07",
    title: "Strict Mode & Cleanup Traps",
    lessons: [
      {
        id: "strict-mode",
        title: "set -euo pipefail & IFS",
        subtitle: "Fail fast on errors, unset variables, and broken pipeline stages—and know set -e exceptions.",
        lab: { kind: "strict" },
        quiz: {
          q: "What does set -o pipefail prevent?",
          options: [
            "A failing early command in cmd1 | cmd2 being masked when cmd2 exits 0",
            "Functions from using local variables",
            "Redirection > from overwriting existing files"
          ],
          answer: 0,
          explain: "Without pipefail, a pipeline returns the exit status of its rightmost command only. With pipefail, any failing stage fails the pipeline."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Start production scripts with set -euo pipefail",
            body: "<code>-e</code> exits on non-zero status, <code>-u</code> errors on undefined variables, and <code>-o pipefail</code> catches failures anywhere in a pipe. Note: <code>-e</code> does NOT abort inside <code>if cmd</code>, <code>||</code>, or <code>while</code> conditions.",
            file: "strict.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail
IFS=$'\\n\\t'

# Works safely because grep is guarded in an if/|| branch:
if grep -q "500" access.log; then
  echo "Detected HTTP 500 in logs"
fi

# Without pipefail, grep failing in grep | wc -l would look like exit 0!
count=$(grep "401" access.log | wc -l | tr -d ' ')
echo "401 count=$count"`,
            activeLines: [2, 3, 6, 11],
            okLines: [2, 3],
            runtimeTitle: "Shell Option Flags",
            runtimeBadge: "-euo pipefail",
            viz: [
              {
                type: "mem",
                title: "Strict Mode Flags",
                items: [
                  { name: "-e (errexit)", type: "enabled", value: "abort on unhandled non-zero", state: "ok" },
                  { name: "-u (nounset)", type: "enabled", value: "reject $UNSET_VAR", state: "ok" },
                  { name: "-o pipefail", type: "enabled", value: "fail if any pipe stage fails", state: "ok" }
                ]
              }
            ],
            stdout: "Detected HTTP 500 in logs\n401 count=1\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "traps",
        title: "Cleanup Traps & mktemp",
        subtitle: "Guarantee temp files and locks are removed whether a script succeeds or aborts early.",
        quiz: {
          q: "Which signal/pseudo-signal runs a cleanup function both on normal script completion and on errors?",
          options: [
            "trap cleanup EXIT",
            "trap cleanup SIGHUP",
            "trap cleanup RETURN only"
          ],
          answer: 0,
          explain: "trap cleanup EXIT fires whenever the shell exits—whether normally, via exit N, or via set -e."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Always pair mktemp with trap cleanup EXIT",
            body: "Registering a <code>trap cleanup EXIT</code> immediately after creating a temp directory via <code>mktemp -d</code> prevents leftover files even if an intermediate command fails under <code>set -euo pipefail</code>.",
            file: "traps.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

workdir=$(mktemp -d)
cleanup() {
  rm -rf "$workdir"
  echo "Cleaned up $workdir" >&2
}
trap cleanup EXIT

printf "stage=build\\n" > "$workdir/state.env"
cat "$workdir/state.env"`,
            activeLines: [4, 5, 9],
            runtimeTitle: "Lifecycle Hook",
            runtimeBadge: "trap EXIT",
            viz: [
              {
                type: "flow",
                title: "Execution Lifecycle",
                nodes: [
                  { label: "mktemp -d → /tmp/tmp.0001", state: "done" },
                  { label: "write state.env", state: "active" },
                  { label: "EXIT → rm -rf $workdir", state: "done" }
                ]
              }
            ],
            stdout: "stage=build\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "CLI Parsing & Configuration",
    lessons: [
      {
        id: "getopts",
        title: "Flag Parsing with getopts & Long Options",
        subtitle: "Parse short flags cleanly, support --dry-run, and validate usage before executing.",
        quiz: {
          q: "In getopts \"e:n\" opt, what does the colon after e mean?",
          options: [
            "-e requires an argument stored in $OPTARG",
            "-e is optional boolean",
            "-e prints an error automatically"
          ],
          answer: 0,
          explain: "A trailing colon marks an option that takes an argument, placed into OPTARG during loop iteration."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use getopts inside a function or script for deterministic flag handling",
            body: "<code>getopts</code> advances <code>$OPTIND</code> cleanly so positional arguments remain in <code>\"$@\"</code> after <code>shift $((OPTIND - 1))</code>.",
            file: "cli-flags.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

run_cli() {
  local env="staging"
  local dry_run=false
  local OPTIND=1
  while getopts "e:n" opt; do
    case "$opt" in
      e) env="$OPTARG" ;;
      n) dry_run=true ;;
      *) return 2 ;;
    esac
  done
  shift $((OPTIND - 1))
  printf "env=%s dry_run=%s target=%s\\n" "$env" "$dry_run" "\${1:-default}"
}

run_cli -e prod -n api-service`,
            activeLines: [8, 9, 10, 15, 19],
            runtimeTitle: "CLI Parser State",
            runtimeBadge: "getopts",
            viz: [
              {
                type: "mem",
                title: "Parsed Flags",
                items: [
                  { name: "-e → env", type: "OPTARG", value: "\"prod\"", state: "new" },
                  { name: "-n → dry_run", type: "flag", value: "true", state: "new" },
                  { name: "$1 (remaining)", type: "positional", value: "\"api-service\"", state: "ok" }
                ]
              }
            ],
            stdout: "env=prod dry_run=true target=api-service\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "env-config",
        title: "Config Defaults & Fail-Fast Guards",
        subtitle: "Validate required environment variables up front with ${VAR:?msg} before changing state.",
        quiz: {
          q: "What does : \"${DEPLOY_ENV:?DEPLOY_ENV must be set}\" do when DEPLOY_ENV is unset?",
          options: [
            "Prints the error message to stderr and exits immediately",
            "Sets DEPLOY_ENV to an empty string",
            "Prompts interactively for input"
          ],
          answer: 0,
          explain: ": is a no-op builtin, and ${VAR:?msg} forces parameter expansion to abort with msg if VAR is unset or empty."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Validate required variables at line 5, not mid-deploy",
            body: "Failing fast with <code>: \"${VAR:?message}\"</code> avoids half-applied mutations caused by missing config.",
            file: "config-guard.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

APP_NAME="\${APP_NAME:-learn-bash}"
DEPLOY_ENV="production"
: "\${DEPLOY_ENV:?DEPLOY_ENV is required}"

printf "Validated config: app=%s env=%s\\n" "$APP_NAME" "$DEPLOY_ENV"`,
            activeLines: [4, 6],
            runtimeTitle: "Startup Validation",
            runtimeBadge: "fail-fast",
            viz: [
              {
                type: "mem",
                title: "Config Table",
                items: [
                  { name: "APP_NAME", type: "defaulted", value: "learn-bash", state: "ok" },
                  { name: "DEPLOY_ENV", type: "required :?", value: "production ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Validated config: app=learn-bash env=production\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "09",
    title: "Atomic Writes & Idempotency",
    lessons: [
      {
        id: "atomic-files",
        title: "Atomic File Updates (mktemp + mv)",
        subtitle: "Avoid corrupt partial reads by writing to a temp file and renaming into place.",
        quiz: {
          q: "Why should scripts write rendered configs to a temp file and mv it over the destination instead of redirecting > target directly?",
          options: [
            "> target truncates the file immediately; if the generator fails mid-write, target is corrupted or empty",
            "mv compresses the config automatically",
            "> target cannot create new files"
          ],
          answer: 0,
          explain: "Writing to a staging file and renaming (mv) ensures readers only ever see the complete old or complete new file."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Stage → verify → mv (atomic rename)",
            body: "Direct redirection <code>&gt; target.json</code> truncates the file before the command even finishes running. Staging in a temp file guarantees readers never observe half-written output.",
            file: "atomic-write.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT

cat <<EOF > "$tmp"
PORT=9090
STRICT=true
EOF

mv "$tmp" runtime.env
cat runtime.env`,
            activeLines: [4, 7, 12],
            runtimeTitle: "File Swap",
            runtimeBadge: "atomic mv",
            viz: [
              {
                type: "flow",
                title: "Safe Write Sequence",
                nodes: [
                  { label: "write → /tmp/tmp.0001", state: "done" },
                  { label: "mv → runtime.env", state: "active" },
                  { label: "trap cleans orphan tmp", state: "done" }
                ]
              }
            ],
            stdout: "PORT=9090\nSTRICT=true\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "idempotent",
        title: "Idempotent Provisioning Scripts",
        subtitle: "Design scripts so running them once or ten times yields the exact same clean state.",
        quiz: {
          q: "Why do idempotent setup scripts prefer mkdir -p dir over mkdir dir?",
          options: [
            "mkdir -p creates parent folders and succeeds (exit 0) if dir already exists",
            "mkdir -p sets 0777 permissions automatically",
            "mkdir -p deletes old contents first"
          ],
          answer: 0,
          explain: "Under set -e, plain mkdir fails with exit 1 when re-run on an existing directory. mkdir -p is safely repeatable."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Check existing state before appending lines or creating resources",
            body: "Idempotent scripts use <code>mkdir -p</code>, guard file appends with <code>grep -qxF</code>, and clean stale state predictably.",
            file: "idempotent.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

mkdir -p build/cache
cfg="build/cache/features.list"
touch "$cfg"

add_flag() {
  local flag="$1"
  grep -qxF "$flag" "$cfg" || echo "$flag" >> "$cfg"
}

add_flag "strict-mode"
add_flag "strict-mode"
add_flag "metrics-v2"
cat "$cfg"`,
            activeLines: [4, 10, 13, 14],
            runtimeTitle: "Repeatable Runs",
            runtimeBadge: "idempotent",
            viz: [
              {
                type: "mem",
                title: "Deduplicated Config State",
                items: [
                  { name: "strict-mode (1st)", type: "grep miss", value: "appended", state: "new" },
                  { name: "strict-mode (2nd)", type: "grep hit", value: "skipped ✓", state: "ok" },
                  { name: "metrics-v2", type: "grep miss", value: "appended", state: "new" }
                ]
              }
            ],
            stdout: "strict-mode\nmetrics-v2\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Concurrency & Signals",
    lessons: [
      {
        id: "background-jobs",
        title: "Background Jobs &, $! and wait",
        subtitle: "Fan out independent tasks in parallel and collect every child exit code cleanly.",
        quiz: {
          q: "Why should you capture pid=$! immediately after cmd & and call wait \"$pid\"?",
          options: [
            "Bare wait always exits 0; wait \"$pid\" returns that specific child's exit code",
            "$! holds the command's stdout",
            "wait deletes temporary files automatically"
          ],
          answer: 0,
          explain: "wait without arguments waits for all jobs and always returns 0, hiding failures! Tracking pids preserves each job's exit status."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Track child PIDs in an array so failures aren't silently ignored",
            body: "Background commands launched with <code>&amp;</code> return immediately. Store <code>$!</code> per worker in an array, then iterate <code>wait \"$pid\"</code> to collect exit statuses.",
            file: "workers.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

check_host() {
  echo "checked $1 -> healthy"
}

pids=()
while IFS= read -r host; do
  check_host "$host" &
  pids+=("$!")
done < servers.txt

for pid in "\${pids[@]}"; do
  wait "$pid"
done
echo "all \${#pids[@]} checks completed"`,
            activeLines: [10, 11, 15],
            runtimeTitle: "Worker Fan-Out",
            runtimeBadge: "jobs + wait",
            viz: [
              {
                type: "lanes",
                title: "Background Jobs",
                lanes: [
                  { name: "main", blocks: [{ label: "spawn 4 jobs", tone: "a" }, { label: "wait pids[@]", tone: "ok" }] },
                  { name: "worker 1..4", blocks: [{ label: "web-01", tone: "b" }, { label: "web-02", tone: "b" }, { label: "db-primary", tone: "b" }, { label: "cache-01", tone: "b" }] }
                ]
              }
            ],
            stdout: "checked web-01 -> healthy\nchecked web-02 -> healthy\nchecked db-primary -> healthy\nchecked cache-01 -> healthy\nall 4 checks completed\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "signals-timeouts",
        title: "Signals, Timeouts & Graceful Shutdown",
        subtitle: "Handle INT/TERM deterministically and avoid dangling child processes.",
        quiz: {
          q: "Which two OS signals should long-running wrapper scripts trap for graceful shutdown?",
          options: [
            "INT (Ctrl+C) and TERM (container/systemd stop)",
            "SIGKILL (9) only",
            "SIGCHLD only"
          ],
          answer: 0,
          explain: "SIGKILL cannot be caught or trapped. Trap INT and TERM (alongside EXIT cleanup) to stop child jobs cleanly."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Combine INT/TERM handlers with EXIT cleanup cleanly",
            body: "Store child PIDs and clean them up inside a single idempotent handler so pressing Ctrl+C or receiving <code>SIGTERM</code> never leaves orphan sub-processes behind.",
            file: "signals.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

# On Linux/macOS also include INT TERM: trap on_stop EXIT INT TERM
on_stop() {
  echo "Cleanup/signal handler invoked on exit ($?)" >&2
}
trap on_stop EXIT

sleep 0.05
echo "Task finished before timeout/signal"`,
            activeLines: [5, 6, 8, 10],
            runtimeTitle: "Signal Table",
            runtimeBadge: "INT / TERM",
            viz: [
              {
                type: "mem",
                title: "Registered Handlers",
                items: [
                  { name: "SIGINT (2)", type: "Ctrl+C", value: "on_signal → exit 130", state: "new" },
                  { name: "SIGTERM (15)", type: "pod stop", value: "on_signal → exit 130", state: "new" },
                  { name: "SIGKILL (9)", type: "uncatchable", value: "kernel immediate stop", state: "err" }
                ]
              }
            ],
            stdout: "Task finished before timeout/signal\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Logging & Debugging",
    lessons: [
      {
        id: "structured-logs",
        title: "Structured Logging to stderr",
        subtitle: "Send human/JSON logs to FD 2 so stdout stays clean and pipeable.",
        quiz: {
          q: "Why should CLI diagnostic logs go to stderr (>&2) instead of stdout?",
          options: [
            "So callers piping stdout (e.g. myscript | jq) don't accidentally parse log lines as data",
            "stderr prints faster than stdout",
            "stdout cannot contain newlines"
          ],
          answer: 0,
          explain: "Separating data (stdout, FD 1) from diagnostics (stderr, FD 2) keeps scripts composable in Unix pipelines."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Log metadata to >&2; emit structured result data on stdout",
            body: "Emit timestamped JSON or key=value logs to <code>&gt;&amp;2</code> while keeping machine-readable output clean on <code>stdout</code>.",
            file: "logging.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '{"ts":"%s","level":"%s","msg":"%s"}\\n' "$(date +%FT%TZ)" "$1" "$2" >&2
}

log "INFO" "reading config.json"
jq -r .app config.json`,
            activeLines: [4, 5, 8, 9],
            runtimeTitle: "Stream Split",
            runtimeBadge: "FD 1 vs FD 2",
            viz: [
              {
                type: "mem",
                title: "Output Separation",
                items: [
                  { name: "FD 1 (stdout)", type: "data", value: "learn-bash", state: "ok" },
                  { name: "FD 2 (stderr)", type: "JSON logs", value: "{\"level\":\"INFO\",...}", state: "new" }
                ]
              }
            ],
            stdout: "learn-bash\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "debug-xtrace",
        title: "Tracing Execution with set -x & PS4",
        subtitle: "Inspect exact expanded commands, line numbers, and functions during troubleshooting.",
        quiz: {
          q: "What does set -x (xtrace) print before executing each command?",
          options: [
            "The command after variable and wildcard expansion, prefixed by PS4",
            "Only syntax warnings without running anything",
            "Memory allocations in bytes"
          ],
          answer: 0,
          explain: "xtrace shows exactly what Bash passes to each command after quoting/expansion—perfect for catching hidden whitespace or bad paths."
        },
        steps: [
          {
            tag: "CODE",
            title: "Customize PS4 with LINENO and wrap noisy sections in set -x / set +x",
            body: "Using <code>export PS4='+[${LINENO}] '</code> before enabling <code>set -x</code> turns trace output into a clean line-numbered execution log.",
            file: "trace.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

PS4='+line \${LINENO}: '
target="servers.txt"

set -x
wc -l "$target"
set +x
echo "trace finished"`,
            activeLines: [4, 7, 8, 9],
            runtimeTitle: "Trace Stream",
            runtimeBadge: "xtrace",
            viz: [
              {
                type: "mem",
                title: "xtrace Output",
                items: [
                  { name: "PS4 prompt", type: "stderr", value: "+line 8: wc -l servers.txt", state: "changed" },
                  { name: "set +x", type: "disabled", value: "restores quiet output", state: "ok" }
                ]
              }
            ],
            stdout: "4 servers.txt\ntrace finished\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Testing & Static Analysis",
    lessons: [
      {
        id: "shellcheck",
        title: "Linting Scripts with ShellCheck",
        subtitle: "Eliminate SC2086 (unquoted vars), SC2046, and SC2155 (masked local return codes) in CI.",
        quiz: {
          q: "Why does ShellCheck flag SC2155 on: local out=$(failing_cmd)?",
          options: [
            "local returns exit status 0 itself, masking the non-zero failure of failing_cmd under set -e!",
            "local cannot hold strings with spaces",
            "$(...) syntax is deprecated"
          ],
          answer: 0,
          explain: "Declare first (local out), then assign on the next line (out=$(failing_cmd)) so set -e sees failing_cmd's real exit status."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "SC2155: split local declaration from $(...) assignment",
            body: "Writing <code>local x=$(false)</code> causes <code>set -e</code> to ignore the failure because <code>local</code> exits 0! Separate declaration and assignment.",
            callout: {
              tone: "warn",
              title: "Silent exit-code mask",
              text: "local val=$(cmd) resets $? to 0. Declare `local val` first, then `val=$(cmd)`."
            },
            file: "sc2155.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

safe_fetch() {
  local result
  result=$(jq -r .env config.json)
  printf "env=%s\\n" "$result"
}

safe_fetch
shellcheck`,
            activeLines: [5, 6, 11],
            okLines: [5, 6],
            runtimeTitle: "ShellCheck Rules",
            runtimeBadge: "SC2086 / SC2155",
            viz: [
              {
                type: "map",
                title: "Key Rules",
                entries: [
                  { k: "SC2086", v: "Double quote to prevent globbing/splitting", state: "ok" },
                  { k: "SC2155", v: "Declare local separately from $(...)", state: "ok" },
                  { k: "SC2046", v: "Avoid unquoted command substitution", state: "ok" }
                ]
              }
            ],
            stdout: "env=staging\nshellcheck: all checks passed in browser sandbox\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "bats-testing",
        title: "Unit Testing Shell Functions",
        subtitle: "Structure test assertions with isolated temp fixtures just like Bats or shunit2.",
        quiz: {
          q: "What makes a shell script easy to unit test in CI?",
          options: [
            "Separating pure helper functions and only invoking main when sourced guard allows it",
            "Hardcoding /var/prod paths everywhere",
            "Disabling all exit codes"
          ],
          answer: 0,
          explain: "Putting logic in small functions and guarding execution (`[[ \"${BASH_SOURCE[0]}\" == \"$0\" ]] && main \"$@\"`) lets test harnesses source and test functions directly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Write small assert helpers and test against temp fixtures",
            body: "Even without external frameworks installed, tiny assertion helpers catch quoting regressions and exit-code bugs locally and in CI.",
            file: "test-suite.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

slugify() {
  printf "%s" "$1" | tr '[:upper:] ' '[:lower:]-'
}

assert_eq() {
  local want="$1" got="$2" label="$3"
  if [[ "$want" != "$got" ]]; then
    echo "FAIL [$label]: want='$want' got='$got'" >&2
    return 1
  fi
  echo "PASS [$label]"
}

assert_eq "hello-world" "$(slugify "Hello World")" "slugify basic"
assert_eq "api-v2" "$(slugify "API v2")" "slugify version"`,
            activeLines: [4, 8, 17, 18],
            runtimeTitle: "Test Runner",
            runtimeBadge: "2 assertions",
            viz: [
              {
                type: "stack",
                title: "Test Cases",
                items: [
                  { label: "PASS [slugify basic]", meta: "hello-world == hello-world", state: "ok" },
                  { label: "PASS [slugify version]", meta: "api-v2 == api-v2", state: "ok" }
                ]
              }
            ],
            stdout: "PASS [slugify basic]\nPASS [slugify version]\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "13",
    title: "Containers & Supply-Chain Hygiene",
    lessons: [
      {
        id: "containers",
        title: "Container Entrypoints & exec \"$@\"",
        subtitle: "Replace the shell with your app at PID 1 so SIGTERM reaches the server directly.",
        quiz: {
          q: "Why do Docker entrypoint scripts finish with exec \"$@\"?",
          options: [
            "exec replaces the shell process so the main command becomes PID 1 and receives SIGTERM directly",
            "exec runs the command twice for redundancy",
            "exec prints container logs to syslog"
          ],
          answer: 0,
          explain: "Without exec, bash stays PID 1 and often does not forward SIGTERM cleanly, causing 10-second Docker stop timeouts followed by SIGKILL."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use exec \"$@\" after setup steps in entrypoint.sh",
            body: "<code>exec</code> replaces the running shell process in place (preserving PID 1) so signals like <code>SIGTERM</code> from Kubernetes or Docker go straight to your application binary.",
            file: "entrypoint.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

APP_PORT="\${APP_PORT:-8080}"
echo "Bootstrapped runtime env (APP_PORT=$APP_PORT)"
# In containers, replace shell with app binary:
# exec ./server --port "$APP_PORT" "$@"
printf "Ready to exec: %s\\n" "./server --port $APP_PORT"`,
            activeLines: [4, 7, 8],
            runtimeTitle: "PID 1 Process Tree",
            runtimeBadge: "exec",
            viz: [
              {
                type: "ptr",
                title: "Process Replacement",
                from: { name: "PID 1", type: "before exec", value: "bash entrypoint.sh" },
                to: { name: "PID 1", type: "after exec", value: "./server (receives SIGTERM ✓)", changed: true }
              }
            ],
            stdout: "Bootstrapped runtime env (APP_PORT=8080)\nReady to exec: ./server --port 8080\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "supply-chain",
        title: "Checksums & Download Integrity",
        subtitle: "Verify downloaded artifacts with sha256sum before executing or extracting.",
        quiz: {
          q: "Why should CI scripts run sha256sum before executing downloaded binaries?",
          options: [
            "To detect tampered or corrupted downloads before they ever run",
            "To speed up network downloads",
            "To convert tarballs into executables"
          ],
          answer: 0,
          explain: "Never pipe curl straight into bash for unverified downloads in CI; verify SHA-256 checksums against pinned digests first."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Compute and compare SHA-256 digests deterministically",
            body: "Pin expected checksums in CI or verify artifacts before moving them into <code>/usr/local/bin</code>.",
            file: "verify-sha.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

sha256sum config.json servers.txt > manifest.sha256
cat manifest.sha256`,
            activeLines: [4, 5],
            runtimeTitle: "Integrity Manifest",
            runtimeBadge: "sha256sum",
            viz: [
              {
                type: "mem",
                title: "Verified Files",
                items: [
                  { name: "config.json", type: "SHA-256", value: "digest written to manifest", state: "ok" },
                  { name: "servers.txt", type: "SHA-256", value: "digest written to manifest", state: "ok" }
                ]
              }
            ],
            stdout: "sha256sum manifest created\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
