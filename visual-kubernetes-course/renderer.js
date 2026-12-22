export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const K8S_KEYS = new Set([
  "apiVersion", "kind", "metadata", "name", "namespace", "labels", "annotations",
  "spec", "replicas", "selector", "matchLabels", "template", "containers", "initContainers",
  "image", "ports", "containerPort", "port", "targetPort", "nodePort", "protocol",
  "env", "value", "valueFrom", "configMapKeyRef", "secretKeyRef", "resources",
  "requests", "limits", "readinessProbe", "livenessProbe", "startupProbe",
  "httpGet", "path", "initialDelaySeconds", "periodSeconds", "securityContext",
  "runAsNonRoot", "readOnlyRootFilesystem", "allowPrivilegeEscalation", "capabilities",
  "drop", "strategy", "type", "rollingUpdate", "maxSurge", "maxUnavailable",
  "rules", "http", "paths", "pathType", "backend", "service", "tls", "hosts",
  "minAvailable", "maxUnavailable", "subjects", "roleRef", "verbs", "policyTypes",
  "ingress", "egress", "from", "to", "volumeMounts", "volumes", "persistentVolumeClaim",
  "data", "schedule", "jobTemplate", "backoffLimit", "concurrencyPolicy"
]);

const K8S_KINDS = new Set([
  "Pod", "Deployment", "StatefulSet", "DaemonSet", "Service", "Ingress",
  "ConfigMap", "Secret", "PersistentVolumeClaim", "HorizontalPodAutoscaler",
  "PodDisruptionBudget", "NetworkPolicy", "ServiceAccount", "Role", "RoleBinding",
  "ClusterRole", "Job", "CronJob", "ResourceQuota", "LimitRange", "Namespace",
  "ClusterIP", "NodePort", "LoadBalancer", "RollingUpdate", "Prefix", "Guaranteed",
  "Burstable", "BestEffort", "true", "false"
]);

// Single-pass Kubernetes YAML tokenizer
const TOKEN_RE = /(#.*$|^---$|"(?:\\.|[^"\\])*"|'[^']*'|\b\d+(?:m|Mi|Gi|Ki|s)?\b|\b[A-Za-z_][A-Za-z0-9_.-]*\b)/gm;

export function highlightK8sLine(line) {
  let out = "";
  let last = 0;
  TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    out += esc(line.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("#")) {
      out += `<span class="tok-com">${esc(tok)}</span>`;
    } else if (tok === "---") {
      out += `<span class="tok-fn">${esc(tok)}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      out += `<span class="tok-str">${esc(tok)}</span>`;
    } else if (/^\d/.test(tok)) {
      out += `<span class="tok-num">${esc(tok)}</span>`;
    } else if (K8S_KEYS.has(tok) || K8S_KEYS.has(tok.replace(/:$/, ""))) {
      out += `<span class="tok-kw">${esc(tok)}</span>`;
    } else if (K8S_KINDS.has(tok)) {
      out += `<span class="tok-type">${esc(tok)}</span>`;
    } else {
      out += esc(tok);
    }
    last = m.index + tok.length;
  }
  out += esc(line.slice(last));
  return out;
}

export function renderCode(container, step) {
  const lines = (step.code || "").split("\n");
  const active = new Set(step.activeLines || []);
  const errs = new Set(step.errLines || []);
  const oks = new Set(step.okLines || []);
  const hasFocus = active.size > 0 || errs.size > 0 || oks.size > 0;

  container.innerHTML = lines
    .map((line, i) => {
      const num = i + 1;
      const cls = ["code-line"];
      if (errs.has(num)) cls.push("is-err");
      else if (oks.has(num)) cls.push("is-ok");
      else if (active.has(num)) cls.push("is-active");
      else if (hasFocus) cls.push("is-dim");
      return `<div class="${cls.join(" ")}"><span class="ln">${num}</span><span class="lc">${highlightK8sLine(line) || " "}</span></div>`;
    })
    .join("");
}

function renderVizBlock(block) {
  const toneCls = block.tone ? ` tone-${esc(block.tone)}` : "";
  const head = block.title
    ? `<div class="viz-head"><span class="viz-title">${esc(block.title)}</span>${block.chip ? `<span class="viz-chip">${esc(block.chip)}</span>` : ""}</div>`
    : "";

  if (block.type === "mem") {
    const items = (block.items || [])
      .map((item) => {
        const st = item.state ? ` is-${esc(item.state)}` : "";
        return `
          <div class="mem-box${st}">
            <div class="mem-top">
              <span class="mem-name">${esc(item.name)}</span>
              <span class="mem-type">${esc(item.type || "")}</span>
            </div>
            <div class="mem-val">${esc(item.value)}</div>
            ${item.addr ? `<div class="mem-addr">${esc(item.addr)}</div>` : ""}
          </div>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="mem-grid">${items}</div></div>`;
  }

  if (block.type === "slice") {
    const headers = (block.headers || [])
      .map(
        (h) => `
        <div class="slice-header${h.tone ? ` tone-${esc(h.tone)}` : ""}">
          <div class="slice-header-title"><span>${esc(h.name)}</span><span>${esc(h.kind || "controller")}</span></div>
          <div class="slice-fields">
            <div class="slice-field"><small>desired</small><b>${esc(h.ptr)}</b></div>
            <div class="slice-field"><small>ready</small><b>${esc(h.len)}</b></div>
            <div class="slice-field"><small>status</small><b>${esc(h.cap)}</b></div>
          </div>
        </div>`
      )
      .join("");
    const cells = (block.cells || [])
      .map(
        (c) => `
        <div class="arr-cell ${esc(c.state || "")}">
          <small>[${esc(c.idx)}]</small>
          <b>${esc(c.val)}</b>
        </div>`
      )
      .join("");
    return `
      <div class="viz-section${toneCls}">
        ${head}
        <div class="slice-wrap">
          <div class="slice-headers">${headers}</div>
          <div class="arrow-label">↓ ${esc(block.arrayLabel || "reconciled pods")}</div>
          <div class="backing-array">${cells}</div>
        </div>
      </div>`;
  }

  if (block.type === "map") {
    const entries = (block.entries || [])
      .map((e) => {
        const st = e.state ? ` is-${esc(e.state)}` : "";
        return `<div class="map-entry${st}"><span>${esc(e.k)}</span><b>${esc(e.v)}</b></div>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="map-grid">${entries}</div></div>`;
  }

  if (block.type === "ptr") {
    const errCls = block.err ? " is-err" : "";
    return `
      <div class="viz-section${block.err ? " tone-err" : toneCls}">
        ${head}
        <div class="ptr-row">
          <div class="mem-box is-ptr">
            <div class="mem-top"><span class="mem-name">${esc(block.from.name)}</span><span class="mem-type">${esc(block.from.type)}</span></div>
            <div class="mem-val">${esc(block.from.value)}</div>
          </div>
          <span class="ptr-arrow${errCls}">${block.err ? "✕ mismatch" : "routes →"}</span>
          <div class="mem-box${block.err ? " is-err" : block.to.changed ? " is-changed" : " is-new"}">
            <div class="mem-top"><span class="mem-name">${esc(block.to.name)}</span><span class="mem-type">${esc(block.to.type)}</span></div>
            <div class="mem-val">${esc(block.to.value)}</div>
          </div>
        </div>
      </div>`;
  }

  if (block.type === "stack") {
    const items = (block.items || [])
      .map((s) => {
        const st = s.state ? ` is-${esc(s.state)}` : "";
        return `<div class="stack-item${st}"><span>${esc(s.label)}</span><small>${esc(s.meta || "")}</small></div>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="stack-col">${items}</div></div>`;
  }

  if (block.type === "lanes") {
    const lanes = (block.lanes || [])
      .map((l) => {
        const blocks = (l.blocks || [])
          .map((b) => `<span class="lane-block tone-${esc(b.tone || "b")}">${esc(b.label)}</span>`)
          .join("");
        return `<div class="lane"><span class="lane-name">${esc(l.name)}</span><div class="lane-track">${blocks}</div></div>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="lanes">${lanes}</div></div>`;
  }

  if (block.type === "flow") {
    const nodes = (block.nodes || [])
      .map((n, idx) => {
        const cls = n.state ? ` ${esc(n.state)}` : "";
        const arrow = idx > 0 ? `<span class="flow-sep">→</span>` : "";
        return `${arrow}<span class="flow-node${cls}">${esc(n.label)}</span>`;
      })
      .join("");
    return `<div class="viz-section${toneCls}">${head}<div class="flow-row">${nodes}</div></div>`;
  }

  return "";
}

export function renderRuntime(container, vizBlocks) {
  container.innerHTML = (vizBlocks || []).map(renderVizBlock).join("");
}

export function renderOutput(container, statusEl, step) {
  const st = step.status || { text: "configured", tone: "ok" };
  statusEl.textContent = st.text;
  statusEl.className = `status-pill status-${st.tone === "err" ? "err" : st.tone === "wait" ? "wait" : "ok"}`;

  let html = "";
  if (step.stderr) {
    html += `<div class="term-box is-err"><span class="term-prompt">$ kubectl apply -f .</span>${esc(step.stderr)}</div>`;
  } else if (step.stdout) {
    html += `<div class="term-box"><span class="term-prompt">$ kubectl apply -f .</span>${esc(step.stdout)}</div>`;
  } else {
    html += `<div class="term-box is-empty"><span class="term-prompt">$ kubectl apply -f .</span>(click ▶ Apply to reconcile manifests in WASM…)</div>`;
  }

  if (step.card) {
    html += `<div class="out-card"><strong>${esc(step.card.title)}</strong>${esc(step.card.text)}</div>`;
  }

  container.innerHTML = html;
}
