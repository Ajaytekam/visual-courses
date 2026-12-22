export const chaptersPart1 = [
  {
    n: "01",
    title: "HCL & Multi-Cloud Providers",
    lessons: [
      {
        id: "hello",
        title: "Declarative IaC & Provider Blocks",
        subtitle: "Describe the desired end state in HCL across AWS, GCP, Azure, or OCI—Terraform computes the plan.",
        quiz: {
          q: "How does declarative HCL differ from an imperative shell script?",
          options: [
            "You declare the desired end state; Terraform compares it against state and creates/updates only what changed",
            "Terraform runs shell commands sequentially without tracking state",
            "HCL can only manage a single cloud provider per repository"
          ],
          answer: 0,
          explain: "Declarative configs describe what infrastructure should exist, making repeated runs idempotent."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Same Terraform workflow across AWS, GCP, Azure, and OCI",
            body: "Switch between the <code>aws.tf</code>, <code>gcp.tf</code>, <code>azure.tf</code>, and <code>oci.tf</code> tabs above and press <b>▶ Plan</b> to run live HCL2 parsing + DAG planning for any cloud provider.",
            tabMode: "exclusive",
            runtimeTitle: "Provider & Plan",
            runtimeBadge: "4 clouds",
            viz: [
              {
                type: "mem",
                title: "Same HCL Structure Everywhere",
                items: [
                  { name: "terraform {}", type: "versions", value: "required_providers", state: "ok" },
                  { name: "provider ...", type: "plugin", value: "aws / google / azurerm / oci", state: "new" },
                  { name: "resource ...", type: "desired", value: "object storage / network", state: "ok" }
                ]
              }
            ],
            stdout: "# Select any provider tab and click ▶ Plan\nPlan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS",
                desc: "AWS provider setup + S3 bucket with default tags.",
                code: `terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

provider "aws" {
  region = "us-east-1"
}

resource "aws_s3_bucket" "artifacts" {
  bucket = "acme-artifacts-prod"
  tags   = { env = "prod", managed_by = "terraform" }
}`
              },
              {
                name: "gcp.tf",
                role: "GCP",
                desc: "Google Cloud provider setup + GCS bucket in US multi-region.",
                code: `terraform {
  required_providers {
    google = { source = "hashicorp/google", version = "~> 6.0" }
  }
}

provider "google" {
  project = "acme-platform-prod"
  region  = "us-central1"
}

resource "google_storage_bucket" "artifacts" {
  name     = "acme-artifacts-prod"
  location = "US"
  labels   = { env = "prod", managed_by = "terraform" }
}`
              },
              {
                name: "azure.tf",
                role: "Azure",
                desc: "AzureRM provider (requires features {}) + Resource Group + Storage Account.",
                code: `terraform {
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
}

provider "azurerm" {
  features {}
}

resource "azurerm_resource_group" "main" {
  name     = "rg-acme-prod"
  location = "eastus"
}

resource "azurerm_storage_account" "artifacts" {
  name                     = "acmeartifactsprod"
  resource_group_name      = azurerm_resource_group.main.name
  location                 = azurerm_resource_group.main.location
  account_tier             = "Standard"
  account_replication_type = "LRS"
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "Oracle Cloud Infrastructure provider + Object Storage bucket.",
                code: `terraform {
  required_providers {
    oci = { source = "oracle/oci", version = "~> 6.0" }
  }
}

provider "oci" {
  region = "us-ashburn-1"
}

resource "oci_objectstorage_bucket" "artifacts" {
  compartment_id = "ocid1.compartment.oc1..example"
  namespace      = "acme-ns"
  name           = "acme-artifacts-prod"
  access_type    = "NoPublicAccess"
}`
              }
            ]
          }
        ]
      },
      {
        id: "required-providers",
        title: "Version Pinning & .terraform.lock.hcl",
        subtitle: "Pin Terraform CLI and provider version ranges (~>) and commit lockfiles for reproducible runs.",
        quiz: {
          q: "Why should teams commit .terraform.lock.hcl to Git?",
          options: [
            "Locks exact provider binary versions & checksums so CI and teammates get identical plugins",
            "Stores AWS/GCP secret credentials",
            "Caches cloud state inside Git"
          ],
          answer: 0,
          explain: "While main.tf holds flexible ~> constraints, .terraform.lock.hcl pins exact verified SHA-256 provider binaries."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use ~> pessimistic constraints in terraform {} and commit lockfiles",
            body: "<code>~&gt; 5.60</code> allows safe patch updates (<code>5.60.x</code> or <code>5.x</code> depending on segments) while blocking breaking major upgrades.",
            file: "versions.tf",
            code: `terraform {
  required_version = ">= 1.9, < 2.0"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 5.60" }
    google  = { source = "hashicorp/google", version = "~> 6.10" }
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.5" }
    oci     = { source = "oracle/oci", version = "~> 6.20" }
  }
}

locals {
  pinned_clouds = ["aws", "gcp", "azure", "oci"]
}

output "supported_clouds" {
  value = local.pinned_clouds
}`,
            activeLines: [2, 4, 5, 6, 7],
            runtimeTitle: "Provider Lock Matrix",
            runtimeBadge: "lockfile",
            viz: [
              {
                type: "map",
                title: "Pinned Sources",
                entries: [
                  { k: "hashicorp/aws", v: "~> 5.60", state: "ok" },
                  { k: "hashicorp/google", v: "~> 6.10", state: "ok" },
                  { k: "hashicorp/azurerm", v: "~> 4.5", state: "ok" },
                  { k: "oracle/oci", v: "~> 6.20", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 0 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "auth-oidc",
        title: "Cloud Auth Without Static Secrets",
        subtitle: "Use OIDC, Workload Identity, Federated Credentials, and OCI Instance Principals instead of long-lived keys.",
        quiz: {
          q: "Why avoid hardcoding AWS access keys or GCP service account JSON files in provider blocks?",
          options: [
            "Static secrets leak into Git/tfstate; short-lived OIDC tokens expire automatically per CI job",
            "Terraform syntax forbids access_key fields",
            "OIDC skips IAM permissions"
          ],
          answer: 0,
          explain: "Workload identity / OIDC lets GitHub Actions or cloud VMs exchange short-lived signed tokens for temporary scoped credentials."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Configure role/impersonation cleanly without static secret keys",
            body: "Leave credential secrets out of HCL. Configure regional targets and role/impersonation metadata via variables or environment.",
            file: "auth.tf",
            code: `variable "aws_role_arn" {
  type    = string
  default = "arn:aws:iam::123456789012:role/ci-deployer"
}

provider "aws" {
  region = "us-east-1"
  assume_role {
    role_arn     = var.aws_role_arn
    session_name = "terraform-ci"
  }
}

resource "aws_caller_identity_marker" "example" {
  role = var.aws_role_arn
}`,
            activeLines: [8, 9, 10],
            runtimeTitle: "Short-Lived Identity",
            runtimeBadge: "OIDC / STS",
            viz: [
              {
                type: "flow",
                title: "Credential Exchange",
                nodes: [
                  { label: "CI OIDC JWT", state: "done" },
                  { label: "STS AssumeRole", state: "active" },
                  { label: "15m temp token", state: "done" }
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
    n: "02",
    title: "Resources, Data Sources & DAG",
    lessons: [
      {
        id: "resources",
        title: "Resources & Implicit Dependency Graph",
        subtitle: "Referencing another resource's attribute automatically wires the execution order.",
        quiz: {
          q: "In Terraform, when resource B uses vpc_id = aws_vpc.main.id, what happens automatically?",
          options: [
            "Terraform builds a DAG edge so aws_vpc.main is created before B (and destroyed after B)",
            "Terraform fails unless depends_on = [aws_vpc.main] is also written",
            "Both resources run concurrently anyway"
          ],
          answer: 0,
          explain: "Attribute references create implicit dependency edges in Terraform's Directed Acyclic Graph (DAG)."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Wave ordering comes directly from attribute references",
            body: "Click <b>▶ Plan</b>: notice Wave 1 creates <code>aws_vpc.main</code>, and Wave 2 creates both <code>aws_subnet.web</code> and <code>aws_internet_gateway.igw</code> in parallel!",
            file: "dag.tf",
            code: `resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
}

resource "aws_subnet" "web" {
  vpc_id     = aws_vpc.main.id
  cidr_block = cidrsubnet("10.0.0.0/16", 8, 1)
}

resource "aws_internet_gateway" "igw" {
  vpc_id = aws_vpc.main.id
}`,
            activeLines: [6, 11],
            runtimeTitle: "Execution Waves",
            runtimeBadge: "implicit DAG",
            viz: [
              {
                type: "lanes",
                title: "Parallel Apply Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "aws_vpc.main", tone: "a" }] },
                  { name: "Wave 2", blocks: [{ label: "aws_subnet.web", tone: "b" }, { label: "aws_internet_gateway.igw", tone: "b" }] }
                ]
              }
            ],
            stdout: "Plan: 3 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "data-sources",
        title: "Reading Existing Cloud Info with data",
        subtitle: "Query shared VPCs, latest AMIs, or caller identity without taking ownership.",
        quiz: {
          q: "What is the key difference between a data block and a resource block?",
          options: [
            "data reads existing infrastructure read-only; resource creates, updates, and destroys managed objects",
            "data blocks bypass providers",
            "data blocks always write to S3"
          ],
          answer: 0,
          explain: "Destroying a Terraform stack never deletes resources referenced solely via data blocks."
        },
        steps: [
          {
            tag: "CODE",
            title: "Use data sources to look up caller/project metadata dynamically",
            body: "<code>data</code> sources start with <code>data.&lt;TYPE&gt;.&lt;NAME&gt;</code> and plug cleanly into <code>resource</code> attributes.",
            file: "data.tf",
            code: `data "aws_availability_zones" "available" {
  state = "available"
}

resource "aws_subnet" "primary" {
  cidr_block        = "10.0.1.0/24"
  availability_zone = data.aws_availability_zones.available.names[0]
}`,
            activeLines: [1, 7],
            runtimeTitle: "Read + Create DAG",
            runtimeBadge: "data.",
            viz: [
              {
                type: "flow",
                title: "Plan Graph",
                nodes: [
                  { label: "<= data.aws_availability_zones", state: "done" },
                  { label: "+ aws_subnet.primary", state: "active" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "depends-on",
        title: "Explicit depends_on (When Hidden Ordering Exists)",
        subtitle: "Use depends_on sparingly for side-effect ordering such as IAM policies needed before compute starts.",
        quiz: {
          q: "When should you add an explicit depends_on meta-argument?",
          options: [
            "Only when a resource relies on hidden behavior of another resource without referencing any of its attributes",
            "On every single resource in main.tf",
            "Instead of using variables"
          ],
          answer: 0,
          explain: "Overusing depends_on slows parallel applies and hides data flow; reserve it for non-attribute dependencies like IAM policy propagation."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Wait on IAM policy readiness before starting dependent services",
            body: "Notice <code>aws_instance.worker</code> does not reference <code>aws_iam_role_policy.logs</code> directly, so <code>depends_on</code> forces Wave 2 ordering.",
            file: "depends.tf",
            code: `resource "aws_iam_role_policy" "logs" {
  name = "allow-logs"
}

resource "aws_instance" "worker" {
  instance_type = "t3.micro"
  depends_on    = [aws_iam_role_policy.logs]
}`,
            activeLines: [7],
            runtimeTitle: "Hidden Edge Ordered",
            runtimeBadge: "depends_on",
            viz: [
              {
                type: "flow",
                title: "Enforced Order",
                nodes: [
                  { label: "aws_iam_role_policy.logs", state: "done" },
                  { label: "aws_instance.worker", state: "active" }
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
    n: "03",
    title: "Variables, Locals & Functions",
    lessons: [
      {
        id: "variables",
        title: "Typed Variables, validation & .tfvars",
        subtitle: "Enforce variable types, default values, and custom input validation rules early.",
        quiz: {
          q: "Where do variable validation {} blocks run?",
          options: [
            "Early during terraform validate and plan before cloud API calls modify infrastructure",
            "Only after terraform apply finishes",
            "Only inside Terraform Cloud"
          ],
          answer: 0,
          explain: "Variable validation catches invalid environments, CIDR blocks, or names immediately at plan time."
        },
        steps: [
          {
            tag: "CODE",
            title: "Constrain inputs with type = object(...) and validation blocks",
            body: "Pair strict input types with descriptive errors so misconfigured <code>.tfvars</code> fail immediately.",
            file: "vars.tf",
            code: `variable "env" {
  type    = string
  default = "staging"
  validation {
    condition     = contains(["dev", "staging", "prod"], var.env)
    error_message = "env must be dev, staging, or prod."
  }
}

resource "google_pubsub_topic" "events" {
  name   = "events-\${var.env}"
  labels = { environment = var.env }
}`,
            activeLines: [2, 4, 5, 11],
            runtimeTitle: "Input Validation",
            runtimeBadge: "variable",
            viz: [
              {
                type: "mem",
                title: "Evaluated Inputs",
                items: [
                  { name: "var.env", type: "string", value: "\"staging\" ✓", state: "ok" },
                  { name: "topic.name", type: "interpolated", value: "\"events-staging\"", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "locals-outputs",
        title: "Locals, Outputs & sensitive = true",
        subtitle: "Compute shared tags and naming once in locals; mark secrets sensitive in outputs.",
        quiz: {
          q: "What does sensitive = true on an output block do?",
          options: [
            "Redacts the value in CLI plan/apply output (though it still resides in terraform.tfstate)",
            "Encrypts terraform.tfstate automatically",
            "Deletes the secret after apply"
          ],
          answer: 0,
          explain: "sensitive = true prevents accidental shoulder-surfing or CI log leaks, while remote state encryption protects state at rest."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Centralize common tags and naming in locals",
            body: "Using <code>locals</code> avoids repeating <code>\"\${var.project}-\${var.env}\"</code> and <code>merge(var.tags, ...)</code> across every resource.",
            file: "locals.tf",
            code: `variable "app" { default = "billing" }
variable "env" { default = "prod" }

locals {
  prefix      = "\${var.app}-\${var.env}"
  common_tags = { app = var.app, env = var.env, managed_by = "terraform" }
}

resource "azurerm_resource_group" "app" {
  name     = "rg-\${local.prefix}"
  location = "eastus"
  tags     = local.common_tags
}

output "resource_group" {
  value = "rg-\${local.prefix}"
}`,
            activeLines: [5, 6, 10, 12],
            runtimeTitle: "Computed Locals",
            runtimeBadge: "locals + output",
            viz: [
              {
                type: "map",
                title: "Evaluated Symbols",
                entries: [
                  { k: "local.prefix", v: "\"billing-prod\"", state: "new" },
                  { k: "rg.name", v: "\"rg-billing-prod\"", state: "ok" },
                  { k: "output.resource_group", v: "\"rg-billing-prod\"", state: "ok" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "functions-cidr",
        title: "Built-In Functions (cidrsubnet, merge, lookup)",
        subtitle: "Compute non-overlapping subnets and merge tags cleanly in HCL using cty functions.",
        quiz: {
          q: "What does cidrsubnet(\"10.0.0.0/16\", 8, 3) return?",
          options: [
            "\"10.0.3.0/24\" (extends /16 by 8 bits to /24 and selects subnet #3)",
            "\"10.0.0.3/16\"",
            "\"10.3.0.0/24\""
          ],
          answer: 0,
          explain: "cidrsubnet(prefix, newbits, netnum) adds newbits to the prefix mask (16+8=24) and indexes the netnum-th subnet."
        },
        steps: [
          {
            tag: "CODE",
            title: "Calculate subnet CIDRs dynamically—try editing netnums and clicking ▶ Plan!",
            body: "<code>cidrsubnet</code> guarantees subnets carve cleanly out of your VPC/VNet/VCN CIDR without hand-computed mask mistakes.",
            file: "functions.tf",
            code: `variable "vpc_cidr" { default = "10.20.0.0/16" }

locals {
  public_cidrs  = [cidrsubnet(var.vpc_cidr, 8, 1), cidrsubnet(var.vpc_cidr, 8, 2)]
  private_cidrs = [cidrsubnet(var.vpc_cidr, 8, 11), cidrsubnet(var.vpc_cidr, 8, 12)]
  tags          = merge({ team = "platform" }, { tier = "network" })
}

output "public_subnets" { value = local.public_cidrs }
output "private_subnets" { value = local.private_cidrs }`,
            activeLines: [4, 5, 6],
            runtimeTitle: "CIDR Math",
            runtimeBadge: "cidrsubnet",
            viz: [
              {
                type: "mem",
                title: "Evaluated CIDRs",
                items: [
                  { name: "public_cidrs", type: "/24", value: "[\"10.20.1.0/24\", \"10.20.2.0/24\"]", state: "ok" },
                  { name: "private_cidrs", type: "/24", value: "[\"10.20.11.0/24\", \"10.20.12.0/24\"]", state: "new" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + public_subnets = [\"10.20.1.0/24\", \"10.20.2.0/24\"]\n  + private_subnets = [\"10.20.11.0/24\", \"10.20.12.0/24\"]\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "count-vs-foreach",
        title: "count Index-Shift Trap vs for_each",
        subtitle: "Why removing an element from the middle of a count list destroys & recreates downstream resources.",
        lab: { kind: "foreach" },
        quiz: {
          q: "Why prefer for_each = toset(var.items) over count = length(var.items) for named infrastructure?",
          options: [
            "for_each keys instances by stable string keys, so removing one item doesn't shift indices and replace siblings",
            "count cannot create more than 3 resources",
            "for_each skips state storage"
          ],
          answer: 0,
          explain: "With count, removing index [0] renumbers [1] -> [0], causing Terraform to destroy and recreate remaining resources!"
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Use for_each keys so removing \"dev\" leaves \"prod\" untouched",
            body: "<code>for_each</code> addresses instances as <code>aws_subnet.tier[\"web\"]</code> instead of <code>[0]</code>, <code>[1]</code>. Click the Live Lab toggle to inspect index shifting!",
            callout: {
              tone: "warn",
              title: "count index-shift hazard",
              text: "Reserve count purely for conditional 0-or-1 toggles (count = var.enabled ? 1 : 0). Use for_each for collections."
            },
            file: "foreach.tf",
            code: `variable "zones" {
  default = {
    a = "10.0.1.0/24"
    b = "10.0.2.0/24"
  }
}

resource "aws_subnet" "app" {
  for_each   = var.zones
  cidr_block = each.value
  tags       = { zone = each.key }
}`,
            activeLines: [9, 10, 11],
            okLines: [9],
            runtimeTitle: "Stable Instance Addresses",
            runtimeBadge: "for_each",
            viz: [
              {
                type: "slice",
                title: "Keyed Instances",
                headers: [{ name: "aws_subnet.app", kind: "for_each", ptr: "each.key", len: "2", cap: "stable ✓", tone: "ok" }],
                arrayLabel: "state addresses",
                cells: [
                  { idx: "\"a\"", val: "10.0.1.0/24", state: "ok" },
                  { idx: "\"b\"", val: "10.0.2.0/24", state: "ok" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
