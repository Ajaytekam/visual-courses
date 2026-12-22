export const chaptersProjects = [
  {
    n: "16",
    title: "Production Kubernetes Projects",
    lessons: [
      {
        id: "proj-api",
        title: "Project 1 · Hardened Stateless REST API",
        subtitle: "Deployment + Service + PodDisruptionBudget + HorizontalPodAutoscaler reconciled together",
        quiz: {
          q: "In Project 1, how does `k8s.wasm` validate all four files (`deployment.yaml`, `service.yaml`, `pdb.yaml`, `hpa.yaml`)?",
          options: [
            "Only one file at a time",
            "Reconciles all `.yaml` project tabs together as a unified apply set verifying endpoints and readiness",
            "Ignores service.yaml"
          ],
          answer: 1,
          explain: "Multi-file projects pass every manifest tab cleanly to the WASM reconciler, linking `service.yaml` directly to `deployment.yaml` pods."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Production baseline for any HTTP microservice",
            body: "Click each file tab to inspect how the <code>Deployment</code>, <code>Service</code>, <code>PDB</code>, and <code>HPA</code> collaborate cleanly, then click <strong>▶ Apply</strong>.",
            runtimeTitle: "Microservice Stack Topology",
            runtimeBadge: "4 manifests",
            viz: [
              {
                type: "flow",
                title: "Reconciled API Architecture",
                nodes: [
                  { label: "orders-svc (:80)", state: "is-done" },
                  { label: "3..10 Pods (HPA)", state: "is-active" },
                  { label: "PDB minAvailable=2 ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Manifest Layout",
                desc: "Complete stateless microservice bundle ready for `kubectl apply -f .` or Kustomize.",
                code: `k8s/orders-api/
├── deployment.yaml   # Non-root Pods, QoS resources, readinessProbe & preStop drain
├── service.yaml      # Stable ClusterIP VIP targeting app=orders-api
├── pdb.yaml          # Prevents simultaneous eviction during node upgrades
└── hpa.yaml          # Scales 3 -> 10 replicas at 70% CPU utilization`
              },
              {
                name: "deployment.yaml",
                role: "Workload Spec",
                desc: "Runs 3 non-root distroless replicas with resource bounds and readiness probe.",
                code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders-api
spec:
  replicas: 3
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  selector:
    matchLabels: { app: orders-api }
  template:
    metadata:
      labels: { app: orders-api }
    spec:
      securityContext: { runAsNonRoot: true }
      terminationGracePeriodSeconds: 30
      containers:
        - name: api
          image: myorg/orders-api:v2.4.0
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 200m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
            periodSeconds: 5`
              },
              {
                name: "service.yaml",
                role: "Service VIP",
                desc: "Routes cluster port 80 traffic cleanly to containerPort 8080.",
                code: `apiVersion: v1
kind: Service
metadata:
  name: orders-svc
spec:
  selector: { app: orders-api }
  ports:
    - name: http
      port: 80
      targetPort: 8080`
              },
              {
                name: "pdb.yaml",
                role: "Disruption Budget",
                desc: "Ensures node drains always preserve at least 2 healthy API Pods.",
                code: `apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: orders-pdb
spec:
  minAvailable: 2
  selector:
    matchLabels: { app: orders-api }`
              },
              {
                name: "hpa.yaml",
                role: "Autoscaler",
                desc: "Expands capacity dynamically between 3 and 10 pods.",
                code: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: orders-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: orders-api
  minReplicas: 3
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70`
              }
            ]
          }
        ]
      },
      {
        id: "proj-web",
        title: "Project 2 · Multi-Tier Frontend + API Ingress Stack",
        subtitle: "Ingress TLS edge -> Service -> Hardened Deployment + zero-trust NetworkPolicy",
        quiz: {
          q: "In Project 2, what protects the backend Pod even if an attacker compromises another unrelated Pod in the cluster?",
          options: [
            "Ingress path rules alone",
            "`networkpolicy.yaml` restricts TCP:8080 ingress strictly to ingress-controller Pods",
            "ClusterIP DNS hides the IP address"
          ],
          answer: 1,
          explain: "Defense in depth pairs Ingress L7 routing at the perimeter with L3/L4 `NetworkPolicy` isolation inside the cluster."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Edge TLS termination + L3/L4 micro-segmentation",
            body: "Apply the entire multi-file stack in WASM to verify the <code>Ingress -> Service -> Pods</code> topology.",
            runtimeTitle: "Ingress -> Service -> Pod",
            runtimeBadge: "4 manifests",
            viz: [
              {
                type: "flow",
                title: "Traffic Path + Firewall",
                nodes: [
                  { label: "TLS Ingress", state: "is-done" },
                  { label: "NetPol Allow :8080", state: "is-active" },
                  { label: "web-svc -> 2 Pods ✓", state: "is-done" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Edge Stack Layout",
                desc: "Perimeter routing, workload spec, and east-west L3/L4 containment.",
                code: `k8s/portal/
├── deployment.yaml      # Public web backend replicas
├── service.yaml         # Service selector app=portal-web
├── ingress.yaml         # HTTPS / path backend wired to portal-svc:80
└── networkpolicy.yaml   # Only allow ingress-nginx Pods onto port 8080`
              },
              {
                name: "deployment.yaml",
                role: "Web Pods",
                desc: "2 non-root Pods exposing port 8080 behind readiness probes.",
                code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: portal-web
spec:
  replicas: 2
  selector:
    matchLabels: { app: portal-web }
  template:
    metadata:
      labels: { app: portal-web }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: web
          image: myorg/portal:v1.9.0
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { memory: 128Mi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }`
              },
              {
                name: "service.yaml",
                role: "ClusterIP Service",
                desc: "Internal virtual IP resolved by Ingress backend.",
                code: `apiVersion: v1
kind: Service
metadata:
  name: portal-svc
spec:
  selector: { app: portal-web }
  ports: [{ port: 80, targetPort: 8080 }]`
              },
              {
                name: "ingress.yaml",
                role: "Ingress Route",
                desc: "Terminates HTTPS and routes app.example.com to portal-svc:80.",
                code: `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: portal-ingress
spec:
  ingressClassName: nginx
  rules:
    - host: app.example.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: portal-svc
                port:
                  number: 80`
              },
              {
                name: "networkpolicy.yaml",
                role: "Firewall Policy",
                desc: "Limits TCP:8080 connections solely to ingress-nginx controller Pods.",
                code: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: portal-allow-ingress
spec:
  podSelector:
    matchLabels: { app: portal-web }
  policyTypes: [Ingress]
  ingress:
    - from:
        - namespaceSelector:
            matchLabels: { kubernetes.io/metadata.name: ingress-nginx }
      ports:
        - protocol: TCP
          port: 8080`
              }
            ]
          }
        ]
      },
      {
        id: "proj-db",
        title: "Project 3 · Stateful Postgres Cluster & Backup Cron",
        subtitle: "Ordered StatefulSet ordinals + headless DNS + non-overlapping backup CronJob",
        quiz: {
          q: "Why does `statefulset.yaml` pair with `clusterIP: None` in `service-headless.yaml`?",
          options: [
            "So replicas resolve deterministically by ordinal hostname (`pg-0`, `pg-1`, `pg-2`) for replication peers",
            "To randomize Pod IPs on read",
            "Because StatefulSets do not support ports"
          ],
          answer: 0,
          explain: "Primary/standby replication requires direct Pod DNS records (`pg-0.pg-headless`), not round-robin ClusterIP load balancing."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Stable network IDs + ordered backups with Forbid concurrency",
            body: "Inspect how stateful workloads anchor disk identity across restarts while CronJobs snapshot safely.",
            runtimeTitle: "Stateful Storage + Scheduled Backup",
            runtimeBadge: "3 manifests",
            viz: [
              {
                type: "map",
                title: "Database Cluster Components",
                entries: [
                  { k: "pg-headless", v: "Direct ordinal DNS (pg-0..2)", state: "ok" },
                  { k: "StatefulSet pg", v: "3 persistent non-root instances", state: "ok" },
                  { k: "CronJob pg-backup", v: "concurrencyPolicy: Forbid", state: "ok" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Stateful Layout",
                desc: "Headless Service, ordered StatefulSet, and nightly logical snapshot CronJob.",
                code: `k8s/postgres/
├── service-headless.yaml   # clusterIP: None DNS records for pg-0..2
├── statefulset.yaml        # 3-node database StatefulSet
└── cronjob-backup.yaml     # 03:00 UTC snapshot with Forbid overlap guard`
              },
              {
                name: "service-headless.yaml",
                role: "Headless DNS",
                desc: "Publishes per-pod A records instead of a single VIP.",
                code: `apiVersion: v1
kind: Service
metadata:
  name: pg-headless
spec:
  clusterIP: None
  selector: { app: postgres-db }
  ports: [{ port: 5432, targetPort: 5432 }]`
              },
              {
                name: "statefulset.yaml",
                role: "Database StatefulSet",
                desc: "Binds ordinal names and guaranteed memory allocations cleanly.",
                code: `apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: pg
spec:
  serviceName: pg-headless
  replicas: 3
  selector:
    matchLabels: { app: postgres-db }
  template:
    metadata:
      labels: { app: postgres-db }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: postgres
          image: postgres:16-alpine
          ports: [{ containerPort: 5432 }]
          resources:
            requests: { cpu: 500m, memory: 1Gi }
            limits: { memory: 1Gi }`
              },
              {
                name: "cronjob-backup.yaml",
                role: "Nightly Backup",
                desc: "Prevents concurrent snapshot overlap via Forbid policy.",
                code: `apiVersion: batch/v1
kind: CronJob
metadata:
  name: pg-backup
spec:
  schedule: "0 3 * * *"
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          securityContext: { runAsNonRoot: true }
          restartPolicy: OnFailure
          containers:
            - name: pg-dump
              image: postgres:16-alpine
              resources:
                requests: { cpu: 200m, memory: 256Mi }
                limits: { memory: 512Mi }`
              }
            ]
          }
        ]
      },
      {
        id: "proj-rbac",
        title: "Project 4 · Isolated Multi-Tenant Namespace",
        subtitle: "PSS restricted namespace + ResourceQuota + scoped Role + default-deny firewall",
        quiz: {
          q: "Together, what 4 guardrails keep tenants isolated in a shared Kubernetes cluster?",
          options: [
            "Namespace PSS restricted labels + ResourceQuota/LimitRange + least-privilege RoleBinding + default-deny NetworkPolicy",
            "Cluster-admin for every developer + cluster-wide Secrets",
            "Disabling kube-dns"
          ],
          answer: 0,
          explain: "Multi-tenancy relies on Compute Quotas, Pod Security admission, RBAC scoping, and L3/L4 NetworkPolicy boundaries."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Complete tenant onboarding blueprint",
            body: "Every new product team namespace receives these four manifests together from your platform team.",
            runtimeTitle: "Multi-Tenant Guardrails",
            runtimeBadge: "4 manifests",
            viz: [
              {
                type: "mem",
                title: "Four Tenant Isolation Layers",
                items: [
                  { name: "PSS Restricted", type: "namespace.yaml", value: "No root / no caps ✓", state: "ok" },
                  { name: "Quota + LimitRange", type: "quota.yaml", value: "CPU/RAM hard ceiling ✓", state: "ok" },
                  { name: "Scoped Role", type: "rbac.yaml", value: "Read-only deployments ✓", state: "ok" },
                  { name: "Default Deny", type: "networkpolicy.yaml", value: "Blocks lateral scans ✓", state: "ok" }
                ]
              }
            ],
            files: [
              {
                name: "structure",
                role: "Tenant Blueprint",
                desc: "Platform-vended baseline for isolated product namespaces.",
                code: `k8s/tenants/fintech/
├── namespace.yaml       # Pod Security Admission enforce=restricted
├── quota.yaml           # Compute ResourceQuota + default LimitRange
├── rbac.yaml            # Namespace-scoped Role + RoleBinding
└── networkpolicy.yaml   # Default deny cross-namespace ingress`
              },
              {
                name: "namespace.yaml",
                role: "Namespace Policy",
                desc: "Enforces Kubernetes Restricted Pod Security Standards automatically.",
                code: `apiVersion: v1
kind: Namespace
metadata:
  name: tenant-fintech
  labels:
    pod-security.kubernetes.io/enforce: restricted
    pod-security.kubernetes.io/warn: restricted`
              },
              {
                name: "quota.yaml",
                role: "Quota Ceiling",
                desc: "Bounds total cluster CPU/RAM reservations cleanly.",
                code: `apiVersion: v1
kind: ResourceQuota
metadata:
  name: fintech-quota
  namespace: tenant-fintech
spec:
  hard:
    requests.cpu: "6"
    requests.memory: 12Gi
    pods: "30"`
              },
              {
                name: "rbac.yaml",
                role: "Scoped Permissions",
                desc: "Grants namespace-only deployment inspection without ClusterAdmin.",
                code: `apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: fintech-viewer
  namespace: tenant-fintech
rules:
  - apiGroups: ["apps", ""]
    resources: ["deployments", "pods", "services"]
    verbs: ["get", "list", "watch"]`
              },
              {
                name: "networkpolicy.yaml",
                role: "Tenant Isolation",
                desc: "Denies cross-namespace lateral traffic by default.",
                code: `apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: deny-other-namespaces
  namespace: tenant-fintech
spec:
  podSelector: {}
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: {}`
              }
            ]
          }
        ]
      },
      {
        id: "proj-gitops",
        title: "Project 5 · Canary + Blue/Green Release Stack",
        subtitle: "Split live Service traffic across stable v1 (4 pods) and canary v2 (1 pod) via shared labels",
        quiz: {
          q: "How does `service.yaml` split roughly 20% of traffic cleanly onto `deployment-canary.yaml` without a service mesh?",
          options: [
            "Service matches a shared `app: checkout` label carried by BOTH stable (4 replicas) and canary (1 replica) Pods (1 of 5 = 20%)",
            "Canary Pods run on a different port",
            "Canary uses an unmatching selector"
          ],
          answer: 0,
          explain: "Both Deployments carry `app: checkout` while differing on `track: stable` vs `track: canary`—Services round-robin across all 5 Ready endpoints!"
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Progressive traffic shifting using native selectors",
            body: "Test this whole 4-file canary architecture with <strong>▶ Apply</strong>: WASM reconciles all 5 Pods (4 stable + 1 canary) cleanly behind <code>checkout-svc</code>.",
            runtimeTitle: "Canary Split (80% / 20%)",
            runtimeBadge: "4 manifests",
            viz: [
              {
                type: "ptr",
                title: "Shared Label Selector Traffic Split",
                from: { name: "Service checkout-svc", type: "app=checkout", value: "5 total endpoints" },
                to: { name: "4× stable + 1× canary", type: "80% v1 / 20% v2", value: "instant rollback if errors ✓", changed: true }
              }
            ],
            files: [
              {
                name: "structure",
                role: "Progressive Delivery",
                desc: "Dual-Deployment native Kubernetes canary setup guarded by one PDB.",
                code: `k8s/canary-checkout/
├── deployment-stable.yaml   # 4 replicas (track: stable, v1.8)
├── deployment-canary.yaml   # 1 replica  (track: canary, v1.9)
├── service.yaml             # Selects shared app=checkout across all 5 pods
└── pdb.yaml                 # Keeps >= 3 checkout pods alive during node drains`
              },
              {
                name: "deployment-stable.yaml",
                role: "Stable Fleet (80%)",
                desc: "Maintains baseline v1.8 capacity carrying both app=checkout and track=stable.",
                code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout-stable
spec:
  replicas: 4
  selector:
    matchLabels: { app: checkout, track: stable }
  template:
    metadata:
      labels: { app: checkout, track: stable }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: app
          image: myorg/checkout:v1.8.0
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 200m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`
              },
              {
                name: "deployment-canary.yaml",
                role: "Canary Fleet (20%)",
                desc: "Receives ~20% of traffic (1 of 5 total pods) via shared app=checkout label.",
                code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout-canary
spec:
  replicas: 1
  selector:
    matchLabels: { app: checkout, track: canary }
  template:
    metadata:
      labels: { app: checkout, track: canary }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: app
          image: myorg/checkout:v1.9.0-rc1
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 200m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`
              },
              {
                name: "service.yaml",
                role: "Shared Endpoint VIP",
                desc: "Matches app=checkout regardless of track label.",
                code: `apiVersion: v1
kind: Service
metadata:
  name: checkout-svc
spec:
  selector: { app: checkout }
  ports: [{ port: 80, targetPort: 8080 }]`
              },
              {
                name: "pdb.yaml",
                role: "Canary Availability Guard",
                desc: "Preserves at least 3 replicas across stable+canary during maintenance.",
                code: `apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: checkout-pdb
spec:
  minAvailable: 3
  selector:
    matchLabels: { app: checkout }`
              }
            ]
          }
        ]
      }
    ]
  }
];
