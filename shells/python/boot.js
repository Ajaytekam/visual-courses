import { mountShell } from "../shared/shell-ui.js";

mountShell({
  id: "python",
  badge: "py",
  title: "Python Interactive Shell",
  subtitle: "CPython 3.14 WASM + MemFS + vi/nano",
  courseDir: "visual-python-course",
  workerUrl: "./worker.js",
  workerModule: true,
  defaultNewFile: "app.py",
  banner:
    "Python Sandbox (Self-hosted CPython 3.14 Pyodide WASM). All 42 course lessons, asyncio, sqlite3 & unittest work.\nTry: python3 app.py | python3 -c 'import sqlite3; print(sqlite3.sqlite_version)' | vi app.py",
  quickCommands: [
    "python3 app.py",
    "python3 --version",
    "python3 -c \"print(sum(x*x for x in range(10)))\"",
    "ls -la",
    "vi app.py",
    "nano app.py",
    "help"
  ],
  autocomplete: ["python3", "python", "pytest", "ls", "cat", "vi", "nano"],
  lessonModules: [
    "../../visual-python-course/lessons-part1.js",
    "../../visual-python-course/lessons-part2.js",
    "../../visual-python-course/lessons-prod.js",
    "../../visual-python-course/lessons-eco.js",
    "../../visual-python-course/lessons-projects.js"
  ],
  runHint: (files) => {
    const mainPy = files.find((f) => f === "main.py") || files.find((f) => f.endsWith(".py"));
    return mainPy ? `python3 ${mainPy}` : "ls -la";
  }
});
