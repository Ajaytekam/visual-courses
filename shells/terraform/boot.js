import { mountShell } from "../shared/shell-ui.js";

mountShell({
  id: "terraform",
  badge: "tf",
  title: "Terraform Interactive Shell",
  subtitle: "hcl/v2 + go-cty DAG WASM + vi/nano",
  courseDir: "visual-terraform-course",
  workerUrl: "./worker.js",
  defaultNewFile: "main.tf",
  banner:
    "Terraform Sandbox (hashicorp/hcl/v2 + go-cty WASM). Starter AWS main.tf preloaded.\nTry: terraform init && terraform plan && terraform apply && terraform state list",
  quickCommands: [
    "terraform init",
    "terraform validate",
    "terraform plan",
    "terraform apply",
    "terraform state list",
    "terraform output",
    "vi main.tf",
    "nano main.tf",
    "help"
  ],
  autocomplete: ["terraform", "tofu", "init", "validate", "fmt", "plan", "apply", "destroy", "state", "output"],
  lessonModules: [
    "../../visual-terraform-course/lessons-part1.js",
    "../../visual-terraform-course/lessons-part2.js",
    "../../visual-terraform-course/lessons-prod.js",
    "../../visual-terraform-course/lessons-eco.js",
    "../../visual-terraform-course/lessons-projects.js"
  ],
  runHint: () => "terraform init && terraform plan"
});
