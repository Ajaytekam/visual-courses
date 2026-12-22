export const chaptersPosix = [
  {
    n: "14",
    title: "POSIX sh, Makefiles & CI Scripts",
    lessons: [
      {
        id: "posix-sh",
        title: "Portable POSIX #!/bin/sh vs Bashisms",
        subtitle: "Write scripts that work on minimal Alpine (ash) and Debian (dash) containers where Bash isn't installed.",
        quiz: {
          q: "Which feature works in Bash but is NOT part of POSIX sh?",
          options: [
            "[[ ... ]] and indexed arrays arr=(a b)",
            "case ... in ... esac",
            "printf \"%s\\n\" \"$var\""
          ],
          answer: 0,
          explain: "POSIX sh uses [ ... ] (single brackets), positional parameters ($@), and case—no [[ ]], arrays, or declare -A."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Use [ ... ] with quotes and case patterns in #!/bin/sh",
            body: "Minimal containers like <code>alpine</code> ship BusyBox <code>ash</code>, not GNU Bash. Replacing <code>[[ ]]</code> with quoted <code>[ \"$a\" = \"$b\" ]</code> keeps scripts portable everywhere.",
            file: "portable.sh",
            code: `#!/bin/sh
set -eu

env_name="\${APP_ENV:-dev}"
if [ "$env_name" = "prod" ]; then
  echo "production profile"
else
  echo "non-prod profile: $env_name"
fi`,
            activeLines: [1, 2, 5, 8],
            runtimeTitle: "POSIX Portability",
            runtimeBadge: "/bin/sh",
            viz: [
              {
                type: "map",
                title: "Bashism → POSIX Equivalent",
                entries: [
                  { k: "[[ $a == $b ]]", v: "[ \"$a\" = \"$b\" ]", state: "ok" },
                  { k: "${x,,} / arrays", v: "tr / positional $@", state: "ok" },
                  { k: "source file.sh", v: ". ./file.sh", state: "ok" }
                ]
              }
            ],
            stdout: "non-prod profile: dev\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "makefile-ci",
        title: "Shell Inside Makefiles & GitHub Actions",
        subtitle: "Understand why Makefile lines run in separate subshells and how CI run: blocks work.",
        quiz: {
          q: "In a Makefile recipe, why must shell variables use $$var instead of $var?",
          options: [
            "Make expands single-$ variables first, so $$ passes a literal $ to the shell",
            "Make automatically exports all variables globally",
            "$$ makes the variable read-only"
          ],
          answer: 0,
          explain: "Every line in a Makefile recipe is first parsed by Make; escaping $ as $$ lets the shell receive $var intact."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use set -euo pipefail in multi-line CI steps",
            body: "GitHub Actions uses <code>bash -e {0}</code> by default on Linux runners, while <code>Makefile</code> targets run each line via <code>/bin/sh</code> unless <code>.ONESHELL</code> and <code>SHELL := bash</code> are set.",
            file: "ci-step.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

# Simulating a CI verification step
changed_files=$(find . -maxdepth 1 -type f | wc -l | tr -d ' ')
echo "ci_file_count=$changed_files"
echo "Status: CI check passed"`,
            activeLines: [2, 5, 6],
            runtimeTitle: "CI Runner Step",
            runtimeBadge: "bash -e",
            viz: [
              {
                type: "flow",
                title: "Runner Execution",
                nodes: [
                  { label: "checkout", state: "done" },
                  { label: "bash -euo pipefail", state: "active" },
                  { label: "report status", state: "done" }
                ]
              }
            ],
            stdout: "ci_file_count=5\nStatus: CI check passed\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "15",
    title: "In-Browser Bash WebAssembly",
    lessons: [
      {
        id: "shell-wasm",
        title: "How This Browser Bash Sandbox Works",
        subtitle: "mvdan.cc/sh/v3 compiled to Go WASM + virtual MemFS running inside a Web Worker.",
        quiz: {
          q: "Why does running scripts in a dedicated Web Worker with a timeout keep the UI responsive?",
          options: [
            "Infinite loops (like while true; do :; done) can be terminated cleanly without freezing the browser tab",
            "Web Workers skip syntax parsing",
            "WebAssembly compiles scripts to C++"
          ],
          answer: 0,
          explain: "The main browser thread stays responsive for rendering and Stop clicks, while worker.terminate() aborts runaway scripts."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Real Bash AST parser + MemFS + virtual Unix commands in ~2 MB gzipped",
            body: "Every time you click <b>▶ Run</b> or press <code>⌘Enter</code>, your script is sent to <code>wasm/worker.js</code> running <code>mvdan.cc/sh/v3</code> in Go WebAssembly against an isolated in-memory workspace.",
            file: "sandbox-check.sh",
            code: `#!/usr/bin/env bash
set -euo pipefail

uname -a
whoami
pwd
ls -1`,
            activeLines: [4, 5, 6, 7],
            runtimeTitle: "WASM Sandbox Architecture",
            runtimeBadge: "bash.wasm",
            viz: [
              {
                type: "flow",
                title: "Browser Execution Path",
                nodes: [
                  { label: "app.js", state: "done" },
                  { label: "worker.js", state: "done" },
                  { label: "bash.wasm (mvdan/sh)", state: "active" },
                  { label: "/workspace MemFS", state: "done" }
                ]
              }
            ],
            stdout: "Linux bash-sandbox 6.8.0-wasm #1 SMP wasm32 GNU/Linux\nlearner\n/workspace\nREADME.txt\naccess.log\nconfig.json\nnotes.csv\nservers.txt\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
