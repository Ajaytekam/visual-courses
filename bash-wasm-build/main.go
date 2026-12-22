//go:build js && wasm

package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"strings"
	"syscall/js"
	"time"

	"mvdan.cc/sh/v3/expand"
	"mvdan.cc/sh/v3/interp"
	"mvdan.cc/sh/v3/syntax"
)

func sendResult(cb js.Value, reqID, stdout, stderr string, exitCode int, start time.Time, vars map[string]string, files []string) {
	varsObj := make(map[string]any, len(vars))
	for k, v := range vars {
		varsObj[k] = v
	}
	fileList := make([]any, len(files))
	for i, f := range files {
		fileList[i] = f
	}
	cb.Invoke(map[string]any{
		"reqId":      reqID,
		"stdout":     stdout,
		"stderr":     stderr,
		"exitCode":   exitCode,
		"durationMs": time.Since(start).Milliseconds(),
		"vars":       varsObj,
		"files":      fileList,
	})
}

func runSubShell(ctx context.Context, m *memFS, hc interp.HandlerContext, args []string) error {
	if len(args) >= 2 && args[0] == "-c" {
		return execScriptBytes(ctx, m, hc, "bash -c", []byte(args[1]), args[2:])
	}
	for _, a := range args {
		if !strings.HasPrefix(a, "-") {
			data, err := m.readFile(hc.Dir, a)
			if err != nil {
				fmt.Fprintf(hc.Stderr, "bash: %s: No such file or directory\n", a)
				return interp.ExitStatus(127)
			}
			idx := 0
			for i, x := range args {
				if x == a {
					idx = i + 1
					break
				}
			}
			return execScriptBytes(ctx, m, hc, a, data, args[idx:])
		}
	}
	return nil
}

func execScriptBytes(ctx context.Context, m *memFS, hc interp.HandlerContext, name string, data []byte, params []string) error {
	prog, err := syntax.NewParser(syntax.Variant(syntax.LangBash)).Parse(bytes.NewReader(data), name)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "%s: syntax error: %v\n", name, err)
		return interp.ExitStatus(2)
	}
	r, err := interp.New(
		interp.Env(hc.Env),
		interp.Params(params...),
		interp.StdIO(hc.Stdin, hc.Stdout, hc.Stderr),
		interp.ExecHandler(execHandler(m)),
		interp.OpenHandler(m.openHandler()),
		interp.StatHandler(m.statHandler()),
		interp.ReadDirHandler2(m.readDirHandler()),
		interp.AccessHandler(m.accessHandler()),
	)
	if err != nil {
		return err
	}
	r.Dir = hc.Dir
	return r.Run(ctx, prog)
}

func runBashAsync(_ js.Value, args []js.Value) any {
	if len(args) < 3 {
		return nil
	}
	reqID := args[0].String()
	src := args[1].String()
	cb := args[2]

	seedFiles := map[string]string{}
	if len(args) >= 4 && args[3].Type() == js.TypeObject && !args[3].IsNull() {
		keys := js.Global().Get("Object").Call("keys", args[3])
		for i := 0; i < keys.Length(); i++ {
			k := keys.Index(i).String()
			seedFiles[k] = args[3].Get(k).String()
		}
	}

	go func() {
		start := time.Now()
		var stdout, stderr bytes.Buffer
		m := newMemFS(seedFiles)

		defer func() {
			if r := recover(); r != nil {
				sendResult(cb, reqID, stdout.String(), fmt.Sprintf("internal panic: %v", r), 2, start, nil, m.snapshotWorkspace())
			}
		}()

		prog, err := syntax.NewParser(syntax.Variant(syntax.LangBash)).Parse(strings.NewReader(src), "script.sh")
		if err != nil {
			sendResult(cb, reqID, "", err.Error(), 2, start, nil, m.snapshotWorkspace())
			return
		}

		env := expand.ListEnviron(
			"HOME=/home/learner",
			"USER=learner",
			"PWD=/workspace",
			"PATH=/usr/local/bin:/usr/bin:/bin",
			"SHELL=/bin/bash",
			"TERM=xterm-256color",
		)

		r, err := interp.New(
			interp.Env(env),
			interp.StdIO(strings.NewReader(""), &stdout, &stderr),
			interp.ExecHandler(execHandler(m)),
			interp.OpenHandler(m.openHandler()),
			interp.StatHandler(m.statHandler()),
			interp.ReadDirHandler2(m.readDirHandler()),
			interp.AccessHandler(m.accessHandler()),
		)
		if err != nil {
			sendResult(cb, reqID, "", err.Error(), 1, start, nil, m.snapshotWorkspace())
			return
		}
		r.Dir = "/workspace"

		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		err = r.Run(ctx, prog)
		exitCode := 0
		if err != nil {
			var es interp.ExitStatus
			if errors.As(err, &es) {
				exitCode = int(es)
			} else if errors.Is(err, context.DeadlineExceeded) {
				stderr.WriteString("\nExecution timed out after 5s.")
				exitCode = 124
			} else {
				if stderr.Len() > 0 && !strings.HasSuffix(stderr.String(), "\n") {
					stderr.WriteByte('\n')
				}
				stderr.WriteString(err.Error())
				exitCode = 1
			}
		}

		userVars := map[string]string{}
		for k, vr := range r.Vars {
			switch k {
			case "HOME", "USER", "PATH", "SHELL", "TERM", "PWD", "OLDPWD", "IFS", "OPTIND", "PPID", "UID", "EUID", "GID", "SHLVL":
				continue
			}
			if !vr.IsSet() {
				continue
			}
			switch vr.Kind {
			case expand.Indexed:
				userVars[k] = "(" + strings.Join(vr.List, " ") + ")"
			case expand.Associative:
				userVars[k] = fmt.Sprintf("map[%d]", len(vr.Map))
			default:
				userVars[k] = vr.String()
			}
		}

		sendResult(cb, reqID, stdout.String(), stderr.String(), exitCode, start, userVars, m.snapshotWorkspace())
	}()

	return nil
}

func main() {
	js.Global().Set("runBashAsync", js.FuncOf(runBashAsync))
	js.Global().Set("shellExecAsync", js.FuncOf(bashShellExecAsync))
	js.Global().Set("shellSeedFiles", js.FuncOf(bashShellSeedFiles))
	js.Global().Set("shellWriteFile", js.FuncOf(bashShellWriteFile))
	js.Global().Set("shellListFiles", js.FuncOf(bashShellListFiles))
	js.Global().Set("bashWasmReady", true)
	if cb := js.Global().Get("onBashWasmReady"); cb.Type() == js.TypeFunction {
		cb.Invoke()
	}
	select {}
}
