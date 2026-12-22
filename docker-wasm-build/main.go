//go:build js && wasm

package main

import (
	"fmt"
	"strings"
	"syscall/js"
	"time"
)

func runDockerAsync(_ js.Value, args []js.Value) any {
	if len(args) < 3 {
		return nil
	}
	reqID := args[0].String()
	src := args[1].String()
	cb := args[2]

	files := map[string]string{}
	if len(args) >= 4 && args[3].Type() == js.TypeObject && !args[3].IsNull() {
		keys := js.Global().Get("Object").Call("keys", args[3])
		for i := 0; i < keys.Length(); i++ {
			k := keys.Index(i).String()
			files[k] = args[3].Get(k).String()
		}
	}
	entryName := "Dockerfile"
	if len(args) >= 5 && args[4].Type() == js.TypeString && args[4].String() != "" {
		entryName = args[4].String()
	}

	go func() {
		start := time.Now()
		defer func() {
			if r := recover(); r != nil {
				cb.Invoke(map[string]any{
					"reqId":      reqID,
					"stdout":     "",
					"stderr":     fmt.Sprintf("internal error: %v", r),
					"exitCode":   2,
					"durationMs": time.Since(start).Milliseconds(),
				})
			}
		}()

		var res dockerResult
		lowerName := strings.ToLower(entryName)
		if strings.HasSuffix(lowerName, ".yml") || strings.HasSuffix(lowerName, ".yaml") {
			res = analyzeCompose(src)
		} else if lowerName == ".dockerignore" || lowerName == "nginx.conf" || lowerName == "structure" || lowerName == ".env.example" {
			// If viewing a helper file in a project, validate the project's primary Dockerfile or compose.yaml
			if df, ok := files["Dockerfile"]; ok {
				res = analyzeDockerfile(df, files)
			} else if cy, ok := files["compose.yaml"]; ok {
				res = analyzeCompose(cy)
			} else {
				res = dockerResult{
					Stdout:   fmt.Sprintf("Validated config file %s (%d lines)\n", entryName, len(strings.Split(src, "\n"))),
					ExitCode: 0,
					Mode:     "file",
				}
			}
		} else {
			res = analyzeDockerfile(src, files)
		}

		cb.Invoke(map[string]any{
			"reqId":      reqID,
			"stdout":     res.Stdout,
			"stderr":     res.Stderr,
			"exitCode":   res.ExitCode,
			"durationMs": time.Since(start).Milliseconds(),
			"stages":     res.Stages,
			"warnings":   res.Warnings,
			"mode":       res.Mode,
		})
	}()

	return nil
}

func main() {
	js.Global().Set("runDockerAsync", js.FuncOf(runDockerAsync))
	registerShellJS()
	js.Global().Set("dockerWasmReady", true)
	if cb := js.Global().Get("onDockerWasmReady"); cb.Type() == js.TypeFunction {
		cb.Invoke()
	}
	select {}
}
