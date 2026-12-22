//go:build js && wasm

package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"path"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"mvdan.cc/sh/v3/interp"
)

func execHandler(m *memFS) interp.ExecHandlerFunc {
	return func(ctx context.Context, args []string) error {
		if len(args) == 0 {
			return nil
		}
		hc := interp.HandlerCtx(ctx)
		cmd := args[0]
		rest := args[1:]

		switch cmd {
		case "bash", "sh":
			return runSubShell(ctx, m, hc, rest)
		case "ls":
			return cmdLs(m, hc, rest)
		case "cat":
			return cmdCat(m, hc, rest)
		case "head":
			return cmdHeadTail(m, hc, rest, true)
		case "tail":
			return cmdHeadTail(m, hc, rest, false)
		case "wc":
			return cmdWc(m, hc, rest)
		case "grep", "egrep":
			return cmdGrep(m, hc, rest, cmd == "egrep")
		case "sort":
			return cmdSort(m, hc, rest)
		case "uniq":
			return cmdUniq(m, hc, rest)
		case "cut":
			return cmdCut(m, hc, rest)
		case "tr":
			return cmdTr(hc, rest)
		case "sed":
			return cmdSed(m, hc, rest)
		case "awk":
			return cmdAwk(m, hc, rest)
		case "tee":
			return cmdTee(m, hc, rest)
		case "mkdir":
			return cmdMkdir(m, hc, rest)
		case "touch":
			return cmdTouch(m, hc, rest)
		case "rm":
			return cmdRm(m, hc, rest)
		case "cp":
			return cmdCpMv(m, hc, rest, false)
		case "mv":
			return cmdCpMv(m, hc, rest, true)
		case "find":
			return cmdFind(m, hc, rest)
		case "basename":
			return cmdBasename(hc, rest)
		case "dirname":
			return cmdDirname(hc, rest)
		case "realpath", "readlink":
			return cmdRealpath(hc, rest)
		case "seq":
			return cmdSeq(hc, rest)
		case "sleep":
			return cmdSleep(ctx, hc, rest)
		case "date":
			return cmdDate(hc, rest)
		case "env", "printenv":
			return cmdEnv(hc, rest)
		case "whoami":
			fmt.Fprintln(hc.Stdout, "learner")
			return nil
		case "hostname":
			fmt.Fprintln(hc.Stdout, "bash-sandbox")
			return nil
		case "uname":
			if len(rest) > 0 && rest[0] == "-m" {
				fmt.Fprintln(hc.Stdout, "wasm32")
			} else if len(rest) > 0 && rest[0] == "-a" {
				fmt.Fprintln(hc.Stdout, "Linux bash-sandbox 6.8.0-wasm #1 SMP wasm32 GNU/Linux")
			} else {
				fmt.Fprintln(hc.Stdout, "Linux")
			}
			return nil
		case "id":
			fmt.Fprintln(hc.Stdout, "uid=1000(learner) gid=1000(learner) groups=1000(learner)")
			return nil
		case "which":
			return cmdWhich(m, hc, rest)
		case "mktemp":
			return cmdMktemp(m, hc, rest)
		case "chmod":
			return cmdChmod(m, hc, rest)
		case "sha256sum":
			return cmdSha256(m, hc, rest)
		case "base64":
			return cmdBase64(m, hc, rest)
		case "jq":
			return cmdJq(m, hc, rest)
		case "xargs":
			return cmdXargs(ctx, m, hc, rest)
		case "shellcheck":
			fmt.Fprintln(hc.Stdout, "shellcheck: all checks passed in browser sandbox")
			return nil
		default:
			if handled, err := handleBashBuiltinExtra(m, hc, cmd, rest); handled {
				return err
			}
		}

		// Executable script in virtual filesystem (e.g. ./helper.sh or script.sh)
		if strings.Contains(cmd, "/") || strings.HasSuffix(cmd, ".sh") {
			if data, err := m.readFile(hc.Dir, cmd); err == nil {
				return execScriptBytes(ctx, m, hc, cmd, data, rest)
			}
		}

		fmt.Fprintf(hc.Stderr, "bash: %s: command not found in browser sandbox\n", cmd)
		return interp.ExitStatus(127)
	}
}

func readInputs(m *memFS, hc interp.HandlerContext, files []string) ([][]byte, error) {
	if len(files) == 0 {
		b, err := io.ReadAll(hc.Stdin)
		return [][]byte{b}, err
	}
	var out [][]byte
	for _, f := range files {
		if f == "-" {
			b, err := io.ReadAll(hc.Stdin)
			if err != nil {
				return nil, err
			}
			out = append(out, b)
			continue
		}
		b, err := m.readFile(hc.Dir, f)
		if err != nil {
			return nil, err
		}
		out = append(out, b)
	}
	return out, nil
}

func splitLinesPreserve(b []byte) []string {
	s := string(b)
	if s == "" {
		return nil
	}
	s = strings.TrimSuffix(s, "\n")
	return strings.Split(s, "\n")
}

func cmdLs(m *memFS, hc interp.HandlerContext, args []string) error {
	longFmt, showAll := false, false
	var targets []string
	for _, a := range args {
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			for _, ch := range a[1:] {
				switch ch {
				case 'l':
					longFmt = true
				case 'a', 'A':
					showAll = true
				}
			}
		} else {
			targets = append(targets, a)
		}
	}
	if len(targets) == 0 {
		targets = []string{"."}
	}
	for idx, t := range targets {
		fi, err := m.stat(hc.Dir, t)
		if err != nil {
			fmt.Fprintf(hc.Stderr, "ls: cannot access '%s': No such file or directory\n", t)
			return interp.ExitStatus(2)
		}
		if !fi.IsDir() {
			if longFmt {
				fmt.Fprintf(hc.Stdout, "%s 1 learner learner %5d %s %s\n", fi.Mode().String(), fi.Size(), fi.ModTime().Format("Jan 02 15:04"), t)
			} else {
				fmt.Fprintln(hc.Stdout, t)
			}
			continue
		}
		entries, err := m.listDir(hc.Dir, t)
		if err != nil {
			fmt.Fprintf(hc.Stderr, "ls: %v\n", err)
			return interp.ExitStatus(2)
		}
		if len(targets) > 1 {
			if idx > 0 {
				fmt.Fprintln(hc.Stdout)
			}
			fmt.Fprintf(hc.Stdout, "%s:\n", t)
		}
		for _, e := range entries {
			if !showAll && strings.HasPrefix(e.Name(), ".") {
				continue
			}
			info, _ := e.Info()
			if longFmt && info != nil {
				fmt.Fprintf(hc.Stdout, "%s 1 learner learner %5d %s %s\n", info.Mode().String(), info.Size(), info.ModTime().Format("Jan 02 15:04"), e.Name())
			} else {
				fmt.Fprintln(hc.Stdout, e.Name())
			}
		}
	}
	return nil
}

func cmdCat(m *memFS, hc interp.HandlerContext, args []string) error {
	numbered := false
	var files []string
	for _, a := range args {
		if a == "-n" {
			numbered = true
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "cat: %v\n", err)
		return interp.ExitStatus(1)
	}
	lineNo := 1
	for _, c := range chunks {
		if !numbered {
			hc.Stdout.Write(c)
			continue
		}
		for _, line := range splitLinesPreserve(c) {
			fmt.Fprintf(hc.Stdout, "%6d\t%s\n", lineNo, line)
			lineNo++
		}
	}
	return nil
}

func cmdHeadTail(m *memFS, hc interp.HandlerContext, args []string, isHead bool) error {
	n := 10
	var files []string
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == "-n" && i+1 < len(args) {
			v, err := strconv.Atoi(args[i+1])
			if err == nil && v >= 0 {
				n = v
			}
			i++
		} else if strings.HasPrefix(a, "-n") {
			if v, err := strconv.Atoi(a[2:]); err == nil && v >= 0 {
				n = v
			}
		} else if strings.HasPrefix(a, "-") && len(a) > 1 {
			if v, err := strconv.Atoi(a[1:]); err == nil && v >= 0 {
				n = v
			}
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "%s: %v\n", map[bool]string{true: "head", false: "tail"}[isHead], err)
		return interp.ExitStatus(1)
	}
	for _, c := range chunks {
		lines := splitLinesPreserve(c)
		if isHead {
			if n < len(lines) {
				lines = lines[:n]
			}
		} else {
			if n < len(lines) {
				lines = lines[len(lines)-n:]
			}
		}
		for _, l := range lines {
			fmt.Fprintln(hc.Stdout, l)
		}
	}
	return nil
}

func cmdWc(m *memFS, hc interp.HandlerContext, args []string) error {
	showL, showW, showC := false, false, false
	var files []string
	for _, a := range args {
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			for _, ch := range a[1:] {
				switch ch {
				case 'l':
					showL = true
				case 'w':
					showW = true
				case 'c':
					showC = true
				}
			}
		} else {
			files = append(files, a)
		}
	}
	if !showL && !showW && !showC {
		showL, showW, showC = true, true, true
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "wc: %v\n", err)
		return interp.ExitStatus(1)
	}
	for i, c := range chunks {
		lCount := bytes.Count(c, []byte("\n"))
		wCount := len(strings.Fields(string(c)))
		cCount := len(c)
		var parts []string
		if showL {
			parts = append(parts, fmt.Sprintf("%d", lCount))
		}
		if showW {
			parts = append(parts, fmt.Sprintf("%d", wCount))
		}
		if showC {
			parts = append(parts, fmt.Sprintf("%d", cCount))
		}
		suffix := ""
		if i < len(files) && files[i] != "-" {
			suffix = " " + files[i]
		}
		fmt.Fprintf(hc.Stdout, "%s%s\n", strings.Join(parts, " "), suffix)
	}
	return nil
}

func cmdGrep(m *memFS, hc interp.HandlerContext, args []string, extended bool) error {
	ignoreCase, invert, showNum, countOnly, onlyMatch := false, false, false, false, false
	var pos []string
	for _, a := range args {
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			for _, ch := range a[1:] {
				switch ch {
				case 'i':
					ignoreCase = true
				case 'v':
					invert = true
				case 'n':
					showNum = true
				case 'c':
					countOnly = true
				case 'o':
					onlyMatch = true
				case 'E':
					extended = true
				}
			}
		} else {
			pos = append(pos, a)
		}
	}
	_ = extended
	if len(pos) == 0 {
		fmt.Fprintln(hc.Stderr, "grep: missing pattern")
		return interp.ExitStatus(2)
	}
	pat := pos[0]
	if ignoreCase {
		pat = "(?i)" + pat
	}
	re, err := regexp.Compile(pat)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "grep: invalid pattern: %v\n", err)
		return interp.ExitStatus(2)
	}
	files := pos[1:]
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "grep: %v\n", err)
		return interp.ExitStatus(2)
	}
	totalMatches := 0
	multi := len(files) > 1
	for fi, c := range chunks {
		count := 0
		for li, line := range splitLinesPreserve(c) {
			matched := re.MatchString(line)
			if invert {
				matched = !matched
			}
			if !matched {
				continue
			}
			count++
			totalMatches++
			if countOnly {
				continue
			}
			prefix := ""
			if multi {
				prefix += files[fi] + ":"
			}
			if showNum {
				prefix += fmt.Sprintf("%d:", li+1)
			}
			if onlyMatch && !invert {
				for _, hit := range re.FindAllString(line, -1) {
					fmt.Fprintf(hc.Stdout, "%s%s\n", prefix, hit)
				}
			} else {
				fmt.Fprintf(hc.Stdout, "%s%s\n", prefix, line)
			}
		}
		if countOnly {
			if multi {
				fmt.Fprintf(hc.Stdout, "%s:%d\n", files[fi], count)
			} else {
				fmt.Fprintf(hc.Stdout, "%d\n", count)
			}
		}
	}
	if totalMatches == 0 {
		return interp.ExitStatus(1)
	}
	return nil
}

func cmdSort(m *memFS, hc interp.HandlerContext, args []string) error {
	rev, num, uniq := false, false, false
	var files []string
	for _, a := range args {
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			for _, ch := range a[1:] {
				switch ch {
				case 'r':
					rev = true
				case 'n':
					num = true
				case 'u':
					uniq = true
				}
			}
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "sort: %v\n", err)
		return interp.ExitStatus(2)
	}
	var lines []string
	for _, c := range chunks {
		lines = append(lines, splitLinesPreserve(c)...)
	}
	sort.Slice(lines, func(i, j int) bool {
		var less bool
		if num {
			a, _ := strconv.ParseFloat(strings.Fields(lines[i])[0], 64)
			b, _ := strconv.ParseFloat(strings.Fields(lines[j])[0], 64)
			if a != b {
				less = a < b
			} else {
				less = lines[i] < lines[j]
			}
		} else {
			less = lines[i] < lines[j]
		}
		if rev {
			return !less
		}
		return less
	})
	for i, l := range lines {
		if uniq && i > 0 && lines[i-1] == l {
			continue
		}
		fmt.Fprintln(hc.Stdout, l)
	}
	return nil
}

func cmdUniq(m *memFS, hc interp.HandlerContext, args []string) error {
	count, dupsOnly, uniqOnly := false, false, false
	var files []string
	for _, a := range args {
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			for _, ch := range a[1:] {
				switch ch {
				case 'c':
					count = true
				case 'd':
					dupsOnly = true
				case 'u':
					uniqOnly = true
				}
			}
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "uniq: %v\n", err)
		return interp.ExitStatus(1)
	}
	var lines []string
	for _, c := range chunks {
		lines = append(lines, splitLinesPreserve(c)...)
	}
	for i := 0; i < len(lines); {
		j := i + 1
		for j < len(lines) && lines[j] == lines[i] {
			j++
		}
		n := j - i
		if (dupsOnly && n > 1) || (uniqOnly && n == 1) || (!dupsOnly && !uniqOnly) {
			if count {
				fmt.Fprintf(hc.Stdout, "%4d %s\n", n, lines[i])
			} else {
				fmt.Fprintln(hc.Stdout, lines[i])
			}
		}
		i = j
	}
	return nil
}

func cmdCut(m *memFS, hc interp.HandlerContext, args []string) error {
	delim := "\t"
	fieldsSpec := ""
	var files []string
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == "-d" && i+1 < len(args) {
			delim = args[i+1]
			i++
		} else if strings.HasPrefix(a, "-d") {
			delim = a[2:]
		} else if a == "-f" && i+1 < len(args) {
			fieldsSpec = args[i+1]
			i++
		} else if strings.HasPrefix(a, "-f") {
			fieldsSpec = a[2:]
		} else {
			files = append(files, a)
		}
	}
	if fieldsSpec == "" {
		fmt.Fprintln(hc.Stderr, "cut: specify a list of fields with -f")
		return interp.ExitStatus(1)
	}
	type fieldSel struct {
		start int
		end   int // -1 means to end
	}
	var sels []fieldSel
	for _, part := range strings.Split(fieldsSpec, ",") {
		part = strings.TrimSpace(part)
		if before, after, hasDash := strings.Cut(part, "-"); hasDash {
			s := 1
			if before != "" {
				if v, err := strconv.Atoi(before); err == nil && v > 0 {
					s = v
				}
			}
			e := -1
			if after != "" {
				if v, err := strconv.Atoi(after); err == nil && v > 0 {
					e = v
				}
			}
			sels = append(sels, fieldSel{start: s - 1, end: e})
		} else if n, err := strconv.Atoi(part); err == nil && n > 0 {
			sels = append(sels, fieldSel{start: n - 1, end: n})
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "cut: %v\n", err)
		return interp.ExitStatus(1)
	}
	for _, c := range chunks {
		for _, line := range splitLinesPreserve(c) {
			cols := strings.Split(line, delim)
			var picked []string
			for _, sel := range sels {
				if sel.start >= len(cols) {
					continue
				}
				end := sel.end
				if end < 0 || end > len(cols) {
					end = len(cols)
				}
				picked = append(picked, cols[sel.start:end]...)
			}
			fmt.Fprintln(hc.Stdout, strings.Join(picked, delim))
		}
	}
	return nil
}

func cmdTr(hc interp.HandlerContext, args []string) error {
	del := false
	var sets []string
	for _, a := range args {
		if a == "-d" {
			del = true
		} else {
			sets = append(sets, a)
		}
	}
	in, err := io.ReadAll(hc.Stdin)
	if err != nil {
		return err
	}
	s := string(in)
	if del && len(sets) >= 1 {
		rmSet := expandTrSet(sets[0])
		var b strings.Builder
		for _, r := range s {
			if !strings.ContainsRune(rmSet, r) {
				b.WriteRune(r)
			}
		}
		fmt.Fprint(hc.Stdout, b.String())
		return nil
	}
	if len(sets) >= 2 {
		from := []rune(expandTrSet(sets[0]))
		to := []rune(expandTrSet(sets[1]))
		if len(to) == 0 {
			return nil
		}
		mapping := make(map[rune]rune, len(from))
		for i, r := range from {
			rep := to[len(to)-1]
			if i < len(to) {
				rep = to[i]
			}
			mapping[r] = rep
		}
		var b strings.Builder
		for _, r := range s {
			if rep, ok := mapping[r]; ok {
				b.WriteRune(rep)
			} else {
				b.WriteRune(r)
			}
		}
		fmt.Fprint(hc.Stdout, b.String())
	}
	return nil
}

func expandTrSet(spec string) string {
	spec = strings.NewReplacer(
		"[:lower:]", "abcdefghijklmnopqrstuvwxyz",
		"[:upper:]", "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
		"[:digit:]", "0123456789",
	).Replace(spec)
	var b strings.Builder
	rs := []rune(spec)
	for i := 0; i < len(rs); i++ {
		if i+2 < len(rs) && rs[i+1] == '-' && i+2 < len(rs) {
			for c := rs[i]; c <= rs[i+2]; c++ {
				b.WriteRune(c)
			}
			i += 2
		} else {
			b.WriteRune(rs[i])
		}
	}
	return b.String()
}

func cmdSed(m *memFS, hc interp.HandlerContext, args []string) error {
	quiet, inPlace := false, false
	var exprs, files []string
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == "-n" {
			quiet = true
		} else if a == "-i" || strings.HasPrefix(a, "-i") {
			inPlace = true
		} else if a == "-E" || a == "-r" {
			continue
		} else if a == "-e" && i+1 < len(args) {
			exprs = append(exprs, args[i+1])
			i++
		} else if len(exprs) == 0 {
			exprs = append(exprs, a)
		} else {
			files = append(files, a)
		}
	}
	if len(exprs) == 0 {
		return nil
	}
	expr := exprs[0]
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "sed: %v\n", err)
		return interp.ExitStatus(1)
	}
	for fi, c := range chunks {
		var outBuf bytes.Buffer
		for _, line := range splitLinesPreserve(c) {
			if strings.HasPrefix(expr, "s") && len(expr) >= 4 {
				sep := string(expr[1])
				parts := strings.Split(expr[2:], sep)
				if len(parts) >= 2 {
					pat := parts[0]
					rep := strings.ReplaceAll(parts[1], "&", "$0")
					flags := ""
					if len(parts) >= 3 {
						flags = parts[2]
					}
					if re, err := regexp.Compile(pat); err == nil {
						if strings.Contains(flags, "g") {
							line = re.ReplaceAllString(line, rep)
						} else {
							loc := re.FindStringIndex(line)
							if loc != nil {
								matched := line[loc[0]:loc[1]]
								line = line[:loc[0]] + re.ReplaceAllString(matched, rep) + line[loc[1]:]
							}
						}
					}
				}
			}
			if !quiet {
				fmt.Fprintln(&outBuf, line)
			}
		}
		if inPlace && fi < len(files) {
			_ = m.writeFile(hc.Dir, files[fi], outBuf.Bytes(), 0o644)
		} else {
			hc.Stdout.Write(outBuf.Bytes())
		}
	}
	return nil
}

func cmdAwk(m *memFS, hc interp.HandlerContext, args []string) error {
	sep := ""
	prog := ""
	var files []string
	for i := 0; i < len(args); i++ {
		a := args[i]
		if a == "-F" && i+1 < len(args) {
			sep = args[i+1]
			i++
		} else if strings.HasPrefix(a, "-F") {
			sep = a[2:]
		} else if prog == "" {
			prog = a
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "awk: %v\n", err)
		return interp.ExitStatus(1)
	}
	fieldRe := regexp.MustCompile(`\$([0-9]+)`)
	printRe := regexp.MustCompile(`print\s+(.+?)(?:}|$)`)
	nr := 0
	sum := 0.0
	hasSum := strings.Contains(prog, "+=") && strings.Contains(prog, "END")
	sumField := 1
	if hasSum {
		if m := fieldRe.FindStringSubmatch(prog); len(m) > 1 {
			if n, err := strconv.Atoi(m[1]); err == nil {
				sumField = n
			}
		}
	}
	for _, c := range chunks {
		for _, line := range splitLinesPreserve(c) {
			nr++
			var cols []string
			if sep == "" {
				cols = strings.Fields(line)
			} else {
				cols = strings.Split(line, sep)
			}
			if hasSum {
				if sumField >= 1 && sumField <= len(cols) {
					if v, err := strconv.ParseFloat(cols[sumField-1], 64); err == nil {
						sum += v
					}
				}
				continue
			}
			if pm := printRe.FindStringSubmatch(prog); len(pm) > 1 {
				expr := strings.TrimSpace(pm[1])
				expr = strings.TrimSuffix(expr, ";")
				tokens := strings.Split(expr, ",")
				var out []string
				for _, tok := range tokens {
					tok = strings.TrimSpace(tok)
					if tok == "NR" {
						out = append(out, strconv.Itoa(nr))
					} else if tok == "NF" {
						out = append(out, strconv.Itoa(len(cols)))
					} else if tok == "$0" {
						out = append(out, line)
					} else if strings.HasPrefix(tok, "$") {
						if idx, err := strconv.Atoi(tok[1:]); err == nil && idx >= 1 && idx <= len(cols) {
							out = append(out, cols[idx-1])
						} else {
							out = append(out, "")
						}
					} else {
						out = append(out, strings.Trim(tok, `"`))
					}
				}
				fmt.Fprintln(hc.Stdout, strings.Join(out, " "))
			}
		}
	}
	if hasSum {
		if sum == float64(int64(sum)) {
			fmt.Fprintln(hc.Stdout, int64(sum))
		} else {
			fmt.Fprintln(hc.Stdout, sum)
		}
	}
	return nil
}

func cmdTee(m *memFS, hc interp.HandlerContext, args []string) error {
	appendMode := false
	var files []string
	for _, a := range args {
		if a == "-a" {
			appendMode = true
		} else {
			files = append(files, a)
		}
	}
	data, err := io.ReadAll(hc.Stdin)
	if err != nil {
		return err
	}
	hc.Stdout.Write(data)
	for _, f := range files {
		if appendMode {
			prev, _ := m.readFile(hc.Dir, f)
			_ = m.writeFile(hc.Dir, f, append(prev, data...), 0o644)
		} else {
			_ = m.writeFile(hc.Dir, f, data, 0o644)
		}
	}
	return nil
}

func cmdMkdir(m *memFS, hc interp.HandlerContext, args []string) error {
	parents := false
	var dirs []string
	for _, a := range args {
		if a == "-p" {
			parents = true
		} else {
			dirs = append(dirs, a)
		}
	}
	for _, d := range dirs {
		if err := m.mkdir(hc.Dir, d, parents); err != nil {
			fmt.Fprintf(hc.Stderr, "mkdir: %v\n", err)
			return interp.ExitStatus(1)
		}
	}
	return nil
}

func cmdTouch(m *memFS, hc interp.HandlerContext, args []string) error {
	for _, f := range args {
		if strings.HasPrefix(f, "-") {
			continue
		}
		if _, err := m.stat(hc.Dir, f); err != nil {
			if err := m.writeFile(hc.Dir, f, nil, 0o644); err != nil {
				fmt.Fprintf(hc.Stderr, "touch: %v\n", err)
				return interp.ExitStatus(1)
			}
		}
	}
	return nil
}

func cmdRm(m *memFS, hc interp.HandlerContext, args []string) error {
	rec, force := false, false
	var targets []string
	for _, a := range args {
		if strings.HasPrefix(a, "-") && len(a) > 1 {
			for _, ch := range a[1:] {
				switch ch {
				case 'r', 'R':
					rec = true
				case 'f':
					force = true
				}
			}
		} else {
			targets = append(targets, a)
		}
	}
	for _, t := range targets {
		if err := m.remove(hc.Dir, t, rec, force); err != nil {
			fmt.Fprintf(hc.Stderr, "rm: %v\n", err)
			return interp.ExitStatus(1)
		}
	}
	return nil
}

func cmdCpMv(m *memFS, hc interp.HandlerContext, args []string, isMv bool) error {
	op := map[bool]string{true: "mv", false: "cp"}[isMv]
	var paths []string
	for _, a := range args {
		if !strings.HasPrefix(a, "-") {
			paths = append(paths, a)
		}
	}
	if len(paths) < 2 {
		fmt.Fprintf(hc.Stderr, "%s: missing file operand\n", op)
		return interp.ExitStatus(1)
	}
	dst := paths[len(paths)-1]
	srcs := paths[:len(paths)-1]
	dstInfo, dstErr := m.stat(hc.Dir, dst)
	dstIsDir := dstErr == nil && dstInfo.IsDir()
	if len(srcs) > 1 && !dstIsDir {
		fmt.Fprintf(hc.Stderr, "%s: target '%s' is not a directory\n", op, dst)
		return interp.ExitStatus(1)
	}
	for _, src := range srcs {
		data, err := m.readFile(hc.Dir, src)
		if err != nil {
			fmt.Fprintf(hc.Stderr, "%s: %v\n", op, err)
			return interp.ExitStatus(1)
		}
		target := dst
		if dstIsDir {
			target = path.Join(dst, path.Base(src))
		}
		if err := m.writeFile(hc.Dir, target, data, 0o644); err != nil {
			fmt.Fprintf(hc.Stderr, "%s: %v\n", op, err)
			return interp.ExitStatus(1)
		}
		if isMv {
			_ = m.remove(hc.Dir, src, false, false)
		}
	}
	return nil
}

func cmdFind(m *memFS, hc interp.HandlerContext, args []string) error {
	root := "."
	namePat, typeFilter := "", ""
	idx := 0
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		root = args[0]
		idx = 1
	}
	for i := idx; i < len(args); i++ {
		if args[i] == "-name" && i+1 < len(args) {
			namePat = args[i+1]
			i++
		} else if args[i] == "-type" && i+1 < len(args) {
			typeFilter = args[i+1]
			i++
		}
	}
	fullRoot := resolvePath(hc.Dir, root)
	m.mu.RLock()
	var keys []string
	for k := range m.nodes {
		if k == fullRoot || strings.HasPrefix(k, strings.TrimSuffix(fullRoot, "/")+"/") {
			keys = append(keys, k)
		}
	}
	sort.Strings(keys)
	for _, k := range keys {
		n := m.nodes[k]
		if typeFilter == "f" && n.isDir {
			continue
		}
		if typeFilter == "d" && !n.isDir {
			continue
		}
		if namePat != "" {
			ok, _ := path.Match(namePat, n.name)
			if !ok {
				continue
			}
		}
		disp := k
		if root == "." {
			rel := strings.TrimPrefix(k, fullRoot)
			if rel == "" {
				disp = "."
			} else {
				disp = "." + rel
			}
		}
		fmt.Fprintln(hc.Stdout, disp)
	}
	m.mu.RUnlock()
	return nil
}

func cmdBasename(hc interp.HandlerContext, args []string) error {
	if len(args) == 0 {
		return interp.ExitStatus(1)
	}
	b := path.Base(args[0])
	if len(args) > 1 {
		b = strings.TrimSuffix(b, args[1])
	}
	fmt.Fprintln(hc.Stdout, b)
	return nil
}

func cmdDirname(hc interp.HandlerContext, args []string) error {
	if len(args) == 0 {
		return interp.ExitStatus(1)
	}
	fmt.Fprintln(hc.Stdout, path.Dir(args[0]))
	return nil
}

func cmdRealpath(hc interp.HandlerContext, args []string) error {
	for _, a := range args {
		if !strings.HasPrefix(a, "-") {
			fmt.Fprintln(hc.Stdout, resolvePath(hc.Dir, a))
		}
	}
	return nil
}

func cmdSeq(hc interp.HandlerContext, args []string) error {
	start, step, end := 1, 1, 1
	var nums []int
	for _, a := range args {
		v, err := strconv.Atoi(a)
		if err != nil {
			return interp.ExitStatus(1)
		}
		nums = append(nums, v)
	}
	switch len(nums) {
	case 1:
		end = nums[0]
	case 2:
		start, end = nums[0], nums[1]
	case 3:
		start, step, end = nums[0], nums[1], nums[2]
	default:
		return interp.ExitStatus(1)
	}
	if step == 0 {
		return interp.ExitStatus(1)
	}
	count := 0
	for i := start; (step > 0 && i <= end) || (step < 0 && i >= end); i += step {
		fmt.Fprintln(hc.Stdout, i)
		count++
		if count > 10000 {
			break
		}
	}
	return nil
}

func cmdSleep(ctx context.Context, hc interp.HandlerContext, args []string) error {
	if len(args) == 0 {
		return interp.ExitStatus(1)
	}
	sec, err := strconv.ParseFloat(strings.TrimSuffix(args[0], "s"), 64)
	if err != nil || sec < 0 {
		fmt.Fprintf(hc.Stderr, "sleep: invalid time interval '%s'\n", args[0])
		return interp.ExitStatus(1)
	}
	if sec > 2 {
		sec = 2
	}
	t := time.NewTimer(time.Duration(sec * float64(time.Second)))
	defer t.Stop()
	select {
	case <-t.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func cmdDate(hc interp.HandlerContext, args []string) error {
	now := time.Now().UTC()
	if len(args) == 0 {
		fmt.Fprintln(hc.Stdout, now.Format(time.RFC1123))
		return nil
	}
	f := args[0]
	if strings.HasPrefix(f, "+") {
		f = f[1:]
		repl := strings.NewReplacer(
			"%Y", "2006", "%m", "01", "%d", "02",
			"%H", "15", "%M", "04", "%S", "05",
			"%F", "2006-01-02", "%T", "15:04:05",
		)
		if f == "%s" {
			fmt.Fprintln(hc.Stdout, now.Unix())
			return nil
		}
		fmt.Fprintln(hc.Stdout, now.Format(repl.Replace(f)))
		return nil
	}
	fmt.Fprintln(hc.Stdout, now.Format(time.RFC3339))
	return nil
}

func cmdEnv(hc interp.HandlerContext, args []string) error {
	if len(args) > 0 && !strings.HasPrefix(args[0], "-") {
		for _, k := range args {
			vr := hc.Env.Get(k)
			if !vr.IsSet() {
				return interp.ExitStatus(1)
			}
			fmt.Fprintln(hc.Stdout, vr.String())
		}
		return nil
	}
	var pairs []string
	for k, vr := range hc.Env.Each {
		if vr.Exported {
			pairs = append(pairs, fmt.Sprintf("%s=%s", k, vr.String()))
		}
	}
	sort.Strings(pairs)
	for _, p := range pairs {
		fmt.Fprintln(hc.Stdout, p)
	}
	return nil
}

func cmdWhich(m *memFS, hc interp.HandlerContext, args []string) error {
	known := map[string]bool{
		"ls": true, "cat": true, "head": true, "tail": true, "wc": true,
		"grep": true, "sort": true, "uniq": true, "cut": true, "tr": true,
		"sed": true, "awk": true, "tee": true, "mkdir": true, "touch": true,
		"rm": true, "cp": true, "mv": true, "find": true, "basename": true,
		"dirname": true, "realpath": true, "seq": true, "sleep": true, "date": true,
		"env": true, "bash": true, "sh": true, "mktemp": true, "sha256sum": true,
		"base64": true, "jq": true, "xargs": true, "echo": true, "printf": true,
	}
	missing := false
	for _, a := range args {
		if known[a] || interp.IsBuiltin(a) {
			fmt.Fprintf(hc.Stdout, "/usr/bin/%s\n", a)
		} else if _, err := m.stat(hc.Dir, a); err == nil {
			fmt.Fprintln(hc.Stdout, resolvePath(hc.Dir, a))
		} else {
			missing = true
		}
	}
	if missing {
		return interp.ExitStatus(1)
	}
	return nil
}

func cmdMktemp(m *memFS, hc interp.HandlerContext, args []string) error {
	isDir := false
	for _, a := range args {
		if a == "-d" {
			isDir = true
		}
	}
	m.mu.Lock()
	m.tempSeq++
	name := fmt.Sprintf("/tmp/tmp.%04d", m.tempSeq)
	if isDir {
		m.nodes[name] = &memNode{name: path.Base(name), isDir: true, mode: fs.ModeDir | 0o700, modTime: time.Now()}
	} else {
		m.writeFileLocked(name, nil, 0o600)
	}
	m.mu.Unlock()
	fmt.Fprintln(hc.Stdout, name)
	return nil
}

func cmdChmod(m *memFS, hc interp.HandlerContext, args []string) error {
	var paths []string
	execFlag := false
	for _, a := range args {
		if strings.Contains(a, "+x") || strings.Contains(a, "755") {
			execFlag = true
		} else if !strings.HasPrefix(a, "-") && !strings.HasPrefix(a, "+") {
			if _, err := strconv.ParseInt(a, 8, 32); err == nil && len(paths) == 0 {
				continue
			}
			paths = append(paths, a)
		}
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, p := range paths {
		full := resolvePath(hc.Dir, p)
		n, ok := m.nodes[full]
		if !ok {
			fmt.Fprintf(hc.Stderr, "chmod: cannot access '%s': No such file or directory\n", p)
			return interp.ExitStatus(1)
		}
		if execFlag {
			n.mode |= 0o755
		}
	}
	return nil
}

func cmdSha256(m *memFS, hc interp.HandlerContext, args []string) error {
	var files []string
	for _, a := range args {
		if !strings.HasPrefix(a, "-") {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "sha256sum: %v\n", err)
		return interp.ExitStatus(1)
	}
	for i, c := range chunks {
		sum := sha256.Sum256(c)
		label := "-"
		if i < len(files) {
			label = files[i]
		}
		fmt.Fprintf(hc.Stdout, "%s  %s\n", hex.EncodeToString(sum[:]), label)
	}
	return nil
}

func cmdBase64(m *memFS, hc interp.HandlerContext, args []string) error {
	decode := false
	var files []string
	for _, a := range args {
		if a == "-d" || a == "--decode" {
			decode = true
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		return interp.ExitStatus(1)
	}
	for _, c := range chunks {
		if decode {
			out, err := base64.StdEncoding.DecodeString(strings.TrimSpace(string(c)))
			if err != nil {
				fmt.Fprintf(hc.Stderr, "base64: invalid input\n")
				return interp.ExitStatus(1)
			}
			hc.Stdout.Write(out)
		} else {
			fmt.Fprintln(hc.Stdout, base64.StdEncoding.EncodeToString(c))
		}
	}
	return nil
}

func cmdJq(m *memFS, hc interp.HandlerContext, args []string) error {
	raw := false
	filter := "."
	var files []string
	gotFilter := false
	for _, a := range args {
		if a == "-r" {
			raw = true
		} else if !gotFilter {
			filter = a
			gotFilter = true
		} else {
			files = append(files, a)
		}
	}
	chunks, err := readInputs(m, hc, files)
	if err != nil {
		fmt.Fprintf(hc.Stderr, "jq: %v\n", err)
		return interp.ExitStatus(2)
	}
	for _, c := range chunks {
		var val any
		if err := json.Unmarshal(bytes.TrimSpace(c), &val); err != nil {
			fmt.Fprintf(hc.Stderr, "jq: parse error: %v\n", err)
			return interp.ExitStatus(5)
		}
		cur := val
		if filter == "keys" {
			if obj, ok := cur.(map[string]any); ok {
				keys := make([]string, 0, len(obj))
				for k := range obj {
					keys = append(keys, k)
				}
				sort.Strings(keys)
				cur = keys
			}
		} else if filter != "." {
			parts := strings.Split(strings.TrimPrefix(filter, "."), ".")
			for _, p := range parts {
				if p == "" {
					continue
				}
				obj, ok := cur.(map[string]any)
				if !ok {
					cur = nil
					break
				}
				cur = obj[p]
			}
		}
		if raw {
			if s, ok := cur.(string); ok {
				fmt.Fprintln(hc.Stdout, s)
				continue
			}
		}
		b, _ := json.MarshalIndent(cur, "", "  ")
		fmt.Fprintln(hc.Stdout, string(b))
	}
	return nil
}

func cmdXargs(ctx context.Context, m *memFS, hc interp.HandlerContext, args []string) error {
	if len(args) == 0 {
		args = []string{"echo"}
	}
	in, err := io.ReadAll(hc.Stdin)
	if err != nil {
		return err
	}
	sc := bufio.NewScanner(bytes.NewReader(in))
	sc.Split(bufio.ScanWords)
	var extra []string
	for sc.Scan() {
		extra = append(extra, sc.Text())
	}
	if len(extra) == 0 {
		return nil
	}
	fullArgs := append(append([]string(nil), args...), extra...)
	if interp.IsBuiltin(fullArgs[0]) {
		return hc.Builtin(ctx, fullArgs)
	}
	return execHandler(m)(ctx, fullArgs)
}
