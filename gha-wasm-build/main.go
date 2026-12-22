//go:build js && wasm

package main

import (
	"fmt"
	"syscall/js"
	"time"
)

func runGhaAsync(_ js.Value, args []js.Value) any {
	if len(args) < 3 {
		return nil
	}
	reqID := args[0].String()
	src := args[1].String()
	cb := args[2]
	eventName := "push"
	if len(args) >= 4 && args[3].Type() == js.TypeString && args[3].String() != "" {
		eventName = args[3].String()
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

		res := simulateWorkflow(src, eventName)
		cb.Invoke(map[string]any{
			"reqId":      reqID,
			"stdout":     res.Stdout,
			"stderr":     res.Stderr,
			"exitCode":   res.ExitCode,
			"durationMs": time.Since(start).Milliseconds(),
			"jobs":       res.Jobs,
			"warnings":   res.Warnings,
			"mode":       res.Mode,
		})
	}()

	return nil
}

func main() {
	js.Global().Set("runGhaAsync", js.FuncOf(runGhaAsync))
	js.Global().Set("ghaWasmReady", true)
	if cb := js.Global().Get("onGhaWasmReady"); cb.Type() == js.TypeFunction {
		cb.Invoke()
	}
	select {}
}
