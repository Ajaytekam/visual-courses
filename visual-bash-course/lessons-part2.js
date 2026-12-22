export const chaptersPart2 = [
  {
    n: "04",
    title: "Streams, Redirection & Pipelines",
    lessons: [
      {
        id: "streams",
        title: "FD 0/1/2 & 2>&1 Ordering Trap",
        subtitle: "Why > out.log 2>&1 works while 2>&1 > out.log sends errors to the terminal.",
        quiz: {
          q: "What does cmd > run.log 2>&1 do?",
          options: [
            "Points stdout (FD 1) to run.log, then points stderr (FD 2) to the same destination as FD 1",
            "Sends stdout to terminal and stderr to run.log",
            "Deletes run.log before running cmd"
          ],
          answer: 0,
          explain: "Redirections are applied left-to-right. Redirect FD 1 to run.log first so 2>&1 duplicates that file descriptor."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Redirections evaluate strictly left to right",
            body: "FD <code>1</code> (stdout) and FD <code>2</code> (stderr) start pointing at the terminal. Writing <code>&gt; file 2&gt;&amp;1</code> points FD 1 to <code>file</code> first, then copies FD 1’s target into FD 2.",
            file: "streams.sh",
            code: `#!/usr/bin/env bash

emit() {
  echo "info: step complete"
  echo "warn: cache miss" >&2
}

emit > combined.log 2>&1
echo "--- combined.log ---"
cat combined.log`,
            activeLines: [4, 5, 8],
            runtimeTitle: "File Descriptor Table",
            runtimeBadge: "FD 0/1/2",
            viz: [
              {
                type: "ptr",
                title: "Step 1: > combined.log",
                from: { name: "FD 1 (stdout)", type: "stream", value: "writer" },
                to: { name: "combined.log", type: "file", value: "open O_WRONLY|O_TRUNC", changed: false }
              },
              {
                type: "ptr",
                title: "Step 2: 2>&1",
                from: { name: "FD 2 (stderr)", type: "stream", value: "writer" },
                to: { name: "FD 1 target", type: "dup", value: "combined.log ✓", changed: true }
              }
            ],
            stdout: "--- combined.log ---\ninfo: step complete\nwarn: cache miss\n",
            status: { text: "exit 0", tone: "ok" }
          },
          {
            tag: "WATCH OUT",
            title: "2>&1 > file leaves stderr pointing at the terminal!",
            body: "If you put <code>2&gt;&amp;1</code> first, FD 2 copies FD 1’s original target (terminal) before FD 1 switches to the file.",
            file: "streams-order.sh",
            code: `#!/usr/bin/env bash

# Correct in modern Bash: &> redirects both 1 and 2
echo "both streams captured" &> run.log
cat run.log`,
            activeLines: [4],
            okLines: [4],
            runtimeTitle: "Shorthand &>",
            runtimeBadge: "Bash 4+",
            viz: [
              {
                type: "flow",
                title: "Stream Routing (&>)",
                nodes: [
                  { label: "FD 1 (stdout)", state: "active" },
                  { label: "FD 2 (stderr)", state: "active" },
                  { label: "run.log", state: "done" }
                ]
              }
            ],
            stdout: "both streams captured\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "pipelines",
        title: "Pipelines, PIPESTATUS & Subshells",
        subtitle: "Streaming stdout to stdin, checking earlier stage exit codes, and avoiding subshell variable loss.",
        lab: { kind: "pipe" },
        quiz: {
          q: "Why does count stay 0 in: count=0; printf 'a\\nb\\n' | while read -r _; do ((count++)); done?",
          options: [
            "Each stage of a pipeline runs in a subshell, so count++ modifies a copy and exits",
            "printf closes stdin before the loop starts",
            "((count++)) is invalid inside while loops"
          ],
          answer: 0,
          explain: "Every command connected by | executes in a separate subshell (unless lastpipe is set without job control). Redirect with < <(...) or a file instead."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Pipeline stages run in subshells—avoid mutating variables inside them",
            body: "Notice how <code>while read</code> fed by a <code>|</code> pipe increments a copy of <code>count</code> that disappears when the subshell exits. Feed the loop via redirection (<code>&lt; file</code> or <code>&lt;&lt;&lt;</code>) so it stays in the current shell!",
            file: "pipe-subshell.sh",
            code: `#!/usr/bin/env bash

count=0
printf "a\\nb\\nc\\n" | while IFS= read -r _; do
  count=$((count + 1))
done
echo "after pipe: count=$count"

while IFS= read -r _; do
  count=$((count + 1))
done < servers.txt
echo "after redirect: count=$count"`,
            activeLines: [4, 7, 9, 12],
            errLines: [4],
            okLines: [9],
            runtimeTitle: "Subshell vs Current Shell",
            runtimeBadge: "pipe trap",
            viz: [
              {
                type: "lanes",
                title: "Process Execution",
                lanes: [
                  { name: "main shell", blocks: [{ label: "count=0", tone: "a" }, { label: "redirect loop → count=4", tone: "ok" }] },
                  { name: "pipe subshell", blocks: [{ label: "copy count=3 (discarded)", tone: "warn" }] }
                ]
              }
            ],
            stdout: "after pipe: count=0\nafter redirect loop: count=4\n".replace("after redirect loop:", "after redirect:"),
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "heredocs",
        title: "Here-Documents & Here-Strings",
        subtitle: "Feed multi-line blocks safely into commands and control expansion with quoted delimiters.",
        quiz: {
          q: "What is the difference between <<EOF and <<'EOF'?",
          options: [
            "<<'EOF' disables variable/command expansion inside the block; <<EOF expands $vars",
            "<<'EOF' appends to an existing file",
            "<<EOF raises a syntax error on blank lines"
          ],
          answer: 0,
          explain: "Quoting the delimiter (<<'EOF') acts like single quotes across the entire heredoc, ideal for generating scripts or YAML with $vars."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use <<'EOF' for literal templates and <<< for one-line stdin",
            body: "Here-docs feed multi-line stdin directly without calling <code>echo</code> over and over. Quote the delimiter whenever the template contains literal <code>$VAR</code> placeholders.",
            file: "heredoc.sh",
            code: `#!/usr/bin/env bash

env_name="staging"
cat <<EOF
app_env=$env_name
EOF

cat <<'EOF'
literal=$env_name
EOF

grep -o "port=[0-9]*" <<< "listen port=9090 tls=true"`,
            activeLines: [4, 8, 12],
            runtimeTitle: "Stdin Buffers",
            runtimeBadge: "heredoc",
            viz: [
              {
                type: "mem",
                title: "Expansion Mode",
                items: [
                  { name: "<<EOF", type: "expanded", value: "app_env=staging", state: "new" },
                  { name: "<<'EOF'", type: "literal", value: "literal=$env_name", state: "ok" },
                  { name: "<<< string", type: "here-string", value: "port=9090", state: "changed" }
                ]
              }
            ],
            stdout: "app_env=staging\nliteral=$env_name\nport=9090\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "05",
    title: "Text Processing & Filtering",
    lessons: [
      {
        id: "grep-sort-uniq",
        title: "grep, sort & uniq -c Pipelines",
        subtitle: "Turn raw access logs into ranked error counts in one readable pipeline.",
        quiz: {
          q: "Why must you run sort before uniq -c?",
          options: [
            "uniq only deduplicates adjacent identical lines",
            "uniq rejects unsorted files with exit code 2",
            "sort converts tabs to spaces first"
          ],
          answer: 0,
          explain: "uniq collapses consecutive matching lines; sorting first ensures identical values across the file end up next to each other."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Filter → normalize → sort → count",
            body: "Compose small Unix tools with <code>|</code>: filter server errors from <code>access.log</code>, extract the HTTP method and route, sort them, and tally frequencies with <code>uniq -c</code>.",
            file: "triage.sh",
            code: `#!/usr/bin/env bash

echo "All HTTP status counts:"
cut -d' ' -f4 access.log | sort | uniq -c | sort -rn

echo "Server errors (5xx):"
grep -E " 5[0-9]{2} " access.log`,
            activeLines: [4, 7],
            runtimeTitle: "Pipeline Stages",
            runtimeBadge: "log triage",
            viz: [
              {
                type: "flow",
                title: "Data Transformation",
                nodes: [
                  { label: "access.log (6 lines)", state: "done" },
                  { label: "cut -d' ' -f4 → codes", state: "done" },
                  { label: "sort | uniq -c", state: "active" },
                  { label: "sort -rn → top", state: "done" }
                ]
              }
            ],
            stdout: "All HTTP status counts:\n   3 200\n   1 502\n   1 500\n   1 401\nServer errors (5xx):\n2026-12-22T10:01:14Z GET /api/users 500 210ms\n2026-12-22T10:01:24Z POST /api/orders 502 185ms\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "cut-tr-sed",
        title: "cut, tr & sed Stream Transforms",
        subtitle: "Slice fields, normalize casing/characters, and rewrite text streams cleanly.",
        quiz: {
          q: "Which command cleanly converts all uppercase letters to lowercase on stdin?",
          options: [
            "tr '[:upper:]' '[:lower:]'",
            "cut -f lowercase",
            "uniq -l"
          ],
          answer: 0,
          explain: "tr translates or deletes single characters from stdin using POSIX character classes like [:upper:] and [:lower:]."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use tr for character classes and sed for regex substitutions",
            body: "<code>cut</code> splits fixed single-character delimiters, <code>tr</code> swaps or deletes individual characters, and <code>sed 's/old/new/g'</code> rewrites regex matches across lines.",
            file: "streams-text.sh",
            code: `#!/usr/bin/env bash

echo "HOST_NAME_PROD" | tr '[:upper:]_' '[:lower:]-'
cut -d',' -f2,4 notes.csv
sed 's/staging/production/g' <<< "env=staging region=us-east"`,
            activeLines: [3, 4, 5],
            runtimeTitle: "Filter Functions",
            runtimeBadge: "cut/tr/sed",
            viz: [
              {
                type: "mem",
                title: "Stream Outputs",
                items: [
                  { name: "tr", type: "char map", value: "host-name-prod", state: "new" },
                  { name: "cut -d',' -f2,4", type: "fields", value: "service,status", state: "ok" },
                  { name: "sed s///g", type: "rewrite", value: "env=production ...", state: "changed" }
                ]
              }
            ],
            stdout: "host-name-prod\nservice,status\nauth,ok\nbilling,ok\nsearch,err\nworker,ok\nenv=production region=us-east\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "awk-basics",
        title: "awk Columns & Aggregations",
        subtitle: "Split whitespace/CSV records cleanly and sum numeric columns in an END block.",
        quiz: {
          q: "In awk, what do $0, $1, and NR refer to?",
          options: [
            "Entire line ($0), first field ($1), and 1-based line number (NR)",
            "Script name, first CLI flag, and exit code",
            "Environment variables from the parent shell"
          ],
          answer: 0,
          explain: "awk treats each input line as a record (NR) split into whitespace or -F fields ($1, $2, ...; $0 is the full line)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Always single-quote awk programs so Bash leaves $1 alone",
            body: "Because <code>$1</code> means positional arg 1 in Bash, wrapping the <code>awk</code> script in single quotes (<code>'...'</code>) ensures <code>awk</code> receives <code>$2</code>, <code>$3</code>, and <code>END</code> untouched.",
            file: "awk-demo.sh",
            code: `#!/usr/bin/env bash

echo "Routes in access.log:"
awk '{print NR, $2, $3, $4}' access.log

echo "Total CSV latency_ms:"
tail -n +2 notes.csv | awk -F',' '{sum += $3} END {print sum}'`,
            activeLines: [4, 7],
            runtimeTitle: "Record Processor",
            runtimeBadge: "awk",
            viz: [
              {
                type: "mem",
                title: "awk State",
                items: [
                  { name: "$2, $3, $4", type: "fields", value: "GET /api/users 200", state: "ok" },
                  { name: "sum (END)", type: "accumulator", value: "14 + 88 + 312 + 45 = 459", state: "new" }
                ]
              }
            ],
            stdout: "Routes in access.log:\n1 GET /api/users 200\n2 POST /api/login 401\n3 GET /api/orders 200\n4 GET /api/users 500\n5 GET /health 200\n6 POST /api/orders 502\nTotal CSV latency_ms:\n459\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "jq-json",
        title: "Structured JSON with jq",
        subtitle: "Extract fields and nested keys reliably with jq -r instead of fragile grep/sed hacks.",
        quiz: {
          q: "What does the -r flag do in jq -r .app config.json?",
          options: [
            "Outputs raw unquoted string values instead of JSON-quoted \"learn-bash\"",
            "Recursively modifies config.json in place",
            "Reverses JSON key order"
          ],
          answer: 0,
          explain: "Without -r, jq outputs valid JSON strings with quotes (\"learn-bash\"). Use -r when storing values in shell variables."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use jq -r to assign JSON values safely into shell variables",
            body: "Regexes break on escaped quotes, nested objects, and formatting changes. <code>jq -r</code> gives you clean, raw values straight from <code>config.json</code>.",
            file: "read-json.sh",
            code: `#!/usr/bin/env bash

app=$(jq -r .app config.json)
port=$(jq -r .port config.json)
strict=$(jq -r .features.strict config.json)

printf "app=%s port=%s strict=%s\\n" "$app" "$port" "$strict"
jq keys config.json`,
            activeLines: [3, 4, 5, 8],
            runtimeTitle: "JSON Query",
            runtimeBadge: "jq -r",
            viz: [
              {
                type: "map",
                title: "Extracted Fields",
                entries: [
                  { k: ".app", v: "learn-bash", state: "ok" },
                  { k: ".port", v: "8080", state: "ok" },
                  { k: ".features.strict", v: "true", state: "new" }
                ]
              }
            ],
            stdout: "app=learn-bash port=8080 strict=true\n[\n  \"app\",\n  \"env\",\n  \"features\",\n  \"port\"\n]\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Filesystem, Globs & Subshells",
    lessons: [
      {
        id: "globs",
        title: "Globs, nullglob & Safe Loops",
        subtitle: "Never parse ls output—iterate globs directly and guard against empty matches.",
        quiz: {
          q: "By default (without shopt -s nullglob), what does for f in *.missing expand to if zero files match?",
          options: [
            "The loop runs once with f set literally to '*.missing'",
            "The loop runs zero times",
            "Bash raises an exit status 2 error"
          ],
          answer: 0,
          explain: "Without nullglob, unmatched globs stay literal! Either check [[ -e \"$f\" ]] || continue or enable shopt -s nullglob."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Always guard glob loops for empty directories",
            body: "Enabling <code>shopt -s nullglob</code> makes an unmatched glob expand to zero items instead of the literal string <code>*.missing</code>.",
            file: "globs.sh",
            code: `#!/usr/bin/env bash
shopt -s nullglob

echo "Matched .txt files:"
for f in *.txt; do
  echo " - $f"
done

echo "Matched .missing files:"
for f in *.missing; do
  echo " - $f"
done
echo "done safely"`,
            activeLines: [2, 5, 10],
            okLines: [2],
            runtimeTitle: "Glob Expansion",
            runtimeBadge: "nullglob",
            viz: [
              {
                type: "mem",
                title: "Expanded Lists",
                items: [
                  { name: "*.txt", type: "2 matches", value: "README.txt servers.txt", state: "ok" },
                  { name: "*.missing", type: "nullglob", value: "(empty list, 0 iterations)", state: "new" }
                ]
              }
            ],
            stdout: "Matched .txt files:\n - README.txt\n - servers.txt\nMatched .missing files:\ndone safely\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "subshells",
        title: "Subshells (...) vs Groups { ...; }",
        subtitle: "Isolate temporary directory changes and env vars without leaking side effects.",
        quiz: {
          q: "If you run (cd /tmp && touch a) in a script, what directory is the parent shell in afterward?",
          options: [
            "Its original working directory—cd inside (...) only affects the subshell",
            "/tmp",
            "The script exits because cd cannot run in (...)"
          ],
          answer: 0,
          explain: "Parentheses (...) fork a subshell whose cwd and variable changes vanish when it exits."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "( ... ) isolates state; { ...; } runs in the current shell",
            body: "Wrap temporary <code>cd</code> or scoped variable overrides in <code>( ... )</code> so your main script never loses its working directory. Notice <code>{ ...; }</code> requires spaces inside braces and a trailing semicolon.",
            file: "subshells.sh",
            code: `#!/usr/bin/env bash

mode="default"
(
  mode="scoped-subshell"
  cd /tmp && pwd
  echo "inside: mode=$mode"
)
echo "outside: mode=$mode cwd=$(pwd)"`,
            activeLines: [4, 6, 7, 9],
            runtimeTitle: "Shell Isolation",
            runtimeBadge: "subshell",
            viz: [
              {
                type: "lanes",
                title: "Scope Lifetime",
                lanes: [
                  { name: "parent shell", blocks: [{ label: "cwd=/workspace, mode=default", tone: "a" }, { label: "still /workspace!", tone: "ok" }] },
                  { name: "( subshell )", blocks: [{ label: "cd /tmp, mode=scoped-subshell", tone: "b" }] }
                ]
              }
            ],
            stdout: "/tmp\ninside: mode=scoped-subshell\noutside: mode=default cwd=/workspace\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "find-xargs",
        title: "find & xargs Pipelines",
        subtitle: "Traverse directory trees cleanly and batch results into downstream commands.",
        quiz: {
          q: "When combining find and xargs with arbitrary filenames, how do you prevent spaces or newlines from breaking paths?",
          options: [
            "Use NUL-delimited records: find ... -print0 | xargs -0 ...",
            "Wrap the pipe in double quotes",
            "Sort the output of find first"
          ],
          answer: 0,
          explain: "NUL bytes (\\0) are the only byte never allowed in Unix filenames, making -print0 | xargs -0 100% space-safe."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Filter files with find -type f -name and batch with xargs",
            body: "<code>find</code> discovers matching paths recursively without fragile <code>ls</code> parsing, and <code>xargs</code> feeds them cleanly as arguments to tools like <code>wc</code> or <code>sha256sum</code>.",
            file: "find-xargs.sh",
            code: `#!/usr/bin/env bash

find . -type f -name "*.txt" | sort
echo "--- line counts ---"
find . -type f -name "*.txt" | sort | xargs wc -l`,
            activeLines: [3, 5],
            runtimeTitle: "Tree Traversal",
            runtimeBadge: "find | xargs",
            viz: [
              {
                type: "flow",
                title: "Batch Execution",
                nodes: [
                  { label: "find . -name '*.txt'", state: "done" },
                  { label: "sort", state: "done" },
                  { label: "xargs wc -l ./README.txt ./servers.txt", state: "active" }
                ]
              }
            ],
            stdout: "./README.txt\n./servers.txt\n--- line counts ---\n2 ./README.txt\n4 ./servers.txt\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
