export const chaptersPart2 = [
  {
    n: "05",
    title: "Resource Scheduling & QoS",
    lessons: [
      {
        id: "requests-limits",
        title: "Requests, Limits, QoS Classes & OOMKilled",
        subtitle: "How kube-scheduler packs requests while Linux cgroups enforce limits",
        lab: { kind: "qos" },
        quiz: {
          q: "Which Kubernetes QoS class gets `oom_score_adj = -997` and is evicted LAST during Node memory exhaustion?",
          options: [
            "BestEffort (no requests/limits set)",
            "Burstable (requests < limits)",
            "Guaranteed (both CPU & memory requests equal their limits on every container)"
          ],
          answer: 2,
          explain: "Setting equal `requests` and `limits` for CPU and memory gives a Pod `Guaranteed` QoS protection."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Requests = scheduler reservation; Limits = cgroup hard ceiling",
            body: "Click the <strong>Live Lab</strong> toggle above to compare <strong>Guaranteed</strong> vs <strong>BestEffort</strong> QoS under node pressure.",
            file: "qos-guaranteed.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ledger-core
spec:
  replicas: 2
  selector:
    matchLabels: { app: ledger }
  template:
    metadata:
      labels: { app: ledger }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: ledger
          image: myorg/ledger:v3.2
          ports: [{ containerPort: 8080 }]
          resources:
            requests:
              cpu: 500m
              memory: 512Mi
            limits:
              cpu: 500m
              memory: 512Mi
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`,
            okLines: [18, 19, 20, 21, 22, 23, 24],
            runtimeTitle: "QoS Classification",
            runtimeBadge: "Guaranteed",
            viz: [
              {
                type: "mem",
                title: "QoS Eviction Priority Order",
                items: [
                  { name: "BestEffort", type: "evicted 1st", value: "no requests or limits", state: "err" },
                  { name: "Burstable", type: "evicted 2nd", value: "requests < limits", state: "changed" },
                  { name: "Guaranteed ✓", type: "evicted LAST", value: "requests == limits (ledger)", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "affinity-taints",
        title: "NodeSelector, Affinity, Taints & Tolerations",
        subtitle: "Constrain specialized GPU/spot workloads cleanly without starving scheduling",
        quiz: {
          q: "What is the key difference between a Taint on a Node and NodeAffinity on a Pod?",
          options: [
            "Taints repel Pods UNLESS the Pod carries a matching Toleration; Affinity attracts/places Pods onto matching labeled Nodes",
            "Taints only restrict CPU cores",
            "NodeAffinity bypasses tolerations automatically"
          ],
          answer: 0,
          explain: "Dedicating GPU nodes requires BOTH a Node Taint (to keep normal web pods out) AND NodeAffinity/NodeSelector on the GPU Pod (so it doesn't land on generic CPU nodes)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Soft vs hard anti-affinity spreads replicas across hosts",
            body: "Prefer <code>preferredDuringSchedulingIgnoredDuringExecution</code> (soft spread) over hard rules when clusters run small node pools.",
            file: "placement.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ml-worker
spec:
  replicas: 2
  selector:
    matchLabels: { app: ml-worker }
  template:
    metadata:
      labels: { app: ml-worker }
    spec:
      securityContext: { runAsNonRoot: true }
      nodeSelector:
        workload: compute
      tolerations:
        - key: dedicated
          operator: Equal
          value: compute
          effect: NoSchedule
      containers:
        - name: runner
          image: myorg/ml-runner:v1.5
          resources:
            requests: { cpu: "1", memory: 1Gi }
            limits: { memory: 2Gi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }`,
            activeLines: [14, 15, 16, 17, 20],
            runtimeTitle: "Scheduler Filtering & Binding",
            runtimeBadge: "taints + nodeSelector",
            viz: [
              {
                type: "flow",
                title: "Placement Decision",
                nodes: [
                  { label: "Node Pool: compute", state: "is-done" },
                  { label: "Toleration matched", state: "is-active" },
                  { label: "Pod Bound Safely ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Probes, HPA & Disruption Budgets",
    lessons: [
      {
        id: "probes",
        title: "Startup, Liveness & Readiness Probes",
        subtitle: "Decouple slow initialization from traffic readiness and deadlock recovery",
        quiz: {
          q: "What happens when a Pod's `readinessProbe` fails while its `livenessProbe` passes?",
          options: [
            "Kubelet kills and restarts the Pod immediately",
            "Kubelet marks the Pod NotReady so Services remove it from Endpoints without restarting the process",
            "The Deployment scales down replicas to zero"
          ],
          answer: 1,
          explain: "Readiness failures pull the Pod out of Service load balancing cleanly; liveness failures trigger container restarts."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Never check downstream database health inside livenessProbe!",
            body: "If Postgres blips for 10 seconds and your <code>livenessProbe</code> queries Postgres, Kubernetes will restart-loop every API Pod simultaneously! Keep downstream dependencies in <code>readinessProbe</code> if needed, or keep probes process-local.",
            file: "probes.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: gateway
spec:
  replicas: 2
  selector:
    matchLabels: { app: gateway }
  template:
    metadata:
      labels: { app: gateway }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: gateway
          image: myorg/gateway:v1.9
          ports: [{ containerPort: 8080 }]
          startupProbe:
            httpGet: { path: /livez, port: 8080 }
            failureThreshold: 12
            periodSeconds: 5
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /livez, port: 8080 }
            periodSeconds: 10
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }`,
            activeLines: [18, 22, 25],
            runtimeTitle: "Three Probe Roles",
            runtimeBadge: "startup / ready / live",
            viz: [
              {
                type: "map",
                title: "Probe Action Table",
                entries: [
                  { k: "startupProbe", v: "blocks live/ready until warm boot ✓", state: "ok" },
                  { k: "readinessProbe fail", v: "remove Pod IP from Service Endpoints", state: "changed" },
                  { k: "livenessProbe fail", v: "restart container (process wedged)", state: "err" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "hpa-pdb",
        title: "HorizontalPodAutoscaler & PodDisruptionBudgets",
        subtitle: "Autoscale smoothly on CPU/custom metrics while blocking simultaneous node drains",
        quiz: {
          q: "What breaks if you deploy 1 replica (`replicas: 1`) with `PodDisruptionBudget.minAvailable: 1`?",
          options: [
            "Nothing breaks",
            "No Node carrying that Pod can ever be drained cleanly during cluster upgrades (`cannot evict pod as it would violate PDB`)",
            "Kubernetes deletes the PDB automatically"
          ],
          answer: 1,
          explain: "PDBs require headroom (`replicas >= 2` with `minAvailable: 1` or `maxUnavailable: 1`); otherwise voluntary cluster upgrades hang forever."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Pair HPA + PDB so autoscaling and upgrades work together",
            body: "<code>HPA</code> adjusts replicas dynamically against target CPU/RPS, while <code>PodDisruptionBudget</code> tells voluntary evictions (`kubectl drain`) to always preserve minimum healthy capacity.",
            file: "hpa-pdb.yaml",
            code: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: search-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: search-api
  minReplicas: 3
  maxReplicas: 12
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: search-pdb
spec:
  minAvailable: 2
  selector:
    matchLabels:
      app: search-api`,
            activeLines: [10, 11, 21, 25],
            runtimeTitle: "Capacity Guardrails",
            runtimeBadge: "HPA + PDB",
            viz: [
              {
                type: "mem",
                title: "Voluntary Disruption Protection",
                items: [
                  { name: "HPA window", type: "3..12 pods", value: "scales at 70% CPU ✓", state: "ok" },
                  { name: "PDB floor", type: "minAvailable: 2", value: "safe node drain 1-by-1 ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "07",
    title: "Pod Security & RBAC",
    lessons: [
      {
        id: "security-context",
        title: "runAsNonRoot, Capabilities & Seccomp",
        subtitle: "Meet Restricted Pod Security Standards by dropping root privileges and caps",
        quiz: {
          q: "Which settings satisfy Kubernetes `restricted` Pod Security Standard?",
          options: [
            "`privileged: true`",
            "`runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, and `seccompProfile.type: RuntimeDefault`",
            "Mounting `/var/run/docker.sock`"
          ],
          answer: 1,
          explain: "Restricted PSS eliminates root UIDs, SUID escalation, Linux capabilities, and unrestricted syscalls."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Drop ALL Linux capabilities + readOnlyRootFilesystem",
            body: "Notice our WASM admission checker verifies <code>runAsNonRoot: true</code> on every container; add <code>emptyDir</code> for temporary scratch paths when making the root filesystem read-only.",
            file: "hardened-pod.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: hardened-api
spec:
  replicas: 2
  selector:
    matchLabels: { app: hardened-api }
  template:
    metadata:
      labels: { app: hardened-api }
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: app
          image: gcr.io/distroless/static-debian12:nonroot
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities:
              drop: ["ALL"]
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { memory: 128Mi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }`,
            okLines: [13, 15, 17, 23, 24, 26],
            runtimeTitle: "Container Hardening Profile",
            runtimeBadge: "Restricted PSS ✓",
            viz: [
              {
                type: "map",
                title: "Linux Kernel Containment",
                entries: [
                  { k: "UID / Escalation", v: "65532 (non-root), no SUID ✓", state: "ok" },
                  { k: "Capabilities", v: "ALL dropped ✓", state: "ok" },
                  { k: "Root Filesystem", v: "read-only + RuntimeDefault seccomp ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "rbac",
        title: "ServiceAccounts, Roles & RoleBindings",
        subtitle: "Grant namespace-scoped read-only permissions with least privilege",
        quiz: {
          q: "What is the scope difference between `Role` + `RoleBinding` and `ClusterRole` + `ClusterRoleBinding`?",
          options: [
            "RoleBinding grants access only inside one namespace; ClusterRoleBinding grants access cluster-wide across all namespaces",
            "RoleBindings apply only to ConfigMaps",
            "There is no difference"
          ],
          answer: 0,
          explain: "Always bind Roles within a single namespace (`RoleBinding`) unless an operator genuinely monitors resources cluster-wide."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bind a dedicated ServiceAccount to explicit API verbs",
            body: "Set <code>automountServiceAccountToken: false</code> on Pods that never talk to the Kubernetes API; create a dedicated <code>ServiceAccount</code> + <code>Role</code> when they do.",
            file: "rbac.yaml",
            code: `apiVersion: v1
kind: ServiceAccount
metadata:
  name: config-watcher
  namespace: payments
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: read-configmaps
  namespace: payments
rules:
  - apiGroups: [""]
    resources: ["configmaps"]
    verbs: ["get", "list", "watch"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: watcher-binding
  namespace: payments
subjects:
  - kind: ServiceAccount
    name: config-watcher
    namespace: payments
roleRef:
  kind: Role
  name: read-configmaps
  apiGroup: rbac.authorization.k8s.io`,
            activeLines: [12, 14, 15, 22, 27],
            runtimeTitle: "RBAC Subject -> Role Graph",
            runtimeBadge: "namespace: payments",
            viz: [
              {
                type: "flow",
                title: "API Authorization Check",
                nodes: [
                  { label: "SA: config-watcher", state: "is-done" },
                  { label: "RoleBinding: watcher", state: "is-active" },
                  { label: "GET/WATCH configmaps ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "NetworkPolicies & Zero-Trust",
    lessons: [
      {
        id: "network-policy",
        title: "Default Deny & Namespace Ingress/Egress Allowlists",
        subtitle: "Micro-segment east-west Pod traffic so compromised pods cannot pivot",
        quiz: {
          q: "In Kubernetes NetworkPolicies, what happens when NO policy selects a Pod vs when at least ONE policy selects it?",
          options: [
            "No policy = all traffic allowed; once any Ingress/Egress policy selects a Pod, only explicitly matched rules are permitted",
            "All Pods start isolated by default automatically",
            "NetworkPolicies inspect HTTP URLs"
          ],
          answer: 0,
          explain: "Always deploy a namespace `default-deny` policy first (`podSelector: {}`), then layer narrow `allow-ingress` and `allow-dns-egress` policies."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Deny all ingress by default, then whitelist frontends on 8080",
            body: "Note that CNI plugins like Cilium or Calico enforce <code>NetworkPolicy</code> (kubenet/kindnet ignore them unless configured).",
            file: "netpol.yaml",
            code: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: default-deny-ingress
  namespace: prod
spec:
  podSelector: {}
  policyTypes:
    - Ingress
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: allow-frontend-to-api
  namespace: prod
spec:
  podSelector:
    matchLabels:
      app: orders-api
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: web-gateway
      ports:
        - protocol: TCP
          port: 8080`,
            activeLines: [7, 8, 9, 19, 25, 29],
            runtimeTitle: "L3/L4 Zero-Trust Firewall",
            runtimeBadge: "CNI enforced",
            viz: [
              {
                type: "ptr",
                title: "East-West Pod Traffic Filter",
                from: { name: "app=web-gateway", type: "TCP:8080", value: "allowed ✓" },
                to: { name: "app=orders-api", type: "default-deny + rule", value: "other pods blocked!", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "tls-secrets",
        title: "Workload Identity, External Secrets & TLS Rotation",
        subtitle: "Avoid unencrypted Secrets in Git via OIDC federation and cert-manager",
        quiz: {
          q: "Why should raw `kind: Secret` base64 manifests NEVER be committed to Git?",
          options: [
            "Base64 is trivial encoding—not encryption! Anyone cloning the repo can decode credentials immediately",
            "etcd rejects base64 values",
            "kubectl cannot apply YAML Secrets"
          ],
          answer: 0,
          explain: "Use External Secrets Operator, SealedSecrets, KMS encryption at rest, or cloud OIDC Workload Identity instead of plain Secrets in Git."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Annotate ServiceAccount for cloud IAM Workload Identity",
            body: "Exchange the Pod's projected OIDC JWT token cleanly with GCP Workload Identity / AWS IRSA / Azure Workload Identity—zero long-lived keys mounted.",
            file: "workload-id.yaml",
            code: `apiVersion: v1
kind: ServiceAccount
metadata:
  name: payments-sa
  namespace: prod
  annotations:
    eks.amazonaws.com/role-arn: arn:aws:iam::123456789012:role/payments-prod`,
            activeLines: [4, 7],
            runtimeTitle: "Projected JWT Token Federation",
            runtimeBadge: "zero static keys",
            viz: [
              {
                type: "flow",
                title: "Pod -> Cloud Secretless Token Exchange",
                nodes: [
                  { label: "SA OIDC Token", state: "is-done" },
                  { label: "Cloud STS / IAM", state: "is-active" },
                  { label: "1h Short-Lived Creds ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
