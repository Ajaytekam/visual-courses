export const chaptersPart1 = [
  {
    n: "01",
    title: "Pods, Containers & Architecture",
    lessons: [
      {
        id: "hello",
        title: "First Pod & Control Plane Loop",
        subtitle: "API Server -> etcd -> Scheduler -> Kubelet reconciliation cycle",
        quiz: {
          q: "Which Kubernetes node agent watches Pods assigned to its node and runs them via containerd?",
          options: [
            "kube-scheduler",
            "kubelet",
            "etcd"
          ],
          answer: 1,
          explain: "The API server persists declared specs to etcd, kube-scheduler binds a NodeName, and kubelet reconciles containers via CRI."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Declarative desired state vs controller reconciliation",
            body: "A <strong>Pod</strong> is the smallest schedulable unit—one or more tightly coupled containers sharing network IP, IPC, and volumes.",
            file: "pod.yaml",
            code: `apiVersion: v1
kind: Pod
metadata:
  name: hello-api
  labels:
    app: hello
spec:
  securityContext:
    runAsNonRoot: true
  containers:
    - name: server
      image: nginx:1.27-alpine
      ports:
        - containerPort: 8080
      resources:
        requests:
          cpu: 100m
          memory: 64Mi
        limits:
          memory: 128Mi`,
            activeLines: [1, 2, 4, 8, 9, 12],
            runtimeTitle: "Control Plane Loop",
            runtimeBadge: "desired -> actual",
            viz: [
              {
                type: "flow",
                title: "Declarative Apply Pipeline",
                nodes: [
                  { label: "API Server", state: "is-done" },
                  { label: "Scheduler (Node-1)", state: "is-active" },
                  { label: "Kubelet -> containerd", state: "is-done" }
                ]
              }
            ],
            stdout: "pod/hello-api configured (ns=default)\n",
            status: { text: "configured", tone: "ok" }
          }
        ]
      },
      {
        id: "multi-container",
        title: "Sidecars, Init Containers & Pause IPC",
        subtitle: "Wait for dependencies cleanly before app startup and share localhost",
        quiz: {
          q: "How do two containers inside the SAME Pod communicate with each other?",
          options: [
            "Across two different ClusterIP DNS names",
            "Directly over `localhost` because both containers join the Pod's shared pause network namespace",
            "Via kube-proxy iptables only"
          ],
          answer: 1,
          explain: "The hidden `pause` sandbox container holds the Pod network & IPC namespaces; sidecars bind on localhost ports."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Init containers run sequentially to completion; sidecars run alongside",
            body: "Use <code>initContainers</code> for migrations or waiting on upstream DNS, then launch app + telemetry sidecars in one shared network namespace.",
            file: "multi-pod.yaml",
            code: `apiVersion: v1
kind: Pod
metadata:
  name: payment-pod
spec:
  securityContext:
    runAsNonRoot: true
  initContainers:
    - name: wait-db
      image: busybox:1.37
      command: ["sh", "-c", "echo schema ready"]
  containers:
    - name: api
      image: myorg/payments:v1.2
      ports:
        - containerPort: 8080
      resources:
        requests: { cpu: 100m, memory: 64Mi }
        limits: { memory: 128Mi }
    - name: log-shipper
      image: fluent/fluent-bit:3.1
      resources:
        requests: { cpu: 50m, memory: 32Mi }
        limits: { memory: 64Mi }`,
            activeLines: [8, 9, 13, 20],
            runtimeTitle: "Shared Pause Namespace",
            runtimeBadge: "localhost IPC",
            viz: [
              {
                type: "lanes",
                title: "Pod Execution Phases",
                lanes: [
                  { name: "1. init", blocks: [{ label: "wait-db (exit 0 ✓)", tone: "g" }] },
                  { name: "2. main", blocks: [{ label: "api :8080", tone: "b" }, { label: "log-shipper", tone: "o" }] }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "lifecycle",
        title: "Pod Phase, CrashLoopBackOff & Exit Codes",
        subtitle: "Interpret Pending, Running, OOMKilled (137), and exponential restarts",
        quiz: {
          q: "What does container exit code `137` under `lastState.terminated.reason: OOMKilled` tell you?",
          options: [
            "The container completed successfully",
            "The Linux kernel killed the process (`128 + 9 SIGKILL`) after exceeding its cgroup memory limit",
            "The Service selector mismatched"
          ],
          answer: 1,
          explain: "137 = SIGKILL. Either the app hit `resources.limits.memory` (OOMKilled) or ignored SIGTERM past `terminationGracePeriodSeconds`."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Read `kubectl describe pod` Events + exitCode before guessing",
            body: "<code>CrashLoopBackOff</code> is a symptom, not a root cause—kubelet pauses (10s, 20s, 40s… up to 5m) because the container keeps exiting non-zero.",
            file: "lifecycle.yaml",
            code: `apiVersion: v1
kind: Pod
metadata:
  name: worker-job
spec:
  securityContext:
    runAsNonRoot: true
  restartPolicy: Always
  terminationGracePeriodSeconds: 30
  containers:
    - name: worker
      image: myorg/worker:v2.0
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { memory: 256Mi }`,
            activeLines: [8, 9, 14, 15],
            runtimeTitle: "Restart Backoff Timer",
            runtimeBadge: "Pod lifecycle",
            viz: [
              {
                type: "mem",
                title: "Diagnostic Status Signals",
                items: [
                  { name: "Pending", type: "Scheduler", value: "Insufficient CPU/RAM or PVC unbound", state: "changed" },
                  { name: "Exit 137 (OOM)", type: "cgroup kill", value: "Increase limits.memory or fix leak", state: "err" },
                  { name: "Running 1/1 ✓", type: "Ready", value: "All containers healthy & passing probes", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "02",
    title: "Workloads, ReplicaSets & Rollouts",
    lessons: [
      {
        id: "deployment",
        title: "Deployment Spec & Selector Matching",
        subtitle: "Deployments manage ReplicaSets using immutable label selectors",
        lab: { kind: "selector" },
        quiz: {
          q: "What happens if a Service defines `selector: { app: api }` while your Deployment Pods only carry `app: web`?",
          options: [
            "Kubernetes routes to any available Pod anyway",
            "Service Endpoints stay empty (`0 pods`) and traffic fails with connection refused",
            "Kubernetes mutates Pod labels automatically"
          ],
          answer: 1,
          explain: "Both ReplicaSet `selector.matchLabels` and Service `selector` operate purely on exact label subset equality."
        },
        steps: [
          {
            tag: "CODE",
            title: "Match Deployment selector -> Pod template labels -> Service",
            body: "Click the <strong>Live Lab</strong> buttons above to inspect matching vs mismatched Service selectors, or edit the YAML and click <strong>▶ Apply</strong>.",
            file: "deployment.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 3
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      securityContext:
        runAsNonRoot: true
      containers:
        - name: app
          image: nginx:1.27-alpine
          ports:
            - containerPort: 8080
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { memory: 128Mi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }
---
apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080`,
            activeLines: [7, 8, 9, 12, 13, 32, 33],
            runtimeTitle: "Controller -> ReplicaSet -> Service",
            runtimeBadge: "app=web matched",
            viz: [
              {
                type: "ptr",
                title: "Label Selector Binding",
                from: { name: "Service web-svc", type: "selector", value: "app: web" },
                to: { name: "3 Replicas (web)", type: "template.labels", value: "3 endpoints READY ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "rolling-update",
        title: "maxSurge, maxUnavailable & Rollbacks",
        subtitle: "Shift traffic cleanly across ReplicaSet revisions without dropping connections",
        lab: { kind: "rollout" },
        quiz: {
          q: "For `replicas: 4` with `maxUnavailable: 0` and `maxSurge: 1`, what is the maximum pod count during an upgrade?",
          options: [
            "4 pods",
            "5 pods (spins up 1 new v2 pod and waits for readiness before terminating 1 old v1 pod)",
            "8 pods"
          ],
          answer: 1,
          explain: "`maxUnavailable: 0` guarantees full capacity at all times; `maxSurge: 1` permits up to 4 + 1 = 5 Pods during transition."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Configure zero-downtime RollingUpdate + readinessProbe",
            body: "Without a <code>readinessProbe</code>, Kubernetes considers the new v2 pod ready immediately when PID 1 starts and kills v1 prematurely. Toggle the <strong>Live Lab</strong> above!",
            file: "rollout.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: checkout-api
spec:
  replicas: 4
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app: checkout
  template:
    metadata:
      labels:
        app: checkout
    spec:
      securityContext:
        runAsNonRoot: true
      containers:
        - name: api
          image: myorg/checkout:v2.1.0
          ports:
            - containerPort: 8080
          resources:
            requests: { cpu: 150m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
            periodSeconds: 5`,
            activeLines: [8, 9, 11, 12, 31],
            runtimeTitle: "Zero-Downtime Surge",
            runtimeBadge: "maxUnavailable: 0",
            viz: [
              {
                type: "slice",
                title: "ReplicaSet Revision Shift (v1 -> v2)",
                headers: [{ name: "checkout-api", kind: "RollingUpdate", ptr: "4 desired", len: "5 peak / 4 ready", cap: "Zero 503s ✓", tone: "ok" }],
                arrayLabel: "pods across ReplicaSets",
                cells: [
                  { idx: 0, val: "v1-a READY", state: "ok" },
                  { idx: 1, val: "v1-b READY", state: "ok" },
                  { idx: 2, val: "v1-c READY", state: "ok" },
                  { idx: 3, val: "v2-d READY ✓", state: "changed" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "stateful-daemon",
        title: "StatefulSets, Headless Services & DaemonSets",
        subtitle: "Stable ordinal identities (db-0, db-1) vs per-node infrastructure agents",
        quiz: {
          q: "Why do StatefulSets pair with a headless Service (`clusterIP: None`)?",
          options: [
            "To assign stable per-pod DNS names like `postgres-0.pg-headless.default.svc.cluster.local` and individual PVCs",
            "To disable networking on nodes",
            "To run 1 pod on every node like DaemonSets"
          ],
          answer: 0,
          explain: "Headless Services skip VIP load balancing and return individual A/SRV records directly for each ordered Pod ordinal."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Ordered ordinals & sticky volumes for databases/queues",
            body: "<code>Deployment</code> treats pods as interchangeable cattle; <code>StatefulSet</code> preserves identity (<code>redis-0</code>, <code>redis-1</code>) and dedicated storage volumes; <code>DaemonSet</code> places one agent per cluster Node.",
            file: "statefulset.yaml",
            code: `apiVersion: v1
kind: Service
metadata:
  name: cache-headless
spec:
  clusterIP: None
  selector:
    app: redis-cluster
  ports:
    - port: 6379
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: redis
spec:
  serviceName: cache-headless
  replicas: 3
  selector:
    matchLabels:
      app: redis-cluster
  template:
    metadata:
      labels:
        app: redis-cluster
    spec:
      securityContext:
        runAsNonRoot: true
      containers:
        - name: redis
          image: redis:7.4-alpine
          ports:
            - containerPort: 6379
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }`,
            activeLines: [6, 14, 17, 18],
            runtimeTitle: "Stable Stateful Identities",
            runtimeBadge: "redis-0..2",
            viz: [
              {
                type: "map",
                title: "Headless DNS + Sticky PVCs",
                entries: [
                  { k: "redis-0", v: "redis-0.cache-headless + pvc-0 ✓", state: "ok" },
                  { k: "redis-1", v: "redis-1.cache-headless + pvc-1 ✓", state: "ok" },
                  { k: "redis-2", v: "redis-2.cache-headless + pvc-2 ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "03",
    title: "Services, DNS & Ingress",
    lessons: [
      {
        id: "service-types",
        title: "ClusterIP, NodePort & LoadBalancer",
        subtitle: "Stable virtual IPs abstracting ephemeral Pod IPs across restarts",
        quiz: {
          q: "Which Service type exposes a stable internal-only VIP reachable exclusively inside the cluster?",
          options: ["NodePort", "ClusterIP (default)", "ExternalName"],
          answer: 1,
          explain: "`ClusterIP` is the default Service type, allocating a stable virtual cluster IP resolved via CoreDNS."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Pod IPs die on reschedule—Service VIPs never change",
            body: "kube-proxy (iptables/IPVS) or eBPF (Cilium) translates connections sent to a Service's stable <code>ClusterIP</code> directly to healthy backend Pod IPs.",
            file: "services.yaml",
            code: `apiVersion: v1
kind: Service
metadata:
  name: orders-internal
spec:
  type: ClusterIP
  selector:
    app: orders
  ports:
    - name: http
      port: 80
      targetPort: 8080`,
            activeLines: [6, 7, 8, 11, 12],
            runtimeTitle: "Virtual IP Translation",
            runtimeBadge: "ClusterIP VIP",
            viz: [
              {
                type: "ptr",
                title: "Service VIP -> Live Endpoints",
                from: { name: "orders-internal", type: "10.96.14.8:80", value: "selector app=orders" },
                to: { name: "EndpointSlices", type: "ephemeral pods", value: "10.244.1.9:8080 ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "core-dns",
        title: "CoreDNS, Namespaces & EndpointSlices",
        subtitle: "Short service names stay within namespace; FQDN spans namespaces safely",
        quiz: {
          q: "How should a pod in namespace `frontend` reach Service `auth-svc` inside namespace `identity`?",
          options: [
            "`http://auth-svc` alone",
            "`http://auth-svc.identity` or `http://auth-svc.identity.svc.cluster.local`",
            "`http://identity/auth-svc`"
          ],
          answer: 1,
          explain: "Unqualified names resolve within the caller's own namespace; cross-namespace lookups append `.<namespace>.svc.cluster.local`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "How kube-dns searches local vs cross-namespace names",
            body: "<code>/etc/resolv.conf</code> inside every Pod pre-populates <code>search &lt;ns&gt;.svc.cluster.local svc.cluster.local cluster.local</code>.",
            file: "dns-service.yaml",
            code: `apiVersion: v1
kind: Service
metadata:
  name: auth-svc
  namespace: identity
spec:
  selector:
    app: auth
  ports:
    - port: 8080
      targetPort: 8080`,
            activeLines: [4, 5, 8],
            runtimeTitle: "CoreDNS Resolution Chain",
            runtimeBadge: "FQDN",
            viz: [
              {
                type: "flow",
                title: "In-Cluster DNS Lookup",
                nodes: [
                  { label: "auth-svc.identity.svc", state: "is-done" },
                  { label: "CoreDNS Corefile", state: "is-active" },
                  { label: "ClusterIP VIP ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "ingress",
        title: "Ingress Routing, TLS & Gateway API",
        subtitle: "Terminate HTTPS at the cluster edge and fan out hosts/paths to Services",
        quiz: {
          q: "In `reconciler.go` and real Kubernetes clusters, what must match between an Ingress backend and its target Service?",
          options: [
            "Service `metadata.name` in the same namespace and exposed `port`",
            "Pod IP address hardcoded directly",
            "Node hostname"
          ],
          answer: 0,
          explain: "Ingress rules route HTTP L7 paths/hosts to Service names (`backend.service.name`), never straight to transient Pods."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "One TLS load balancer routing `/api` and `/` by path",
            body: "Apply both Deployment + Service + Ingress together in <strong>▶ Apply</strong>: WASM validates every backend Service link!",
            file: "ingress-stack.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop-api
spec:
  replicas: 2
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: api
          image: myorg/shop:v1.4
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { memory: 128Mi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }
---
apiVersion: v1
kind: Service
metadata:
  name: shop-svc
spec:
  selector: { app: shop }
  ports: [{ port: 80, targetPort: 8080 }]
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: shop-edge
spec:
  ingressClassName: nginx
  rules:
    - host: shop.example.com
      http:
        paths:
          - path: /api
            pathType: Prefix
            backend:
              service:
                name: shop-svc
                port:
                  number: 80`,
            activeLines: [33, 39, 43, 47, 48],
            runtimeTitle: "L7 Edge -> Service -> Pods",
            runtimeBadge: "Ingress verified",
            viz: [
              {
                type: "flow",
                title: "External HTTP Request Path",
                nodes: [
                  { label: "shop.example.com/api", state: "is-done" },
                  { label: "Ingress (nginx)", state: "is-active" },
                  { label: "shop-svc:80", state: "is-done" },
                  { label: "2 Pods :8080 ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "04",
    title: "ConfigMaps, Secrets & Storage",
    lessons: [
      {
        id: "config-secrets",
        title: "ConfigMaps, Secrets & Immutable Mounts",
        subtitle: "Decouple runtime config cleanly from immutable container images",
        quiz: {
          q: "When you update a ConfigMap mounted as a Volume (not `envFrom`), do existing Pods see the file update without restart?",
          options: [
            "No, never",
            "Yes—kubelet updates projected files periodically (unless `immutable: true`), though apps must reload config; env vars NEVER hot-update",
            "Yes, and env vars also hot-update immediately"
          ],
          answer: 1,
          explain: "Environment variables are frozen at process fork time, while ConfigMap volume symlinks eventually refresh (using `immutable: true` reduces apiserver watches)."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate non-secret config from Secrets + read-only mounts",
            body: "Store structured app settings in <code>ConfigMap</code> (prefer <code>immutable: true</code> + hashed names for safe rollouts) and credentials in <code>Secret</code>.",
            file: "configmap.yaml",
            code: `apiVersion: v1
kind: ConfigMap
metadata:
  name: api-config
immutable: true
data:
  LOG_FORMAT: json
  HTTP_PORT: "8080"
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: config-demo
spec:
  replicas: 1
  selector:
    matchLabels: { app: config-demo }
  template:
    metadata:
      labels: { app: config-demo }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: app
          image: myorg/app:v1.1
          envFrom:
            - configMapRef:
                name: api-config
          resources:
            requests: { cpu: 50m, memory: 32Mi }
            limits: { memory: 64Mi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }`,
            activeLines: [2, 5, 7, 26, 27],
            runtimeTitle: "Injected Runtime Config",
            runtimeBadge: "immutable ConfigMap",
            viz: [
              {
                type: "ptr",
                title: "ConfigMap -> Pod Environment",
                from: { name: "ConfigMap api-config", type: "immutable", value: "LOG_FORMAT=json" },
                to: { name: "Deployment config-demo", type: "envFrom", value: "injected cleanly ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "pv-pvc",
        title: "PersistentVolumeClaims & StorageClasses",
        subtitle: "WaitForFirstConsumer volume binding prevents cross-AZ scheduling deadlocks",
        quiz: {
          q: "Why should zonal StorageClasses (EBS/PD-SSD) use `volumeBindingMode: WaitForFirstConsumer` instead of `Immediate`?",
          options: [
            "So Kubernetes creates the disk in the exact Availability Zone where the Pod is actually scheduled",
            "So disks replicate synchronously across 3 regions for free",
            "Because Immediate is deprecated in Kubernetes 1.25+"
          ],
          answer: 0,
          explain: "`WaitForFirstConsumer` delays provisioning the cloud disk until `kube-scheduler` picks a Node/AZ with free CPU & RAM."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Claim capacity abstractly via StorageClass instead of static IPs/disks",
            body: "<code>PersistentVolumeClaim</code> requests size & access mode (<code>ReadWriteOnce</code>), dynamically provisioned via CSI drivers.",
            file: "pvc.yaml",
            code: `apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: pg-data-pvc
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: fast-ssd
  resources:
    requests:
      storage: 20Gi`,
            activeLines: [2, 6, 8, 11],
            runtimeTitle: "CSI Dynamic Provisioning",
            runtimeBadge: "ReadWriteOnce",
            viz: [
              {
                type: "flow",
                title: "PVC -> CSI -> Node Mount",
                nodes: [
                  { label: "PVC (20Gi)", state: "is-done" },
                  { label: "StorageClass (fast-ssd)", state: "is-active" },
                  { label: "Mounted on Pod AZ ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
