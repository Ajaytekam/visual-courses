//go:build js && wasm

package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"sort"
	"strings"
	"sync"
	"syscall/js"
	"time"

	"mvdan.cc/sh/v3/expand"
	"mvdan.cc/sh/v3/interp"
	"mvdan.cc/sh/v3/syntax"
)

type swappableWriter struct {
	mu  sync.Mutex
	buf *bytes.Buffer
}

func (w *swappableWriter) Write(p []byte) (int, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.buf == nil {
		return len(p), nil
	}
	return w.buf.Write(p)
}

func (w *swappableWriter) set(b *bytes.Buffer) {
	w.mu.Lock()
	w.buf = b
	w.mu.Unlock()
}

type bashShellSession struct {
	mu         sync.Mutex
	fs         *memFS
	runner     *interp.Runner
	outW       *swappableWriter
	errW       *swappableWriter
	pendingEd  *editorRequest
	clearTerm  bool
}

type editorRequest struct {
	Mode    string
	Path    string
	Content string
}

var globalBashShell *bashShellSession

func getBashShell() *bashShellSession {
	if globalBashShell == nil {
		globalBashShell = newBashShell(nil)
	}
	return globalBashShell
}

func newBashShell(seed map[string]string) *bashShellSession {
	s := &bashShellSession{
		fs:   newMemFS(seed),
		outW: &swappableWriter{},
		errW: &swappableWriter{},
	}
	env := expand.ListEnviron(
		"HOME=/home/learner",
		"USER=learner",
		"PWD=/workspace",
		"PATH=/usr/local/bin:/usr/bin:/bin",
		"SHELL=/bin/bash",
		"TERM=xterm-256color",
	)
	r, _ := interp.New(
		interp.Env(env),
		interp.StdIO(strings.NewReader(""), s.outW, s.errW),
		interp.ExecHandler(execHandler(s.fs)),
		interp.OpenHandler(s.fs.openHandler()),
		interp.StatHandler(s.fs.statHandler()),
		interp.ReadDirHandler2(s.fs.readDirHandler()),
		interp.AccessHandler(s.fs.accessHandler()),
	)
	r.Dir = "/workspace"
	s.runner = r
	return s
}

func handleBashBuiltinExtra(m *memFS, hc interp.HandlerContext, cmd string, rest []string) (bool, error) {
	s := globalBashShell
	switch cmd {
	case "clear":
		if s != nil {
			s.clearTerm = true
		}
		return true, nil
	case "help":
		fmt.Fprintln(hc.Stdout, "Bash Interactive Shell (mvdan.cc/sh/v3 + MemFS):")
		fmt.Fprintln(hc.Stdout, "  Files : ls [-l|-a], cd <dir>, pwd, cat, mkdir, touch, rm, cp, mv, find")
		fmt.Fprintln(hc.Stdout, "  Text  : grep, sed, awk, jq, head, tail, wc, sort, uniq, cut, tr, sha256sum")
		fmt.Fprintln(hc.Stdout, "  Editor: vi <file>, nano <file>  (saves straight back into /workspace)")
		fmt.Fprintln(hc.Stdout, "  Run   : bash <script.sh> or ./<script.sh> or pipes/redirection")
		return true, nil
	case "vi", "vim", "nano":
		if s == nil {
			return true, nil
		}
		target := ""
		for _, a := range rest {
			if !strings.HasPrefix(a, "-") {
				target = a
				break
			}
		}
		if target == "" {
			fmt.Fprintf(hc.Stderr, "%s: missing file name (e.g. %s script.sh)\n", cmd, cmd)
			return true, interp.ExitStatus(1)
		}
		full := resolvePath(hc.Dir, target)
		data, err := m.readFile(hc.Dir, target)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			fmt.Fprintf(hc.Stderr, "%s: %s: %v\n", cmd, target, err)
			return true, interp.ExitStatus(1)
		}
		mode := "vi"
		if cmd == "nano" {
			mode = "nano"
		}
		s.pendingEd = &editorRequest{Mode: mode, Path: full, Content: string(data)}
		return true, nil
	}
	return false, nil
}

func shellWorkspaceList(m *memFS) []string {
	return m.snapshotWorkspace()
}

func writeShellNode(m *memFS, p, content string) {
	full := resolvePath("/workspace", p)
	mode := fs.FileMode(0o644)
	if strings.HasSuffix(full, ".sh") || strings.HasPrefix(content, "#!") {
		mode = 0o755
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.writeFileLocked(path.Clean(full), []byte(content), mode)
}

func seedShellWorkspace(m *memFS, files map[string]string, reset bool) {
	if reset {
		*m = *newMemFS(files)
		return
	}
	for k, v := range files {
		if k == "" || k == "structure" {
			continue
		}
		writeShellNode(m, k, v)
	}
}

func bashShellExecAsync(_ js.Value, args []js.Value) any {
	if len(args) < 3 {
		return nil
	}
	reqID := args[0].String()
	line := args[1].String()
	cb := args[2]

	go func() {
		start := time.Now()
		s := getBashShell()
		s.mu.Lock()
		defer s.mu.Unlock()

		var stdout, stderr bytes.Buffer
		s.outW.set(&stdout)
		s.errW.set(&stderr)
		s.pendingEd = nil
		s.clearTerm = false
		defer func() {
			s.outW.set(nil)
			s.errW.set(nil)
		}()

		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			sendBashShellResult(cb, reqID, "", "", 0, s, start)
			return
		}

		prog, err := syntax.NewParser(syntax.Variant(syntax.LangBash)).Parse(strings.NewReader(line), "shell")
		if err != nil {
			sendBashShellResult(cb, reqID, "", err.Error(), 2, s, start)
			return
		}

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		err = s.runner.Run(ctx, prog)
		exitCode := 0
		if err != nil {
			var es interp.ExitStatus
			if errors.As(err, &es) {
				exitCode = int(es)
			} else if errors.Is(err, context.DeadlineExceeded) {
				stderr.WriteString("\nExecution timed out after 5s.")
				exitCode = 124
			} else {
				stderr.WriteString(err.Error())
				exitCode = 1
			}
		}

		sendBashShellResult(cb, reqID, stdout.String(), stderr.String(), exitCode, s, start)
	}()

	return nil
}

func sendBashShellResult(cb js.Value, reqID, stdout, stderr string, exitCode int, s *bashShellSession, start time.Time) {
	files := s.fs.snapshotWorkspace()
	sort.Strings(files)
	fList := make([]any, len(files))
	for i, f := range files {
		fList[i] = f
	}
	payload := map[string]any{
		"reqId":      reqID,
		"stdout":     stdout,
		"stderr":     stderr,
		"exitCode":   exitCode,
		"durationMs": time.Since(start).Milliseconds(),
		"cwd":        s.runner.Dir,
		"files":      fList,
		"clear":      s.clearTerm,
	}
	if s.pendingEd != nil {
		payload["openEditor"] = map[string]any{
			"mode":    s.pendingEd.Mode,
			"path":    s.pendingEd.Path,
			"content": s.pendingEd.Content,
		}
	}
	cb.Invoke(payload)
}

func bashShellSeedFiles(_ js.Value, args []js.Value) any {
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
	s := getBashShell()
	s.mu.Lock()
	defer s.mu.Unlock()
	seedShellWorkspace(s.fs, files, reset)
	if reset {
		s.runner.Dir = "/workspace"
	}
	list := s.fs.snapshotWorkspace()
	out := make([]any, len(list))
	for i, f := range list {
		out[i] = f
	}
	return map[string]any{"cwd": s.runner.Dir, "files": out}
}

func bashShellWriteFile(_ js.Value, args []js.Value) any {
	if len(args) < 2 {
		return nil
	}
	p := args[0].String()
	content := args[1].String()
	s := getBashShell()
	s.mu.Lock()
	defer s.mu.Unlock()
	writeShellNode(s.fs, p, content)
	return true
}

func bashShellListFiles(_ js.Value, _ []js.Value) any {
	s := getBashShell()
	s.mu.Lock()
	defer s.mu.Unlock()
	list := s.fs.snapshotWorkspace()
	out := make([]any, len(list))
	for i, f := range list {
		out[i] = f
	}
	return map[string]any{"cwd": s.runner.Dir, "files": out}
}
