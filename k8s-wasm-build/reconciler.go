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

type k8sResult struct {
	Stdout    string `json:"stdout"`
	Stderr    string `json:"stderr"`
	ExitCode  int    `json:"exitCode"`
	Resources int    `json:"resources"`
	Pods      int    `json:"pods"`
	Warnings  int    `json:"warnings"`
}

type k8sDoc struct {
	APIVersion string         `yaml:"apiVersion"`
	Kind       string         `yaml:"kind"`
	Metadata   k8sMeta        `yaml:"metadata"`
	Spec       map[string]any `yaml:"spec"`
	Data       map[string]any `yaml:"data"`
	Rules      []any          `yaml:"rules"`
	Subjects   []any          `yaml:"subjects"`
	RoleRef    map[string]any `yaml:"roleRef"`
}

type k8sMeta struct {
	Name      string            `yaml:"name"`
	Namespace string            `yaml:"namespace"`
	Labels    map[string]string `yaml:"labels"`
}

func toStrMap(v any) map[string]string {
	out := map[string]string{}
	m, ok := v.(map[string]any)
	if !ok {
		return out
	}
	for k, val := range m {
		out[k] = fmt.Sprint(val)
	}
	return out
}

func labelsMatch(selector, podLabels map[string]string) bool {
	if len(selector) == 0 {
		return false
	}
	for k, v := range selector {
		if podLabels[k] != v {
			return false
		}
	}
	return true
}

func reconcileManifests(files map[string]string) k8sResult {
	var names []string
	for k := range files {
		if strings.HasSuffix(strings.ToLower(k), ".yml") || strings.HasSuffix(strings.ToLower(k), ".yaml") {
			names = append(names, k)
		}
	}
	sort.Strings(names)
	if len(names) == 0 {
		return k8sResult{Stderr: "No .yaml manifests found to apply.\n", ExitCode: 1}
	}

	var docs []k8sDoc
	for _, fn := range names {
		dec := yaml.NewDecoder(strings.NewReader(files[fn]))
		for {
			var d k8sDoc
			err := dec.Decode(&d)
			if err == io.EOF {
				break
			}
			if err != nil {
				return k8sResult{Stderr: fmt.Sprintf("YAML parse error in %s: %v\n", fn, err), ExitCode: 1}
			}
			if d.Kind == "" && d.APIVersion == "" && d.Metadata.Name == "" {
				continue
			}
			if d.Kind == "" || d.Metadata.Name == "" {
				return k8sResult{Stderr: fmt.Sprintf("Invalid Kubernetes object in %s: both `kind` and `metadata.name` are required.\n", fn), ExitCode: 1}
			}
			if d.Metadata.Namespace == "" {
				d.Metadata.Namespace = "default"
			}
			docs = append(docs, d)
		}
	}

	if len(docs) == 0 {
		return k8sResult{Stderr: "No Kubernetes objects found in manifests.\n", ExitCode: 1}
	}

	type workload struct {
		kind      string
		name      string
		namespace string
		replicas  int
		labels    map[string]string
		containers int
	}

	var workloads []workload
	servicesByName := map[string]k8sDoc{}
	var warnings []string
	var applied []string
	totalPods := 0

	for _, d := range docs {
		applied = append(applied, fmt.Sprintf("%s/%s configured (ns=%s)", strings.ToLower(d.Kind), d.Metadata.Name, d.Metadata.Namespace))

		switch d.Kind {
		case "Deployment", "StatefulSet", "DaemonSet":
			reps := 1
			if d.Kind == "DaemonSet" {
				reps = 3 // simulated 3 nodes
			} else if r, ok := d.Spec["replicas"]; ok {
				if n, err := strconv.Atoi(fmt.Sprint(r)); err == nil {
					reps = n
				}
			}
			totalPods += reps

			tmpl, _ := d.Spec["template"].(map[string]any)
			tMeta, _ := tmpl["metadata"].(map[string]any)
			podLabels := toStrMap(tMeta["labels"])
			tSpec, _ := tmpl["spec"].(map[string]any)

			// Verify Deployment selector matches pod template labels
			if selMap, ok := d.Spec["selector"].(map[string]any); ok {
				matchLabels := toStrMap(selMap["matchLabels"])
				if len(matchLabels) > 0 && !labelsMatch(matchLabels, podLabels) {
					return k8sResult{
						Stderr:   fmt.Sprintf("Invalid %s %q: spec.selector.matchLabels does not match spec.template.metadata.labels.\n", d.Kind, d.Metadata.Name),
						ExitCode: 1,
					}
				}
			}

			// Inspect containers for security & resilience rules
			ctList, _ := tSpec["containers"].([]any)
			podSec, _ := tSpec["securityContext"].(map[string]any)
			podNonRoot := podSec != nil && fmt.Sprint(podSec["runAsNonRoot"]) == "true"

			for _, cr := range ctList {
				cm, ok := cr.(map[string]any)
				if !ok {
					continue
				}
				cname := fmt.Sprint(cm["name"])
				img := fmt.Sprint(cm["image"])
				if strings.HasSuffix(img, ":latest") || (!strings.Contains(img, ":") && img != "") {
					warnings = append(warnings, fmt.Sprintf("%s/%s container %q uses unpinned image %q (:latest); pin an explicit tag/digest.", d.Kind, d.Metadata.Name, cname, img))
				}
				resMap, _ := cm["resources"].(map[string]any)
				if len(resMap) == 0 {
					warnings = append(warnings, fmt.Sprintf("%s/%s container %q omits `resources.requests/limits` (needed for scheduler packing & QoS).", d.Kind, d.Metadata.Name, cname))
				}
				if d.Kind == "Deployment" && cm["readinessProbe"] == nil {
					warnings = append(warnings, fmt.Sprintf("%s/%s container %q has no `readinessProbe` (Service may route traffic before boot completes).", d.Kind, d.Metadata.Name, cname))
				}
				cSec, _ := cm["securityContext"].(map[string]any)
				if cSec != nil && fmt.Sprint(cSec["privileged"]) == "true" {
					warnings = append(warnings, fmt.Sprintf("Security: %s/%s container %q sets `privileged: true`.", d.Kind, d.Metadata.Name, cname))
				}
				cNonRoot := cSec != nil && fmt.Sprint(cSec["runAsNonRoot"]) == "true"
				if !podNonRoot && !cNonRoot {
					warnings = append(warnings, fmt.Sprintf("Security: %s/%s container %q has not enabled `runAsNonRoot: true`.", d.Kind, d.Metadata.Name, cname))
				}
			}

			workloads = append(workloads, workload{
				kind:       d.Kind,
				name:       d.Metadata.Name,
				namespace:  d.Metadata.Namespace,
				replicas:   reps,
				labels:     podLabels,
				containers: len(ctList),
			})

		case "Service":
			servicesByName[d.Metadata.Name] = d
		}
	}

	var out strings.Builder
	for _, a := range applied {
		fmt.Fprintf(&out, "%s\n", a)
	}

	// Check Service -> Pod endpoint matching and Ingress -> Service matching
	var endpointSummary []string
	for _, d := range docs {
		switch d.Kind {
		case "Service":
			sel := toStrMap(d.Spec["selector"])
			if len(sel) == 0 {
				continue
			}
			matchedPods := 0
			var targets []string
			for _, w := range workloads {
				if w.namespace == d.Metadata.Namespace && labelsMatch(sel, w.labels) {
					matchedPods += w.replicas
					targets = append(targets, fmt.Sprintf("%s(%d)", w.name, w.replicas))
				}
			}
			if matchedPods == 0 {
				warnings = append(warnings, fmt.Sprintf("Service/%s selector %v matches 0 Pods (broken endpoints!).", d.Metadata.Name, sel))
				endpointSummary = append(endpointSummary, fmt.Sprintf("  endpoints/%s -> <none> (0 ready!)", d.Metadata.Name))
			} else {
				endpointSummary = append(endpointSummary, fmt.Sprintf("  endpoints/%s -> %d pod(s) [%s]", d.Metadata.Name, matchedPods, strings.Join(targets, ", ")))
			}

		case "PodDisruptionBudget":
			selMap, _ := d.Spec["selector"].(map[string]any)
			sel := toStrMap(selMap["matchLabels"])
			if ma, ok := d.Spec["minAvailable"]; ok {
				maStr := fmt.Sprint(ma)
				for _, w := range workloads {
					if w.namespace == d.Metadata.Namespace && labelsMatch(sel, w.labels) {
						if maStr == "100%" || maStr == strconv.Itoa(w.replicas) {
							warnings = append(warnings, fmt.Sprintf("PDB/%s sets minAvailable=%s matching %s/%s replicas=%d — blocks ALL voluntary node drains!", d.Metadata.Name, maStr, w.kind, w.name, w.replicas))
						}
					}
				}
			}

		case "Ingress":
			rules, _ := d.Spec["rules"].([]any)
			for _, r := range rules {
				rm, _ := r.(map[string]any)
				httpMap, _ := rm["http"].(map[string]any)
				paths, _ := httpMap["paths"].([]any)
				for _, p := range paths {
					pm, _ := p.(map[string]any)
					bk, _ := pm["backend"].(map[string]any)
					svc, _ := bk["service"].(map[string]any)
					if svcName, ok := svc["name"].(string); ok && svcName != "" {
						if _, exists := servicesByName[svcName]; !exists && len(servicesByName) > 0 {
							warnings = append(warnings, fmt.Sprintf("Ingress/%s references Service %q not found in current manifests.", d.Metadata.Name, svcName))
						}
					}
				}
			}
		}
	}

	if len(endpointSummary) > 0 {
		out.WriteString("\nService Endpoints:\n")
		for _, es := range endpointSummary {
			out.WriteString(es + "\n")
		}
	}

	if len(warnings) > 0 {
		out.WriteString("\nAdmission & Best-Practice Checks:\n")
		for _, w := range warnings {
			fmt.Fprintf(&out, "  ! %s\n", w)
		}
	} else {
		out.WriteString("\nReconcile & Policy Checks: 0 warnings ✓\n")
	}

	return k8sResult{
		Stdout:    out.String(),
		ExitCode:  0,
		Resources: len(docs),
		Pods:      totalPods,
		Warnings:  len(warnings),
	}
}
