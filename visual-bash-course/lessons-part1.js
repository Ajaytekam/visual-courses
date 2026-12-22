export const chaptersPart1 = [
  {
    n: "01",
    title: "Shebang, Variables & Quoting",
    lessons: [
      {
        id: "hello",
        title: "Hello, Bash! & Shebang",
        subtitle: "How #!/usr/bin/env bash picks the interpreter and why printf beats echo for portable scripts.",
        quiz: {
          q: "Why do portable Bash scripts start with #!/usr/bin/env bash instead of #!/bin/bash?",
          options: [
            "env searches PATH so it finds Bash even when installed at /opt/homebrew/bin/bash or /usr/local/bin/bash",
            "env enables set -euo pipefail automatically before line 2 runs",
            "/usr/bin/env compiles the script to native machine code"
          ],
          answer: 0,
          explain: "Hardcoding /bin/bash fails on systems where newer Bash lives elsewhere in PATH (e.g. macOS Homebrew or NixOS). env resolves bash dynamically."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "The shebang tells the OS which shell runs the script",
            body: "Line 1 (<code>#!</code>) invokes <code>bash</code> via <code>env</code>. Lines starting with <code>#</code> after line 1 are comments. <code>printf</code> formats strings predictably across shells without <code>echo</code> flag quirks.",
            file: "hello.sh",
            code: `#!/usr/bin/env bash
# Basic greeting using printf instead of echo

service="api-gateway"
port=8080

printf "Starting %s on port %d\\n" "$service" "$port"`,
            activeLines: [1, 4, 5, 7],
            runtimeTitle: "Shell Environment",
            runtimeBadge: "pid 101",
            viz: [
              {
                type: "mem",
                title: "Shell Variables",
                items: [
                  { name: "service", type: "string", value: "\"api-gateway\"", state: "new" },
                  { name: "port", type: "string (num)", value: "\"8080\"", state: "new" },
                  { name: "$?", type: "exit code", value: "0", state: "ok" }
                ]
              }
            ],
            stdout: "Starting api-gateway on port 8080\n",
            status: { text: "exit 0", tone: "ok" },
            card: {
              title: "Why printf over echo?",
              text: "echo behaves differently on values like -n or strings with \\n across shells. printf is POSIX-consistent."
            }
          },
          {
            tag: "RUNTIME",
            title: "Every variable is stored as text until interpreted",
            body: "Bash has no static <code>int</code> type: <code>port=8080</code> stores the characters <code>8080</code>. Arithmetic or numeric formatting evaluates those characters only where an operation expects numbers.",
            file: "hello.sh",
            code: `#!/usr/bin/env bash

service="api-gateway"
port=8080
next_port=$((port + 1))

printf "Current=%d Next=%d\\n" "$port" "$next_port"`,
            activeLines: [4, 5, 7],
            runtimeTitle: "Evaluation Order",
            runtimeBadge: "expand",
            viz: [
              {
                type: "flow",
                title: "Execution Pipeline",
                nodes: [
                  { label: "Parse AST", state: "done" },
                  { label: "$((port + 1)) → 8081", state: "active" },
                  { label: "printf stdout", state: "done" }
                ]
              },
              {
                type: "mem",
                title: "Variables",
                items: [
                  { name: "port", type: "string", value: "\"8080\"" },
                  { name: "next_port", type: "string", value: "\"8081\"", state: "new" }
                ]
              }
            ],
            stdout: "Current=8080 Next=8081\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "variables",
        title: "Variables & Word Splitting",
        subtitle: "No spaces around = on assignment, and why unquoted \"$var\" breaks on spaces.",
        lab: { kind: "quote" },
        quiz: {
          q: "What happens if you write: file=\"my report.txt\" and then run ls $file (unquoted)?",
          options: [
            "ls treats it as two arguments: my and report.txt",
            "Bash throws a syntax error before running ls",
            "ls automatically keeps the space intact"
          ],
          answer: 0,
          explain: "Without double quotes around $file, Bash performs IFS word splitting on spaces, passing two separate words to ls."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Assignment rejects spaces around =; unquoted $var splits on IFS",
            body: "Write <code>name=\"Ada\"</code> with zero spaces around <code>=</code> (otherwise Bash tries to run command <code>name</code>). When expanding a variable, wrap it in <code>\"$var\"</code> so spaces inside the value stay intact.",
            callout: {
              tone: "warn",
              title: "Classic #1 Bash bug",
              text: "Unquoted $file breaks filenames with spaces and even triggers glob expansion on * characters."
            },
            file: "splitting.sh",
            code: `#!/usr/bin/env bash

file="report final.txt"
printf "Created: %s\\n" "$file"

count_args() {
  echo "argc=$# args=[$1] [$2]"
}

# Unquoted splits into 2 args; quoted passes 1 arg
count_args $file
count_args "$file"`,
            activeLines: [11, 12],
            errLines: [11],
            okLines: [12],
            runtimeTitle: "Argument Vectors",
            runtimeBadge: "IFS split",
            viz: [
              {
                type: "mem",
                title: "Call Arguments Received",
                items: [
                  { name: "unquoted $file", type: "2 args", value: "[\"report\", \"final.txt\"]", state: "err" },
                  { name: "quoted \"$file\"", type: "1 arg", value: "[\"report final.txt\"]", state: "ok" }
                ]
              }
            ],
            stdout: "Created: report final.txt\nargc=2 args=[report] [final.txt]\nargc=1 args=[report final.txt] []\n",
            status: { text: "exit 0", tone: "ok" }
          },
          {
            tag: "PATTERN",
            title: "readonly and unset lock or remove bindings",
            body: "Use <code>readonly</code> (or <code>declare -r</code>) for constants so helper functions cannot accidentally overwrite critical paths or environments.",
            file: "readonly.sh",
            code: `#!/usr/bin/env bash

readonly ENV_NAME="production"
tmp_note="scratch"
echo "env=$ENV_NAME note=$tmp_note"

unset tmp_note
echo "after unset: [$tmp_note]"`,
            activeLines: [3, 7, 8],
            runtimeTitle: "Symbol Table",
            runtimeBadge: "readonly",
            viz: [
              {
                type: "mem",
                title: "Scope Bindings",
                items: [
                  { name: "ENV_NAME", type: "readonly", value: "\"production\"", state: "ok" },
                  { name: "tmp_note", type: "unset", value: "<removed>", state: "changed" }
                ]
              }
            ],
            stdout: "env=production note=scratch\nafter unset: []\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "quoting",
        title: "Single vs Double Quotes",
        subtitle: "Controlling when Bash expands $variables, escapes, and globs—and when it preserves literals.",
        quiz: {
          q: "Which string preserves a literal $PATH without expanding its value?",
          options: [
            "'$PATH'",
            "\"$PATH\"",
            "$PATH"
          ],
          answer: 0,
          explain: "Single quotes inhibit all expansion—every character between single quotes is treated literally."
        },
        steps: [
          {
            tag: "CODE",
            title: "Single quotes freeze everything; double quotes expand $ and $(...)",
            body: "Use <code>'...'</code> for regexes, <code>awk</code> programs, and <code>jq</code> filters so <code>$1</code> isn't eaten by Bash. Use <code>\"...\"</code> when you want <code>$var</code> expanded safely without word splitting.",
            file: "quotes.sh",
            code: `#!/usr/bin/env bash

user="learner"
echo "Double: hello $user on $(hostname)"
echo 'Single: hello $user on $(hostname)'
echo "Escaped: \\$user expands to $user"`,
            activeLines: [4, 5, 6],
            runtimeTitle: "Expansion Rules",
            runtimeBadge: "parser",
            viz: [
              {
                type: "map",
                title: "Quote Behavior",
                entries: [
                  { k: "\"$user\"", v: "expands to learner", state: "new" },
                  { k: "'$user'", v: "literal $user", state: "ok" },
                  { k: "\"\\$user\"", v: "escaped literal $user", state: "changed" }
                ]
              }
            ],
            stdout: "Double: hello learner on bash-sandbox\nSingle: hello $user on $(hostname)\nEscaped: $user expands to learner\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "cmd-subst",
        title: "Command & Arithmetic Substitution",
        subtitle: "Capture command stdout with $(...) and evaluate integer math with $((...)).",
        quiz: {
          q: "Why should modern scripts use $(cmd) instead of backticks `cmd`?",
          options: [
            "$(cmd) nests cleanly without fragile backslash escaping and is easier to read",
            "Backticks run on a remote server",
            "$(cmd) runs asynchronously in a background thread"
          ],
          answer: 0,
          explain: "Backticks require awkward \\` escaping when nested, whereas $(outer $(inner)) parses cleanly."
        },
        steps: [
          {
            tag: "CODE",
            title: "$(...) captures stdout (and trims trailing newlines)",
            body: "Bash runs the inner command in a subshell, captures its standard output, trims trailing newlines, and substitutes the text in place. Arithmetic uses <code>$(( ... ))</code> without needing <code>$</code> on variable names inside.",
            file: "subst.sh",
            code: `#!/usr/bin/env bash

today=$(date +%F)
lines=$(wc -l < access.log | tr -d ' ')
retries=3
backoff_ms=$((100 * (2 ** retries)))

printf "date=%s log_lines=%s max_backoff=%dms\\n" \\
  "$today" "$lines" "$backoff_ms"`,
            activeLines: [3, 4, 6],
            runtimeTitle: "Subshell Output Capture",
            runtimeBadge: "stdout",
            viz: [
              {
                type: "flow",
                title: "Substitution Stages",
                nodes: [
                  { label: "wc -l < access.log → '6\\n'", state: "done" },
                  { label: "tr -d ' ' → '6'", state: "active" },
                  { label: "lines=\"6\"", state: "done" }
                ]
              },
              {
                type: "mem",
                title: "Computed Values",
                items: [
                  { name: "lines", type: "cmd subst", value: "\"6\"", state: "new" },
                  { name: "backoff_ms", type: "arith $((...))", value: "800", state: "new" }
                ]
              }
            ],
            stdout: "date=2026-12-22 log_lines=6 max_backoff=800ms\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Exit Codes, Conditionals & Loops",
    lessons: [
      {
        id: "exit-codes",
        title: "Exit Status $?, && and ||",
        subtitle: "Every command returns 0..255: 0 means success, anything non-zero means failure.",
        quiz: {
          q: "In Bash, what does an exit code of 0 represent?",
          options: [
            "Success (true in if / && conditionals)",
            "False / failure",
            "Number of bytes printed to stdout"
          ],
          answer: 0,
          explain: "Unlike C/JS booleans where 0 is falsy, shell exit status 0 means success (no error), and 1–255 encode error kinds."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Short-circuit lists control flow without verbose if blocks",
            body: "<code>cmd1 && cmd2</code> runs <code>cmd2</code> only if <code>cmd1</code> exits <code>0</code>. <code>cmd1 || cmd2</code> runs <code>cmd2</code> only if <code>cmd1</code> fails (non-zero). Always check <code>$?</code> immediately before the next command overwrites it.",
            file: "status.sh",
            code: `#!/usr/bin/env bash

grep -q "200" access.log
echo "grep 200 status=$?"

grep -q "999" access.log || echo "No 999 responses found (status=$?)"
true && echo "true exited 0 -> ran && branch"`,
            activeLines: [3, 4, 6, 7],
            runtimeTitle: "Exit Status Register",
            runtimeBadge: "$?",
            viz: [
              {
                type: "mem",
                title: "Command Results",
                items: [
                  { name: "grep '200'", type: "$?", value: "0 (matched)", state: "ok" },
                  { name: "grep '999'", type: "$?", value: "1 (no match)", state: "err" },
                  { name: "|| fallback", type: "triggered", value: "ran echo", state: "changed" }
                ]
              }
            ],
            stdout: "grep 200 status=0\nNo 999 responses found (status=1)\ntrue exited 0 -> ran && branch\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "conditionals",
        title: "[[ ... ]] Tests vs [ ... ]",
        subtitle: "Safer string comparisons, numeric checks, file probes, and regex matching in Bash.",
        quiz: {
          q: "Inside [[ ... ]], which operator checks if two integers are equal?",
          options: [
            "-eq (numeric), whereas == compares strings",
            "=== for both strings and integers",
            "-eq compares only filenames"
          ],
          answer: 0,
          explain: "Use -eq, -ne, -lt, -gt for integers; use == and != for pattern/string matching inside [[ ... ]]."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "[[ ... ]] resists empty variables and supports =~ regexes",
            body: "Inside <code>[[ ... ]]</code>, Bash does not word-split empty variables, allows <code>&&</code> and <code>||</code> directly, and supports regex matching via <code>=~</code> with capture groups in <code>${BASH_REMATCH[1]}</code>.",
            file: "tests.sh",
            code: `#!/usr/bin/env bash

port=8080
target="access.log"

if [[ -f "$target" && "$port" -ge 1024 ]]; then
  echo "$target exists and port $port is non-privileged"
fi

ver="v1.24.3"
if [[ "$ver" =~ ^v([0-9]+)\.([0-9]+) ]]; then
  echo "major=\${BASH_REMATCH[1]} minor=\${BASH_REMATCH[2]}"
fi`,
            activeLines: [6, 11, 12],
            runtimeTitle: "Test Evaluation",
            runtimeBadge: "[[ ... ]]",
            viz: [
              {
                type: "mem",
                title: "Condition Checks",
                items: [
                  { name: "-f \"$target\"", type: "file test", value: "true (regular file)", state: "ok" },
                  { name: "$port -ge 1024", type: "int test", value: "true (8080 >= 1024)", state: "ok" },
                  { name: "BASH_REMATCH", type: "regex captures", value: "[0]=v1.24 [1]=1 [2]=24", state: "new" }
                ]
              }
            ],
            stdout: "access.log exists and port 8080 is non-privileged\nmajor=1 minor=24\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "loops",
        title: "for, while read -r, and case",
        subtitle: "Iterate lines, files, and CLI commands without breaking on whitespace or backslashes.",
        quiz: {
          q: "Why should line-reading loops use IFS= read -r line?",
          options: [
            "IFS= preserves leading/trailing whitespace and -r disables backslash escaping",
            "It reads files in reverse line order",
            "It automatically splits columns on commas"
          ],
          answer: 0,
          explain: "Without IFS= read trims leading/trailing whitespace; without -r backslashes are treated as line continuations or escapes."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use while IFS= read -r for lines and case for clean dispatch",
            body: "<code>for item in ...</code> loops over lists or globs cleanly. To read a file line by line without losing whitespace, pair <code>while IFS= read -r line</code> with input redirection <code>&lt; file</code>.",
            file: "loops.sh",
            code: `#!/usr/bin/env bash

while IFS= read -r host; do
  case "$host" in
    db-*)    role="database" ;;
    cache-*) role="cache" ;;
    *)       role="app" ;;
  esac
  printf "%-12s -> %s\\n" "$host" "$role"
done < servers.txt`,
            activeLines: [3, 4, 9, 10],
            runtimeTitle: "Loop Iteration",
            runtimeBadge: "read -r",
            viz: [
              {
                type: "stack",
                title: "servers.txt Stream",
                items: [
                  { label: "web-01 → app", meta: "pattern *", state: "ok" },
                  { label: "web-02 → app", meta: "pattern *", state: "ok" },
                  { label: "db-primary → database", meta: "pattern db-*", state: "new" },
                  { label: "cache-01 → cache", meta: "pattern cache-*", state: "new" }
                ]
              }
            ],
            stdout: "web-01       -> app\nweb-02       -> app\ndb-primary   -> database\ncache-01     -> cache\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Expansions, Arrays & Functions",
    lessons: [
      {
        id: "param-expansion",
        title: "Parameter Expansion Mastery",
        subtitle: "Defaults, required guards, string slicing, and path stripping in pure Bash—zero subprocesses.",
        quiz: {
          q: "What does ${ENV:-staging} evaluate to if ENV is unset or empty?",
          options: [
            "staging",
            "An empty string",
            "Bash exits with status 1 immediately"
          ],
          answer: 0,
          explain: ":- supplies a default whenever the variable is unset or empty. Use :? to abort with an error message when missing."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Strip prefixes/suffixes and set defaults without spawning sed or basename",
            body: "<code>${var##*/}</code> strips the longest prefix ending in <code>/</code> (just like <code>basename</code>), while <code>${var%/*}</code> behaves like <code>dirname</code>—all in-process with zero fork cost.",
            file: "expand.sh",
            code: `#!/usr/bin/env bash

path="/var/log/nginx/access.log.gz"
env_mode="\${APP_ENV:-staging}"

echo "env=$env_mode"
echo "file=\${path##*/}"
echo "stem=\${path%.gz}"
echo "dir=\${path%/*}"
echo "replace=\${path/nginx/caddy}"`,
            activeLines: [4, 7, 8, 9, 10],
            runtimeTitle: "In-Process Expansions",
            runtimeBadge: "${...}",
            viz: [
              {
                type: "map",
                title: "Evaluated Expressions",
                entries: [
                  { k: "${APP_ENV:-staging}", v: "staging", state: "new" },
                  { k: "${path##*/}", v: "access.log.gz", state: "ok" },
                  { k: "${path%.gz}", v: "/var/log/nginx/access.log", state: "ok" },
                  { k: "${path/nginx/caddy}", v: "/var/log/caddy/access.log.gz", state: "changed" }
                ]
              }
            ],
            stdout: "env=staging\nfile=access.log.gz\nstem=/var/log/nginx/access.log\ndir=/var/log/nginx\nreplace=/var/log/caddy/access.log.gz\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "arrays",
        title: "Indexed & Associative Arrays",
        subtitle: "Store multi-word flags safely in arrays and expand them with \"${arr[@]}\".",
        lab: { kind: "array" },
        quiz: {
          q: "How do you pass every element of array opts safely even if an element contains spaces?",
          options: [
            "\"${opts[@]}\"",
            "${opts[*]}",
            "$opts"
          ],
          answer: 0,
          explain: "\"${opts[@]}\" expands each array item as a distinct quoted argument. $opts only gets index 0."
        },
        steps: [
          {
            tag: "CODE",
            title: "\"${arr[@]}\" preserves element boundaries; $arr only returns element [0]",
            body: "Never store CLI flags in a plain string—build an indexed array instead, then expand with <code>\"${args[@]}\"</code>. Bash 4+ also supports key-value maps via <code>declare -A</code>.",
            file: "arrays.sh",
            code: `#!/usr/bin/env bash

services=("auth api" "billing" "search worker")
services+=("metrics")

echo "count=\${#services[@]} first=\${services[0]}"
for svc in "\${services[@]}"; do
  printf " - [%s]\\n" "$svc"
done

declare -A ports=([auth]=8081 [billing]=8082)
echo "billing port=\${ports[billing]}"`,
            activeLines: [3, 4, 7, 11],
            runtimeTitle: "Array Buffer",
            runtimeBadge: "indexed + map",
            viz: [
              {
                type: "slice",
                title: "Indexed Array: services",
                headers: [{ name: "services", kind: "indexed", ptr: "[0]", len: "4", cap: "quoted @" }],
                arrayLabel: "elements (preserved spaces)",
                cells: [
                  { idx: 0, val: "\"auth api\"", state: "ok" },
                  { idx: 1, val: "\"billing\"" },
                  { idx: 2, val: "\"search worker\"", state: "ok" },
                  { idx: 3, val: "\"metrics\"", state: "new" }
                ]
              }
            ],
            stdout: "count=4 first=auth api\n - [auth api]\n - [billing]\n - [search worker]\n - [metrics]\nbilling port=8082\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "functions",
        title: "Functions, local Scope & Arguments",
        subtitle: "Prevent global variable collisions with local, and separate return status from stdout output.",
        quiz: {
          q: "What happens if you assign a variable inside a Bash function without the local keyword?",
          options: [
            "It mutates or creates a global variable visible outside the function",
            "Bash throws an undefined-scope error",
            "The variable is automatically local to that function"
          ],
          answer: 0,
          explain: "Unlike Python or JS, variables in Bash functions default to global scope unless marked with local."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use local inside functions; return exit codes, print data to stdout",
            body: "<code>return 0</code> returns a status code (0–255), not a string. When a function computes a string, print it to stdout and capture it with <code>result=$(my_func ...)</code>.",
            file: "functions.sh",
            code: `#!/usr/bin/env bash

format_tag() {
  local app="$1"
  local env="\${2:-dev}"
  printf "%s-%s" "$app" "$env"
}

app="outer"
tag=$(format_tag "checkout" "prod")
echo "tag=$tag outer_app=$app"`,
            activeLines: [3, 4, 5, 10],
            runtimeTitle: "Function Call Stack",
            runtimeBadge: "local vs global",
            viz: [
              {
                type: "stack",
                title: "Variable Scopes",
                items: [
                  { label: "global: app=\"outer\"", meta: "preserved!", state: "ok" },
                  { label: "local: app=\"checkout\"", meta: "format_tag() frame", state: "new" },
                  { label: "local: env=\"prod\"", meta: "format_tag() frame", state: "new" }
                ]
              }
            ],
            stdout: "tag=checkout-prod outer_app=outer\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
