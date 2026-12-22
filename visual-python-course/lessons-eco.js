export const chaptersEco = [
  {
    n: "14",
    title: "Tooling, CLIs & Subprocesses",
    lessons: [
      {
        id: "venv-uv",
        title: "Virtual Environments & Editable Installs",
        subtitle: "Never pollute system Python—isolate per-project dependencies in .venv.",
        quiz: {
          q: "Why should projects always use an isolated virtual environment (.venv)?",
          options: [
            "Avoids dependency version conflicts between projects and keeps system Python untouched",
            "Virtualenvs make Python statically typed",
            "Python cannot import stdlib without a venv"
          ],
          answer: 0,
          explain: "Project A needing httpx 0.25 and Project B needing httpx 0.28 stay completely isolated in separate .venv folders."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Inspect sys.prefix and sys.path isolation",
            body: "Each virtual environment sets <code>sys.prefix</code> to its local <code>.venv</code> directory so <code>site-packages</code> resolves per project.",
            file: "venv_info.py",
            code: `import sys

print("prefix:", sys.prefix)
print("path[0]:", sys.path[0])`,
            activeLines: [3, 4],
            runtimeTitle: "Module Search Path",
            runtimeBadge: "sys.path",
            viz: [
              {
                type: "mem",
                title: "Active Interpreter Paths",
                items: [
                  { name: "sys.prefix", type: "env root", value: "/workspace or .venv", state: "ok" },
                  { name: "sys.path[0]", type: "local modules", value: "/workspace", state: "new" }
                ]
              }
            ],
            stdout: "prefix: /usr\npath[0]: /workspace\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      },
      {
        id: "subprocess-cli",
        title: "argparse CLIs & Safe Subprocesses",
        subtitle: "Parse CLI flags cleanly with argparse and pass argument lists instead of shell=True.",
        quiz: {
          q: "Why avoid subprocess.run(cmd, shell=True) with untrusted inputs?",
          options: [
            "A shell interprets spaces, ;, and $()—allowing shell injection vulnerabilities",
            "shell=True disables stdout capture",
            "Argument lists cannot pass flags"
          ],
          answer: 0,
          explain: "Always pass a list like [\"git\", \"status\", path] with shell=False (the default) so OS exec passes arguments safely."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Build clean CLIs with argparse.ArgumentParser",
            body: "Passing explicit lists to <code>parse_args([...])</code> also makes your CLI trivial to unit-test without spawning processes.",
            file: "cli_args.py",
            code: `import argparse

parser = argparse.ArgumentParser(prog="deploy")
parser.add_argument("--env", choices=["staging", "prod"], default="staging")
parser.add_argument("--dry-run", action="store_true")

opts = parser.parse_args(["--env", "prod", "--dry-run"])
print(f"env={opts.env} dry_run={opts.dry_run}")`,
            activeLines: [3, 4, 5, 7],
            runtimeTitle: "Parsed Namespace",
            runtimeBadge: "argparse",
            viz: [
              {
                type: "mem",
                title: "CLI Options",
                items: [
                  { name: "opts.env", type: "choice", value: "'prod'", state: "ok" },
                  { name: "opts.dry_run", type: "bool", value: "True", state: "new" }
                ]
              }
            ],
            stdout: "env=prod dry_run=True\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "15",
    title: "In-Browser Python WebAssembly",
    lessons: [
      {
        id: "pyodide-wasm",
        title: "How Pyodide Runs CPython in Your Browser",
        subtitle: "Emscripten CPython 3.14 + MEMFS running inside an isolated module Web Worker.",
        quiz: {
          q: "How does Pyodide execute multi-file Python imports inside a static website?",
          options: [
            "Project files are written into an in-memory Emscripten filesystem (/workspace) added to sys.path",
            "Every import sends source code to a remote Python server",
            "JavaScript transpiles Python syntax into ES6 classes"
          ],
          answer: 0,
          explain: "Pyodide runs real CPython compiled to WebAssembly against a virtual MEMFS directory, requiring zero backend servers."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Real CPython 3.14 + stdlib running locally inside wasm/worker.js",
            body: "Click <b>▶ Run</b> to inspect the live WASM environment, stdlib paths, and pre-seeded virtual workspace files.",
            file: "wasm_info.py",
            code: `import os, sys

print("CPython:", sys.version.splitlines()[0])
print("cwd:", os.getcwd())
print("workspace files:", sorted(os.listdir("/workspace")))`,
            activeLines: [3, 4, 5],
            runtimeTitle: "Pyodide Runtime",
            runtimeBadge: "CPython WASM",
            viz: [
              {
                type: "flow",
                title: "Worker Architecture",
                nodes: [
                  { label: "app.js", state: "done" },
                  { label: "module worker.js", state: "done" },
                  { label: "pyodide.asm.wasm", state: "active" },
                  { label: "/workspace MEMFS", state: "done" }
                ]
              }
            ],
            stdout: "CPython: 3.14.2 ...\ncwd: /workspace\nworkspace files: ['access.log', 'config.json', 'notes.txt']\n",
            status: { text: "exit 0", tone: "ok" }
          }
        ]
      }
    ]
  }
];
