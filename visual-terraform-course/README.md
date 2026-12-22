# Learn Terraform (`visual-terraform-course`)

An interactive, visual **Terraform & Multi-Cloud IaC** course covering **AWS, GCP, Azure, and OCI**—pairing **HCL code, DAG & state visualizations, and live in-browser HCL2 + `plan` WASM execution** side by side.

Built with plain HTML, CSS, and native ES Modules (zero npm dependencies, zero JS build step).

## Features

- **16 chapters · 40 lessons · 40 steps · 40 quizzes**
  - Chapters **01–06**: Declarative HCL & Multi-Cloud Providers (AWS, GCP, Azure, OCI), Resources/Data/DAG, Variables/Locals/Functions (`cidrsubnet`), `count` vs `for_each`, Multi-Cloud VPCs/Firewalls/Storage/IAM/Compute, State/Drift & `dynamic` blocks
  - Chapters **07–13**: Remote Backends & Directory Isolation, Lifecycle Safety (`create_before_destroy`, `prevent_destroy`), Modules & Composition, Preconditions & Policy CI, `moved`/`import`/`removed` Refactoring, `terraform test`, Multi-Region Aliases & Timeouts
  - Chapters **14–15**: OpenTofu & Ephemeral Secrets, In-Browser HCL2 + DAG WASM Engine
  - Chapter **16**: **5 Multi-File Cloud Projects** (**AWS VPC+EC2**, **GCP VPC+Compute**, **Azure RG+VNet+Storage**, **OCI VCN+Security List+Bucket**, and **Multi-Env `.tfvars` Workspace**) with `structure` tabs
- **In-browser HCL2 + `plan` WASM runner (`wasm/terraform.wasm`)**: Uses `github.com/hashicorp/hcl/v2` + `github.com/zclconf/go-cty` + custom DAG wave sorter compiled to Go WASM (~7.4 MB raw / ~2.0 MB gzipped) so edits validate live and simulate multi-file `terraform plan` waves with zero cloud credentials or spend.
- **Interactive mini-labs**: `count` index-shift vs `for_each`, console drift reconciliation, and `create_before_destroy` ordering.

## Run Locally

Serve from `/Users/ajaykt/ATGSystems/Visual-Courses`:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/visual-terraform-course/`.

## Rebuilding `wasm/terraform.wasm`

```bash
cd /Users/ajaykt/ATGSystems/Visual-Courses/terraform-wasm-build
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" ../visual-terraform-course/wasm/wasm_exec.js
GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" \
  -o ../visual-terraform-course/wasm/terraform.wasm .
```
