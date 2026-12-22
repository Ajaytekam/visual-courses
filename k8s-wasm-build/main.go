//go:build js && wasm

package main

import (
	"fmt"
	"syscall/js"
	"time"
)

func runK8sAsync(_ js.Value, args []js.Value) any {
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
	entryName := "deployment.yaml"
	if len(args) >= 5 && args[4].Type() == js.TypeString && args[4].String() != "" {
		entryName = args[4].String()
	}
	if len(files) == 0 || entryName == "structure" {
		if len(files) == 0 {
			files["manifest.yaml"] = src
		}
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

		res := reconcileManifests(files)
		cb.Invoke(map[string]any{
			"reqId":      reqID,
			"stdout":     res.Stdout,
			"stderr":     res.Stderr,
			"exitCode":   res.ExitCode,
			"durationMs": time.Since(start).Milliseconds(),
			"resources":  res.Resources,
			"pods":       res.Pods,
			"warnings":   res.Warnings,
		})
	}()

	return nil
}

func main() {
	js.Global().Set("runK8sAsync", js.FuncOf(runK8sAsync))
	registerShellJS()
	js.Global().Set("k8sWasmReady", true)
	if cb := js.Global().Get("onK8sWasmReady"); cb.Type() == js.TypeFunction {
		cb.Invoke()
	}
	select {}
}
