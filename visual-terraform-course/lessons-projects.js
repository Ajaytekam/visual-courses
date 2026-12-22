export const chaptersProjects = [
  {
    n: "16",
    title: "5 Multi-Cloud Infrastructure Projects",
    lessons: [
      {
        id: "proj-aws",
        title: "Project 1 (AWS): VPC, Subnets, SG & EC2",
        subtitle: "Multi-file AWS stack with cidrsubnet() for_each subnets, standalone SG rules, and outputs.",
        quiz: {
          q: "In Project 1, why does aws_instance.app land in Wave 3 after aws_vpc and aws_subnet?",
          options: [
            "app references aws_subnet.app[\"a\"].id which itself references aws_vpc.main.id",
            "Alphabetical sorting of file names",
            "EC2 instances always run last regardless of references"
          ],
          answer: 0,
          explain: "Implicit attribute dependencies chain aws_vpc -> aws_subnet -> aws_instance automatically."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Multi-file AWS architecture wired across variables, main, and outputs",
            body: "Browse <code>main.tf</code>, <code>variables.tf</code>, <code>outputs.tf</code>, and <code>structure</code>. Clicking <b>▶ Plan</b> evaluates all <code>.tf</code> files together in browser WASM!",
            runtimeTitle: "AWS DAG Waves",
            runtimeBadge: "AWS project",
            viz: [
              {
                type: "lanes",
                title: "Execution Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "aws_vpc.main", tone: "a" }, { label: "aws_security_group.web", tone: "a" }] },
                  { name: "Wave 2", blocks: [{ label: "aws_subnet.app[a,b]", tone: "b" }, { label: "sg_rule.https", tone: "b" }] },
                  { name: "Wave 3", blocks: [{ label: "aws_instance.app", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Plan: 5 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "main.tf",
                role: "resources",
                desc: "Core AWS VPC, multi-AZ subnets via for_each + cidrsubnet, security group, HTTPS rule, and EC2 node.",
                code: `provider "aws" {
  region = var.region
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  tags                 = { Name = "\${var.project}-vpc" }
}

resource "aws_subnet" "app" {
  for_each   = { a = 1, b = 2 }
  vpc_id     = aws_vpc.main.id
  cidr_block = cidrsubnet(var.vpc_cidr, 8, each.value)
  tags       = { Name = "\${var.project}-subnet-\${each.key}" }
}

resource "aws_security_group" "web" {
  name        = "\${var.project}-web-sg"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.web.id
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}

resource "aws_instance" "app" {
  ami           = "ami-0c55b159cbfafe1f0"
  instance_type = "t4g.small"
  subnet_id     = aws_subnet.app["a"].id
  vpc_security_group_ids = [aws_security_group.web.id]
}`
              },
              {
                name: "variables.tf",
                role: "inputs",
                desc: "Typed input parameters for AWS region, project name, and VPC CIDR.",
                code: `variable "region" {
  type    = string
  default = "us-east-1"
}

variable "project" {
  type    = string
  default = "acme-aws"
}

variable "vpc_cidr" {
  type    = string
  default = "10.10.0.0/16"
}`
              },
              {
                name: "outputs.tf",
                role: "outputs",
                desc: "Exports calculated CIDR blocks and dynamic resource IDs.",
                code: `output "subnet_cidrs" {
  value = [cidrsubnet(var.vpc_cidr, 8, 1), cidrsubnet(var.vpc_cidr, 8, 2)]
}

output "vpc_id" {
  value = aws_vpc.main.id
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "AWS project directory layout.",
                code: `# Project 1 — AWS Multi-File Network & Compute Stack
aws-vpc-app/
├── main.tf          # VPC, subnets, SG, HTTPS rule, EC2 instance
├── variables.tf     # Region, project, CIDR inputs
└── outputs.tf       # Computed subnet CIDRs & VPC ID`
              }
            ]
          }
        ]
      },
      {
        id: "proj-gcp",
        title: "Project 2 (GCP): VPC, Firewall, Service Account & VM",
        subtitle: "Custom-mode GCP VPC with regional subnetwork, least-privilege IAM, and compute instance.",
        quiz: {
          q: "In GCP, how do firewall rules target specific Compute Engine VMs cleanly?",
          options: [
            "Using network tags (target_tags) or dedicated Service Accounts",
            "Attaching rules directly to an AWS security group",
            "By hardcoding internal ephemeral IPs"
          ],
          answer: 0,
          explain: "GCP firewalls apply at VPC level and scope down using target_tags or target_service_accounts."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Plan a clean GCP custom VPC + Compute stack",
            body: "Click <b>▶ Plan</b> to evaluate <code>main.tf</code>, <code>variables.tf</code>, and <code>outputs.tf</code> together.",
            runtimeTitle: "GCP DAG Waves",
            runtimeBadge: "GCP project",
            viz: [
              {
                type: "lanes",
                title: "Execution Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "compute_network", tone: "a" }, { label: "service_account", tone: "a" }] },
                  { name: "Wave 2", blocks: [{ label: "subnetwork", tone: "b" }, { label: "firewall", tone: "b" }] },
                  { name: "Wave 3", blocks: [{ label: "compute_instance", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Plan: 5 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "main.tf",
                role: "resources",
                desc: "GCP custom VPC, regional subnetwork, firewall rule, service account, and Compute instance.",
                code: `provider "google" {
  project = var.project_id
  region  = var.region
}

resource "google_compute_network" "vpc" {
  name                    = "\${var.name}-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "app" {
  name          = "\${var.name}-subnet"
  ip_cidr_range = cidrsubnet(var.cidr, 8, 1)
  region        = var.region
  network       = google_compute_network.vpc.id
}

resource "google_compute_firewall" "https" {
  name          = "\${var.name}-allow-https"
  network       = google_compute_network.vpc.id
  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["https-app"]
  allow {
    protocol = "tcp"
    ports    = ["443"]
  }
}

resource "google_service_account" "app" {
  account_id   = "\${var.name}-sa"
  display_name = "Application VM Identity"
}

resource "google_compute_instance" "app" {
  name         = "\${var.name}-vm"
  machine_type = "e2-small"
  zone         = "\${var.region}-a"
  tags         = ["https-app"]
  network_interface {
    subnetwork = google_compute_subnetwork.app.id
  }
  service_account {
    email  = google_service_account.app.email
    scopes = ["cloud-platform"]
  }
}`
              },
              {
                name: "variables.tf",
                role: "inputs",
                desc: "GCP project ID, region, name prefix, and subnet base CIDR.",
                code: `variable "project_id" { default = "acme-gcp-prod" }
variable "region" { default = "us-central1" }
variable "name" { default = "platform" }
variable "cidr" { default = "10.20.0.0/16" }`
              },
              {
                name: "outputs.tf",
                role: "outputs",
                desc: "Exposes computed GCP subnetwork CIDR.",
                code: `output "subnet_cidr" {
  value = cidrsubnet(var.cidr, 8, 1)
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "GCP project layout.",
                code: `# Project 2 — GCP Custom VPC & Compute Stack
gcp-vpc-app/
├── main.tf          # VPC, subnetwork, firewall, service account, VM
├── variables.tf     # Project ID, region, CIDR
└── outputs.tf       # Computed subnet range`
              }
            ]
          }
        ]
      },
      {
        id: "proj-azure",
        title: "Project 3 (Azure): Resource Group, VNet, NSG & Storage",
        subtitle: "Idiomatic AzureRM stack tying every resource to a single Resource Group and NSG association.",
        quiz: {
          q: "What special nested block is required inside provider \"azurerm\" {}?",
          options: [
            "features {} (even when empty)",
            "assume_role {}",
            "tenancy_ocid {}"
          ],
          answer: 0,
          explain: "AzureRM v2/v3/v4 requires a features {} block inside provider \"azurerm\" to configure deletion/recovery policies."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Plan an Azure Resource Group, VNet, Subnet, NSG, and Storage Account",
            body: "Click <b>▶ Plan</b> to trace how <code>azurerm_resource_group.core</code> unlocks Wave 2 networking and storage.",
            runtimeTitle: "Azure DAG Waves",
            runtimeBadge: "Azure project",
            viz: [
              {
                type: "lanes",
                title: "Execution Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "resource_group", tone: "a" }] },
                  { name: "Wave 2", blocks: [{ label: "virtual_network", tone: "b" }, { label: "nsg", tone: "b" }, { label: "storage_account", tone: "b" }] },
                  { name: "Wave 3", blocks: [{ label: "subnet", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Plan: 5 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "main.tf",
                role: "resources",
                desc: "Azure Resource Group, VNet, Subnet, Network Security Group, and private Storage Account.",
                code: `provider "azurerm" {
  features {}
}

resource "azurerm_resource_group" "core" {
  name     = "rg-\${var.prefix}"
  location = var.location
}

resource "azurerm_virtual_network" "vnet" {
  name                = "vnet-\${var.prefix}"
  address_space       = [var.vnet_cidr]
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
}

resource "azurerm_subnet" "app" {
  name                 = "snet-app"
  resource_group_name  = azurerm_resource_group.core.name
  virtual_network_name = azurerm_virtual_network.vnet.name
  address_prefixes     = [cidrsubnet(var.vnet_cidr, 8, 1)]
}

resource "azurerm_network_security_group" "app" {
  name                = "nsg-\${var.prefix}"
  location            = azurerm_resource_group.core.location
  resource_group_name = azurerm_resource_group.core.name
}

resource "azurerm_storage_account" "app" {
  name                            = "stacmeprod001"
  resource_group_name             = azurerm_resource_group.core.name
  location                        = azurerm_resource_group.core.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  min_tls_version                 = "TLS1_2"
  allow_nested_items_to_be_public = false
}`
              },
              {
                name: "variables.tf",
                role: "inputs",
                desc: "Azure location, naming prefix, and VNet CIDR.",
                code: `variable "prefix" { default = "acme-prod" }
variable "location" { default = "eastus" }
variable "vnet_cidr" { default = "10.30.0.0/16" }`
              },
              {
                name: "outputs.tf",
                role: "outputs",
                desc: "Exports calculated subnet address prefix.",
                code: `output "subnet_prefix" {
  value = cidrsubnet(var.vnet_cidr, 8, 1)
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Azure project layout.",
                code: `# Project 3 — Azure VNet, NSG & Storage Stack
azure-vnet-app/
├── main.tf          # RG, VNet, Subnet, NSG, Storage Account
├── variables.tf     # Prefix, location, VNet CIDR
└── outputs.tf       # Computed subnet prefix`
              }
            ]
          }
        ]
      },
      {
        id: "proj-oci",
        title: "Project 4 (OCI): VCN, Subnet, Security List & Bucket",
        subtitle: "Oracle Cloud Infrastructure compartment stack with VCN, private subnet, security list, and bucket.",
        quiz: {
          q: "What top-level identifier must almost every OCI resource specify?",
          options: [
            "compartment_id (or compartment_ocid)",
            "subscription_id",
            "account_alias"
          ],
          answer: 0,
          explain: "OCI organizes resources logically inside hierarchical Compartments, referenced by OCID."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Plan an OCI VCN, Security List, Subnet, Compute, and Object Bucket",
            body: "Click <b>▶ Plan</b> to verify the multi-wave OCI DAG and computed CIDR ranges.",
            runtimeTitle: "OCI DAG Waves",
            runtimeBadge: "OCI project",
            viz: [
              {
                type: "lanes",
                title: "Execution Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "oci_core_vcn.main", tone: "a" }, { label: "oci_objectstorage_bucket", tone: "a" }] },
                  { name: "Wave 2", blocks: [{ label: "oci_core_security_list", tone: "b" }] },
                  { name: "Wave 3", blocks: [{ label: "oci_core_subnet.app", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Plan: 4 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "main.tf",
                role: "resources",
                desc: "OCI VCN, Security List, private Subnet, and Object Storage Bucket.",
                code: `provider "oci" {
  region = var.region
}

resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  cidr_blocks    = [var.vcn_cidr]
  display_name   = "\${var.name}-vcn"
  dns_label      = "acmevcn"
}

resource "oci_core_security_list" "app" {
  compartment_id = var.compartment_id
  vcn_id         = oci_core_vcn.main.id
  display_name   = "\${var.name}-seclist"
  ingress_security_rules {
    protocol = "6"
    source   = "0.0.0.0/0"
    tcp_options {
      min = 443
      max = 443
    }
  }
}

resource "oci_core_subnet" "app" {
  compartment_id             = var.compartment_id
  vcn_id                     = oci_core_vcn.main.id
  cidr_block                 = cidrsubnet(var.vcn_cidr, 8, 1)
  display_name               = "\${var.name}-private"
  prohibit_public_ip_on_vnic = true
  security_list_ids          = [oci_core_security_list.app.id]
}

resource "oci_objectstorage_bucket" "logs" {
  compartment_id = var.compartment_id
  namespace      = var.namespace
  name           = "\${var.name}-logs"
  access_type    = "NoPublicAccess"
}`
              },
              {
                name: "variables.tf",
                role: "inputs",
                desc: "OCI compartment OCID, region, namespace, and VCN CIDR.",
                code: `variable "region" { default = "us-ashburn-1" }
variable "compartment_id" { default = "ocid1.compartment.oc1..example" }
variable "namespace" { default = "acme-ns" }
variable "name" { default = "prod" }
variable "vcn_cidr" { default = "10.40.0.0/16" }`
              },
              {
                name: "outputs.tf",
                role: "outputs",
                desc: "Exports computed OCI subnet CIDR.",
                code: `output "private_subnet_cidr" {
  value = cidrsubnet(var.vcn_cidr, 8, 1)
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "OCI project layout.",
                code: `# Project 4 — OCI VCN, Subnet & Object Storage Stack
oci-vcn-app/
├── main.tf          # VCN, Security List, Private Subnet, Bucket
├── variables.tf     # Region, compartment OCID, namespace, CIDR
└── outputs.tf       # Private subnet CIDR`
              }
            ]
          }
        ]
      },
      {
        id: "proj-module",
        title: "Project 5 (Multi-Env): tfvars + Reusable Pattern",
        subtitle: "Drive dev and prod configurations from terraform.tfvars with strict variable validation.",
        quiz: {
          q: "What happens if terraform.tfvars supplies a value failing a variable validation {} block?",
          options: [
            "terraform plan aborts with the validation error_message before proposing any changes",
            "Terraform silently falls back to the default value",
            "It warns only during destroy"
          ],
          answer: 0,
          explain: "Input validations guard every apply and catch invalid .tfvars values immediately."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Separate variables, locals, tfvars overrides, resources, and outputs",
            body: "Try editing <code>terraform.tfvars</code> (for example switching <code>env = \"dev\"</code> or changing <code>base_cidr</code>) and click <b>▶ Plan</b>!",
            runtimeTitle: "Multi-File Overrides",
            runtimeBadge: ".tfvars",
            viz: [
              {
                type: "mem",
                title: "Evaluated with terraform.tfvars",
                items: [
                  { name: "var.env", type: "from .tfvars", value: "\"prod\"", state: "new" },
                  { name: "local.cidrs", type: "for_each", value: "[\"10.90.1.0/24\", \"10.90.2.0/24\"]", state: "ok" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "main.tf",
                role: "resources",
                desc: "Uses locals & validated variables overridden by terraform.tfvars.",
                code: `locals {
  tiers = {
    web = 1
    app = 2
  }
  common_tags = {
    project    = var.project
    env        = var.env
    managed_by = "terraform"
  }
}

resource "aws_vpc" "core" {
  cidr_block = var.base_cidr
  tags       = local.common_tags
}

resource "aws_subnet" "tiers" {
  for_each   = local.tiers
  vpc_id     = aws_vpc.core.id
  cidr_block = cidrsubnet(var.base_cidr, 8, each.value)
  tags       = merge(local.common_tags, { tier = each.key })
}`
              },
              {
                name: "variables.tf",
                role: "schema",
                desc: "Defines project, env, and base_cidr contracts with defaults.",
                code: `variable "project" {
  type    = string
  default = "core"
}

variable "env" {
  type    = string
  default = "dev"
}

variable "base_cidr" {
  type    = string
  default = "10.0.0.0/16"
}`
              },
              {
                name: "terraform.tfvars",
                role: "overrides",
                desc: "Production environment values overriding variables.tf defaults (automatically loaded by the WASM planner!).",
                code: `project   = "payments"
env       = "prod"
base_cidr = "10.90.0.0/16"`
              },
              {
                name: "outputs.tf",
                role: "outputs",
                desc: "Exposes computed subnet CIDRs after tfvars overrides.",
                code: `output "resolved_env" {
  value = var.env
}

output "tier_cidrs" {
  value = { web = cidrsubnet(var.base_cidr, 8, 1), app = cidrsubnet(var.base_cidr, 8, 2) }
}`
              },
              {
                name: "structure",
                role: "layout",
                desc: "Production multi-file Terraform layout with tfvars.",
                code: `# Project 5 — Multi-Env tfvars & Reusable Layout
prod-stack/
├── main.tf            # Locals, VPC & for_each tiered subnets
├── variables.tf       # Typed inputs & defaults
├── terraform.tfvars   # Prod overrides (10.90.0.0/16)
└── outputs.tf         # Computed outputs`
              }
            ]
          }
        ]
      }
    ]
  }
];
