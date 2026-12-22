/* Web Worker hosting the HCL2 + go-cty Terraform Plan Engine in WebAssembly */
importScripts("./wasm_exec.js");

let ready = false;
let initPromise = null;

async function instantiateWasm(go) {
  const url = "./terraform.wasm";
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch terraform.wasm (HTTP ${resp.status})`);
  }

  if (resp.body && typeof resp.body.getReader === "function") {
    const total = Number(resp.headers.get("content-length")) || 0;
    const reader = resp.body.getReader();
    const chunks = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      self.postMessage({ type: "progress", loaded, total });
    }

    const bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
    return instance;
  }

  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
  return instance;
}

function ensureReady() {
  if (ready) return Promise.resolve();
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: "status", status: "loading" });
    const go = new Go();
    const readyPromise = new Promise((resolve) => {
      self.onTfWasmReady = resolve;
    });
    const instance = await instantiateWasm(go);
    go.run(instance);
    await readyPromise;
    ready = true;
    self.postMessage({ type: "status", status: "ready" });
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

self.onmessage = async (event) => {
  const msg = event.data || {};
  if (msg.type === "warmup") {
    try {
      await ensureReady();
    } catch {}
    return;
  }
  if (msg.type === "run") {
    try {
      await ensureReady();
      self.runTerraformAsync(msg.reqId, msg.code, (res) => {
        self.postMessage({ type: "result", ...res });
      }, msg.files || null, msg.entryName || "main.tf");
    } catch (err) {
      self.postMessage({
        type: "result",
        reqId: msg.reqId,
        stdout: "",
        stderr: `Terraform WASM failed to initialize: ${err?.message || err}`,
        exitCode: 1,
        durationMs: 0,
        resources: [],
        outputs: {},
        providers: []
      });
    }
  }
};
