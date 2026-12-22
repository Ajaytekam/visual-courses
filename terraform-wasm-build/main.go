//go:build js && wasm

package main

import (
	"fmt"
	"syscall/js"
	"time"
)

func runTerraformAsync(_ js.Value, args []js.Value) any {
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
	entryName := "main.tf"
	if len(args) >= 5 && args[4].Type() == js.TypeString && args[4].String() != "" {
		entryName = args[4].String()
	}
	if _, hasEntry := files[entryName]; !hasEntry || entryName == "structure" {
		files["main.tf"] = src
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

		res := runTerraformPlan(files)
		resList := make([]any, len(res.Resources))
		for i, r := range res.Resources {
			deps := make([]any, len(r.Deps))
			for j, d := range r.Deps {
				deps[j] = d
			}
			resList[i] = map[string]any{
				"address":  r.Address,
				"kind":     r.Kind,
				"provider": r.Provider,
				"wave":     r.Wave,
				"deps":     deps,
			}
		}
		provList := make([]any, len(res.Providers))
		for i, p := range res.Providers {
			provList[i] = p
		}
		outObj := make(map[string]any, len(res.Outputs))
		for k, v := range res.Outputs {
			outObj[k] = v
		}

		cb.Invoke(map[string]any{
			"reqId":      reqID,
			"stdout":     res.Stdout,
			"stderr":     res.Stderr,
			"exitCode":   res.ExitCode,
			"durationMs": time.Since(start).Milliseconds(),
			"addCount":   res.AddCount,
			"providers":  provList,
			"resources":  resList,
			"outputs":    outObj,
		})
	}()

	return nil
}

func main() {
	js.Global().Set("runTerraformAsync", js.FuncOf(runTerraformAsync))
	registerShellJS()
	js.Global().Set("tfWasmReady", true)
	if cb := js.Global().Get("onTfWasmReady"); cb.Type() == js.TypeFunction {
		cb.Invoke()
	}
	select {}
}
