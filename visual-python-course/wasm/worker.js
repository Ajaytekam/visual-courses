/* Module Web Worker hosting Pyodide (CPython 3.14) in WebAssembly */
import { loadPyodide } from "./pyodide.mjs";

let pyodide = null;
let initPromise = null;

async function ensureReady() {
  if (pyodide) return pyodide;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: "status", status: "loading" });
    const indexURL = new URL("./", import.meta.url).href;
    pyodide = await loadPyodide({ indexURL });
    self.postMessage({ type: "status", status: "ready" });
    return pyodide;
  })().catch((err) => {
    initPromise = null;
    self.postMessage({
      type: "status",
      status: "error",
      error: err?.message || String(err)
    });
    throw err;
  });

  return initPromise;
}

const PY_RUNNER = `
import ast, contextlib, importlib, inspect, io, os, sys, traceback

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

async def _run_user_script(code, entry_name):
    os.makedirs("/workspace", exist_ok=True)
    os.chdir("/workspace")
    if "/workspace" not in sys.path:
        sys.path.insert(0, "/workspace")
    importlib.invalidate_caches()
    # Evict previously imported local workspace modules so edits reload cleanly
    for mod_name, mod in list(sys.modules.items()):
        mod_file = getattr(mod, "__file__", None) or ""
        if mod_file.startswith("/workspace/"):
            del sys.modules[mod_name]

    out_buf = io.StringIO()
    err_buf = io.StringIO()
    ns = {"__name__": "__main__", "__file__": f"/workspace/{entry_name}"}
    exit_code = 0
    try:
        tree = ast.parse(code, filename=entry_name, mode="exec")
        tree = _AwaitAsyncioRun().visit(tree)
        ast.fix_missing_locations(tree)
        compiled = compile(tree, entry_name, "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
        with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
            res = eval(compiled, ns, ns)
            if inspect.isawaitable(res):
                await res
    except SystemExit as e:
        exit_code = e.code if isinstance(e.code, int) else (0 if e.code is None else 1)
        if isinstance(e.code, str) and e.code:
            err_buf.write(e.code + "\\n")
    except BaseException:
        exit_code = 1
        traceback.print_exc(file=err_buf)

    vars_out = {}
    for k, v in ns.items():
        if k.startswith("__") or callable(v) or isinstance(v, type(sys)):
            continue
        try:
            r = repr(v)
            if len(r) > 64:
                r = r[:61] + "..."
            vars_out[k] = r
        except Exception:
            pass
    return out_buf.getvalue(), err_buf.getvalue(), exit_code, vars_out
`;

let runnerInstalled = false;

self.onmessage = async (event) => {
  const msg = event.data || {};
  if (msg.type === "warmup") {
    try {
      await ensureReady();
    } catch {}
    return;
  }
  if (msg.type === "run") {
    const started = performance.now();
    try {
      const py = await ensureReady();
      if (!runnerInstalled) {
        await py.runPythonAsync(PY_RUNNER);
        runnerInstalled = true;
      }

      // Reset /workspace with fresh default fixtures + active step files
      py.FS.mkdirTree("/workspace");
      const files = Object.assign(
        {
          "notes.txt": "alpha\nbeta\ngamma\n",
          "access.log":
            '{"route":"/users","status":200,"ms":18}\n{"route":"/orders","status":500,"ms":210}\n{"route":"/health","status":200,"ms":3}\n',
          "config.json": '{"app":"learn-python","port":8080,"strict":true}\n'
        },
        msg.files || {}
      );
      for (const [relPath, content] of Object.entries(files)) {
        const clean = relPath.replace(/^\/+/, "");
        const full = `/workspace/${clean}`;
        const slash = full.lastIndexOf("/");
        if (slash > 0) py.FS.mkdirTree(full.slice(0, slash));
        py.FS.writeFile(full, String(content ?? ""));
      }

      const fn = py.globals.get("_run_user_script");
      const resProxy = await fn(msg.code || "", msg.entryName || "main.py");
      const [stdout, stderr, exitCode, varsMap] = resProxy.toJs({ dict_converter: Object.fromEntries });
      resProxy.destroy();

      self.postMessage({
        type: "result",
        reqId: msg.reqId,
        stdout: stdout || "",
        stderr: stderr || "",
        exitCode: Number(exitCode) || 0,
        durationMs: Math.round(performance.now() - started),
        vars: varsMap || {}
      });
    } catch (err) {
      self.postMessage({
        type: "result",
        reqId: msg.reqId,
        stdout: "",
        stderr: `Python WASM error: ${err?.message || err}`,
        exitCode: 1,
        durationMs: Math.round(performance.now() - started),
        vars: {}
      });
    }
  }
};
