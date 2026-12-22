//go:build js && wasm

package main

import (
	"fmt"
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall/js"
	"time"
)

type miniShell struct {
	mu      sync.Mutex
	cwd     string
	env     map[string]string
	dirs    map[string]bool
	files   map[string]string
	state   map[string]any // tool-specific runtime state (images/containers, tfstate, k8s cluster)
	seeded  bool
}

type miniEditReq struct {
	Mode    string
	Path    string
	Content string
}

var globalMiniShell *miniShell

func getMiniShell() *miniShell {
	if globalMiniShell == nil {
		globalMiniShell = newMiniShell(nil)
	}
	return globalMiniShell
}

func newMiniShell(seed map[string]string) *miniShell {
	s := &miniShell{
		cwd:   "/workspace",
		env:   map[string]string{"HOME": "/home/learner", "USER": "learner", "SHELL": "/bin/sh", "TERM": "xterm-256color"},
		dirs:  map[string]bool{"/": true, "/workspace": true, "/tmp": true, "/home": true, "/home/learner": true},
		files: map[string]string{},
		state: map[string]any{},
	}
	for k, v := range defaultShellFiles() {
		s.writeFileLocked(k, v)
	}
	for k, v := range seed {
		if k != "" && k != "structure" {
			s.writeFileLocked(k, v)
		}
	}
	return s
}

func (s *miniShell) resolveLocked(p string) string {
	if p == "" {
		return path.Clean(s.cwd)
	}
	if p == "~" {
		return "/home/learner"
	}
	if strings.HasPrefix(p, "~/") {
		p = "/home/learner/" + strings.TrimPrefix(p, "~/")
	}
	if !strings.HasPrefix(p, "/") {
		p = path.Join(s.cwd, p)
	}
	return path.Clean(p)
}

func (s *miniShell) ensureParentLocked(full string) {
	dir := path.Dir(full)
	parts := strings.Split(strings.TrimPrefix(dir, "/"), "/")
	cur := ""
	for _, part := range parts {
		if part == "" {
			continue
		}
		cur += "/" + part
		s.dirs[cur] = true
	}
}

func (s *miniShell) writeFileLocked(p, content string) {
	full := s.resolveLocked(p)
	s.ensureParentLocked(full)
	s.files[full] = content
}

func (s *miniShell) listRelativeFilesLocked() []string {
	var out []string
	for k := range s.files {
		if strings.HasPrefix(k, "/workspace/") {
			out = append(out, strings.TrimPrefix(k, "/workspace/"))
		} else {
			out = append(out, k)
		}
	}
	sort.Strings(out)
	return out
}

func (s *miniShell) cwdFilesLocked() map[string]string {
	out := map[string]string{}
	prefix := s.cwd
	if prefix != "/" {
		prefix += "/"
	}
	for full, body := range s.files {
		if strings.HasPrefix(full, prefix) {
			rel := strings.TrimPrefix(full, prefix)
			out[rel] = body
		}
	}
	return out
}

func splitShellChain(line string) [][]string {
	// Split cleanly by unquoted && and ;
	var segments []string
	var cur strings.Builder
	inS, inD := false, false
	for i := 0; i < len(line); i++ {
		c := line[i]
		if c == '\'' && !inD {
			inS = !inS
			cur.WriteByte(c)
			continue
		}
		if c == '"' && !inS {
			inD = !inD
			cur.WriteByte(c)
			continue
		}
		if !inS && !inD {
			if c == ';' {
				segments = append(segments, cur.String())
				cur.Reset()
				continue
			}
			if c == '&' && i+1 < len(line) && line[i+1] == '&' {
				segments = append(segments, cur.String())
				cur.Reset()
				i++
				continue
			}
		}
		cur.WriteByte(c)
	}
	if cur.Len() > 0 {
		segments = append(segments, cur.String())
	}

	var parsed [][]string
	for _, seg := range segments {
		toks := tokenizeCommand(seg)
		if len(toks) > 0 {
			parsed = append(parsed, toks)
		}
	}
	return parsed
}

func tokenizeCommand(seg string) []string {
	var args []string
	var cur strings.Builder
	inS, inD := false, false
	hasTok := false
	for i := 0; i < len(seg); i++ {
		c := seg[i]
		if c == '\'' && !inD {
			inS = !inS
			hasTok = true
			continue
		}
		if c == '"' && !inS {
			inD = !inD
			hasTok = true
			continue
		}
		if c == '\\' && !inS && i+1 < len(seg) {
			i++
			cur.WriteByte(seg[i])
			hasTok = true
			continue
		}
		if !inS && !inD {
			if c == ' ' || c == '\t' || c == '\n' {
				if hasTok {
					args = append(args, cur.String())
					cur.Reset()
					hasTok = false
				}
				continue
			}
			if c == '|' || c == '>' {
				if hasTok {
					args = append(args, cur.String())
					cur.Reset()
					hasTok = false
				}
				if c == '>' && i+1 < len(seg) && seg[i+1] == '>' {
					args = append(args, ">>")
					i++
				} else {
					args = append(args, string(c))
				}
				continue
			}
		}
		cur.WriteByte(c)
		hasTok = true
	}
	if hasTok {
		args = append(args, cur.String())
	}
	return args
}

func (s *miniShell) runSingleSegment(toks []string, out, errOut *strings.Builder) (exitCode int, ed *miniEditReq, clear bool) {
	// Extract final output redirection (> file or >> file)
	redirFile := ""
	redirAppend := false
	for i := 0; i < len(toks)-1; i++ {
		if toks[i] == ">" || toks[i] == ">>" {
			redirAppend = toks[i] == ">>"
			redirFile = toks[i+1]
			toks = toks[:i]
			break
		}
	}
	if len(toks) == 0 {
		return 0, nil, false
	}

	// Split pipeline stages by "|"
	var stages [][]string
	curStage := []string{}
	for _, t := range toks {
		if t == "|" {
			if len(curStage) > 0 {
				stages = append(stages, curStage)
				curStage = nil
			}
		} else {
			curStage = append(curStage, t)
		}
	}
	if len(curStage) > 0 {
		stages = append(stages, curStage)
	}

	pipeInput := ""
	hasPipeInput := false
	for si, stage := range stages {
		var stageOut strings.Builder
		code, editReq, clr := s.runAtomicCmd(stage, pipeInput, hasPipeInput, &stageOut, errOut)
		if clr {
			clear = true
		}
		if editReq != nil {
			ed = editReq
		}
		if si < len(stages)-1 {
			pipeInput = stageOut.String()
			hasPipeInput = true
		} else if redirFile != "" {
			full := s.resolveLocked(redirFile)
			if redirAppend {
				s.writeFileLocked(full, s.files[full]+stageOut.String())
			} else {
				s.writeFileLocked(full, stageOut.String())
			}
		} else {
			out.WriteString(stageOut.String())
		}
		exitCode = code
	}
	return exitCode, ed, clear
}

func (s *miniShell) runAtomicCmd(args []string, pipeIn string, hasPipe bool, out, errOut *strings.Builder) (int, *miniEditReq, bool) {
	if len(args) == 0 {
		return 0, nil, false
	}
	cmd, rest := args[0], args[1:]

	switch cmd {
	case "clear":
		return 0, nil, true
	case "help":
		out.WriteString(toolHelpText())
		out.WriteString("\nPOSIX Files & Text:\n")
		out.WriteString("  ls [-l|-a], cd <dir>, pwd, cat <file>, mkdir [-p] <dir>, touch <file>\n")
		out.WriteString("  rm [-r] <path>, cp <src> <dst>, mv <src> <dst>, grep, head, tail, wc\n")
		out.WriteString("  echo ... [>|>> file], env, export K=V, clear, vi <file>, nano <file>\n")
		return 0, nil, false
	case "pwd":
		fmt.Fprintln(out, s.cwd)
		return 0, nil, false
	case "echo":
		fmt.Fprintln(out, strings.Join(rest, " "))
		return 0, nil, false
	case "env":
		var ks []string
		for k := range s.env {
			ks = append(ks, k)
		}
		sort.Strings(ks)
		for _, k := range ks {
			fmt.Fprintf(out, "%s=%s\n", k, s.env[k])
		}
		return 0, nil, false
	case "export":
		for _, a := range rest {
			if k, v, ok := strings.Cut(a, "="); ok {
				s.env[k] = v
			}
		}
		return 0, nil, false
	case "cd":
		target := "/home/learner"
		if len(rest) > 0 {
			target = rest[0]
		}
		full := s.resolveLocked(target)
		if !s.dirs[full] {
			fmt.Fprintf(errOut, "cd: %s: No such directory\n", target)
			return 1, nil, false
		}
		s.cwd = full
		return 0, nil, false
	case "mkdir":
		if len(rest) == 0 {
			fmt.Fprintln(errOut, "mkdir: missing operand")
			return 1, nil, false
		}
		for _, a := range rest {
			if strings.HasPrefix(a, "-") {
				continue
			}
			full := s.resolveLocked(a)
			s.ensureParentLocked(full + "/_")
			s.dirs[full] = true
		}
		return 0, nil, false
	case "touch":
		for _, a := range rest {
			full := s.resolveLocked(a)
			if _, ok := s.files[full]; !ok {
				s.writeFileLocked(full, "")
			}
		}
		return 0, nil, false
	case "rm":
		rec := false
		var targets []string
		for _, a := range rest {
			if a == "-r" || a == "-rf" || a == "-fr" || a == "-f" {
				if strings.Contains(a, "r") {
					rec = true
				}
			} else {
				targets = append(targets, a)
			}
		}
		for _, t := range targets {
			full := s.resolveLocked(t)
			if _, ok := s.files[full]; ok {
				delete(s.files, full)
				continue
			}
			if s.dirs[full] && rec && full != "/" && full != "/workspace" {
				delete(s.dirs, full)
				pfx := full + "/"
				for k := range s.files {
					if strings.HasPrefix(k, pfx) {
						delete(s.files, k)
					}
				}
				for d := range s.dirs {
					if strings.HasPrefix(d, pfx) {
						delete(s.dirs, d)
					}
				}
				continue
			}
			fmt.Fprintf(errOut, "rm: cannot remove %q\n", t)
			return 1, nil, false
		}
		return 0, nil, false
	case "cp", "mv":
		if len(rest) < 2 {
			fmt.Fprintf(errOut, "%s: missing source or destination\n", cmd)
			return 1, nil, false
		}
		src := s.resolveLocked(rest[0])
		dst := s.resolveLocked(rest[1])
		body, ok := s.files[src]
		if !ok {
			fmt.Fprintf(errOut, "%s: cannot stat %q: No such file\n", cmd, rest[0])
			return 1, nil, false
		}
		if s.dirs[dst] {
			dst = path.Join(dst, path.Base(src))
		}
		s.writeFileLocked(dst, body)
		if cmd == "mv" {
			delete(s.files, src)
		}
		return 0, nil, false
	case "ls":
		longFmt := false
		showAll := false
		target := ""
		for _, a := range rest {
			if strings.HasPrefix(a, "-") {
				if strings.Contains(a, "l") {
					longFmt = true
				}
				if strings.Contains(a, "a") {
					showAll = true
				}
			} else {
				target = a
			}
		}
		dir := s.resolveLocked(target)
		if content, ok := s.files[dir]; ok {
			if longFmt {
				fmt.Fprintf(out, "-rw-r--r-- 1 learner learner %5d %s\n", len(content), path.Base(dir))
			} else {
				fmt.Fprintln(out, path.Base(dir))
			}
			return 0, nil, false
		}
		if !s.dirs[dir] {
			fmt.Fprintf(errOut, "ls: %s: No such file or directory\n", target)
			return 2, nil, false
		}
		pfx := dir
		if pfx != "/" {
			pfx += "/"
		}
		seen := map[string]bool{}
		var names []string
		for d := range s.dirs {
			if strings.HasPrefix(d, pfx) {
				rel := strings.TrimPrefix(d, pfx)
				if !strings.Contains(rel, "/") && rel != "" && (showAll || !strings.HasPrefix(rel, ".")) {
					if !seen[rel+"/"] {
						seen[rel+"/"] = true
						names = append(names, rel+"/")
					}
				}
			}
		}
		for f := range s.files {
			if strings.HasPrefix(f, pfx) {
				rel := strings.TrimPrefix(f, pfx)
				if !strings.Contains(rel, "/") && rel != "" && (showAll || !strings.HasPrefix(rel, ".")) {
					if !seen[rel] {
						seen[rel] = true
						names = append(names, rel)
					}
				}
			}
		}
		sort.Strings(names)
		for _, n := range names {
			if longFmt {
				if strings.HasSuffix(n, "/") {
					fmt.Fprintf(out, "drwxr-xr-x 2 learner learner  4096 %s\n", n)
				} else {
					fmt.Fprintf(out, "-rw-r--r-- 1 learner learner %5d %s\n", len(s.files[path.Join(dir, n)]), n)
				}
			} else {
				fmt.Fprintln(out, n)
			}
		}
		return 0, nil, false
	case "cat":
		if len(rest) == 0 && hasPipe {
			out.WriteString(pipeIn)
			return 0, nil, false
		}
		for _, f := range rest {
			if strings.HasPrefix(f, "-") {
				continue
			}
			full := s.resolveLocked(f)
			data, ok := s.files[full]
			if !ok {
				fmt.Fprintf(errOut, "cat: %s: No such file or directory\n", f)
				return 1, nil, false
			}
			out.WriteString(data)
			if data != "" && !strings.HasSuffix(data, "\n") {
				out.WriteByte('\n')
			}
		}
		return 0, nil, false
	case "head", "tail":
		n := 10
		var fileArg string
		for i := 0; i < len(rest); i++ {
			if rest[i] == "-n" && i+1 < len(rest) {
				if v, err := strconv.Atoi(rest[i+1]); err == nil && v >= 0 {
					n = v
				}
				i++
			} else if !strings.HasPrefix(rest[i], "-") {
				fileArg = rest[i]
			}
		}
		text := pipeIn
		if fileArg != "" {
			data, ok := s.files[s.resolveLocked(fileArg)]
			if !ok {
				fmt.Fprintf(errOut, "%s: %s: No such file\n", cmd, fileArg)
				return 1, nil, false
			}
			text = data
		}
		lines := strings.Split(strings.TrimRight(text, "\n"), "\n")
		if text == "" {
			return 0, nil, false
		}
		if cmd == "head" {
			if n < len(lines) {
				lines = lines[:n]
			}
		} else if len(lines) > n {
			lines = lines[len(lines)-n:]
		}
		for _, l := range lines {
			fmt.Fprintln(out, l)
		}
		return 0, nil, false
	case "wc":
		text := pipeIn
		if len(rest) > 0 {
			for _, a := range rest {
				if !strings.HasPrefix(a, "-") {
					data, ok := s.files[s.resolveLocked(a)]
					if !ok {
						fmt.Fprintf(errOut, "wc: %s: No such file\n", a)
						return 1, nil, false
					}
					text = data
					break
				}
			}
		}
		lines := 0
		if text != "" {
			lines = strings.Count(text, "\n")
			if !strings.HasSuffix(text, "\n") {
				lines++
			}
		}
		words := len(strings.Fields(text))
		fmt.Fprintf(out, "%7d %7d %7d\n", lines, words, len(text))
		return 0, nil, false
	case "grep":
		var pat, fileArg string
		ci := false
		for _, a := range rest {
			if a == "-i" {
				ci = true
			} else if pat == "" && !strings.HasPrefix(a, "-") {
				pat = a
			} else if !strings.HasPrefix(a, "-") {
				fileArg = a
			}
		}
		if pat == "" {
			fmt.Fprintln(errOut, "grep: missing pattern")
			return 2, nil, false
		}
		if ci {
			pat = "(?i)" + pat
		}
		re, err := regexp.Compile(pat)
		if err != nil {
			fmt.Fprintf(errOut, "grep: invalid regex: %v\n", err)
			return 2, nil, false
		}
		text := pipeIn
		if fileArg != "" {
			data, ok := s.files[s.resolveLocked(fileArg)]
			if !ok {
				fmt.Fprintf(errOut, "grep: %s: No such file\n", fileArg)
				return 1, nil, false
			}
			text = data
		}
		matched := false
		for _, l := range strings.Split(strings.TrimRight(text, "\n"), "\n") {
			if re.MatchString(l) {
				fmt.Fprintln(out, l)
				matched = true
			}
		}
		if !matched {
			return 1, nil, false
		}
		return 0, nil, false
	case "vi", "vim", "nano":
		target := ""
		for _, a := range rest {
			if !strings.HasPrefix(a, "-") {
				target = a
				break
			}
		}
		if target == "" {
			fmt.Fprintf(errOut, "%s: missing filename\n", cmd)
			return 1, nil, false
		}
		full := s.resolveLocked(target)
		mode := "vi"
		if cmd == "nano" {
			mode = "nano"
		}
		return 0, &miniEditReq{Mode: mode, Path: full, Content: s.files[full]}, false
	}

	if handled, code := execToolCmd(s, args, out, errOut); handled {
		return code, nil, false
	}

	fmt.Fprintf(errOut, "sh: %s: command not found (type 'help')\n", cmd)
	return 127, nil, false
}

func shellExecAsync(_ js.Value, args []js.Value) any {
	if len(args) < 3 {
		return nil
	}
	reqID := args[0].String()
	line := args[1].String()
	cb := args[2]

	go func() {
		start := time.Now()
		s := getMiniShell()
		s.mu.Lock()
		defer s.mu.Unlock()

		var stdout, stderr strings.Builder
		var openEd *miniEditReq
		clear := false
		code := 0

		for _, seg := range splitShellChain(line) {
			c, ed, clr := s.runSingleSegment(seg, &stdout, &stderr)
			code = c
			if clr {
				clear = true
			}
			if ed != nil {
				openEd = ed
			}
			if c != 0 {
				break
			}
		}

		files := s.listRelativeFilesLocked()
		fList := make([]any, len(files))
		for i, f := range files {
			fList[i] = f
		}
		payload := map[string]any{
			"reqId":      reqID,
			"stdout":     stdout.String(),
			"stderr":     stderr.String(),
			"exitCode":   code,
			"durationMs": time.Since(start).Milliseconds(),
			"cwd":        s.cwd,
			"files":      fList,
			"clear":      clear,
		}
		if openEd != nil {
			payload["openEditor"] = map[string]any{
				"mode":    openEd.Mode,
				"path":    openEd.Path,
				"content": openEd.Content,
			}
		}
		cb.Invoke(payload)
	}()

	return nil
}

func shellSeedFiles(_ js.Value, args []js.Value) any {
	if len(args) < 1 {
		return nil
	}
	files := map[string]string{}
	if args[0].Type() == js.TypeObject && !args[0].IsNull() {
		keys := js.Global().Get("Object").Call("keys", args[0])
		for i := 0; i < keys.Length(); i++ {
			k := keys.Index(i).String()
			files[k] = args[0].Get(k).String()
		}
	}
	reset := len(args) >= 2 && args[1].Type() == js.TypeBoolean && args[1].Bool()
	s := getMiniShell()
	s.mu.Lock()
	defer s.mu.Unlock()
	if reset {
		fresh := newMiniShell(files)
		s.cwd = fresh.cwd
		s.env = fresh.env
		s.dirs = fresh.dirs
		s.files = fresh.files
		s.state = fresh.state
	} else {
		for k, v := range files {
			if k != "" && k != "structure" {
				s.writeFileLocked(k, v)
			}
		}
	}
	list := s.listRelativeFilesLocked()
	out := make([]any, len(list))
	for i, f := range list {
		out[i] = f
	}
	return map[string]any{"cwd": s.cwd, "files": out}
}

func shellWriteFile(_ js.Value, args []js.Value) any {
	if len(args) < 2 {
		return nil
	}
	p := args[0].String()
	content := args[1].String()
	s := getMiniShell()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.writeFileLocked(p, content)
	return true
}

func shellListFiles(_ js.Value, _ []js.Value) any {
	s := getMiniShell()
	s.mu.Lock()
	defer s.mu.Unlock()
	list := s.listRelativeFilesLocked()
	out := make([]any, len(list))
	for i, f := range list {
		out[i] = f
	}
	return map[string]any{"cwd": s.cwd, "files": out}
}

func registerShellJS() {
	js.Global().Set("shellExecAsync", js.FuncOf(shellExecAsync))
	js.Global().Set("shellSeedFiles", js.FuncOf(shellSeedFiles))
	js.Global().Set("shellWriteFile", js.FuncOf(shellWriteFile))
	js.Global().Set("shellListFiles", js.FuncOf(shellListFiles))
}
