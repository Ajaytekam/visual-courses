export const chaptersEco = [
  {
    n: "13",
    title: "Helm Charts & Kustomize Overlays",
    lessons: [
      {
        id: "kustomize",
        title: "Kustomize Base Manifests & Overlays",
        subtitle: "Zero-template layering with strategic merge patches per environment",
        quiz: {
          q: "What advantage does Kustomize offer over string-templated manifests for staging/prod parity?",
          options: [
            "Every base and overlay file stays valid Kubernetes YAML that can be diffed natively with `kubectl apply -k`",
            "Kustomize replaces Deployments automatically",
            "Kustomize runs inside Docker Desktop only"
          ],
          answer: 0,
          explain: "Kustomize keeps pure YAML free of template syntax (`{{ }}`), layering environment-specific replicas, image tags, and ConfigMap generators cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate immutable base from thin dev/prod overlay patches",
            body: "<code>configMapGenerator</code> automatically appends content hashes to ConfigMap names so config edits trigger clean rolling updates automatically.",
            file: "kustomization.yaml",
            code: `apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
metadata:
  name: prod-overlay
namespace: prod
resources:
  - ../../base
replicas:
  - name: checkout-api
    count: 5
images:
  - name: myorg/checkout
    newTag: v2.4.1`,
            activeLines: [3, 4, 6, 9, 11],
            runtimeTitle: "Overlay Patch Composition",
            runtimeBadge: "kustomize build",
            viz: [
              {
                type: "ptr",
                title: "Base + Prod Overlay -> Rendered YAML",
                from: { name: "base/ + prod patch", type: "replicas=5", value: "tag v2.4.1" },
                to: { name: "kubectl apply -k", type: "ns=prod", value: "clean diff applied ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "helm-basics",
        title: "Helm Charts, Values & Atomic Releases",
        subtitle: "Package versioned Kubernetes apps with rollback safeguards (`--atomic`)",
        quiz: {
          q: "What does `helm upgrade --install --atomic` guarantee during a broken deployment?",
          options: [
            "Leaves broken half-created Pods running indefinitely",
            "Waits for readiness probes and automatically rolls back to the last working revision on failure/timeout",
            "Deletes PVCs on rollback"
          ],
          answer: 1,
          explain: "`--atomic` behaves transactionally: if the upgraded Pods fail readiness within `--timeout`, Helm restores the previous healthy chart release."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep values.yaml opinionated, explicit, and typed",
            body: "Audit rendered output cleanly before applying via <code>helm template . -f values-prod.yaml</code>.",
            file: "values-prod.yaml",
            code: `apiVersion: v1
kind: ConfigMap
metadata:
  name: helm-values-example
data:
  replicaCount: "4"
  imageTag: "v3.1.2"
  atomicUpgrade: "true"
  timeout: "5m0s"`,
            activeLines: [6, 7, 8, 9],
            runtimeTitle: "Transactional Chart Lifecycle",
            runtimeBadge: "helm --atomic",
            viz: [
              {
                type: "flow",
                title: "Helm Release State Machine",
                nodes: [
                  { label: "render values", state: "is-done" },
                  { label: "wait ready", state: "is-active" },
                  { label: "pass or auto-rollback ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "14",
    title: "Operators, CRDs & GitOps",
    lessons: [
      {
        id: "crd-operator",
        title: "CustomResourceDefinitions & Controller Loops",
        subtitle: "Extend the Kubernetes API with level-triggered reconciliation operators",
        quiz: {
          q: "Why are Kubernetes Operators 'level-triggered' rather than 'edge-triggered'?",
          options: [
            "Controllers always re-compare current observed state vs Desired Spec on every reconcile, surviving missed webhook events",
            "Operators only run once on creation",
            "CRDs bypass etcd"
          ],
          answer: 0,
          explain: "Level-triggered reconciliation converges desired state continuously even across controller restarts or transient network partitions."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Custom resource Spec drives controller-managed native workloads",
            body: "Cert-manager, Prometheus Operator, and CloudNativePG expose concise CRDs while managing complex StatefulSets, Secrets, and rotations underneath.",
            file: "postgres-cluster-cr.yaml",
            code: `apiVersion: postgresql.cnpg.io/v1
kind: Cluster
metadata:
  name: app-pg-cluster
spec:
  instances: 3
  storage:
    size: 50Gi`,
            activeLines: [1, 2, 6, 8],
            runtimeTitle: "Operator Reconciliation Loop",
            runtimeBadge: "observe -> diff -> act",
            viz: [
              {
                type: "flow",
                title: "Level-Triggered Reconcile",
                nodes: [
                  { label: "Cluster CR (3)", state: "is-done" },
                  { label: "Compare Actual", state: "is-active" },
                  { label: "Ensure 3 Pods + Backups ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "gitops-argo",
        title: "Declarative Pull-Based GitOps (Argo CD / Flux)",
        subtitle: "Pull desired manifests from signed Git commits inside the cluster",
        quiz: {
          q: "Why do production platform teams prefer pull-based GitOps (Argo CD/Flux) over pushing `kubectl apply` from CI runners?",
          options: [
            "Cluster admin kubeconfig credentials NEVER leave the cluster, and continuous drift detection auto-heals manual mutations",
            "GitOps runs without Kubernetes API server",
            "Argo CD skips RBAC checks"
          ],
          answer: 0,
          explain: "An in-cluster controller polls Git and continuously reconciles drift without exposing cluster-admin tokens to external CI runners."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Continuous drift detection & immutable audit history in Git",
            body: "Configure <code>syncOptions: [CreateNamespace=true, Prune=true]</code> carefully with manual prune guards on stateful databases.",
            file: "argocd-app.yaml",
            code: `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: orders-prod
  namespace: argocd
spec:
  project: production
  source:
    repoURL: https://github.com/myorg/platform-gitops
    targetRevision: main
    path: apps/orders/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: orders`,
            activeLines: [2, 9, 10, 11],
            runtimeTitle: "GitOps Continuous Sync",
            runtimeBadge: "in-cluster pull",
            viz: [
              {
                type: "ptr",
                title: "Git Repo -> Cluster State",
                from: { name: "Git main commit", type: "source of truth", value: "apps/orders/prod" },
                to: { name: "Argo CD Controller", type: "auto-sync", value: "zero cluster creds in CI ✓", changed: true }
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "15",
    title: "Admission Control & WASM Simulator",
    lessons: [
      {
        id: "admission",
        title: "Pod Security Standards & Admission Policies",
        subtitle: "Reject unpinned :latest images and privileged containers before etcd persistence",
        quiz: {
          q: "At which point in an API request do ValidatingAdmissionPolicies / Webhooks block insecure manifests?",
          options: [
            "After containers fail at runtime",
            "After authentication & schema validation, BEFORE writing to etcd",
            "Only during `kubectl get pods`"
          ],
          answer: 1,
          explain: "Validating admission rejects unsafe resources at apply time cleanly—before Scheduler or Kubelet ever sees them."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Native ValidatingAdmissionPolicy enforces org guardrails without external webhook latency",
            body: "Test what our WASM admission checker flags: try changing <code>nginx:1.27-alpine</code> to <code>nginx:latest</code> or removing <code>runAsNonRoot: true</code> and click <strong>▶ Apply</strong>!",
            file: "admission-pss.yaml",
            code: `apiVersion: v1
kind: Namespace
metadata:
  name: payments
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/audit: restricted
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: payments-api
  namespace: payments
spec:
  replicas: 2
  selector:
    matchLabels: { app: payments }
  template:
    metadata:
      labels: { app: payments }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: api
          image: myorg/payments:v2.3.1
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`,
            okLines: [6, 22, 25, 27, 30],
            runtimeTitle: "Built-In Restricted PSS Gate",
            runtimeBadge: "admission pass",
            viz: [
              {
                type: "flow",
                title: "API Server Request Chain",
                nodes: [
                  { label: "AuthN / RBAC", state: "is-done" },
                  { label: "Restricted PSS / Policy", state: "is-active" },
                  { label: "Persist to etcd ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "k8s-wasm",
        title: "In-Browser Kubernetes Multi-Doc Reconciler",
        subtitle: "How k8s.wasm parses multi-doc YAML, resolves Service endpoints, and audits Pods",
        quiz: {
          q: "What does our `k8s.wasm` engine cross-check across multi-document manifests?",
          options: [
            "Only indentation spaces",
            "`Deployment.spec.selector.matchLabels` vs template labels, `Service` endpoints against workload Pods, `Ingress` backends, plus QoS/Probe/non-root security checks",
            "Live AWS EC2 pricing"
          ],
          answer: 1,
          explain: "Everything runs deterministically in browser Go WASM using gopkg.in/yaml.v3 across every `.yaml` tab in the active step."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Multi-document & multi-tab reconciliation in WASM",
            body: "Click <strong>▶ Apply</strong> or edit either Deployment/Service/Ingress: <code>k8s.wasm</code> validates every selector link cleanly in milliseconds.",
            file: "wasm-demo.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: catalog
spec:
  replicas: 3
  selector:
    matchLabels: { app: catalog }
  template:
    metadata:
      labels: { app: catalog }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: catalog
          image: myorg/catalog:v1.0.4
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
---
apiVersion: v1
kind: Service
metadata:
  name: catalog-svc
spec:
  selector: { app: catalog }
  ports: [{ port: 80, targetPort: 8080 }]`,
            okLines: [7, 10, 29],
            runtimeTitle: "In-Memory Cluster Graph",
            runtimeBadge: "k8s.wasm (3.7 MB)",
            viz: [
              {
                type: "flow",
                title: "k8s.wasm Reconciler Pipeline",
                nodes: [
                  { label: "yaml.v3 Multi-Doc", state: "is-done" },
                  { label: "Selector / Endpoint Graph", state: "is-active" },
                  { label: "Security & QoS Audit ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
