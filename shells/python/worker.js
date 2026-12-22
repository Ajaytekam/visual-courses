/* Dedicated Python Interactive Shell Module Worker (reuses visual-python-course Pyodide CPython 3.14) */
import { loadPyodide } from "../../visual-python-course/wasm/pyodide.mjs";

let pyodide = null;
let initPromise = null;

const SHELL_ENGINE_PY = `
import ast, asyncio, contextlib, importlib, inspect, io, os, posixpath, re, shlex, shutil, sys, traceback

_STARTER_FILES = {
    "/workspace/app.py": """from dataclasses import dataclass

@dataclass(slots=True)
class Item:
    name: str
    qty: int = 1

cart = [Item("notebook", 2), Item("pen", 5)]
match len(cart):
    case 0:
        print("empty")
    case n:
        print(f"cart has {n} items:", cart)
""",
    "/workspace/notes.txt": "Run: python3 app.py\\nOr edit with: vi app.py / nano app.py\\n",
}

_STATE = {"cwd": "/workspace", "ns": {"__name__": "__main__"}}

def _resolve(p):
    if not p:
        return _STATE["cwd"]
    if p == "~":
        return "/workspace"
    if p.startswith("~/"):
        p = "/workspace/" + p[2:]
    if not p.startswith("/"):
        p = posixpath.join(_STATE["cwd"], p)
    return posixpath.normpath(p)

def _list_workspace():
    out = []
    if not os.path.exists("/workspace"):
        return out
    for root, dirs, files in os.walk("/workspace"):
        dirs[:] = sorted(d for d in dirs if not d.startswith("."))
        for f in sorted(files):
            full = posixpath.join(root, f)
            out.append(posixpath.relpath(full, "/workspace"))
    return sorted(out)

def _seed_files(files_dict, reset=False):
    if reset and os.path.exists("/workspace"):
        shutil.rmtree("/workspace")
        _STATE["cwd"] = "/workspace"
    os.makedirs("/workspace", exist_ok=True)
    if reset or not os.listdir("/workspace"):
        for path_k, body in _STARTER_FILES.items():
            os.makedirs(posixpath.dirname(path_k), exist_ok=True)
            with open(path_k, "w", encoding="utf-8") as fh:
                fh.write(body)
    for k, v in (files_dict or {}).items():
        if not k or k == "structure":
            continue
        full = _resolve(k)
        os.makedirs(posixpath.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8") as fh:
            fh.write(v)
    return {"cwd": _STATE["cwd"], "files": _list_workspace()}

def _write_file(path_str, content):
    full = _resolve(path_str)
    os.makedirs(posixpath.dirname(full), exist_ok=True)
    with open(full, "w", encoding="utf-8") as fh:
        fh.write(content)
    return True

class _AwaitAsyncioRun(ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        if (
            isinstance(node.func, ast.Attribute)
            and isinstance(node.func.value, ast.Name)
            and node.func.value.id == "asyncio"
            and node.func.attr == "run"
            and len(node.args) == 1
        ):
            return ast.copy_location(ast.Await(value=node.args[0]), node)
        return node

    def visit_FunctionDef(self, node):
        return node

    def visit_AsyncFunctionDef(self, node):
        return node

async def _run_python_source(code, filename):
    os.chdir(_STATE["cwd"])
    if _STATE["cwd"] not in sys.path:
        sys.path.insert(0, _STATE["cwd"])
    if "/workspace" not in sys.path:
        sys.path.insert(0, "/workspace")
    importlib.invalidate_caches()
    for mod_name, mod in list(sys.modules.items()):
        mod_file = getattr(mod, "__file__", None) or ""
        if mod_file.startswith("/workspace"):
            del sys.modules[mod_name]

    out_buf = io.StringIO()
    err_buf = io.StringIO()
    ns = {"__name__": "__main__", "__file__": filename}
    exit_code = 0
    try:
        tree = ast.parse(code, filename=filename, mode="exec")
        tree = _AwaitAsyncioRun().visit(tree)
        ast.fix_missing_locations(tree)
        compiled = compile(tree, filename, "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
        with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
            res = eval(compiled, ns, ns)
            if inspect.isawaitable(res):
                await res
    except SystemExit as e:
        exit_code = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
        if isinstance(e.code, str) and e.code:
            err_buf.write(e.code + "\\n")
    except Exception:
        exit_code = 1
        traceback.print_exc(file=err_buf)
    return out_buf.getvalue(), err_buf.getvalue(), exit_code

async def _exec_shell_line(line):
    os.makedirs(_STATE["cwd"], exist_ok=True)
    os.chdir(_STATE["cwd"])
    raw = line.strip()
    if not raw:
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace(), "clear": False}

    try:
        args = shlex.split(raw)
    except ValueError:
        args = [raw]

    cmd = args[0]
    rest = args[1:]

    if cmd == "clear":
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace(), "clear": True}

    if cmd == "help":
        txt = (
            "Python Interactive Shell (CPython 3.14 Pyodide + MemFS):\\n"
            "  Python : python3 <file.py>, python3 -c \\"<code>\\", pytest / python3 -m unittest\\n"
            "  REPL   : Type Python statements directly (e.g. 2 ** 10 or print('hi'))\\n"
            "  Files  : ls [-la], cd <dir>, pwd, cat <file>, mkdir <dir>, touch, rm, cp, mv, grep\\n"
            "  Editor : vi <file>, nano <file>  (saves straight back into /workspace)\\n"
        )
        return {"stdout": txt, "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd in ("vi", "vim", "nano"):
        target = next((a for a in rest if not a.startswith("-")), None)
        if not target:
            return {"stdout": "", "stderr": f"{cmd}: missing filename\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
        full = _resolve(target)
        content = ""
        if os.path.isfile(full):
            with open(full, "r", encoding="utf-8") as fh:
                content = fh.read()
        mode = "nano" if cmd == "nano" else "vi"
        return {
            "stdout": "",
            "stderr": "",
            "exitCode": 0,
            "cwd": _STATE["cwd"],
            "files": _list_workspace(),
            "openEditor": {"mode": mode, "path": full, "content": content},
        }

    if cmd == "pwd":
        return {"stdout": _STATE["cwd"] + "\\n", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "cd":
        tgt = _resolve(rest[0] if rest else "/workspace")
        if not os.path.isdir(tgt):
            return {"stdout": "", "stderr": f"cd: {rest[0] if rest else tgt}: No such directory\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
        _STATE["cwd"] = tgt
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "ls":
        long_fmt = any("l" in a for a in rest if a.startswith("-"))
        show_all = any("a" in a for a in rest if a.startswith("-"))
        tgt = _resolve(next((a for a in rest if not a.startswith("-")), _STATE["cwd"]))
        if not os.path.exists(tgt):
            return {"stdout": "", "stderr": f"ls: {tgt}: No such file or directory\\n", "exitCode": 2, "cwd": _STATE["cwd"], "files": _list_workspace()}
        entries = sorted(os.listdir(tgt)) if os.path.isdir(tgt) else [posixpath.basename(tgt)]
        lines = []
        for e in entries:
            if not show_all and e.startswith("."):
                continue
            full = posixpath.join(tgt, e) if os.path.isdir(tgt) else tgt
            is_dir = os.path.isdir(full)
            name = e + "/" if is_dir else e
            if long_fmt:
                sz = 4096 if is_dir else os.path.getsize(full)
                perm = "drwxr-xr-x" if is_dir else "-rw-r--r--"
                lines.append(f"{perm} 1 learner learner {sz:5d} {name}")
            else:
                lines.append(name)
        return {"stdout": ("\\n".join(lines) + "\\n" if lines else ""), "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "cat":
        if not rest:
            return {"stdout": "", "stderr": "cat: missing file\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
        out = []
        for f in rest:
            full = _resolve(f)
            if not os.path.isfile(full):
                return {"stdout": "".join(out), "stderr": f"cat: {f}: No such file\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
            with open(full, "r", encoding="utf-8") as fh:
                out.append(fh.read())
        return {"stdout": "".join(out), "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "mkdir":
        for a in rest:
            if not a.startswith("-"):
                os.makedirs(_resolve(a), exist_ok=True)
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "touch":
        for a in rest:
            full = _resolve(a)
            os.makedirs(posixpath.dirname(full), exist_ok=True)
            open(full, "a", encoding="utf-8").close()
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "rm":
        rec = any("r" in a for a in rest if a.startswith("-"))
        for a in rest:
            if a.startswith("-"):
                continue
            full = _resolve(a)
            if os.path.isfile(full):
                os.remove(full)
            elif os.path.isdir(full) and rec and full != "/workspace":
                shutil.rmtree(full)
            else:
                return {"stdout": "", "stderr": f"rm: cannot remove {a}\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd in ("cp", "mv") and len(rest) >= 2:
        src, dst = _resolve(rest[0]), _resolve(rest[1])
        if not os.path.isfile(src):
            return {"stdout": "", "stderr": f"{cmd}: {rest[0]}: No such file\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
        if os.path.isdir(dst):
            dst = posixpath.join(dst, posixpath.basename(src))
        shutil.copy2(src, dst)
        if cmd == "mv":
            os.remove(src)
        return {"stdout": "", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "grep" and len(rest) >= 2:
        pat, f = rest[0], _resolve(rest[1])
        if not os.path.isfile(f):
            return {"stdout": "", "stderr": f"grep: {rest[1]}: No such file\\n", "exitCode": 1, "cwd": _STATE["cwd"], "files": _list_workspace()}
        with open(f, "r", encoding="utf-8") as fh:
            matches = [l for l in fh if re.search(pat, l)]
        return {"stdout": "".join(matches), "stderr": "", "exitCode": 0 if matches else 1, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd in ("python", "python3"):
        if not rest or rest[0] in ("--version", "-V"):
            return {"stdout": f"Python {sys.version.split()[0]} (Pyodide CPython WASM)\\n", "stderr": "", "exitCode": 0, "cwd": _STATE["cwd"], "files": _list_workspace()}
        if rest[0] == "-c" and len(rest) >= 2:
            o, e, c = await _run_python_source(rest[1], "<string>")
            return {"stdout": o, "stderr": e, "exitCode": c, "cwd": _STATE["cwd"], "files": _list_workspace()}
        if rest[0] == "-m" and len(rest) >= 2 and rest[1] == "unittest":
            code = "import unittest; suite = unittest.defaultTestLoader.discover('.'); r = unittest.TextTestRunner(verbosity=2).run(suite); sys.exit(0 if r.wasSuccessful() else 1)"
            o, e, c = await _run_python_source(code, "<unittest>")
            return {"stdout": o, "stderr": e, "exitCode": c, "cwd": _STATE["cwd"], "files": _list_workspace()}
        target = _resolve(rest[0])
        if not os.path.isfile(target):
            return {"stdout": "", "stderr": f"python3: can't open file '{rest[0]}': No such file or directory\\n", "exitCode": 2, "cwd": _STATE["cwd"], "files": _list_workspace()}
        sys.argv = [target] + rest[1:]
        with open(target, "r", encoding="utf-8") as fh:
            src = fh.read()
        o, e, c = await _run_python_source(src, target)
        return {"stdout": o, "stderr": e, "exitCode": c, "cwd": _STATE["cwd"], "files": _list_workspace()}

    if cmd == "pytest":
        code = "import unittest; suite = unittest.defaultTestLoader.discover('.', pattern='*test*.py'); r = unittest.TextTestRunner(verbosity=2).run(suite); sys.exit(0 if r.wasSuccessful() else 1)"
        o, e, c = await _run_python_source(code, "<pytest>")
        return {"stdout": o, "stderr": e, "exitCode": c, "cwd": _STATE["cwd"], "files": _list_workspace()}

    # Direct Python REPL evaluation fallback
    o_buf = io.StringIO()
    e_buf = io.StringIO()
    exit_c = 0
    try:
        try:
            expr = ast.parse(raw, filename="<stdin>", mode="eval")
            with contextlib.redirect_stdout(o_buf), contextlib.redirect_stderr(e_buf):
                val = eval(compile(expr, "<stdin>", "eval"), _STATE["ns"], _STATE["ns"])
                if val is not None:
                    print(repr(val))
        except SyntaxError:
            with contextlib.redirect_stdout(o_buf), contextlib.redirect_stderr(e_buf):
                exec(compile(raw, "<stdin>", "exec"), _STATE["ns"], _STATE["ns"])
    except Exception:
        exit_c = 1
        traceback.print_exc(file=e_buf)
    return {"stdout": o_buf.getvalue(), "stderr": e_buf.getvalue(), "exitCode": exit_c, "cwd": _STATE["cwd"], "files": _list_workspace()}
`;

async function ensureReady() {
  if (pyodide) return pyodide;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: "status", status: "loading" });
    const indexURL = new URL("../../visual-python-course/wasm/", import.meta.url).href;
    pyodide = await loadPyodide({ indexURL });
    await pyodide.runPythonAsync(SHELL_ENGINE_PY);
    self.postMessage({ type: "status", status: "ready" });
    return pyodide;
  })().catch((err) => {
    initPromise = null;
    self.postMessage({ type: "status", status: "error", error: err?.message || String(err) });
    throw err;
  });

  return initPromise;
}

self.onmessage = async (e) => {
  const msg = e.data || {};
  try {
    const py = await ensureReady();
    if (msg.type === "seed") {
      py.globals.set("_arg_files", py.toPy(msg.files || {}));
      py.globals.set("_arg_reset", !!msg.reset);
      const res = (await py.runPythonAsync(`_seed_files(_arg_files, _arg_reset)`)).toJs({ dict_converter: Object.fromEntries });
      self.postMessage({ reqId: msg.reqId, ...res });
    } else if (msg.type === "writeFile") {
      py.globals.set("_arg_p", msg.path);
      py.globals.set("_arg_c", msg.content || "");
      await py.runPythonAsync(`_write_file(_arg_p, _arg_c)`);
      self.postMessage({ reqId: msg.reqId, ok: true });
    } else if (msg.type === "listFiles") {
      const files = (await py.runPythonAsync(`_list_workspace()`)).toJs();
      self.postMessage({ reqId: msg.reqId, files });
    } else if (msg.type === "exec") {
      py.globals.set("_arg_line", msg.line || "");
      const res = (await py.runPythonAsync(`await _exec_shell_line(_arg_line)`)).toJs({ dict_converter: Object.fromEntries });
      self.postMessage({ reqId: msg.reqId, ...res });
    }
  } catch (err) {
    self.postMessage({
      reqId: msg.reqId,
      stdout: "",
      stderr: err?.message || String(err),
      exitCode: 1
    });
  }
};
