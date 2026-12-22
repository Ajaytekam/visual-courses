/* Executes JSX/TSX inside an isolated opaque-origin sandboxed iframe using real React 19 + Sucrase */
(function () {
  const { React, ReactDOMClient, transpile } = window.__REACT_SANDBOX__;
  const rootEl = document.getElementById("root");
  let reactRoot = null;
  let activeBlobUrl = null;
  let runSeq = 0;

  function post(msg) {
    window.parent.postMessage({ source: "react-sandbox", ...msg }, "*");
  }

  function formatArg(v) {
    if (typeof v === "string") return v;
    try { return JSON.stringify(v); } catch { return String(v); }
  }

  class SandboxErrorBoundary extends React.Component {
    constructor(props) {
      super(props);
      this.state = { error: null };
    }
    static getDerivedStateFromError(error) {
      return { error };
    }
    componentDidCatch(error) {
      post({ type: "error", message: error?.message || String(error) });
    }
    render() {
      if (this.state.error) {
        return React.createElement(
          "div",
          { className: "err-box" },
          "Render error: " + (this.state.error?.message || String(this.state.error))
        );
      }
      return this.props.children;
    }
  }

  function cleanupPrev() {
    if (activeBlobUrl) {
      URL.revokeObjectURL(activeBlobUrl);
      activeBlobUrl = null;
    }
    if (reactRoot) {
      try { reactRoot.unmount(); } catch {}
      reactRoot = null;
    }
    rootEl.innerHTML = "";
  }

  function reportHeight() {
    const h = Math.max(76, document.documentElement.scrollHeight);
    post({ type: "height", height: h });
  }

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(reportHeight).observe(document.body);
  }

  function executeUserCode(code) {
    const mySeq = ++runSeq;
    cleanupPrev();

    const logs = [];
    const sandboxConsole = {
      log: (...args) => {
        logs.push(args.map(formatArg).join(" "));
        post({ type: "logs", logs: [...logs] });
      },
      warn: (...args) => {
        logs.push("[warn] " + args.map(formatArg).join(" "));
        post({ type: "logs", logs: [...logs] });
      },
      error: (...args) => {
        logs.push("[error] " + args.map(formatArg).join(" "));
        post({ type: "logs", logs: [...logs] });
      }
    };

    let compiled;
    try {
      compiled = transpile(code);
    } catch (err) {
      post({ type: "error", message: "Compile error: " + (err?.message || String(err)) });
      return;
    }

    const exportsObj = {};
    const moduleObj = { exports: exportsObj };
    const requireFn = (specifier) => {
      if (specifier === "react") return React;
      if (specifier === "react-dom/client") return ReactDOMClient;
      throw new Error(`Module "${specifier}" is not bundled in the browser sandbox (run locally in Vite for third-party packages).`);
    };

    window.__SANDBOX_CTX__ = {
      exports: exportsObj,
      module: moduleObj,
      require: requireFn,
      React,
      console: sandboxConsole,
      onComplete(err) {
        if (mySeq !== runSeq) return;
        if (err) {
          post({ type: "error", message: err?.message || String(err) });
          return;
        }
        const Comp =
          moduleObj.exports.default ||
          moduleObj.exports.App ||
          (typeof moduleObj.exports === "function" ? moduleObj.exports : null);

        if (typeof Comp !== "function") {
          post({
            type: "rendered",
            empty: logs.length === 0,
            logs
          });
          if (logs.length === 0) {
            rootEl.innerHTML = "<em>No default App component exported in this file (helper/comment snippet).</em>";
          }
          reportHeight();
          return;
        }

        reactRoot = ReactDOMClient.createRoot(rootEl);
        reactRoot.render(
          React.createElement(SandboxErrorBoundary, null, React.createElement(Comp))
        );
        post({ type: "rendered", empty: false, logs });
        requestAnimationFrame(reportHeight);
      }
    };

    const wrapped = `
(function(exports, module, require, React, console) {
  const {
    Fragment, useState, useEffect, useRef, useMemo, useCallback,
    useReducer, createContext, useContext, memo, useTransition, useDeferredValue
  } = React;
  try {
${compiled}
    if (!module.exports.default && typeof App === "function") {
      module.exports.default = App;
    }
    window.__SANDBOX_CTX__.onComplete(null);
  } catch (err) {
    window.__SANDBOX_CTX__.onComplete(err);
  }
})(
  window.__SANDBOX_CTX__.exports,
  window.__SANDBOX_CTX__.module,
  window.__SANDBOX_CTX__.require,
  window.__SANDBOX_CTX__.React,
  window.__SANDBOX_CTX__.console
);
`;

    const blob = new Blob([wrapped], { type: "text/javascript" });
    activeBlobUrl = URL.createObjectURL(blob);
    const script = document.createElement("script");
    script.src = activeBlobUrl;
    script.onerror = () => {
      if (mySeq === runSeq) {
        post({ type: "error", message: "Failed to load transpiled script inside sandbox." });
      }
    };
    document.body.appendChild(script);
  }

  window.addEventListener("message", (event) => {
    const msg = event.data || {};
    if (msg.type === "theme") {
      document.documentElement.dataset.theme = msg.theme === "dark" ? "dark" : "light";
      return;
    }
    if (msg.type === "render") {
      if (msg.theme) {
        document.documentElement.dataset.theme = msg.theme === "dark" ? "dark" : "light";
      }
      executeUserCode(msg.code || "");
    }
  });

  post({ type: "ready" });
})();
