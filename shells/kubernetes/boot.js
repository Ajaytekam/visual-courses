import { mountShell } from "../shared/shell-ui.js";

mountShell({
  id: "kubernetes",
  badge: "k8s",
  title: "Kubernetes (kubectl) Shell",
  subtitle: "yaml.v3 Reconciler WASM + Cluster State + vi/nano",
  courseDir: "visual-kubernetes-course",
  workerUrl: "./worker.js",
  defaultNewFile: "deployment.yaml",
  banner:
    "Kubernetes Sandbox (k8s.wasm Reconciler). Starter deployment.yaml & service.yaml preloaded.\nTry: kubectl apply -f . && kubectl get pods && kubectl scale deploy/web --replicas=4 && kubectl get pods",
  quickCommands: [
    "kubectl apply -f .",
    "kubectl get pods",
    "kubectl get svc",
    "kubectl scale deploy/web --replicas=4",
    "kubectl describe deploy web",
    "kubectl logs web-0",
    "vi deployment.yaml",
    "nano service.yaml",
    "help"
  ],
  autocomplete: ["kubectl", "k", "apply", "get", "describe", "scale", "delete", "logs", "pods", "deploy", "svc", "nodes"],
  lessonModules: [
    "../../visual-kubernetes-course/lessons-part1.js",
    "../../visual-kubernetes-course/lessons-part2.js",
    "../../visual-kubernetes-course/lessons-prod.js",
    "../../visual-kubernetes-course/lessons-eco.js",
    "../../visual-kubernetes-course/lessons-projects.js"
  ],
  runHint: () => "kubectl apply -f . && kubectl get all"
});
