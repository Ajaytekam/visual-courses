//go:build js && wasm

package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"regexp"
	"sort"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
	"mvdan.cc/sh/v3/expand"
	"mvdan.cc/sh/v3/interp"
	"mvdan.cc/sh/v3/syntax"
)

type ghaResult struct {
	Stdout   string `json:"stdout"`
	Stderr   string `json:"stderr"`
	ExitCode int    `json:"exitCode"`
	Jobs     int    `json:"jobs"`
	Warnings int    `json:"warnings"`
	Mode     string `json:"mode"`
}

type wfDoc struct {
	Name        string            `yaml:"name"`
	On          any               `yaml:"on"`
	Permissions any               `yaml:"permissions"`
	Concurrency any               `yaml:"concurrency"`
	Env         map[string]string `yaml:"env"`
	Jobs        map[string]wfJob  `yaml:"jobs"`
	// For composite action.yml
	Runs   *actionRuns       `yaml:"runs"`
	Inputs map[string]any    `yaml:"inputs"`
}

type actionRuns struct {
	Using string   `yaml:"using"`
	Steps []wfStep `yaml:"steps"`
}

type wfJob struct {
	Name           string            `yaml:"name"`
	RunsOn         any               `yaml:"runs-on"`
	Needs          any               `yaml:"needs"`
	If             string            `yaml:"if"`
	Permissions    any               `yaml:"permissions"`
	Environment    any               `yaml:"environment"`
	TimeoutMinutes int               `yaml:"timeout-minutes"`
	Strategy       *wfStrategy       `yaml:"strategy"`
	Env            map[string]string `yaml:"env"`
	Outputs        map[string]string `yaml:"outputs"`
	Uses           string            `yaml:"uses"`
	Steps          []wfStep          `yaml:"steps"`
}

type wfStrategy struct {
	FailFast *bool          `yaml:"fail-fast"`
	Matrix   map[string]any `yaml:"matrix"`
}

type wfStep struct {
	Name string            `yaml:"name"`
	ID   string            `yaml:"id"`
	If   string            `yaml:"if"`
	Uses string            `yaml:"uses"`
	With map[string]any    `yaml:"with"`
	Env  map[string]string `yaml:"env"`
	Run  string            `yaml:"run"`
}

var exprRe = regexp.MustCompile(`\$\{\{\s*(.*?)\s*\}\}`)
var dangerousExprRe = regexp.MustCompile(`\$\{\{\s*github\.event\.(pull_request\.(title|body|head\.ref|head\.label)|issue\.(title|body)|comment\.body|head_commit\.message)[^}]*\}\}`)

func parseStringList(v any) []string {
	switch t := v.(type) {
	case string:
		return []string{t}
	case []any:
		var out []string
		for _, item := range t {
			out = append(out, fmt.Sprint(item))
		}
		return out
	}
	return nil
}

func expandMatrix(st *wfStrategy) []map[string]string {
	if st == nil || len(st.Matrix) == 0 {
		return []map[string]string{{}}
	}
	var axes []string
	for k := range st.Matrix {
		if k == "include" || k == "exclude" {
			continue
		}
		axes = append(axes, k)
	}
	sort.Strings(axes)

	combos := []map[string]string{{}}
	for _, axis := range axes {
		rawVals, ok := st.Matrix[axis].([]any)
		if !ok || len(rawVals) == 0 {
			continue
		}
		var next []map[string]string
		for _, base := range combos {
			for _, rv := range rawVals {
				cp := map[string]string{}
				for k, v := range base {
					cp[k] = v
				}
				cp[axis] = fmt.Sprint(rv)
				next = append(next, cp)
			}
		}
		combos = next
		if len(combos) > 16 {
			combos = combos[:16]
			break
		}
	}

	if excRaw, ok := st.Matrix["exclude"].([]any); ok {
		var kept []map[string]string
		for _, c := range combos {
			excluded := false
			for _, er := range excRaw {
				em, ok := er.(map[string]any)
				if !ok {
					continue
				}
				match := true
				for ek, ev := range em {
					if c[ek] != fmt.Sprint(ev) {
						match = false
						break
					}
				}
				if match {
					excluded = true
					break
				}
			}
			if !excluded {
				kept = append(kept, c)
			}
		}
		combos = kept
	}

	if incRaw, ok := st.Matrix["include"].([]any); ok {
		for _, ir := range incRaw {
			im, ok := ir.(map[string]any)
			if !ok {
				continue
			}
			row := map[string]string{}
			for k, v := range im {
				row[k] = fmt.Sprint(v)
			}
			combos = append(combos, row)
		}
	}

	return combos
}

func evalSimpleExpr(expr string, ctxMap map[string]string) (string, bool) {
	e := strings.TrimSpace(expr)
	if e == "" {
		return "true", true
	}
	if e == "true" || e == "success()" {
		return "true", true
	}
	if e == "false" || e == "failure()" || e == "cancelled()" {
		return "false", false
	}
	if e == "always()" {
		return "true", true
	}

	if strings.Contains(e, "==") {
		parts := strings.SplitN(e, "==", 2)
		lhs := resolveAtom(parts[0], ctxMap)
		rhs := resolveAtom(parts[1], ctxMap)
		eq := lhs == rhs
		if eq {
			return "true", true
		}
		return "false", false
	}
	if strings.Contains(e, "!=") {
		parts := strings.SplitN(e, "!=", 2)
		lhs := resolveAtom(parts[0], ctxMap)
		rhs := resolveAtom(parts[1], ctxMap)
		neq := lhs != rhs
		if neq {
			return "true", true
		}
		return "false", false
	}
	if strings.HasPrefix(e, "startsWith(") && strings.HasSuffix(e, ")") {
		inner := strings.TrimSuffix(strings.TrimPrefix(e, "startsWith("), ")")
		parts := strings.SplitN(inner, ",", 2)
		if len(parts) == 2 {
			ok := strings.HasPrefix(resolveAtom(parts[0], ctxMap), resolveAtom(parts[1], ctxMap))
			return fmt.Sprint(ok), ok
		}
	}
	if strings.HasPrefix(e, "contains(") && strings.HasSuffix(e, ")") {
		inner := strings.TrimSuffix(strings.TrimPrefix(e, "contains("), ")")
		parts := strings.SplitN(inner, ",", 2)
		if len(parts) == 2 {
			ok := strings.Contains(resolveAtom(parts[0], ctxMap), resolveAtom(parts[1], ctxMap))
			return fmt.Sprint(ok), ok
		}
	}
	if strings.HasPrefix(e, "format(") && strings.HasSuffix(e, ")") {
		inner := strings.TrimSuffix(strings.TrimPrefix(e, "format("), ")")
		parts := strings.Split(inner, ",")
		if len(parts) >= 1 {
			tpl := resolveAtom(parts[0], ctxMap)
			for i, a := range parts[1:] {
				tpl = strings.ReplaceAll(tpl, fmt.Sprintf("{%d}", i), resolveAtom(a, ctxMap))
			}
			return tpl, tpl != ""
		}
	}
	if strings.HasPrefix(e, "toJSON(") && strings.HasSuffix(e, ")") {
		b, _ := json.Marshal(ctxMap)
		return string(b), true
	}

	val := resolveAtom(e, ctxMap)
	return val, val != "" && val != "false" && val != "0"
}

func resolveAtom(tok string, ctxMap map[string]string) string {
	t := strings.TrimSpace(tok)
	if (strings.HasPrefix(t, "'") && strings.HasSuffix(t, "'")) || (strings.HasPrefix(t, "\"") && strings.HasSuffix(t, "\"")) {
		return t[1 : len(t)-1]
	}
	if v, ok := ctxMap[t]; ok {
		return v
	}
	return t
}

func interpolateExprs(input string, ctxMap map[string]string) string {
	return exprRe.ReplaceAllStringFunc(input, func(raw string) string {
		m := exprRe.FindStringSubmatch(raw)
		if len(m) < 2 {
			return raw
		}
		v, _ := evalSimpleExpr(m[1], ctxMap)
		return v
	})
}

type memRW struct {
	data *bytes.Buffer
}

func (m memRW) Read([]byte) (int, error)   { return 0, io.EOF }
func (m memRW) Write(p []byte) (int, error) { return m.data.Write(p) }
func (m memRW) Close() error                { return nil }

func runStepShell(script string, envMap map[string]string) (string, map[string]string, error) {
	var outBuf, errBuf, ghOut, ghEnv bytes.Buffer
	prog, err := syntax.NewParser(syntax.Variant(syntax.LangBash)).Parse(strings.NewReader(script), "step.sh")
	if err != nil {
		return "", nil, err
	}
	pairs := []string{
		"HOME=/home/runner",
		"USER=runner",
		"GITHUB_ACTIONS=true",
		"GITHUB_OUTPUT=/tmp/github_output",
		"GITHUB_ENV=/tmp/github_env",
		"GITHUB_STEP_SUMMARY=/tmp/github_summary",
	}
	for k, v := range envMap {
		pairs = append(pairs, k+"="+v)
	}
	r, err := interp.New(
		interp.Env(expand.ListEnviron(pairs...)),
		interp.StdIO(strings.NewReader(""), &outBuf, &errBuf),
		interp.OpenHandler(func(ctx context.Context, p string, flag int, perm os.FileMode) (io.ReadWriteCloser, error) {
			if p == "/tmp/github_output" {
				return memRW{&ghOut}, nil
			}
			if p == "/tmp/github_env" {
				return memRW{&ghEnv}, nil
			}
			if p == "/tmp/github_summary" || p == "/dev/null" {
				var dev bytes.Buffer
				return memRW{&dev}, nil
			}
			return nil, &os.PathError{Op: "open", Path: p, Err: os.ErrNotExist}
		}),
	)
	if err != nil {
		return "", nil, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	runErr := r.Run(ctx, prog)
	outputs := map[string]string{}
	for _, line := range strings.Split(ghOut.String(), "\n") {
		if k, v, ok := strings.Cut(line, "="); ok && strings.TrimSpace(k) != "" {
			outputs[strings.TrimSpace(k)] = strings.TrimSpace(v)
		}
	}
	combined := strings.TrimRight(outBuf.String()+errBuf.String(), "\n")
	if runErr != nil {
		var es interp.ExitStatus
		if errors.As(runErr, &es) {
			return combined, outputs, fmt.Errorf("exit code %d", int(es))
		}
		return combined, outputs, runErr
	}
	return combined, outputs, nil
}

func simulateWorkflow(src, eventName string) ghaResult {
	if eventName == "" {
		eventName = "push"
	}
	var doc wfDoc
	if err := yaml.Unmarshal([]byte(src), &doc); err != nil {
		return ghaResult{Stderr: fmt.Sprintf("YAML parse error: %v\n", err), ExitCode: 1, Mode: "workflow"}
	}

	var warnings []string
	var out strings.Builder

	// Handle composite action.yml cleanly
	if doc.Runs != nil && doc.Runs.Using == "composite" {
		fmt.Fprintf(&out, "Composite Action Valid (%d step(s), using=%s)\n", len(doc.Runs.Steps), doc.Runs.Using)
		for i, st := range doc.Runs.Steps {
			name := st.Name
			if name == "" {
				name = fmt.Sprintf("step-%d", i+1)
			}
			fmt.Fprintf(&out, "  ✓ [%d] %s\n", i+1, name)
		}
		return ghaResult{Stdout: out.String(), ExitCode: 0, Jobs: len(doc.Runs.Steps), Warnings: len(warnings), Mode: "action"}
	}

	if len(doc.Jobs) == 0 {
		return ghaResult{Stderr: "Error: workflow defines no `jobs:` entries.\n", ExitCode: 1, Mode: "workflow"}
	}

	if doc.Permissions == nil {
		warnings = append(warnings, "Workflow has no top-level `permissions:` block; define minimal permissions (e.g. `contents: read`).")
	} else if s, ok := doc.Permissions.(string); ok && s == "write-all" {
		warnings = append(warnings, "Security: avoid `permissions: write-all`; grant least-privilege scopes per job.")
	}

	if doc.On == nil {
		warnings = append(warnings, "Missing `on:` trigger declaration.")
	}
	onMap, _ := doc.On.(map[string]any)
	hasPrTarget := false
	if onMap != nil {
		if _, ok := onMap["pull_request_target"]; ok {
			hasPrTarget = true
		}
	}

	var jobNames []string
	for k := range doc.Jobs {
		jobNames = append(jobNames, k)
	}
	sort.Strings(jobNames)

	depsMap := map[string][]string{}
	for _, jn := range jobNames {
		j := doc.Jobs[jn]
		if j.Uses == "" && j.RunsOn == nil {
			return ghaResult{Stderr: fmt.Sprintf("Job %q must set `runs-on` (or `uses` for a reusable workflow).\n", jn), ExitCode: 1, Mode: "workflow"}
		}
		for _, d := range parseStringList(j.Needs) {
			if _, ok := doc.Jobs[d]; !ok {
				return ghaResult{Stderr: fmt.Sprintf("Job %q depends on unknown job in `needs`: %q.\n", jn, d), ExitCode: 1, Mode: "workflow"}
			}
			depsMap[jn] = append(depsMap[jn], d)
		}
		sort.Strings(depsMap[jn])
		if j.TimeoutMinutes == 0 && j.Uses == "" {
			warnings = append(warnings, fmt.Sprintf("Job %q omits `timeout-minutes` (defaults to 360 min / 6h).", jn))
		}
	}

	// Wave sort & cycle detection
	waveOf := map[string]int{}
	var getWave func(string, map[string]bool) (int, bool)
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
	for _, jn := range jobNames {
		w, ok := getWave(jn, map[string]bool{})
		if !ok {
			return ghaResult{Stderr: fmt.Sprintf("Error: cyclic `needs` dependency involving job %q.\n", jn), ExitCode: 1, Mode: "workflow"}
		}
		if w > maxWave {
			maxWave = w
		}
	}

	baseCtx := map[string]string{
		"github.event_name": eventName,
		"github.ref":        "refs/heads/main",
		"github.ref_name":   "main",
		"github.repository": "acme/visual-service",
		"github.sha":        "a1b2c3d4e5f6",
	}
	if eventName == "pull_request" {
		baseCtx["github.ref"] = "refs/pull/42/merge"
		baseCtx["github.ref_name"] = "42/merge"
	}
	for k, v := range doc.Env {
		baseCtx["env."+k] = v
	}

	title := doc.Name
	if title == "" {
		title = "Workflow"
	}
	fmt.Fprintf(&out, "Workflow: %s (event=%s, %d job(s), %d wave(s))\n", title, eventName, len(jobNames), maxWave)

	totalInstances := 0
	for w := 1; w <= maxWave; w++ {
		for _, jn := range jobNames {
			if waveOf[jn] != w {
				continue
			}
			job := doc.Jobs[jn]
			combos := expandMatrix(job.Strategy)
			for _, combo := range combos {
				totalInstances++
				jCtx := map[string]string{}
				for k, v := range baseCtx {
					jCtx[k] = v
				}
				for mk, mv := range combo {
					jCtx["matrix."+mk] = mv
				}
				for ek, ev := range job.Env {
					jCtx["env."+ek] = interpolateExprs(ev, jCtx)
				}

				suffix := ""
				if len(combo) > 0 {
					var mParts []string
					var mKeys []string
					for k := range combo {
						mKeys = append(mKeys, k)
					}
					sort.Strings(mKeys)
					for _, k := range mKeys {
						mParts = append(mParts, combo[k])
					}
					suffix = " (" + strings.Join(mParts, ", ") + ")"
				}

				if job.If != "" {
					_, runIt := evalSimpleExpr(interpolateOnlyInner(job.If), jCtx)
					if !runIt {
						fmt.Fprintf(&out, "\nWave %d · ⊘ %s%s [skipped by if: %s]\n", w, jn, suffix, job.If)
						continue
					}
				}

				runner := interpolateExprs(fmt.Sprint(job.RunsOn), jCtx)
				if job.Uses != "" {
					runner = "reusable -> " + job.Uses
				}
				fmt.Fprintf(&out, "\nWave %d · ▶ %s%s [%s]\n", w, jn, suffix, runner)

				stepOutputs := map[string]map[string]string{}
				for si, st := range job.Steps {
					sname := st.Name
					if sname == "" && st.Uses != "" {
						sname = st.Uses
					} else if sname == "" {
						sname = fmt.Sprintf("Run step %d", si+1)
					}
					sname = interpolateExprs(sname, jCtx)

					// Check script injection & checkout pitfalls
					if st.Run != "" && dangerousExprRe.MatchString(st.Run) {
						warnings = append(warnings, fmt.Sprintf("Security (job %s): untrusted `${{ github.event.* }}` interpolated directly into `run:` — pass via `env:` instead!", jn))
					}
					if st.Uses != "" {
						if strings.Contains(st.Uses, "@main") || strings.Contains(st.Uses, "@master") {
							warnings = append(warnings, fmt.Sprintf("Supply-chain (job %s): action %q is pinned to mutable branch instead of tag or commit SHA.", jn, st.Uses))
						}
						if hasPrTarget && strings.HasPrefix(st.Uses, "actions/checkout") {
							if ref, ok := st.With["ref"]; ok && strings.Contains(fmt.Sprint(ref), "pull_request.head") {
								warnings = append(warnings, fmt.Sprintf("Security (job %s): `pull_request_target` + checking out untrusted PR head grants write tokens/secrets to fork PRs!", jn))
							}
						}
						fmt.Fprintf(&out, "  ✓ %s\n", sname)
					} else if st.Run != "" {
						envPass := map[string]string{}
						for k, v := range doc.Env {
							envPass[k] = v
						}
						for k, v := range job.Env {
							envPass[k] = interpolateExprs(v, jCtx)
						}
						for k, v := range st.Env {
							envPass[k] = interpolateExprs(v, jCtx)
						}
						renderedRun := interpolateExprs(st.Run, jCtx)
						stepOut, capturedOut, err := runStepShell(renderedRun, envPass)
						if err != nil {
							fmt.Fprintf(&out, "  ✕ %s (%v)\n", sname, err)
							return ghaResult{Stdout: out.String(), Stderr: fmt.Sprintf("Step %q failed: %v\n%s\n", sname, err, stepOut), ExitCode: 1, Jobs: totalInstances, Warnings: len(warnings), Mode: "workflow"}
						}
						fmt.Fprintf(&out, "  ✓ %s\n", sname)
						if stepOut != "" {
							for _, line := range strings.Split(stepOut, "\n") {
								fmt.Fprintf(&out, "      %s\n", line)
							}
						}
						if st.ID != "" && len(capturedOut) > 0 {
							stepOutputs[st.ID] = capturedOut
							for okKey, okVal := range capturedOut {
								jCtx["steps."+st.ID+".outputs."+okKey] = okVal
								baseCtx["needs."+jn+".outputs."+okKey] = okVal
							}
						}
					}
				}
			}
		}
	}

	if len(warnings) > 0 {
		out.WriteString("\nLint & Security Findings:\n")
		for _, w := range warnings {
			fmt.Fprintf(&out, "  ! %s\n", w)
		}
	} else {
		out.WriteString("\nAll jobs & checks passed with 0 warnings ✓\n")
	}

	return ghaResult{
		Stdout:   out.String(),
		ExitCode: 0,
		Jobs:     totalInstances,
		Warnings: len(warnings),
		Mode:     "workflow",
	}
}

func interpolateOnlyInner(expr string) string {
	s := strings.TrimSpace(expr)
	if strings.HasPrefix(s, "${{") && strings.HasSuffix(s, "}}") {
		s = strings.TrimSpace(s[3 : len(s)-2])
	}
	return s
}
