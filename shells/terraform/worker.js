/* Dedicated Terraform Interactive Shell Worker (reuses visual-terraform-course terraform.wasm) */
importScripts("../../visual-terraform-course/wasm/wasm_exec.js");

let ready = false;
let initPromise = null;

async function ensureReady() {
  if (ready) return;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    self.postMessage({ type: "status", status: "loading" });
    const go = new Go();
    const waitReady = new Promise((resolve) => {
      self.onTfWasmReady = resolve;
    });
    const resp = await fetch("../../visual-terraform-course/wasm/terraform.wasm");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching terraform.wasm`);
    const bytes = await resp.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
    go.run(instance);
    await waitReady;
    ready = true;
    self.postMessage({ type: "status", status: "ready" });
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
    await ensureReady();
    if (msg.type === "seed") {
      const res = self.shellSeedFiles(msg.files || {}, !!msg.reset);
      self.postMessage({ reqId: msg.reqId, ...res });
    } else if (msg.type === "writeFile") {
      self.shellWriteFile(msg.path, msg.content || "");
      self.postMessage({ reqId: msg.reqId, ok: true });
    } else if (msg.type === "listFiles") {
      const res = self.shellListFiles();
      self.postMessage({ reqId: msg.reqId, ...res });
    } else if (msg.type === "exec") {
      self.shellExecAsync(msg.reqId, msg.line || "", (res) => {
        self.postMessage(res);
      });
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
