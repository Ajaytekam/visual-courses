//go:build js && wasm

package main

import (
	"fmt"
	"io"
	"sort"
	"strconv"
	"strings"

	"gopkg.in/yaml.v3"
)

type k8sObj struct {
	Kind      string
	Name      string
	Namespace string
	Replicas  int
	Image     string
	Status    string
	Selector  map[string]string
}

func defaultShellFiles() map[string]string {
	return map[string]string{
		"deployment.yaml": `apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 2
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
            requests:
              cpu: 100m
              memory: 64Mi
            limits:
              memory: 128Mi
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
`,
		"service.yaml": `apiVersion: v1
kind: Service
metadata:
  name: web-svc
spec:
  selector:
    app: web
  ports:
    - port: 80
      targetPort: 8080
`,
	}
}

func toolHelpText() string {
	return `Kubernetes Interactive Shell (yaml.v3 Reconciler + Cluster State + MemFS):
  kubectl apply -f <file|.>          Apply & validate YAML manifest(s)
  kubectl get pods|deploy|svc|all    List reconciled cluster resources & pods
  kubectl describe <kind> <name>     Inspect resource configuration & status
  kubectl scale deploy/<n> --replicas=N   Scale Deployment replicas live
  kubectl delete -f <file>           Delete resources defined in YAML
  kubectl logs <pod-prefix>          View simulated container stdout logs`
}

func k8sStore(s *miniShell) map[string]k8sObj {
	if raw, ok := s.state["k8sobj"].(map[string]k8sObj); ok {
		return raw
	}
	m := map[string]k8sObj{}
	s.state["k8sobj"] = m
	return m
}

func collectApplyFiles(s *miniShell, target string) (map[string]string, error) {
	out := map[string]string{}
	if target == "." || target == "" {
		for k, v := range s.cwdFilesLocked() {
			kl := strings.ToLower(k)
			if strings.HasSuffix(kl, ".yaml") || strings.HasSuffix(kl, ".yml") {
				out[k] = v
			}
		}
		if len(out) == 0 {
			return nil, fmt.Errorf("no .yaml/.yml files found in %s", s.cwd)
		}
		return out, nil
	}
	full := s.resolveLocked(target)
	if data, ok := s.files[full]; ok {
		out[target] = data
		return out, nil
	}
	return nil, fmt.Errorf("error: the path %q does not exist", target)
}

func ingestYAMLObjects(store map[string]k8sObj, files map[string]string) {
	for _, src := range files {
		dec := yaml.NewDecoder(strings.NewReader(src))
		for {
			var d k8sDoc
			if err := dec.Decode(&d); err == io.EOF || err != nil {
				break
			}
			if d.Kind == "" || d.Metadata.Name == "" {
				continue
			}
			ns := d.Metadata.Namespace
			if ns == "" {
				ns = "default"
			}
			reps := 1
			if r, ok := d.Spec["replicas"]; ok {
				if n, err := strconv.Atoi(fmt.Sprint(r)); err == nil {
					reps = n
				}
			}
			img := ""
			if tmpl, ok := d.Spec["template"].(map[string]any); ok {
				if sp, ok := tmpl["spec"].(map[string]any); ok {
					if cts, ok := sp["containers"].([]any); ok && len(cts) > 0 {
						if cm, ok := cts[0].(map[string]any); ok {
							img = fmt.Sprint(cm["image"])
						}
					}
				}
			}
			key := strings.ToLower(d.Kind) + "/" + ns + "/" + d.Metadata.Name
			store[key] = k8sObj{
				Kind:      d.Kind,
				Name:      d.Metadata.Name,
				Namespace: ns,
				Replicas:  reps,
				Image:     img,
				Status:    "Active",
				Selector:  toStrMap(d.Spec["selector"]),
			}
		}
	}
}

func execToolCmd(s *miniShell, args []string, out, errOut *strings.Builder) (bool, int) {
	if args[0] != "kubectl" && args[0] != "k" {
		return false, 0
	}
	if len(args) < 2 {
		out.WriteString(toolHelpText() + "\n")
		return true, 0
	}
	sub := args[1]
	rest := args[2:]
	store := k8sStore(s)

	switch sub {
	case "version":
		fmt.Fprintln(out, "Client Version: v1.32.2 (K8s Reconciler WASM)")
		return true, 0

	case "apply":
		target := ""
		for i := 0; i < len(rest); i++ {
			if rest[i] == "-f" && i+1 < len(rest) {
				target = rest[i+1]
				i++
			}
		}
		files, err := collectApplyFiles(s, target)
		if err != nil {
			fmt.Fprintln(errOut, err.Error())
			return true, 1
		}
		res := reconcileManifests(files)
		if res.ExitCode != 0 {
			errOut.WriteString(res.Stderr)
			return true, res.ExitCode
		}
		ingestYAMLObjects(store, files)
		out.WriteString(res.Stdout)
		return true, 0

	case "get":
		what := "pods"
		if len(rest) > 0 && !strings.HasPrefix(rest[0], "-") {
			what = strings.ToLower(rest[0])
		}
		if len(store) == 0 && what != "nodes" && what != "ns" && what != "namespaces" {
			fmt.Fprintln(out, "No resources found in default namespace. (Try: kubectl apply -f .)")
			return true, 0
		}
		var keys []string
		for k := range store {
			keys = append(keys, k)
		}
		sort.Strings(keys)

		switch what {
		case "nodes", "no":
			fmt.Fprintf(out, "%-16s %-8s %-10s %s\n", "NAME", "STATUS", "ROLES", "VERSION")
			fmt.Fprintf(out, "%-16s %-8s %-10s %s\n", "node-az1-a", "Ready", "worker", "v1.32.2")
			fmt.Fprintf(out, "%-16s %-8s %-10s %s\n", "node-az2-b", "Ready", "worker", "v1.32.2")
			return true, 0
		case "pods", "pod", "po":
			fmt.Fprintf(out, "%-26s %-7s %-9s %-8s %s\n", "NAME", "READY", "STATUS", "RESTARTS", "IMAGE")
			count := 0
			for _, k := range keys {
				obj := store[k]
				kl := strings.ToLower(obj.Kind)
				if kl == "pod" {
					fmt.Fprintf(out, "%-26s %-7s %-9s %-8d %s\n", obj.Name, "1/1", "Running", 0, obj.Image)
					count++
				} else if kl == "deployment" || kl == "statefulset" || kl == "daemonset" {
					for i := 0; i < obj.Replicas; i++ {
						fmt.Fprintf(out, "%-26s %-7s %-9s %-8d %s\n", fmt.Sprintf("%s-%d", obj.Name, i), "1/1", "Running", 0, obj.Image)
						count++
					}
				}
			}
			if count == 0 {
				fmt.Fprintln(out, "No pods running yet.")
			}
			return true, 0
		case "deploy", "deployment", "deployments":
			fmt.Fprintf(out, "%-22s %-7s %-10s %s\n", "NAME", "READY", "UP-TO-DATE", "IMAGE")
			for _, k := range keys {
				o := store[k]
				if strings.ToLower(o.Kind) == "deployment" {
					fmt.Fprintf(out, "%-22s %d/%-5d %-10d %s\n", o.Name, o.Replicas, o.Replicas, o.Replicas, o.Image)
				}
			}
			return true, 0
		case "svc", "service", "services":
			fmt.Fprintf(out, "%-22s %-12s %s\n", "NAME", "NAMESPACE", "TYPE")
			for _, k := range keys {
				o := store[k]
				if strings.ToLower(o.Kind) == "service" {
					fmt.Fprintf(out, "%-22s %-12s %s\n", o.Name, o.Namespace, "ClusterIP")
				}
			}
			return true, 0
		default:
			fmt.Fprintf(out, "%-16s %-22s %-12s %s\n", "KIND", "NAME", "NAMESPACE", "STATUS")
			for _, k := range keys {
				o := store[k]
				fmt.Fprintf(out, "%-16s %-22s %-12s %s\n", o.Kind, o.Name, o.Namespace, o.Status)
			}
			return true, 0
		}

	case "scale":
		target := ""
		reps := -1
		for _, a := range rest {
			if strings.HasPrefix(a, "--replicas=") {
				if v, err := strconv.Atoi(strings.TrimPrefix(a, "--replicas=")); err == nil && v >= 0 {
					reps = v
				}
			} else if !strings.HasPrefix(a, "-") {
				target = a
			}
		}
		if reps < 0 || target == "" {
			fmt.Fprintln(errOut, "usage: kubectl scale deployment/<name> --replicas=<N>")
			return true, 1
		}
		name := strings.TrimPrefix(strings.TrimPrefix(target, "deployments/"), "deployment/")
		name = strings.TrimPrefix(name, "deploy/")
		for k, o := range store {
			if strings.ToLower(o.Kind) == "deployment" && o.Name == name {
				o.Replicas = reps
				store[k] = o
				fmt.Fprintf(out, "deployment.apps/%s scaled to %d replicas\n", name, reps)
				return true, 0
			}
		}
		fmt.Fprintf(errOut, "Error from server (NotFound): deployments.apps %q not found\n", name)
		return true, 1

	case "describe":
		if len(rest) == 0 {
			fmt.Fprintln(errOut, "usage: kubectl describe <kind> [name]")
			return true, 1
		}
		needle := strings.ToLower(strings.Join(rest, " "))
		for _, o := range store {
			if strings.Contains(needle, strings.ToLower(o.Name)) || strings.Contains(strings.ToLower(o.Kind), needle) {
				fmt.Fprintf(out, "Name:       %s\nKind:       %s\nNamespace:  %s\nReplicas:   %d\nImage:      %s\nEvents:     Scheduled & Ready ✓\n",
					o.Name, o.Kind, o.Namespace, o.Replicas, o.Image)
				return true, 0
			}
		}
		fmt.Fprintln(errOut, "No matching objects found.")
		return true, 1

	case "logs":
		if len(rest) == 0 {
			fmt.Fprintln(errOut, "usage: kubectl logs <pod-name>")
			return true, 1
		}
		fmt.Fprintf(out, "{\"level\":\"info\",\"pod\":%q,\"msg\":\"serving HTTP on :8080\"}\n", rest[0])
		return true, 0

	case "delete":
		for k := range store {
			delete(store, k)
		}
		fmt.Fprintln(out, "Cleared reconciled objects from cluster sandbox.")
		return true, 0
	}

	fmt.Fprintf(errOut, "kubectl: unknown command %q (type 'help')\n", sub)
	return true, 1
}
