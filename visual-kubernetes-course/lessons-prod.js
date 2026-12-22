export const chaptersProd = [
  {
    n: "09",
    title: "Graceful Shutdown & Resilience",
    lessons: [
      {
        id: "prestop-drain",
        title: "SIGTERM, EndpointSlices & preStop Drain Race",
        subtitle: "Avoid 502s during rolling updates with preStop sleep + HTTP shutdown deadlines",
        quiz: {
          q: "Why add a short `preStop: exec: [sleep, 5]` hook BEFORE an HTTP server stops accepting connections?",
          options: [
            "Because kubelet sends SIGTERM to the app in parallel while kube-proxy/Ingress are still asynchronously removing the Pod IP from EndpointSlices",
            "To double memory limits",
            "Because SIGTERM waits 60s automatically"
          ],
          answer: 0,
          explain: "Endpoint propagation across all nodes takes a second or two; keeping the server alive during `preStop` drains any in-flight packets already routed by load balancers."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Synchronize preStop sleep with terminationGracePeriodSeconds",
            body: "Leave headroom (<code>terminationGracePeriodSeconds: 45</code> >= <code>preStop 5s + HTTP drain 30s</code>) so kubelet never fires SIGKILL prematurely.",
            file: "graceful-shutdown.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: edge-api
spec:
  replicas: 3
  selector:
    matchLabels: { app: edge-api }
  template:
    metadata:
      labels: { app: edge-api }
    spec:
      securityContext: { runAsNonRoot: true }
      terminationGracePeriodSeconds: 45
      containers:
        - name: api
          image: myorg/edge:v2.4
          ports: [{ containerPort: 8080 }]
          lifecycle:
            preStop:
              exec:
                command: ["sh", "-c", "sleep 5"]
          resources:
            requests: { cpu: 150m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`,
            okLines: [14, 19, 20, 22],
            runtimeTitle: "Zero-502 Termination Sequence",
            runtimeBadge: "grace 45s",
            viz: [
              {
                type: "flow",
                title: "Parallel Delete Events -> Clean Exit",
                nodes: [
                  { label: "t=0 Remove EndpointSlice", state: "is-done" },
                  { label: "t=0..5s preStop Drain", state: "is-active" },
                  { label: "t=5s SIGTERM -> exit 0 ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "topology-spread",
        title: "TopologySpreadConstraints Across AZs",
        subtitle: "Guarantee an Availability Zone outage never takes down all Pods",
        quiz: {
          q: "What does `maxSkew: 1` with `topologyKey: topology.kubernetes.io/zone` enforce?",
          options: [
            "Every zone holds the exact same Pod count or differs by at most 1 Pod",
            "All Pods pack onto one Node to reduce latency",
            "Pods recreate every 1 minute"
          ],
          answer: 0,
          explain: "`maxSkew: 1` balances replicas across failure domains (zones/hosts) so single-AZ failures stay non-fatal."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Even replica distribution across cloud Availability Zones",
            body: "Use <code>whenUnsatisfiable: ScheduleAnyway</code> when cluster capacity tightens or <code>DoNotSchedule</code> for strict multi-AZ compliance.",
            file: "topology-spread.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: auth-core
spec:
  replicas: 3
  selector:
    matchLabels: { app: auth-core }
  template:
    metadata:
      labels: { app: auth-core }
    spec:
      securityContext: { runAsNonRoot: true }
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app: auth-core }
      containers:
        - name: auth
          image: myorg/auth:v1.8
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 200m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`,
            activeLines: [14, 15, 16, 17],
            runtimeTitle: "Multi-AZ Replica Distribution",
            runtimeBadge: "maxSkew: 1",
            viz: [
              {
                type: "lanes",
                title: "Cluster Failure Domains",
                lanes: [
                  { name: "us-east-1a", blocks: [{ label: "auth-pod-1 ✓", tone: "g" }] },
                  { name: "us-east-1b", blocks: [{ label: "auth-pod-2 ✓", tone: "g" }] },
                  { name: "us-east-1c", blocks: [{ label: "auth-pod-3 ✓", tone: "g" }] }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Batch Jobs, CronJobs & Quotas",
    lessons: [
      {
        id: "jobs-cron",
        title: "Jobs, BackoffLimit & CronJob Concurrency",
        subtitle: "Run migrations or nightly cleanups safely with Forbid overlap guards",
        quiz: {
          q: "Why set `concurrencyPolicy: Forbid` on a nightly backup CronJob?",
          options: [
            "Prevents a second overlapping backup Job from launching if yesterday's run is still running",
            "Deletes failed Pods before inspection",
            "Runs the CronJob every second"
          ],
          answer: 0,
          explain: "`Forbid` skips the new schedule tick cleanly whenever the previous Job is still active, avoiding database lock contention."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bound retries with backoffLimit & ttlSecondsAfterFinished",
            body: "Auto-clean completed Job Pods via <code>ttlSecondsAfterFinished</code> while keeping <code>successfulJobsHistoryLimit</code> small so etcd stays lean.",
            file: "cronjob.yaml",
            code: `apiVersion: batch/v1
kind: CronJob
metadata:
  name: nightly-cleanup
spec:
  schedule: "0 2 * * *"
  concurrencyPolicy: Forbid
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 2
  jobTemplate:
    spec:
      backoffLimit: 3
      ttlSecondsAfterFinished: 3600
      template:
        spec:
          securityContext: { runAsNonRoot: true }
          restartPolicy: OnFailure
          containers:
            - name: cleanup
              image: myorg/maintenance:v1.1
              resources:
                requests: { cpu: 100m, memory: 64Mi }
                limits: { memory: 128Mi }`,
            activeLines: [6, 7, 12, 13, 17],
            runtimeTitle: "Scheduled Batch Lifecycle",
            runtimeBadge: "concurrency: Forbid",
            viz: [
              {
                type: "flow",
                title: "CronJob Safety Controls",
                nodes: [
                  { label: "02:00 UTC Tick", state: "is-done" },
                  { label: "Active Job? Skip", state: "is-active" },
                  { label: "Run -> TTL Clean 1h ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "limitrange-quota",
        title: "ResourceQuotas & LimitRanges per Namespace",
        subtitle: "Guard shared multi-tenant clusters against noisy neighbors",
        quiz: {
          q: "What happens if a namespace enforces a `ResourceQuota` for CPU/memory requests and a team applies a Pod WITHOUT specifying `resources`?",
          options: [
            "The Pod schedules normally",
            "The API server rejects Pod creation unless a namespace `LimitRange` injects default requests/limits",
            "Kubernetes deletes the ResourceQuota"
          ],
          answer: 1,
          explain: "Pairing `ResourceQuota` with a `LimitRange` provides safe defaults while capping total namespace consumption."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Combine namespace-level ResourceQuota + container LimitRange",
            body: "Tenant teams cannot starve sibling teams' nodes when namespace quotas cap total CPU, RAM, and PVC allocations.",
            file: "tenant-quota.yaml",
            code: `apiVersion: v1
kind: ResourceQuota
metadata:
  name: team-alpha-quota
  namespace: team-alpha
spec:
  hard:
    requests.cpu: "8"
    requests.memory: 16Gi
    limits.memory: 32Gi
    pods: "40"
---
apiVersion: v1
kind: LimitRange
metadata:
  name: container-defaults
  namespace: team-alpha
spec:
  limits:
    - type: Container
      defaultRequest: { cpu: 100m, memory: 128Mi }
      default: { cpu: 500m, memory: 512Mi }`,
            activeLines: [7, 8, 9, 20, 21, 22],
            runtimeTitle: "Admission Ceiling",
            runtimeBadge: "multi-tenant guard",
            viz: [
              {
                type: "mem",
                title: "Team Alpha Budget",
                items: [
                  { name: "ResourceQuota", type: "namespace cap", value: "8 CPU / 16Gi req / 40 pods ✓", state: "ok" },
                  { name: "LimitRange", type: "auto-default", value: "100m / 128Mi if omitted ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Upgrades, Drains & Debugging",
    lessons: [
      {
        id: "kubectl-debug",
        title: "Events, Ephemeral Debug Containers & Port-Forward",
        subtitle: "Inspect distroless Pods without embedding shells or curl into production images",
        quiz: {
          q: "How do you inspect network sockets or filesystem state inside a `distroless/static` Pod that contains zero shell tools?",
          options: [
            "Switch production images back to Ubuntu",
            "Attach an ephemeral container with `kubectl debug -it <pod> --image=nicolaka/netshoot --target=<container>`",
            "SSH into etcd"
          ],
          answer: 1,
          explain: "`kubectl debug --target` joins the live process & network namespace of your production container cleanly without bloating your runtime image."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep production images distroless; attach ephemeral tools only when needed",
            body: "Inspect scheduling or probe failures via <code>kubectl describe</code> + <code>kubectl logs --previous</code> before attaching ephemeral debug containers.",
            file: "distroless-debug.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: slim-worker
spec:
  replicas: 2
  selector:
    matchLabels: { app: slim-worker }
  template:
    metadata:
      labels: { app: slim-worker }
    spec:
      shareProcessNamespace: true
      securityContext: { runAsNonRoot: true }
      containers:
        - name: worker
          image: gcr.io/distroless/static:nonroot
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 64Mi }
            limits: { memory: 128Mi }
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }`,
            activeLines: [13, 17],
            runtimeTitle: "Ephemeral Debug Attach",
            runtimeBadge: "distroless-safe",
            viz: [
              {
                type: "ptr",
                title: "Same Pod Network + PID Namespace",
                from: { name: "kubectl debug", type: "ephemeral netshoot", value: "temporary toolbox" },
                to: { name: "slim-worker", type: "distroless nonroot", value: "0 attack surface in prod ✓", changed: true }
              }
            ]
          }
        ]
      },
      {
        id: "drain-eviction",
        title: "Cordon, Drain, Eviction & PriorityClasses",
        subtitle: "Safely upgrade worker nodes while protecting core DNS & ingress workloads",
        quiz: {
          q: "What is the sequence performed by `kubectl drain <node> --ignore-daemonsets`?",
          options: [
            "Deletes the VM immediately without notifying Pods",
            "Cordons the node (Unschedulable) and uses the Eviction API so PDBs are respected while rescheduling Pods elsewhere",
            "Restarts kube-apiserver"
          ],
          answer: 1,
          explain: "Drain uses the Eviction API—unlike raw `kubectl delete`—honoring `PodDisruptionBudgets` and `terminationGracePeriodSeconds`."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use PriorityClass to protect critical controllers under node shortage",
            body: "Higher-priority workloads preempt low-priority batch pods gracefully whenever cluster capacity tightens.",
            file: "priority.yaml",
            code: `apiVersion: scheduling.k8s.io/v1
kind: PriorityClass
metadata:
  name: high-priority-api
value: 100000
globalDefault: false
description: "Reserved for user-facing stateless APIs"`,
            activeLines: [2, 5, 6],
            runtimeTitle: "Node Drain & Preemption",
            runtimeBadge: "Eviction API",
            viz: [
              {
                type: "flow",
                title: "Node Rolling Upgrade Flow",
                nodes: [
                  { label: "1. cordon node", state: "is-done" },
                  { label: "2. check PDB budget", state: "is-active" },
                  { label: "3. drain & upgrade ✓", state: "is-done" }
                ]
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Observability & Performance Tuning",
    lessons: [
      {
        id: "metrics-logs",
        title: "Container Stdout JSON Logs & Metrics",
        subtitle: "Emit structured logs to stdout/stderr; never manage log rotation inside Pods",
        quiz: {
          q: "Where should containerized apps write structured application logs in Kubernetes?",
          options: [
            "To `/var/log/app.log` on the writable root overlay",
            "To stdout / stderr as structured JSON lines so kubelet + CRI rotate and DaemonSet collectors ship them",
            "Directly inside ConfigMaps"
          ],
          answer: 1,
          explain: "Writing JSON logs to stdout/stderr works seamlessly with `readOnlyRootFilesystem: true`, `kubectl logs`, and DaemonSet log collectors."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Expose `/metrics` + write structured JSON logs to stdout",
            body: "Scrape RED metrics (Rate, Errors, Duration) via ServiceMonitor/Prometheus while DaemonSet agents tail rotated CRI stdout files.",
            file: "observability-deploy.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: metrics-demo
spec:
  replicas: 2
  selector:
    matchLabels: { app: metrics-demo }
  template:
    metadata:
      labels: { app: metrics-demo }
      annotations:
        prometheus.io/scrape: "true"
        prometheus.io/port: "8080"
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: app
          image: myorg/metrics-demo:v1.2
          ports: [{ containerPort: 8080 }]
          resources:
            requests: { cpu: 100m, memory: 128Mi }
            limits: { memory: 256Mi }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }`,
            activeLines: [12, 13, 14],
            runtimeTitle: "Telemetry Pipeline",
            runtimeBadge: "stdout + /metrics",
            viz: [
              {
                type: "mem",
                title: "Two Zero-Config Streams",
                items: [
                  { name: "stdout/stderr JSON", type: "CRI log file", value: "rotated by kubelet -> FluentBit ✓", state: "ok" },
                  { name: ":8080/metrics", type: "Prometheus", value: "scraped via Service endpoints ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      },
      {
        id: "oom-throttling",
        title: "CPU CFS Throttling vs Memory OOM Debugging",
        subtitle: "Why tight CPU limits cause tail-latency spikes without raising CPU saturation",
        quiz: {
          q: "Why do many production Kubernetes teams omit `resources.limits.cpu` (setting `requests.cpu` + `limits.memory == requests.memory`) for latency-sensitive Go/Rust services?",
          options: [
            "Because tight `limits.cpu` forces Linux CFS bandwidth throttling mid-request, hurting p99 latency even when Node cores are idle",
            "Because CPU limits cause OOMKilled",
            "Because Go ignores CPU cores"
          ],
          answer: 0,
          explain: "Unlike memory (incompressible—must be capped or swapped/killed), CPU is compressible; setting `requests.cpu` guarantees fair share while letting idle Node cores absorb short spikes without CFS throttling."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep GOMEMLIMIT slightly under container memory limit + pair GOMAXPROCS",
            body: "Tune GC-managed runtimes cleanly with downward API memory values or <code>automaxprocs</code> matching cgroup quotas.",
            file: "tuned-runtime.yaml",
            code: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: low-latency-api
spec:
  replicas: 2
  selector:
    matchLabels: { app: low-latency }
  template:
    metadata:
      labels: { app: low-latency }
    spec:
      securityContext: { runAsNonRoot: true }
      containers:
        - name: api
          image: myorg/fast-api:v4.0
          ports: [{ containerPort: 8080 }]
          env:
            - name: GOMEMLIMIT
              value: "450MiB"
          resources:
            requests:
              cpu: 500m
              memory: 512Mi
            limits:
              memory: 512Mi
          readinessProbe:
            httpGet: { path: /healthz, port: 8080 }`,
            activeLines: [19, 20, 23, 24, 26],
            runtimeTitle: "Cgroup + Go Runtime Tuning",
            runtimeBadge: "Zero CFS throttle spikes",
            viz: [
              {
                type: "mem",
                title: "Aligned Memory & CPU Envelope",
                items: [
                  { name: "GOMEMLIMIT", type: "450MiB", value: "triggers GC BEFORE 512Mi OOM ✓", state: "ok" },
                  { name: "requests.cpu", type: "500m", value: "guaranteed share, zero CFS stall ✓", state: "ok" }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
];
