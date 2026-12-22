export const chaptersProd = [
  {
    n: "07",
    title: "Remote State & Workspaces",
    lessons: [
      {
        id: "remote-state",
        title: "Remote Backends & Locking (4 Clouds)",
        subtitle: "Store state remotely with locking and encryption across S3, GCS, Azure Storage, and OCI.",
        quiz: {
          q: "Why is state locking critical for shared CI/CD Terraform runs?",
          options: [
            "Prevents two concurrent terraform apply runs from corrupting tfstate simultaneously",
            "Encrypts provider binaries",
            "Disables drift detection"
          ],
          answer: 0,
          explain: "Concurrent writes to state cause split-brain resource tracking; backends acquire a lease/lock before modifying state."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Configure encrypted remote backends with locking across clouds",
            body: "Inspect backend blocks for AWS S3 (<code>use_lockfile = true</code>), GCP GCS, AzureRM Storage, and OCI Object Storage.",
            tabMode: "exclusive",
            runtimeTitle: "State Backends",
            runtimeBadge: "locked state",
            viz: [
              {
                type: "mem",
                title: "Remote Lock Support",
                items: [
                  { name: "S3 backend", type: "AWS", value: "use_lockfile = true + encrypt", state: "ok" },
                  { name: "GCS backend", type: "GCP", value: "native object versioning + lock", state: "ok" },
                  { name: "azurerm backend", type: "Azure", value: "blob lease locking", state: "ok" },
                  { name: "OCI S3-compat / http", type: "OCI", value: "remote object store + lock", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 0 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS S3",
                desc: "Modern S3 backend with native S3 lockfile and KMS encryption.",
                code: `terraform {
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "network/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}`
              },
              {
                name: "gcp.tf",
                role: "GCP GCS",
                desc: "GCS remote backend with prefix isolation.",
                code: `terraform {
  backend "gcs" {
    bucket = "acme-tfstate-prod"
    prefix = "network/state"
  }
}`
              },
              {
                name: "azure.tf",
                role: "Azure Blob",
                desc: "Azure Storage Account backend with container + key.",
                code: `terraform {
  backend "azurerm" {
    resource_group_name  = "rg-tfstate"
    storage_account_name = "acmetfstateprod"
    container_name       = "tfstate"
    key                  = "network.terraform.tfstate"
  }
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "OCI Object Storage S3-compatible remote backend.",
                code: `terraform {
  backend "s3" {
    bucket                      = "acme-tfstate-prod"
    key                         = "network/terraform.tfstate"
    region                      = "us-ashburn-1"
    skip_region_validation      = true
    skip_credentials_validation = true
    use_path_style              = true
  }
}`
              }
            ]
          }
        ]
      },
      {
        id: "env-layout",
        title: "Directory Isolation vs Workspaces",
        subtitle: "Keep dev, staging, and prod state files physically separated by folder or dedicated state keys.",
        quiz: {
          q: "Why do most production teams prefer separate environment folders (envs/dev, envs/prod) over CLI workspaces for prod?",
          options: [
            "Allows distinct IAM credentials, provider versions, and explicit PR diffs per environment",
            "CLI workspaces cannot store variables",
            "Folders merge dev and prod into one state file"
          ],
          answer: 0,
          explain: "Separate root folders isolate blast radius, permissions, and backend credentials cleanly between dev and prod."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Separate root directories share reusable modules with isolated state",
            body: "Each environment root holds tiny wiring (`main.tf`, `terraform.tfvars`, `backend`) calling shared versioned modules.",
            file: "env.tf",
            code: `variable "environment" { default = "prod" }

locals {
  state_key = "envs/\${var.environment}/platform.tfstate"
}

output "state_path" {
  value = local.state_key
}`,
            activeLines: [4, 7],
            runtimeTitle: "State Isolation",
            runtimeBadge: "envs/",
            viz: [
              {
                type: "mem",
                title: "Isolated State Keys",
                items: [
                  { name: "envs/dev", type: "low risk", value: "envs/dev/platform.tfstate", state: "ok" },
                  { name: "envs/prod", type: "restricted IAM", value: "envs/prod/platform.tfstate", state: "new" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + state_path = \"envs/prod/platform.tfstate\"\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "08",
    title: "Lifecycle Rules & Safety",
    lessons: [
      {
        id: "lifecycle",
        title: "create_before_destroy & prevent_destroy",
        subtitle: "Avoid downtime during replacements and block accidental deletion of stateful databases/buckets.",
        lab: { kind: "lifecycle" },
        quiz: {
          q: "When Terraform replaces a live resource (e.g., Launch Template or TLS Cert), what does create_before_destroy = true do?",
          options: [
            "Creates the new replacement resource first, swaps references, and then destroys the old one",
            "Skips creation altogether",
            "Prevents destroy forever"
          ],
          answer: 0,
          explain: "Default replacement destroys old first (causing downtime); create_before_destroy provisions the replacement before teardown."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Guard stateful storage with prevent_destroy and zero-downtime swaps with create_before_destroy",
            body: "Add <code>prevent_destroy = true</code> to databases and state buckets so even an accidental <code>terraform destroy</code> aborts safely.",
            file: "lifecycle.tf",
            code: `resource "aws_s3_bucket" "critical_logs" {
  bucket = "acme-audit-logs"
  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_launch_template" "app" {
  name_prefix = "app-"
  lifecycle {
    create_before_destroy = true
    ignore_changes        = [tags["LastRotated"]]
  }
}`,
            activeLines: [4, 11, 12],
            runtimeTitle: "Lifecycle Behavior",
            runtimeBadge: "lifecycle",
            viz: [
              {
                type: "mem",
                title: "Safety Rules",
                items: [
                  { name: "prevent_destroy", type: "audit_logs", value: "blocks destroy plans ✓", state: "ok" },
                  { name: "create_before_destroy", type: "launch_template", value: "new created → old deleted", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "replace-taint",
        title: "Targeted Replacement (-replace) & Triggers",
        subtitle: "Use terraform apply -replace=... and replace_triggered_by instead of deprecated terraform taint.",
        quiz: {
          q: "What modern CLI flag replaces deprecated terraform taint?",
          options: [
            "terraform apply -replace=aws_instance.app",
            "terraform state rm",
            "terraform destroy --target"
          ],
          answer: 0,
          explain: "-replace plans cleanly in a single reviewable apply without mutating shared remote state beforehand like taint did."
        },
        steps: [
          {
            tag: "CODE",
            title: "Trigger dependent replacements declaratively via replace_triggered_by",
            body: "When an upstream artifact or config version changes, <code>replace_triggered_by</code> replaces downstream resources cleanly.",
            file: "replace.tf",
            code: `resource "null_resource" "schema_version" {
  triggers = { version = "v2" }
}

resource "aws_ecs_service" "api" {
  name = "api-svc"
  lifecycle {
    replace_triggered_by = [null_resource.schema_version.id]
  }
}`,
            activeLines: [8],
            runtimeTitle: "Triggered Replacement",
            runtimeBadge: "replace_triggered_by",
            viz: [
              {
                type: "flow",
                title: "Cascade Trigger",
                nodes: [
                  { label: "schema_version changed", state: "active" },
                  { label: "-/+ ecs_service.api", state: "done" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "09",
    title: "Modules & Composition",
    lessons: [
      {
        id: "modules",
        title: "Calling & Versioning Reusable Modules",
        subtitle: "Encapsulate vetted cloud patterns once and pin exact Git tags or registry versions.",
        quiz: {
          q: "Why pin remote module sources with ?ref=v1.4.0 or version = \"~> 5.0\"?",
          options: [
            "Prevents upstream module updates on main branch from breaking prod environments unexpectedly",
            "Disables input variable type checking",
            "Runs modules inside a Docker container"
          ],
          answer: 0,
          explain: "Unpinned module refs pull arbitrary HEAD commits on next terraform init -upgrade."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Keep module interfaces narrow and explicit",
            body: "Modules encapsulate resources behind clean typed inputs (<code>variables.tf</code>) and minimal outputs (<code>outputs.tf</code>).",
            file: "modules.tf",
            code: `module "vpc" {
  source  = "./modules/network"
  cidr    = "10.50.0.0/16"
  azs     = ["us-east-1a", "us-east-1b"]
  env     = "prod"
}

output "vpc_ref" {
  value = "module.vpc planned"
}`,
            activeLines: [1, 2, 3],
            runtimeTitle: "Module Boundary",
            runtimeBadge: "module",
            viz: [
              {
                type: "mem",
                title: "Module Contract",
                items: [
                  { name: "source", type: "pinned", value: "./modules/network", state: "ok" },
                  { name: "inputs", type: "cidr, azs, env", value: "validated at boundary", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 0 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "module-composition",
        title: "Shallow Flat Composition vs Deep Nesting",
        subtitle: "Wire sibling modules at the root rather than nesting modules 5 levels deep.",
        quiz: {
          q: "Why avoid wrapping providers inside child modules or nesting modules 4+ levels deep?",
          options: [
            "Shallow composition keeps dependency graphs clear, simplifies targeted applies, and prevents orphan state issues",
            "Terraform allows at most 2 nested modules",
            "Nested modules cannot read variables"
          ],
          answer: 0,
          explain: "Compose network -> data -> app modules flatly in the root module and pass outputs explicitly between them."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Pass network outputs into cluster/app modules explicitly at root",
            body: "Flat composition keeps every resource easy to inspect, refactor with <code>moved</code>, and test independently.",
            file: "compose.tf",
            code: `module "network" {
  source = "./modules/network"
  cidr   = "10.60.0.0/16"
}

module "cluster" {
  source     = "./modules/cluster"
  network_id = module.network.id
}`,
            activeLines: [8],
            runtimeTitle: "Flat Composition",
            runtimeBadge: "root wiring",
            viz: [
              {
                type: "flow",
                title: "Explicit Output Wiring",
                nodes: [
                  { label: "module.network", state: "done" },
                  { label: "network_id → module.cluster", state: "active" }
                ]
              }
            ],
            stdout: "Plan: 0 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "10",
    title: "Policy, Preconditions & CI",
    lessons: [
      {
        id: "preconditions",
        title: "precondition, postcondition & check Blocks",
        subtitle: "Verify runtime cloud assumptions directly inside HCL instead of waiting for outages.",
        quiz: {
          q: "How does a check {} assertion failure differ from a lifecycle precondition failure?",
          options: [
            "check blocks emit warnings without aborting terraform apply, while preconditions fail the plan/apply",
            "check blocks delete the resource",
            "preconditions only run on destroy"
          ],
          answer: 0,
          explain: "Preconditions/postconditions block unsafe changes; check blocks report continuous compliance warnings cleanly."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Validate domain invariants directly inside lifecycle preconditions",
            body: "Notice how this WASM planner evaluates <code>precondition</code> conditions and aborts if an invariant fails!",
            file: "precondition.tf",
            code: `variable "replicas" { default = 3 }

resource "google_container_node_pool" "primary" {
  name       = "app-pool"
  node_count = var.replicas
  lifecycle {
    precondition {
      condition     = var.replicas >= 2
      error_message = "Production pools require at least 2 nodes for HA."
    }
  }
}`,
            activeLines: [7, 8, 9],
            runtimeTitle: "Invariant Gate",
            runtimeBadge: "precondition",
            viz: [
              {
                type: "mem",
                title: "Evaluated Condition",
                items: [
                  { name: "var.replicas >= 2", type: "3 >= 2", value: "true ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "policy-ci",
        title: "Formatting, tflint & Security Scanners",
        subtitle: "Enforce terraform fmt -check, tflint, and Trivy/Checkov in PR pipelines.",
        quiz: {
          q: "Which command verifies HCL formatting in CI without rewriting files?",
          options: [
            "terraform fmt -check -recursive",
            "terraform init -upgrade",
            "terraform apply -auto-approve"
          ],
          answer: 0,
          explain: "fmt -check exits non-zero if any .tf file differs from canonical HCL formatting."
        },
        steps: [
          {
            tag: "CODE",
            title: "Catch misconfigured public buckets or missing encryption before apply",
            body: "Static scanners analyze HCL plans for open <code>0.0.0.0/0</code> SSH rules, unencrypted disks, and missing audit logs.",
            file: "ci_gates.tf",
            code: `locals {
  ci_pipeline = ["terraform fmt -check -recursive", "terraform validate", "tflint", "trivy config ."]
}

output "ci_steps" {
  value = local.ci_pipeline
}`,
            activeLines: [2],
            runtimeTitle: "PR Gate Sequence",
            runtimeBadge: "static policy",
            viz: [
              {
                type: "flow",
                title: "CI Checks",
                nodes: [
                  { label: "fmt -check", state: "done" },
                  { label: "validate", state: "done" },
                  { label: "tflint + trivy", state: "active" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + ci_steps = [\"terraform fmt -check -recursive\", ...]\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "11",
    title: "Safe State Refactoring",
    lessons: [
      {
        id: "moved-blocks",
        title: "Zero-Downtime Renames with moved {}",
        subtitle: "Rename resources or migrate them into modules without destroying live cloud objects.",
        quiz: {
          q: "What happens if you rename resource \"aws_vpc\" \"old\" to \"main\" WITHOUT a moved block?",
          options: [
            "Terraform plans to DESTROY aws_vpc.old and CREATE aws_vpc.main—causing an outage!",
            "Terraform detects the rename automatically",
            "Terraform skips planning"
          ],
          answer: 0,
          explain: "Terraform identifies resources solely by their state address; moved {} tells Terraform to update the state key in place."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Declare moved { from = ... to = ... } in HCL for code-reviewed state moves",
            body: "Unlike manual CLI <code>terraform state mv</code>, <code>moved</code> blocks go through Git PR review and apply smoothly across every environment.",
            file: "moved.tf",
            code: `resource "aws_vpc" "core" {
  cidr_block = "10.0.0.0/16"
}

moved {
  from = aws_vpc.main
  to   = aws_vpc.core
}`,
            activeLines: [5, 6, 7],
            runtimeTitle: "In-Place State Move",
            runtimeBadge: "moved {}",
            viz: [
              {
                type: "ptr",
                title: "State Re-Keying",
                from: { name: "aws_vpc.main", type: "old address", value: "vpc-0a91f3" },
                to: { name: "aws_vpc.core", type: "new address", value: "same cloud ID (no destroy ✓)", changed: true }
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "import-removed",
        title: "Config-Driven import {} & removed {}",
        subtitle: "Adopt clickops resources into state or forget legacy resources safely without destroying them.",
        quiz: {
          q: "How do you stop managing a critical database in Terraform without deleting the database in the cloud?",
          options: [
            "Use removed { from = ... lifecycle { destroy = false } } (or terraform state rm)",
            "Delete the resource block from main.tf and run apply",
            "Run terraform destroy -target"
          ],
          answer: 0,
          explain: "Deleting a resource block alone tells Terraform to destroy the cloud resource! removed { lifecycle { destroy = false } } drops it from state cleanly."
        },
        steps: [
          {
            tag: "CODE",
            title: "Adopt existing cloud resources declaratively with import {}",
            body: "<code>import</code> + <code>terraform plan -generate-config-out=...</code> streamlines bringing manually created infra under IaC.",
            file: "import.tf",
            code: `import {
  to = google_storage_bucket.legacy
  id = "acme-legacy-archive"
}

resource "google_storage_bucket" "legacy" {
  name     = "acme-legacy-archive"
  location = "US"
}`,
            activeLines: [1, 2, 3],
            runtimeTitle: "Declarative Adoption",
            runtimeBadge: "import {}",
            viz: [
              {
                type: "flow",
                title: "Adopt Flow",
                nodes: [
                  { label: "existing bucket", state: "done" },
                  { label: "import { to, id }", state: "active" },
                  { label: "tracked in tfstate", state: "done" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "12",
    title: "Testing & CI/CD Workflows",
    lessons: [
      {
        id: "tf-test",
        title: "Native terraform test & Mock Providers",
        subtitle: "Run fast unit assertions on HCL modules in CI without provisioning real cloud accounts.",
        quiz: {
          q: "What extension do native Terraform test files use?",
          options: [
            ".tftest.hcl (with run {} blocks and assert {} checks)",
            ".tfspec.yaml",
            ".test.py"
          ],
          answer: 0,
          explain: "Terraform 1.6+ executes tests/*.tftest.hcl using command = plan and mock_provider {} for fast offline assertions."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Test variable math, CIDR ranges, and conditions via plan tests",
            body: "With <code>command = plan</code> + <code>mock_provider</code>, module tests run in seconds on every pull request.",
            file: "test_sample.tf",
            code: `variable "env" { default = "prod" }

locals {
  expected_cidr = cidrsubnet("10.0.0.0/16", 8, 1)
}

output "verified_cidr" {
  value = local.expected_cidr
}`,
            activeLines: [4, 7],
            runtimeTitle: "Plan Test Assertion",
            runtimeBadge: ".tftest.hcl",
            viz: [
              {
                type: "mem",
                title: "Test Assertion",
                items: [
                  { name: "verified_cidr", type: "assert", value: "10.0.1.0/24 ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + verified_cidr = \"10.0.1.0/24\"\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "ci-plan-apply",
        title: "PR Plan Reviews & Apply Approvals",
        subtitle: "Save speculative binary plans on PRs and apply the exact reviewed plan on merge.",
        quiz: {
          q: "Why run terraform apply tfplan using the saved plan file generated during review?",
          options: [
            "Guarantees only the exact reviewed changes execute—no unexpected drift sneaks in between plan and apply",
            "Skips remote state locking",
            "Deletes old tfstate backups"
          ],
          answer: 0,
          explain: "Passing -out=tfplan saves the checksummed plan graph so apply fails safely if live state changed in between."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Separate PR plan (read-only) from main branch apply (environment protected)",
            body: "Pair OIDC read-only roles on pull requests with protected environment approval gates for production applies.",
            file: "pipeline.tf",
            code: `locals {
  pr_cmd    = "terraform plan -out=tfplan -no-color"
  merge_cmd = "terraform apply tfplan"
}

output "workflow" {
  value = [local.pr_cmd, local.merge_cmd]
}`,
            activeLines: [2, 3],
            runtimeTitle: "CI/CD Promotion",
            runtimeBadge: "-out=tfplan",
            viz: [
              {
                type: "flow",
                title: "Safe Apply Gate",
                nodes: [
                  { label: "PR: plan -out=tfplan", state: "done" },
                  { label: "Human Review", state: "active" },
                  { label: "Main: apply tfplan", state: "done" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + workflow = [\"terraform plan -out=tfplan -no-color\", \"terraform apply tfplan\"]\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "13",
    title: "Multi-Region & Timeouts",
    lessons: [
      {
        id: "provider-aliases",
        title: "Multi-Region & Cross-Account Aliases",
        subtitle: "Target multiple regions (or compartments/projects) cleanly with provider alias blocks.",
        quiz: {
          q: "How do you bind a resource to a secondary aliased provider?",
          options: [
            "Pass provider = aws.west inside the resource or providers = { aws = aws.west } on a module",
            "Set region = ... inside every resource",
            "Copy main.tf twice"
          ],
          answer: 0,
          explain: "Aliased providers use alias = \"name\" and are referenced explicitly via provider = <provider>.<alias>."
        },
        steps: [
          {
            tag: "CODE",
            title: "Replicate buckets or certs across primary and DR regions",
            body: "Default provider runs without an alias; secondary regions declare <code>alias = \"dr\"</code>.",
            file: "multi_region.tf",
            code: `provider "aws" {
  region = "us-east-1"
}

provider "aws" {
  alias  = "dr"
  region = "us-west-2"
}

resource "aws_s3_bucket" "primary" {
  bucket = "acme-primary-east"
}

resource "aws_s3_bucket" "replica" {
  provider = aws.dr
  bucket   = "acme-replica-west"
}`,
            activeLines: [6, 15],
            runtimeTitle: "Provider Routing",
            runtimeBadge: "alias = dr",
            viz: [
              {
                type: "mem",
                title: "Target Regions",
                items: [
                  { name: "aws_s3_bucket.primary", type: "default", value: "us-east-1", state: "ok" },
                  { name: "aws_s3_bucket.replica", type: "aws.dr", value: "us-west-2", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "timeouts-retries",
        title: "Custom Resource timeouts {} & Resilience",
        subtitle: "Prevent premature failures on slow Kubernetes clusters, RDS databases, or OCI AD provisioning.",
        quiz: {
          q: "Where do you raise creation timeouts for slow resources like managed Kubernetes clusters?",
          options: [
            "Inside the resource's timeouts { create = \"45m\" delete = \"30m\" } block",
            "Inside variable defaults",
            "Inside outputs.tf"
          ],
          answer: 0,
          explain: "Most cloud providers support nested timeouts { create, update, delete } on long-running resources."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Configure realistic create/update/delete deadlines per resource",
            body: "Managed databases and Kubernetes control planes often need 20–45 minute creation timeouts so Terraform doesn't orphan resources mid-provision.",
            file: "timeouts.tf",
            code: `resource "azurerm_kubernetes_cluster" "aks" {
  name                = "aks-prod"
  location            = "eastus"
  resource_group_name = "rg-aks"
  dns_prefix          = "aksprod"
  timeouts {
    create = "45m"
    delete = "30m"
  }
}`,
            activeLines: [6, 7, 8],
            runtimeTitle: "Operation Deadlines",
            runtimeBadge: "timeouts {}",
            viz: [
              {
                type: "mem",
                title: "Configured Timeouts",
                items: [
                  { name: "create", type: "deadline", value: "45m", state: "ok" },
                  { name: "delete", type: "deadline", value: "30m", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
