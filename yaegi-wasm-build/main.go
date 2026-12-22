//go:build js && wasm

package main

import (
	"bytes"
	"fmt"
	"strings"
	"syscall/js"
	"time"

	"github.com/traefik/yaegi/interp"
	"visual-go-wasm/minstdlib"
)

func sendResult(cb js.Value, reqID string, stdout, stderr string, exitCode int, start time.Time) {
	cb.Invoke(map[string]any{
		"reqId":      reqID,
		"stdout":     stdout,
		"stderr":     stderr,
		"exitCode":   exitCode,
		"durationMs": time.Since(start).Milliseconds(),
	})
}

func runGoAsync(_ js.Value, args []js.Value) any {
	if len(args) < 3 {
		return nil
	}
	reqID := args[0].String()
	src := args[1].String()
	cb := args[2]

	go func() {
		start := time.Now()
		var stdout, stderr bytes.Buffer

		// Guard against blocking servers hanging the worker forever
		if strings.Contains(src, "ListenAndServe(") {
			sendResult(
				cb,
				reqID,
				"",
				"http.ListenAndServe blocks indefinitely and cannot bind a TCP port inside browser WebAssembly.\nTip: Test your handler logic with net/http/httptest.NewRecorder() instead!",
				1,
				start,
			)
			return
		}

		defer func() {
			if r := recover(); r != nil {
				errMsg := stderr.String()
				if errMsg != "" && !strings.HasSuffix(errMsg, "\n") {
					errMsg += "\n"
				}
				errMsg += fmt.Sprintf("panic: %v", r)
				sendResult(cb, reqID, stdout.String(), errMsg, 2, start)
			}
		}()

		i := interp.New(interp.Options{
			Stdout: &stdout,
			Stderr: &stderr,
		})
		if err := i.Use(minstdlib.Symbols); err != nil {
			sendResult(cb, reqID, "", fmt.Sprintf("stdlib init error: %v", err), 1, start)
			return
		}

		_, err := i.Eval(src)
		if err != nil {
			errText := stderr.String()
			if errText != "" && !strings.HasSuffix(errText, "\n") {
				errText += "\n"
			}
			errText += err.Error()
			sendResult(cb, reqID, stdout.String(), errText, 1, start)
			return
		}

		sendResult(cb, reqID, stdout.String(), stderr.String(), 0, start)
	}()

	return nil
}

func main() {
	js.Global().Set("runGoAsync", js.FuncOf(runGoAsync))
	js.Global().Set("goWasmReady", true)
	if cb := js.Global().Get("onGoWasmReady"); cb.Type() == js.TypeFunction {
		cb.Invoke()
	}
	select {}
}
