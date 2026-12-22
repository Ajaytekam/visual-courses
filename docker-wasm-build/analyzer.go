//go:build js && wasm

package main

import (
	"fmt"
	"sort"
	"strings"

	"github.com/moby/buildkit/frontend/dockerfile/parser"
	"gopkg.in/yaml.v3"
)

type dockerResult struct {
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
	ExitCode int    `json:"exitCode"`
	Stages   int    `json:"stages"`
	Warnings int    `json:"warnings"`
	Mode     string `json:"mode"`
}

func estimateBaseMB(base string) int {
	b := strings.ToLower(base)
	switch {
	case b == "scratch":
		return 0
	case strings.Contains(b, "distroless"):
		return 20
	case strings.Contains(b, "alpine"):
		return 10
	case strings.Contains(b, "slim") || strings.Contains(b, "nginx:"):
		return 135
	default:
		return 780
	}
}

func analyzeDockerfile(src string, files map[string]string) dockerResult {
	res, err := parser.Parse(strings.NewReader(src))
	if err != nil {
		return dockerResult{
			Stderr:   fmt.Sprintf("Dockerfile syntax error: %v\n", err),
			ExitCode: 1,
			Mode:     "dockerfile",
		}
	}

	nodes := res.AST.Children
	if len(nodes) == 0 {
		return dockerResult{
			Stderr:   "Error: Dockerfile contains no instructions.\n",
			ExitCode: 1,
			Mode:     "dockerfile",
		}
	}

	type stageInfo struct {
		idx       int
		name      string
		base      string
		steps     []string
		userSet   bool
		isScratch bool
		estMB     int
	}

	var stages []*stageInfo
	stageNames := map[string]bool{}
	var warnings []string
	var cur *stageInfo
	copiedDot := false

	for _, n := range nodes {
		cmd := strings.ToUpper(n.Value)
		var args []string
		for tok := n.Next; tok != nil; tok = tok.Next {
			args = append(args, tok.Value)
		}
		orig := strings.TrimSpace(n.Original)

		switch cmd {
		case "FROM":
			if len(args) == 0 {
				return dockerResult{
					Stderr:   fmt.Sprintf("Line %d: FROM requires a base image.\n", n.StartLine),
					ExitCode: 1,
					Mode:     "dockerfile",
				}
			}
			base := args[0]
			alias := ""
			if len(args) >= 3 && strings.EqualFold(args[1], "AS") {
				alias = args[2]
				stageNames[alias] = true
			}
			isScratch := strings.EqualFold(base, "scratch")
			cur = &stageInfo{
				idx:       len(stages) + 1,
				name:      alias,
				base:      base,
				isScratch: isScratch,
				estMB:     estimateBaseMB(base),
			}
			stages = append(stages, cur)
			copiedDot = false
			if !isScratch && (strings.HasSuffix(base, ":latest") || (!strings.Contains(base, ":") && !strings.Contains(base, "@sha256:") && !strings.HasPrefix(base, "$"))) {
				warnings = append(warnings, fmt.Sprintf("Line %d: unpinned base image %q — pin a specific version or @sha256 digest.", n.StartLine, base))
			}

		default:
			if cur == nil {
				if cmd == "ARG" {
					continue
				}
				return dockerResult{
					Stderr:   fmt.Sprintf("Line %d: %s instruction must appear after FROM.\n", n.StartLine, cmd),
					ExitCode: 1,
					Mode:     "dockerfile",
				}
			}
			cur.steps = append(cur.steps, fmt.Sprintf("[%d] %s", n.StartLine, orig))

			switch cmd {
			case "USER":
				if len(args) > 0 && args[0] != "0" && args[0] != "root" {
					cur.userSet = true
				}
			case "COPY":
				fromStage := ""
				for _, fl := range n.Flags {
					if strings.HasPrefix(fl, "--from=") {
						fromStage = strings.TrimPrefix(fl, "--from=")
					}
				}
				if fromStage != "" && !stageNames[fromStage] && !strings.Contains(fromStage, ":") && !strings.Contains(fromStage, "/") {
					return dockerResult{
						Stderr:   fmt.Sprintf("Line %d: COPY --from=%q references unknown build stage.\n", n.StartLine, fromStage),
						ExitCode: 1,
						Mode:     "dockerfile",
					}
				}
				if len(args) >= 1 && (args[0] == "." || args[0] == "./") && fromStage == "" {
					copiedDot = true
				}
				cur.estMB += 12
			case "ADD":
				if len(args) > 0 && !strings.HasPrefix(args[0], "http") && !strings.HasSuffix(args[0], ".tar") && !strings.HasSuffix(args[0], ".tar.gz") {
					warnings = append(warnings, fmt.Sprintf("Line %d: prefer COPY over ADD for local files unless auto-extracting archives.", n.StartLine))
				}
				cur.estMB += 12
			case "RUN":
				joined := strings.Join(args, " ")
				if copiedDot && (strings.Contains(joined, "npm ci") || strings.Contains(joined, "npm install") || strings.Contains(joined, "go mod download") || strings.Contains(joined, "pip install") || strings.Contains(joined, "uv sync")) {
					warnings = append(warnings, fmt.Sprintf("Line %d: installing dependencies AFTER `COPY .` busts layer cache on every source edit.", n.StartLine))
				}
				if strings.Contains(joined, "apt-get install") && !strings.Contains(joined, "/var/lib/apt/lists") {
					warnings = append(warnings, fmt.Sprintf("Line %d: clean /var/lib/apt/lists/* in the same RUN layer to shrink image size.", n.StartLine))
				}
				cur.estMB += 18
			case "ENV", "ARG":
				upper := strings.ToUpper(orig)
				if (strings.Contains(upper, "SECRET") || strings.Contains(upper, "PASSWORD") || strings.Contains(upper, "API_KEY") || strings.Contains(upper, "TOKEN=")) && !strings.Contains(orig, "example") {
					warnings = append(warnings, fmt.Sprintf("Line %d: avoid baking secrets into %s layers; use `--mount=type=secret` or runtime env.", n.StartLine, cmd))
				}
			case "CMD", "ENTRYPOINT":
				if !n.Attributes["json"] {
					warnings = append(warnings, fmt.Sprintf("Line %d: %s uses shell form (`/bin/sh -c`); prefer JSON exec form [\"...\"] so PID 1 receives SIGTERM directly.", n.StartLine, cmd))
				}
			}
		}
	}

	if len(stages) == 0 {
		return dockerResult{Stderr: "Error: missing FROM instruction.\n", ExitCode: 1, Mode: "dockerfile"}
	}
	final := stages[len(stages)-1]
	if !final.isScratch && !final.userSet {
		warnings = append(warnings, fmt.Sprintf("Final stage (%s) runs as root by default — add `USER 10001:10001` for least privilege.", final.base))
	}

	var out strings.Builder
	for _, st := range stages {
		label := fmt.Sprintf("stage %d/%d", st.idx, len(stages))
		if st.name != "" {
			label += " AS " + st.name
		}
		fmt.Fprintf(&out, "# [%s] FROM %s (~%d MB est)\n", label, st.base, st.estMB)
		for i, step := range st.steps {
			fmt.Fprintf(&out, "# [%s %d/%d] %s\n", label, i+1, len(st.steps), step)
		}
	}
	fmt.Fprintf(&out, "=> exporting layers (final image ~%d MB est, non-root=%v)\n", final.estMB, final.userSet)
	if len(files) > 0 {
		if _, hasIgnore := files[".dockerignore"]; hasIgnore {
			out.WriteString("=> context trimmed via .dockerignore ✓\n")
		}
	}

	if len(warnings) > 0 {
		out.WriteString("\nBest-Practice Findings:\n")
		for _, w := range warnings {
			fmt.Fprintf(&out, "  ! %s\n", w)
		}
	} else {
		out.WriteString("\nLint: 0 errors, 0 warnings ✓\n")
	}

	return dockerResult{
		Stdout:   out.String(),
		ExitCode: 0,
		Stages:   len(stages),
		Warnings: len(warnings),
		Mode:     "dockerfile",
	}
}

type composeDoc struct {
	Services map[string]composeSvc `yaml:"services"`
	Volumes  map[string]any        `yaml:"volumes"`
	Networks map[string]any        `yaml:"networks"`
}

type composeSvc struct {
	Image       string         `yaml:"image"`
	Build       any            `yaml:"build"`
	Ports       []string       `yaml:"ports"`
	Environment any            `yaml:"environment"`
	DependsOn   any            `yaml:"depends_on"`
	Healthcheck map[string]any `yaml:"healthcheck"`
	ReadOnly    bool           `yaml:"read_only"`
	User        string         `yaml:"user"`
}

func analyzeCompose(src string) dockerResult {
	var doc composeDoc
	if err := yaml.Unmarshal([]byte(src), &doc); err != nil {
		return dockerResult{
			Stderr:   fmt.Sprintf("Compose YAML error: %v\n", err),
			ExitCode: 1,
			Mode:     "compose",
		}
	}
	if len(doc.Services) == 0 {
		return dockerResult{
			Stderr:   "Error: compose.yaml defines no `services:` entries.\n",
			ExitCode: 1,
			Mode:     "compose",
		}
	}

	var names []string
	for k := range doc.Services {
		names = append(names, k)
	}
	sort.Strings(names)

	depsMap := map[string][]string{}
	var warnings []string

	for _, name := range names {
		svc := doc.Services[name]
		if svc.Image == "" && svc.Build == nil {
			return dockerResult{
				Stderr:   fmt.Sprintf("Service %q must define either `image` or `build`.\n", name),
				ExitCode: 1,
				Mode:     "compose",
			}
		}
		if svc.Image != "" && strings.HasSuffix(svc.Image, ":latest") {
			warnings = append(warnings, fmt.Sprintf("Service %q uses :latest tag (%s); pin a version tag for repeatable deploys.", name, svc.Image))
		}
		switch raw := svc.DependsOn.(type) {
		case []any:
			for _, item := range raw {
				dep := fmt.Sprint(item)
				if _, ok := doc.Services[dep]; !ok {
					return dockerResult{
						Stderr:   fmt.Sprintf("Service %q depends_on unknown service %q.\n", name, dep),
						ExitCode: 1,
						Mode:     "compose",
					}
				}
				depsMap[name] = append(depsMap[name], dep)
			}
		case map[string]any:
			for dep, cfgRaw := range raw {
				target, ok := doc.Services[dep]
				if !ok {
					return dockerResult{
						Stderr:   fmt.Sprintf("Service %q depends_on unknown service %q.\n", name, dep),
						ExitCode: 1,
						Mode:     "compose",
					}
				}
				if cfgMap, ok := cfgRaw.(map[string]any); ok {
					if cond, ok := cfgMap["condition"].(string); ok && cond == "service_healthy" && len(target.Healthcheck) == 0 {
						warnings = append(warnings, fmt.Sprintf("Service %q waits for `service_healthy` on %q, which has no `healthcheck:` defined.", name, dep))
					}
				}
				depsMap[name] = append(depsMap[name], dep)
			}
		}
		sort.Strings(depsMap[name])
	}

	// Compute startup waves & cycle check
	waveOf := map[string]int{}
	var getWave func(name string, stack map[string]bool) (int, bool)
	getWave = func(name string, stack map[string]bool) (int, bool) {
		if w, ok := waveOf[name]; ok {
			return w, true
		}
		if stack[name] {
			return 0, false
		}
		stack[name] = true
		maxDep := 0
		for _, d := range depsMap[name] {
			dw, ok := getWave(d, stack)
			if !ok {
				return 0, false
			}
			if dw > maxDep {
				maxDep = dw
			}
		}
		delete(stack, name)
		waveOf[name] = maxDep + 1
		return maxDep + 1, true
	}

	maxWave := 0
	for _, name := range names {
		w, ok := getWave(name, map[string]bool{})
		if !ok {
			return dockerResult{
				Stderr:   fmt.Sprintf("Error: dependency cycle involving service %q.\n", name),
				ExitCode: 1,
				Mode:     "compose",
			}
		}
		if w > maxWave {
			maxWave = w
		}
	}

	var out strings.Builder
	fmt.Fprintf(&out, "Compose Config Valid (%d service(s), %d startup wave(s)):\n", len(names), maxWave)
	for w := 1; w <= maxWave; w++ {
		var svcsInWave []string
		for _, name := range names {
			if waveOf[name] == w {
				svcsInWave = append(svcsInWave, name)
			}
		}
		fmt.Fprintf(&out, "  Wave %d: %s\n", w, strings.Join(svcsInWave, ", "))
	}
	for _, name := range names {
		svc := doc.Services[name]
		srcLabel := svc.Image
		if srcLabel == "" {
			srcLabel = "build"
		}
		fmt.Fprintf(&out, "  + service %-14s (%s", name, srcLabel)
		if len(svc.Ports) > 0 {
			fmt.Fprintf(&out, ", ports=%s", strings.Join(svc.Ports, ","))
		}
		if len(depsMap[name]) > 0 {
			fmt.Fprintf(&out, ", waits=%s", strings.Join(depsMap[name], "+"))
		}
		out.WriteString(")\n")
	}

	if len(warnings) > 0 {
		out.WriteString("\nWarnings:\n")
		for _, w := range warnings {
			fmt.Fprintf(&out, "  ! %s\n", w)
		}
	}

	return dockerResult{
		Stdout:   out.String(),
		ExitCode: 0,
		Stages:   len(names),
		Warnings: len(warnings),
		Mode:     "compose",
	}
}
