//go:build js && wasm

package main

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"math/big"
	"net/netip"
	"sort"
	"strconv"
	"strings"

	"github.com/hashicorp/hcl/v2"
	"github.com/hashicorp/hcl/v2/hclsyntax"
	"github.com/zclconf/go-cty/cty"
	"github.com/zclconf/go-cty/cty/function"
	"github.com/zclconf/go-cty/cty/function/stdlib"
)

func buildFunctions() map[string]function.Function {
	fns := map[string]function.Function{
		"abs":        stdlib.AbsoluteFunc,
		"ceil":       stdlib.CeilFunc,
		"chomp":      stdlib.ChompFunc,
		"coalesce":   stdlib.CoalesceFunc,
		"compact":    stdlib.CompactFunc,
		"concat":     stdlib.ConcatFunc,
		"contains":   stdlib.ContainsFunc,
		"distinct":   stdlib.DistinctFunc,
		"element":    stdlib.ElementFunc,
		"flatten":    stdlib.FlattenFunc,
		"floor":      stdlib.FloorFunc,
		"format":     stdlib.FormatFunc,
		"formatlist": stdlib.FormatListFunc,
		"indent":     stdlib.IndentFunc,
		"index":      stdlib.IndexFunc,
		"join":       stdlib.JoinFunc,
		"jsondecode": stdlib.JSONDecodeFunc,
		"jsonencode": stdlib.JSONEncodeFunc,
		"keys":       stdlib.KeysFunc,
		"length":     stdlib.LengthFunc,
		"lookup":     stdlib.LookupFunc,
		"lower":      stdlib.LowerFunc,
		"max":        stdlib.MaxFunc,
		"merge":      stdlib.MergeFunc,
		"min":        stdlib.MinFunc,
		"range":      stdlib.RangeFunc,
		"regex":      stdlib.RegexFunc,
		"regexall":   stdlib.RegexAllFunc,
		"replace":    stdlib.ReplaceFunc,
		"reverse":    stdlib.ReverseListFunc,
		"slice":      stdlib.SliceFunc,
		"sort":       stdlib.SortFunc,
		"split":      stdlib.SplitFunc,
		"strrev":     stdlib.ReverseFunc,
		"substr":     stdlib.SubstrFunc,
		"title":      stdlib.TitleFunc,
		"tobool":     stdlib.MakeToFunc(cty.Bool),
		"tonumber":   stdlib.MakeToFunc(cty.Number),
		"tostring":   stdlib.MakeToFunc(cty.String),
		"trim":       stdlib.TrimFunc,
		"trimprefix": stdlib.TrimPrefixFunc,
		"trimspace":  stdlib.TrimSpaceFunc,
		"trimsuffix": stdlib.TrimSuffixFunc,
		"upper":      stdlib.UpperFunc,
		"values":     stdlib.ValuesFunc,
		"zipmap":     stdlib.ZipmapFunc,
		"toset": function.New(&function.Spec{
			Params: []function.Parameter{{Name: "list", Type: cty.DynamicPseudoType}},
			Type: func(args []cty.Value) (cty.Type, error) {
				if args[0].Type().IsTupleType() || args[0].Type().IsListType() || args[0].Type().IsSetType() {
					return cty.Set(cty.DynamicPseudoType), nil
				}
				return cty.Set(cty.String), nil
			},
			Impl: func(args []cty.Value, retType cty.Type) (cty.Value, error) {
				if args[0].IsNull() || !args[0].IsKnown() {
					return cty.UnknownVal(cty.Set(cty.String)), nil
				}
				it := args[0].ElementIterator()
				var vals []cty.Value
				for it.Next() {
					_, v := it.Element()
					vals = append(vals, v)
				}
				if len(vals) == 0 {
					return cty.SetValEmpty(cty.String), nil
				}
				return cty.SetVal(vals), nil
			},
		}),
		"tolist": function.New(&function.Spec{
			Params: []function.Parameter{{Name: "value", Type: cty.DynamicPseudoType}},
			Type:   function.StaticReturnType(cty.List(cty.DynamicPseudoType)),
			Impl: func(args []cty.Value, retType cty.Type) (cty.Value, error) {
				if args[0].IsNull() || !args[0].IsKnown() {
					return cty.UnknownVal(cty.List(cty.String)), nil
				}
				var vals []cty.Value
				it := args[0].ElementIterator()
				for it.Next() {
					_, v := it.Element()
					vals = append(vals, v)
				}
				if len(vals) == 0 {
					return cty.ListValEmpty(cty.String), nil
				}
				return cty.TupleVal(vals), nil
			},
		}),
		"cidrsubnet": function.New(&function.Spec{
			Params: []function.Parameter{
				{Name: "prefix", Type: cty.String},
				{Name: "newbits", Type: cty.Number},
				{Name: "netnum", Type: cty.Number},
			},
			Type: function.StaticReturnType(cty.String),
			Impl: func(args []cty.Value, retType cty.Type) (cty.Value, error) {
				p, err := netip.ParsePrefix(args[0].AsString())
				if err != nil {
					return cty.NilVal, fmt.Errorf("invalid CIDR prefix %q: %w", args[0].AsString(), err)
				}
				nbBig, _ := args[1].AsBigFloat().Int64()
				nnBig, _ := args[2].AsBigFloat().Int64()
				newLen := p.Bits() + int(nbBig)
				if newLen > p.Addr().BitLen() || newLen < p.Bits() {
					return cty.NilVal, fmt.Errorf("newbits %d out of range for prefix %s", nbBig, p)
				}
				base := p.Masked().Addr()
				if base.Is4() {
					b := base.As4()
					ipInt := big.NewInt(0).SetBytes(b[:])
					shift := uint(32 - newLen)
					offset := big.NewInt(nnBig)
					offset.Lsh(offset, shift)
					ipInt.Add(ipInt, offset)
					outBytes := ipInt.FillBytes(make([]byte, 4))
					var arr [4]byte
					copy(arr[:], outBytes)
					res := netip.PrefixFrom(netip.AddrFrom4(arr), newLen)
					return cty.StringVal(res.String()), nil
				}
				b := base.As16()
				ipInt := big.NewInt(0).SetBytes(b[:])
				shift := uint(128 - newLen)
				offset := big.NewInt(nnBig)
				offset.Lsh(offset, shift)
				ipInt.Add(ipInt, offset)
				outBytes := ipInt.FillBytes(make([]byte, 16))
				var arr [16]byte
				copy(arr[:], outBytes)
				res := netip.PrefixFrom(netip.AddrFrom16(arr), newLen)
				return cty.StringVal(res.String()), nil
			},
		}),
		"base64encode": function.New(&function.Spec{
			Params: []function.Parameter{{Name: "str", Type: cty.String}},
			Type:   function.StaticReturnType(cty.String),
			Impl: func(args []cty.Value, retType cty.Type) (cty.Value, error) {
				return cty.StringVal(base64.StdEncoding.EncodeToString([]byte(args[0].AsString()))), nil
			},
		}),
		"sha256": function.New(&function.Spec{
			Params: []function.Parameter{{Name: "str", Type: cty.String}},
			Type:   function.StaticReturnType(cty.String),
			Impl: func(args []cty.Value, retType cty.Type) (cty.Value, error) {
				sum := sha256.Sum256([]byte(args[0].AsString()))
				return cty.StringVal(hex.EncodeToString(sum[:])), nil
			},
		}),
	}
	return fns
}

type plannedAttr struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}

type plannedResource struct {
	Address     string        `json:"address"`
	Kind        string        `json:"kind"` // resource | data | module
	Provider    string        `json:"provider"`
	Action      string        `json:"action"` // create | read | module
	Attrs       []plannedAttr `json:"attrs"`
	Deps        []string      `json:"deps"`
	Wave        int           `json:"wave"`
	CreateFirst bool          `json:"createFirst"`
	Protect     bool          `json:"protect"`
}

type planOutput struct {
	Stdout    string            `json:"stdout"`
	Stderr    string            `json:"stderr"`
	ExitCode  int               `json:"exitCode"`
	Resources []plannedResource `json:"resources"`
	Outputs   map[string]string `json:"outputs"`
	Providers []string          `json:"providers"`
	AddCount  int               `json:"addCount"`
}

func formatCtyValue(v cty.Value) string {
	if !v.IsKnown() {
		return "(known after apply)"
	}
	if v.IsNull() {
		return "null"
	}
	ty := v.Type()
	switch {
	case ty == cty.String:
		return strconv.Quote(v.AsString())
	case ty == cty.Number:
		return v.AsBigFloat().Text('f', -1)
	case ty == cty.Bool:
		if v.True() {
			return "true"
		}
		return "false"
	case ty.IsListType() || ty.IsTupleType() || ty.IsSetType():
		var parts []string
		it := v.ElementIterator()
		for it.Next() {
			_, elem := it.Element()
			parts = append(parts, formatCtyValue(elem))
		}
		return "[" + strings.Join(parts, ", ") + "]"
	case ty.IsMapType() || ty.IsObjectType():
		var keys []string
		var kv = map[string]string{}
		it := v.ElementIterator()
		for it.Next() {
			k, elem := it.Element()
			ks := k.AsString()
			keys = append(keys, ks)
			kv[ks] = formatCtyValue(elem)
		}
		sort.Strings(keys)
		var parts []string
		for _, k := range keys {
			parts = append(parts, fmt.Sprintf("%s = %s", k, kv[k]))
		}
		return "{ " + strings.Join(parts, ", ") + " }"
	default:
		return v.GoString()
	}
}

func detectProvider(typeName string) string {
	if i := strings.Index(typeName, "_"); i > 0 {
		prefix := typeName[:i]
		switch prefix {
		case "aws":
			return "aws"
		case "google":
			return "gcp"
		case "azurerm":
			return "azure"
		case "oci":
			return "oci"
		default:
			return prefix
		}
	}
	return "terraform"
}

func extractDeps(vars []hcl.Traversal) []string {
	seen := map[string]bool{}
	var deps []string
	for _, tr := range vars {
		if len(tr) < 2 {
			continue
		}
		root := tr.RootName()
		switch root {
		case "var", "local", "each", "count", "path", "terraform", "self":
			continue
		case "data":
			if len(tr) >= 3 {
				if tAttr, ok := tr[1].(hcl.TraverseAttr); ok {
					if nAttr, ok := tr[2].(hcl.TraverseAttr); ok {
						addr := "data." + tAttr.Name + "." + nAttr.Name
						if !seen[addr] {
							seen[addr] = true
							deps = append(deps, addr)
						}
					}
				}
			}
		case "module":
			if tAttr, ok := tr[1].(hcl.TraverseAttr); ok {
				addr := "module." + tAttr.Name
				if !seen[addr] {
					seen[addr] = true
					deps = append(deps, addr)
				}
			}
		default:
			if nAttr, ok := tr[1].(hcl.TraverseAttr); ok {
				addr := root + "." + nAttr.Name
				if !seen[addr] {
					seen[addr] = true
					deps = append(deps, addr)
				}
			}
		}
	}
	sort.Strings(deps)
	return deps
}

func placeholderObject() cty.Value {
	return cty.UnknownVal(cty.DynamicPseudoType)
}

func runTerraformPlan(files map[string]string) planOutput {
	var parsedFiles []*hcl.File
	var allDiags hcl.Diagnostics

	var fileNames []string
	for name := range files {
		fileNames = append(fileNames, name)
	}
	sort.Strings(fileNames)

	tfvars := map[string]cty.Value{}
	for _, name := range fileNames {
		src := files[name]
		if strings.HasSuffix(name, ".tfvars") {
			f, diags := hclsyntax.ParseConfig([]byte(src), name, hcl.Pos{Line: 1, Column: 1})
			allDiags = append(allDiags, diags...)
			if f != nil && f.Body != nil {
				if body, ok := f.Body.(*hclsyntax.Body); ok {
					for k, attr := range body.Attributes {
						val, vDiags := attr.Expr.Value(&hcl.EvalContext{Functions: buildFunctions()})
						if !vDiags.HasErrors() {
							tfvars[k] = val
						}
					}
				}
			}
			continue
		}
		if !strings.HasSuffix(name, ".tf") {
			continue
		}
		f, diags := hclsyntax.ParseConfig([]byte(src), name, hcl.Pos{Line: 1, Column: 1})
		allDiags = append(allDiags, diags...)
		if f != nil {
			parsedFiles = append(parsedFiles, f)
		}
	}

	if allDiags.HasErrors() {
		var sb strings.Builder
		for _, d := range allDiags {
			if d.Severity == hcl.DiagError {
				if d.Subject != nil {
					fmt.Fprintf(&sb, "Error: %s\n  on %s line %d, col %d: %s\n", d.Summary, d.Subject.Filename, d.Subject.Start.Line, d.Subject.Start.Column, d.Detail)
				} else {
					fmt.Fprintf(&sb, "Error: %s — %s\n", d.Summary, d.Detail)
				}
			}
		}
		return planOutput{Stderr: sb.String(), ExitCode: 1}
	}

	if len(parsedFiles) == 0 {
		return planOutput{Stderr: "Error: No .tf configuration files found in workspace.\n", ExitCode: 1}
	}

	fns := buildFunctions()
	varsMap := map[string]cty.Value{}
	localsRaw := map[string]hcl.Expression{}
	providersSet := map[string]bool{}
	var localOrder []string

	// First pass: variables, locals, providers
	for _, f := range parsedFiles {
		body, ok := f.Body.(*hclsyntax.Body)
		if !ok {
			continue
		}
		for _, blk := range body.Blocks {
			switch blk.Type {
			case "variable":
				if len(blk.Labels) < 1 {
					continue
				}
				vname := blk.Labels[0]
				if override, ok := tfvars[vname]; ok {
					varsMap[vname] = override
					continue
				}
				if attr, ok := blk.Body.Attributes["default"]; ok {
					val, diags := attr.Expr.Value(&hcl.EvalContext{Functions: fns})
					if !diags.HasErrors() {
						varsMap[vname] = val
					} else {
						varsMap[vname] = cty.UnknownVal(cty.String)
					}
				} else {
					varsMap[vname] = cty.UnknownVal(cty.String)
				}
			case "locals":
				for k, attr := range blk.Body.Attributes {
					localsRaw[k] = attr.Expr
					localOrder = append(localOrder, k)
				}
			case "provider":
				if len(blk.Labels) >= 1 {
					p := blk.Labels[0]
					if p == "google" {
						p = "gcp"
					} else if p == "azurerm" {
						p = "azure"
					}
					providersSet[p] = true
				}
			}
		}
	}

	// Evaluate locals iteratively (handles dependencies between locals)
	localsMap := map[string]cty.Value{}
	evalCtx := &hcl.EvalContext{
		Variables: map[string]cty.Value{
			"var":   cty.ObjectVal(varsMap),
			"local": cty.EmptyObjectVal,
			"path": cty.ObjectVal(map[string]cty.Value{
				"module": cty.StringVal("."),
				"root":   cty.StringVal("."),
				"cwd":    cty.StringVal("/workspace"),
			}),
		},
		Functions: fns,
	}
	for pass := 0; pass < len(localOrder)+2; pass++ {
		evalCtx.Variables["local"] = cty.ObjectVal(localsMap)
		for _, k := range localOrder {
			if _, done := localsMap[k]; done {
				continue
			}
			val, diags := localsRaw[k].Value(evalCtx)
			if !diags.HasErrors() {
				localsMap[k] = val
			}
		}
	}
	for _, k := range localOrder {
		if _, done := localsMap[k]; !done {
			localsMap[k] = cty.UnknownVal(cty.DynamicPseudoType)
		}
	}
	evalCtx.Variables["local"] = cty.ObjectVal(localsMap)

	// Collect resource / data / module declarations and build symbol placeholders
	type rawRes struct {
		kind  string
		rtype string
		name  string
		body  *hclsyntax.Body
	}
	var rawList []rawRes
	resPlaceholders := map[string]map[string]cty.Value{}
	dataPlaceholders := map[string]map[string]cty.Value{}

	for _, f := range parsedFiles {
		body, ok := f.Body.(*hclsyntax.Body)
		if !ok {
			continue
		}
		for _, blk := range body.Blocks {
			switch blk.Type {
			case "resource":
				if len(blk.Labels) < 2 {
					continue
				}
				rt, rn := blk.Labels[0], blk.Labels[1]
				providersSet[detectProvider(rt)] = true
				rawList = append(rawList, rawRes{kind: "resource", rtype: rt, name: rn, body: blk.Body})
				if resPlaceholders[rt] == nil {
					resPlaceholders[rt] = map[string]cty.Value{}
				}
				resPlaceholders[rt][rn] = placeholderObject()
			case "data":
				if len(blk.Labels) < 2 {
					continue
				}
				rt, rn := blk.Labels[0], blk.Labels[1]
				providersSet[detectProvider(rt)] = true
				rawList = append(rawList, rawRes{kind: "data", rtype: rt, name: rn, body: blk.Body})
				if dataPlaceholders[rt] == nil {
					dataPlaceholders[rt] = map[string]cty.Value{}
				}
				dataPlaceholders[rt][rn] = placeholderObject()
			case "module":
				if len(blk.Labels) < 1 {
					continue
				}
				rawList = append(rawList, rawRes{kind: "module", rtype: "module", name: blk.Labels[0], body: blk.Body})
			}
		}
	}

	for rt, m := range resPlaceholders {
		evalCtx.Variables[rt] = cty.ObjectVal(m)
	}
	dataOuter := map[string]cty.Value{}
	for rt, m := range dataPlaceholders {
		dataOuter[rt] = cty.ObjectVal(m)
	}
	evalCtx.Variables["data"] = cty.ObjectVal(dataOuter)

	// Expand resources & evaluate attributes + dependencies
	var planned []plannedResource
	baseAddrToDeps := map[string][]string{}
	addCount := 0

	for _, rr := range rawList {
		baseAddr := rr.rtype + "." + rr.name
		if rr.kind == "data" {
			baseAddr = "data." + baseAddr
		} else if rr.kind == "module" {
			baseAddr = "module." + rr.name
		}

		// Collect dependencies across all attributes & nested blocks
		var traversals []hcl.Traversal
		for _, attr := range rr.body.Attributes {
			traversals = append(traversals, attr.Expr.Variables()...)
		}
		var collectBlockVars func(b *hclsyntax.Body)
		collectBlockVars = func(b *hclsyntax.Body) {
			for _, a := range b.Attributes {
				traversals = append(traversals, a.Expr.Variables()...)
			}
			for _, sub := range b.Blocks {
				collectBlockVars(sub.Body)
			}
		}
		for _, sub := range rr.body.Blocks {
			collectBlockVars(sub.Body)
		}
		deps := extractDeps(traversals)

		createFirst, protect := false, false
		for _, sub := range rr.body.Blocks {
			if sub.Type == "lifecycle" {
				if a, ok := sub.Body.Attributes["create_before_destroy"]; ok {
					if v, d := a.Expr.Value(evalCtx); !d.HasErrors() && v.Type() == cty.Bool && v.True() {
						createFirst = true
					}
				}
				if a, ok := sub.Body.Attributes["prevent_destroy"]; ok {
					if v, d := a.Expr.Value(evalCtx); !d.HasErrors() && v.Type() == cty.Bool && v.True() {
						protect = true
					}
				}
			}
		}

		// Build instance expansion contexts (count / for_each / single)
		type instSpec struct {
			suffix string
			ctx    *hcl.EvalContext
		}
		var instances []instSpec
		if feAttr, ok := rr.body.Attributes["for_each"]; ok {
			val, diags := feAttr.Expr.Value(evalCtx)
			if !diags.HasErrors() && val.IsKnown() && !val.IsNull() && (val.Type().IsMapType() || val.Type().IsObjectType() || val.Type().IsSetType()) {
				var keys []string
				kv := map[string]cty.Value{}
				it := val.ElementIterator()
				for it.Next() {
					k, elem := it.Element()
					ks := k.AsString()
					keys = append(keys, ks)
					kv[ks] = elem
				}
				sort.Strings(keys)
				for _, ks := range keys {
					child := evalCtx.NewChild()
					child.Variables = map[string]cty.Value{
						"each": cty.ObjectVal(map[string]cty.Value{
							"key":   cty.StringVal(ks),
							"value": kv[ks],
						}),
					}
					instances = append(instances, instSpec{suffix: fmt.Sprintf("[%q]", ks), ctx: child})
				}
			} else {
				instances = append(instances, instSpec{suffix: "[each]", ctx: evalCtx})
			}
		} else if cntAttr, ok := rr.body.Attributes["count"]; ok {
			val, diags := cntAttr.Expr.Value(evalCtx)
			if !diags.HasErrors() && val.IsKnown() && val.Type() == cty.Number {
				n, _ := val.AsBigFloat().Int64()
				for i := int64(0); i < n && i < 20; i++ {
					child := evalCtx.NewChild()
					child.Variables = map[string]cty.Value{
						"count": cty.ObjectVal(map[string]cty.Value{"index": cty.NumberIntVal(i)}),
					}
					instances = append(instances, instSpec{suffix: fmt.Sprintf("[%d]", i), ctx: child})
				}
			}
		} else {
			instances = append(instances, instSpec{suffix: "", ctx: evalCtx})
		}

		// Validate variable assertions / preconditions if present
		for _, sub := range rr.body.Blocks {
			if sub.Type == "lifecycle" {
				for _, lc := range sub.Body.Blocks {
					if lc.Type == "precondition" {
						condAttr, hasCond := lc.Body.Attributes["condition"]
						errAttr, hasErr := lc.Body.Attributes["error_message"]
						if hasCond {
							cv, cd := condAttr.Expr.Value(evalCtx)
							if !cd.HasErrors() && cv.IsKnown() && cv.Type() == cty.Bool && !cv.True() {
								msg := "Precondition failed"
								if hasErr {
									if ev, ed := errAttr.Expr.Value(evalCtx); !ed.HasErrors() && ev.Type() == cty.String {
										msg = ev.AsString()
									}
								}
								return planOutput{
									Stderr:   fmt.Sprintf("Error: Resource precondition failed on %s\n  %s\n", baseAddr, msg),
									ExitCode: 1,
								}
							}
						}
					}
				}
			}
		}

		baseAddrToDeps[baseAddr] = deps

		var attrNames []string
		for k := range rr.body.Attributes {
			if k == "count" || k == "for_each" || k == "depends_on" {
				continue
			}
			attrNames = append(attrNames, k)
		}
		sort.Strings(attrNames)

		for _, inst := range instances {
			var attrs []plannedAttr
			for _, k := range attrNames {
				v, diags := rr.body.Attributes[k].Expr.Value(inst.ctx)
				valStr := "(known after apply)"
				if !diags.HasErrors() {
					valStr = formatCtyValue(v)
				}
				attrs = append(attrs, plannedAttr{Key: k, Value: valStr})
			}
			action := "create"
			if rr.kind == "data" {
				action = "read"
			} else if rr.kind == "module" {
				action = "module"
			} else {
				addCount++
			}
			planned = append(planned, plannedResource{
				Address:     baseAddr + inst.suffix,
				Kind:        rr.kind,
				Provider:    detectProvider(rr.rtype),
				Action:      action,
				Attrs:       attrs,
				Deps:        deps,
				CreateFirst: createFirst,
				Protect:     protect,
			})
		}
	}

	// Compute topological waves
	waveOf := map[string]int{}
	var getWave func(addr string, stack map[string]bool) (int, bool)
	getWave = func(addr string, stack map[string]bool) (int, bool) {
		if w, ok := waveOf[addr]; ok {
			return w, true
		}
		if stack[addr] {
			return 0, false
		}
		stack[addr] = true
		maxDep := 0
		for _, d := range baseAddrToDeps[addr] {
			dw, ok := getWave(d, stack)
			if !ok {
				return 0, false
			}
			if dw > maxDep {
				maxDep = dw
			}
		}
		delete(stack, addr)
		waveOf[addr] = maxDep + 1
		return maxDep + 1, true
	}

	for i := range planned {
		base := planned[i].Address
		if idx := strings.Index(base, "["); idx > 0 {
			base = base[:idx]
		}
		w, ok := getWave(base, map[string]bool{})
		if !ok {
			return planOutput{Stderr: fmt.Sprintf("Error: Cycle detected involving %s\n", base), ExitCode: 1}
		}
		planned[i].Wave = w
	}

	// Evaluate outputs
	outputs := map[string]string{}
	for _, f := range parsedFiles {
		body, ok := f.Body.(*hclsyntax.Body)
		if !ok {
			continue
		}
		for _, blk := range body.Blocks {
			if blk.Type == "output" && len(blk.Labels) >= 1 {
				oname := blk.Labels[0]
				if attr, ok := blk.Body.Attributes["value"]; ok {
					v, d := attr.Expr.Value(evalCtx)
					if !d.HasErrors() {
						outputs[oname] = formatCtyValue(v)
					} else {
						outputs[oname] = "(known after apply)"
					}
				}
			}
		}
	}

	// Format Terraform plan terminal output
	var out strings.Builder
	for _, p := range planned {
		switch p.Kind {
		case "data":
			fmt.Fprintf(&out, "# %s will be read during apply\n<= data %q {\n", p.Address, p.Address)
		case "module":
			fmt.Fprintf(&out, "# %s resources will be planned\n+ module %q {\n", p.Address, p.Address)
		default:
			fmt.Fprintf(&out, "# %s will be created\n+ resource %q {\n", p.Address, p.Address)
		}
		for _, a := range p.Attrs {
			fmt.Fprintf(&out, "    + %-18s = %s\n", a.Key, a.Value)
		}
		if p.Kind == "resource" {
			fmt.Fprintf(&out, "    + %-18s = (known after apply)\n", "id")
		}
		out.WriteString("  }\n\n")
	}

	fmt.Fprintf(&out, "Plan: %d to add, 0 to change, 0 to destroy.\n", addCount)
	if len(outputs) > 0 {
		out.WriteString("\nChanges to Outputs:\n")
		var okeys []string
		for k := range outputs {
			okeys = append(okeys, k)
		}
		sort.Strings(okeys)
		for _, k := range okeys {
			fmt.Fprintf(&out, "  + %-18s = %s\n", k, outputs[k])
		}
	}

	var providers []string
	for p := range providersSet {
		providers = append(providers, p)
	}
	sort.Strings(providers)

	return planOutput{
		Stdout:    out.String(),
		ExitCode:  0,
		Resources: planned,
		Outputs:   outputs,
		Providers: providers,
		AddCount:  addCount,
	}
}
