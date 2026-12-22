# Learn Kubernetes · Visual Course

An interactive visual course covering Kubernetes from Pod architecture and Service discovery to QoS limits, PodDisruptionBudgets, RBAC, NetworkPolicies, and multi-tier production stacks—powered by an **in-browser Go WASM multi-document YAML reconciler** (`gopkg.in/yaml.v3`).

## Features

- **Live Multi-Document YAML Reconciler**: Edit Pods, Deployments, Services, Ingresses, PDBs, or multi-file stacks and click **▶ Apply** (`⌘Enter`) or open the full-page **⛶ Playground** (`G`).
- **Endpoint & Selector Reconciliation**: Verifies `Deployment.spec.selector.matchLabels` against `spec.template.metadata.labels`, computes Service -> Pod endpoint readiness, and resolves Ingress -> Service backends.
- **Admission & Hardening Audits**: Checks container `resources.requests/limits`, `readinessProbe`, pinned image tags (`:latest` warnings), and `securityContext.runAsNonRoot: true`.
- **16 Chapters · 38 Lessons**: Includes interactive labs (Service selectors, RollingUpdate `maxSurge`/`maxUnavailable`, QoS & OOMKilled), quizzes, and 5 complete multi-file production stacks.

## Rebuilding the K8s WASM Worker

```bash
cd ../k8s-wasm-build
go mod tidy
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o ../visual-kubernetes-course/wasm/k8s.wasm .
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../visual-kubernetes-course/wasm/wasm_exec.js
```

## Running Locally

```bash
python3 -m http.server 8080
```
Open <http://localhost:8080>.
