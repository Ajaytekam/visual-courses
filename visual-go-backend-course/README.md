# Learn Go Backend · Visual Course

An interactive Go backend engineering course covering HTTP routing, middleware chains, JSON validation, `context.Context` deadlines, connection resilience, bearer auth, rate limiting, worker queues, transactions, health probes, graceful shutdown, `log/slog` redaction, RED metrics, and 5 multi-file backend services—powered live in-browser via the shared **Yaegi Go WebAssembly** worker ([`../visual-go-course/wasm/worker.js`](../visual-go-course/wasm/worker.js)).

## Running Locally

Serve from the repository root so both `/visual-go-backend-course/` and the shared `/visual-go-course/wasm/` worker resolve cleanly:

```bash
cd ..
python3 -m http.server 8080
```

Open <http://localhost:8080/visual-go-backend-course/>.
