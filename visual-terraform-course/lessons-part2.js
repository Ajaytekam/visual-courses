export const chaptersPart2 = [
  {
    n: "04",
    title: "Multi-Cloud Networking",
    lessons: [
      {
        id: "cloud-vpcs",
        title: "VPC / VNet / VCN Across 4 Clouds",
        subtitle: "Compare virtual networks and subnets across AWS, GCP, Azure, and OCI side by side.",
        quiz: {
          q: "In GCP, how do Subnets differ from AWS VPC / Azure VNet / OCI VCN?",
          options: [
            "GCP VPCs are global and subnets are regional resources inside them, whereas AWS/Azure/OCI virtual networks are regional",
            "GCP has no subnets",
            "AWS VPCs span all regions globally"
          ],
          answer: 0,
          explain: "GCP google_compute_network has no top-level CIDR—only its regional google_compute_subnetwork resources define IP ranges."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Click each cloud tab (aws, gcp, azure, oci) and run ▶ Plan",
            body: "Each tab demonstrates clean virtual network + subnet wiring in that provider's idiomatic resource names.",
            tabMode: "exclusive",
            runtimeTitle: "Cloud Network Topology",
            runtimeBadge: "4 clouds",
            viz: [
              {
                type: "map",
                title: "Virtual Network Naming",
                entries: [
                  { k: "AWS", v: "aws_vpc + aws_subnet", state: "ok" },
                  { k: "GCP", v: "google_compute_network + subnetwork", state: "ok" },
                  { k: "Azure", v: "azurerm_virtual_network + subnet", state: "ok" },
                  { k: "OCI", v: "oci_core_vcn + oci_core_subnet", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS",
                desc: "AWS regional VPC (10.10.0.0/16) with DNS support and a /24 subnet.",
                code: `resource "aws_vpc" "main" {
  cidr_block           = "10.10.0.0/16"
  enable_dns_hostnames = true
}

resource "aws_subnet" "app" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet("10.10.0.0/16", 8, 1)
  availability_zone = "us-east-1a"
}`
              },
              {
                name: "gcp.tf",
                role: "GCP",
                desc: "GCP global custom-mode VPC with a regional subnetwork.",
                code: `resource "google_compute_network" "main" {
  name                    = "acme-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "app" {
  name          = "app-us-central1"
  ip_cidr_range = "10.20.1.0/24"
  region        = "us-central1"
  network       = google_compute_network.main.id
}`
              },
              {
                name: "azure.tf",
                role: "Azure",
                desc: "Azure Resource Group, Virtual Network, and Subnet.",
                code: `resource "azurerm_resource_group" "net" {
  name     = "rg-network"
  location = "eastus"
}

resource "azurerm_virtual_network" "main" {
  name                = "vnet-acme"
  address_space       = ["10.30.0.0/16"]
  location            = azurerm_resource_group.net.location
  resource_group_name = azurerm_resource_group.net.name
}

resource "azurerm_subnet" "app" {
  name                 = "snet-app"
  resource_group_name  = azurerm_resource_group.net.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = [cidrsubnet("10.30.0.0/16", 8, 1)]
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "OCI regional VCN with dns_label and private regional subnet.",
                code: `variable "compartment_id" { default = "ocid1.compartment.oc1..net" }

resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_id
  cidr_blocks    = ["10.40.0.0/16"]
  display_name   = "vcn-acme"
  dns_label      = "acmevcn"
}

resource "oci_core_subnet" "app" {
  compartment_id             = var.compartment_id
  vcn_id                     = oci_core_vcn.main.id
  cidr_block                 = cidrsubnet("10.40.0.0/16", 8, 1)
  display_name               = "subnet-app"
  prohibit_public_ip_on_vnic = true
}`
              }
            ]
          }
        ]
      },
      {
        id: "firewalls",
        title: "Firewalls, NSGs & Security Lists",
        subtitle: "Restrict ingress ports across AWS Security Groups, GCP Firewalls, Azure NSGs, and OCI Security Lists.",
        quiz: {
          q: "In AWS best practices, why use separate aws_vpc_security_group_ingress_rule resources instead of inline ingress {} blocks inside aws_security_group?",
          options: [
            "Avoids circular dependencies and prevents rule diffs/overwrites across modules",
            "Inline ingress blocks don't support TCP",
            "Separate rule resources skip state tracking"
          ],
          answer: 0,
          explain: "Standalone rule resources compose cleanly without cyclic references or conflicting inline blocks."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Allow HTTPS (443) narrowly across all four cloud providers",
            body: "Inspect standalone ingress definitions in AWS, GCP firewall tags, Azure NSG rules, and OCI stateless/stateful security lists.",
            tabMode: "exclusive",
            runtimeTitle: "Ingress Policies",
            runtimeBadge: "port 443",
            viz: [
              {
                type: "mem",
                title: "Firewall Primitives",
                items: [
                  { name: "AWS", type: "SG", value: "aws_vpc_security_group_ingress_rule", state: "ok" },
                  { name: "GCP", type: "VPC Firewall", value: "google_compute_firewall (tags)", state: "ok" },
                  { name: "Azure", type: "NSG", value: "azurerm_network_security_group", state: "ok" },
                  { name: "OCI", type: "VCN", value: "oci_core_security_list", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS",
                desc: "Standalone AWS Security Group + HTTPS ingress rule.",
                code: `resource "aws_security_group" "web" {
  name        = "web-https"
  description = "Allow TLS inbound"
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.web.id
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}`
              },
              {
                name: "gcp.tf",
                role: "GCP",
                desc: "GCP VPC firewall rule targeting VMs tagged 'https-server'.",
                code: `resource "google_compute_firewall" "allow_https" {
  name          = "allow-https"
  network       = "acme-vpc"
  source_ranges = ["0.0.0.0/0"]
  target_tags   = ["https-server"]
  allow {
    protocol = "tcp"
    ports    = ["443"]
  }
}`
              },
              {
                name: "azure.tf",
                role: "Azure",
                desc: "Azure Network Security Group permitting TCP/443 inbound.",
                code: `resource "azurerm_network_security_group" "web" {
  name                = "nsg-web"
  location            = "eastus"
  resource_group_name = "rg-network"

  security_rule {
    name                       = "AllowHTTPS"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_range     = "443"
    source_address_prefix      = "Internet"
    destination_address_prefix = "*"
  }
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "OCI VCN Security List allowing stateful TCP/443 ingress.",
                code: `resource "oci_core_security_list" "web" {
  compartment_id = "ocid1.compartment.oc1..net"
  vcn_id         = "ocid1.vcn.oc1..example"
  display_name   = "seclist-web"

  ingress_security_rules {
    protocol  = "6" # TCP
    source    = "0.0.0.0/0"
    stateless = false
    tcp_options {
      min = 443
      max = 443
    }
  }
}`
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "05",
    title: "Identity, Storage & Compute",
    lessons: [
      {
        id: "cloud-storage",
        title: "Object Storage & Hardening Across 4 Clouds",
        subtitle: "Block public access, enable versioning, and enforce encryption on S3, GCS, Azure Storage, and OCI.",
        quiz: {
          q: "Why enable versioning on Terraform state or critical object storage buckets?",
          options: [
            "Allows recovering previous state/object versions after accidental overwrites or corruption",
            "Makes bucket names optional",
            "Disables encryption overhead"
          ],
          answer: 0,
          explain: "Object versioning provides a safety net if a file or tfstate is accidentally truncated or overwritten."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Secure object storage buckets across AWS, GCP, Azure & OCI",
            body: "Click any provider tab and run <b>▶ Plan</b>.",
            tabMode: "exclusive",
            runtimeTitle: "Storage Hardening",
            runtimeBadge: "private + versioned",
            viz: [
              {
                type: "map",
                title: "Hardened Defaults",
                entries: [
                  { k: "AWS S3", v: "PublicAccessBlock + Versioning", state: "ok" },
                  { k: "GCP GCS", v: "uniform_bucket_level_access = true", state: "ok" },
                  { k: "Azure Storage", v: "allow_nested_items_to_be_public = false", state: "ok" },
                  { k: "OCI Bucket", v: "access_type = NoPublicAccess + Versioning", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS",
                desc: "S3 bucket + public access block.",
                code: `resource "aws_s3_bucket" "data" {
  bucket = "acme-private-data"
}

resource "aws_s3_bucket_public_access_block" "data" {
  bucket                  = aws_s3_bucket.data.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}`
              },
              {
                name: "gcp.tf",
                role: "GCP",
                desc: "GCS bucket with uniform access and versioning.",
                code: `resource "google_storage_bucket" "data" {
  name                        = "acme-private-data"
  location                    = "US"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  versioning {
    enabled = true
  }
}`
              },
              {
                name: "azure.tf",
                role: "Azure",
                desc: "Azure Storage Account with TLS 1.2+ and disabled public blob access.",
                code: `resource "azurerm_storage_account" "data" {
  name                            = "acmeprivatedata"
  resource_group_name             = "rg-storage"
  location                        = "eastus"
  account_tier                    = "Standard"
  account_replication_type        = "GRS"
  min_tls_version                 = "TLS1_2"
  allow_nested_items_to_be_public = false
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "OCI Object Storage bucket with NoPublicAccess and versioning.",
                code: `resource "oci_objectstorage_bucket" "data" {
  compartment_id = "ocid1.compartment.oc1..store"
  namespace      = "acme-ns"
  name           = "acme-private-data"
  access_type    = "NoPublicAccess"
  versioning     = "Enabled"
}`
              }
            ]
          }
        ]
      },
      {
        id: "cloud-iam",
        title: "Least-Privilege IAM Across 4 Clouds",
        subtitle: "Grant narrow permissions using AWS IAM, GCP Service Accounts, Azure Role Assignments, and OCI Policies.",
        quiz: {
          q: "Why should workloads use scoped service identities instead of Admin/Owner roles?",
          options: [
            "Limits blast radius if an application or token is compromised",
            "Admin roles cannot read object storage",
            "Service accounts skip Terraform state"
          ],
          answer: 0,
          explain: "Granting only exact actions (e.g. Storage Object Viewer) keeps compromised workloads contained."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Bind narrow read-only permissions to app identities",
            body: "Compare AWS IAM Roles, GCP Service Accounts + IAM Members, Azure User-Assigned Identities + RBAC, and OCI Dynamic Group Policies.",
            tabMode: "exclusive",
            runtimeTitle: "Least Privilege",
            runtimeBadge: "IAM",
            viz: [
              {
                type: "mem",
                title: "Identity Primitives",
                items: [
                  { name: "AWS", type: "IAM", value: "Role + Policy Attachment", state: "ok" },
                  { name: "GCP", type: "IAM", value: "ServiceAccount + Member", state: "ok" },
                  { name: "Azure", type: "RBAC", value: "UserAssignedIdentity + Assignment", state: "ok" },
                  { name: "OCI", type: "IAM", value: "DynamicGroup + Policy Statement", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 2 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS",
                desc: "AWS IAM Role for EC2/ECS workloads.",
                code: `resource "aws_iam_role" "reader" {
  name = "app-storage-reader"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}`
              },
              {
                name: "gcp.tf",
                role: "GCP",
                desc: "GCP Service Account granted storage.objectViewer on a project.",
                code: `resource "google_service_account" "reader" {
  account_id   = "app-reader"
  display_name = "App Storage Reader"
}

resource "google_project_iam_member" "viewer" {
  project = "acme-platform-prod"
  role    = "roles/storage.objectViewer"
  member  = "serviceAccount:\${google_service_account.reader.email}"
}`
              },
              {
                name: "azure.tf",
                role: "Azure",
                desc: "Azure Managed Identity + Storage Blob Data Reader RBAC assignment.",
                code: `resource "azurerm_user_assigned_identity" "reader" {
  name                = "id-app-reader"
  location            = "eastus"
  resource_group_name = "rg-acme-prod"
}

resource "azurerm_role_assignment" "blob_read" {
  scope                = "/subscriptions/0000/resourceGroups/rg-acme-prod"
  role_definition_name = "Storage Blob Data Reader"
  principal_id         = azurerm_user_assigned_identity.reader.principal_id
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "OCI Policy granting dynamic group read-only object-family access.",
                code: `resource "oci_identity_policy" "reader" {
  compartment_id = "ocid1.compartment.oc1..prod"
  name           = "app-read-objects"
  description    = "Read-only object storage access for app tier"
  statements = [
    "Allow dynamic-group app-instances to read objects in compartment prod"
  ]
}`
              }
            ]
          }
        ]
      },
      {
        id: "cloud-compute",
        title: "Compute & Managed Kubernetes Across 4 Clouds",
        subtitle: "Provision instances or managed control planes across AWS, GCP, Azure, and OCI.",
        quiz: {
          q: "In Terraform, why avoid embedding mutable startup logic that runs on every apply inside compute resources?",
          options: [
            "Changes to user_data/metadata scripts often force destroy-and-recreate of live servers",
            "Terraform rejects shell scripts in user_data",
            "Compute resources have no lifecycle"
          ],
          answer: 0,
          explain: "Changing boot metadata triggers replacement; use golden images (Packer) or lifecycle ignore_changes carefully."
        },
        steps: [
          {
            tag: "CODE",
            title: "Compare compute node declarations across AWS, GCP, Azure & OCI",
            body: "Click any provider tab and run <b>▶ Plan</b>.",
            tabMode: "exclusive",
            runtimeTitle: "Compute Resources",
            runtimeBadge: "instances",
            viz: [
              {
                type: "map",
                title: "Compute Types",
                entries: [
                  { k: "AWS", v: "aws_instance (t4g.small)", state: "ok" },
                  { k: "GCP", v: "google_compute_instance (e2-small)", state: "ok" },
                  { k: "Azure", v: "azurerm_linux_virtual_machine", state: "ok" },
                  { k: "OCI", v: "oci_core_instance (VM.Standard.E4.Flex)", state: "new" }
                ]
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" },
            files: [
              {
                name: "aws.tf",
                role: "AWS",
                desc: "AWS EC2 instance with IMDSv2 enforced (http_tokens = required).",
                code: `resource "aws_instance" "api" {
  ami           = "ami-0c55b159cbfafe1f0"
  instance_type = "t4g.small"
  metadata_options {
    http_tokens = "required"
  }
  tags = { Name = "api-node" }
}`
              },
              {
                name: "gcp.tf",
                role: "GCP",
                desc: "GCP Compute Engine VM with shielded VM & scoped service account.",
                code: `resource "google_compute_instance" "api" {
  name         = "api-node"
  machine_type = "e2-small"
  zone         = "us-central1-a"
  boot_disk {
    initialize_params { image = "debian-cloud/debian-12" }
  }
  network_interface {
    network = "acme-vpc"
  }
}`
              },
              {
                name: "azure.tf",
                role: "Azure",
                desc: "Azure Linux VM attached to an existing NIC.",
                code: `resource "azurerm_linux_virtual_machine" "api" {
  name                = "vm-api-node"
  resource_group_name = "rg-acme-prod"
  location            = "eastus"
  size                = "Standard_B2s"
  admin_username      = "azureuser"
  network_interface_ids = ["nic-api-id"]
  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Standard_LRS"
  }
}`
              },
              {
                name: "oci.tf",
                role: "OCI",
                desc: "OCI flexible compute instance with OCPU & RAM shape_config.",
                code: `resource "oci_core_instance" "api" {
  compartment_id      = "ocid1.compartment.oc1..prod"
  availability_domain = "Uocm:US-ASHBURN-AD-1"
  display_name        = "api-node"
  shape               = "VM.Standard.E4.Flex"
  shape_config {
    ocpus         = 1
    memory_in_gbs = 4
  }
}`
              }
            ]
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "State, Drift & Dynamic HCL",
    lessons: [
      {
        id: "tfstate",
        title: "How terraform.tfstate Works & Drift",
        subtitle: "Terraform bridges your HCL config and live cloud APIs through state mappings.",
        lab: { kind: "drift" },
        quiz: {
          q: "What happens if an engineer manually edits a firewall port in the cloud console outside Terraform?",
          options: [
            "Next terraform plan detects drift against tfstate and plans a ~ change back to match HCL",
            "Terraform rewrites main.tf automatically",
            "State deletes the resource silently"
          ],
          answer: 0,
          explain: "During refresh, Terraform reads live cloud state, compares it to your HCL config, and proposes changes to reconcile drift."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Desired HCL vs State vs Live Cloud",
            body: "<code>terraform.tfstate</code> tracks the exact real cloud IDs owned by each address (like <code>aws_vpc.main → vpc-09ab12</code>). Click the Live Lab to simulate manual console drift!",
            file: "state_demo.tf",
            code: `resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  tags       = { env = "prod" }
}`,
            activeLines: [1, 2, 3],
            runtimeTitle: "3-Way State Model",
            runtimeBadge: "tfstate",
            viz: [
              {
                type: "ptr",
                title: "Address Binding",
                from: { name: "aws_vpc.main", type: "HCL address", value: "cidr=10.0.0.0/16" },
                to: { name: "vpc-0a91f3", type: "cloud ID", value: "in sync ✓", changed: false }
              }
            ],
            stdout: "Plan: 1 to add, 0 to change, 0 to destroy.\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "dynamic-blocks",
        title: "dynamic Blocks & for Expressions",
        subtitle: "Generate repeating nested blocks cleanly without copy-pasting dozens of ingress stanzas.",
        quiz: {
          q: "Inside a dynamic \"ingress\" {} block, what name refers to the current element inside content {}?",
          options: [
            "ingress.value (named after the dynamic block label, unless iterator is customized)",
            "each.value always",
            "self.item"
          ],
          answer: 0,
          explain: "A dynamic \"foo\" block exposes foo.key and foo.value inside its nested content {} block."
        },
        steps: [
          {
            tag: "CODE",
            title: "Loop over a list of ports with dynamic \"rule\" and transform maps with for",
            body: "<code>for</code> expressions reshape lists and maps into clean lookup objects, while <code>dynamic</code> repeats nested provider blocks.",
            file: "dynamic.tf",
            code: `variable "ports" { default = [80, 443, 8443] }

locals {
  port_labels = { for p in var.ports : tostring(p) => "tcp-\${p}" }
}

resource "aws_security_group" "ports" {
  name = "dynamic-ports"
  dynamic "ingress" {
    for_each = toset([for p in var.ports : tostring(p)])
    content {
      from_port = ingress.value
      to_port   = ingress.value
      protocol  = "tcp"
    }
  }
}

output "labels" { value = local.port_labels }`,
            activeLines: [4, 9, 10, 11],
            runtimeTitle: "Expression Expansion",
            runtimeBadge: "dynamic + for",
            viz: [
              {
                type: "mem",
                title: "Expanded Results",
                items: [
                  { name: "local.port_labels", type: "for map", value: "{ 80=tcp-80, 443=tcp-443, 8443=tcp-8443 }", state: "new" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + labels = { 443 = \"tcp-443\", 80 = \"tcp-80\", 8443 = \"tcp-8443\" }\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "expressions",
        title: "Splat [*], Conditionals & try()",
        subtitle: "Handle optional nested attributes and conditional toggles concisely in HCL.",
        quiz: {
          q: "What does try(var.cfg.endpoint, \"default\") do if var.cfg has no endpoint key?",
          options: [
            "Returns \"default\" safely instead of failing with an attribute error",
            "Raises a warning and exits",
            "Modifies var.cfg in place"
          ],
          answer: 0,
          explain: "try() evaluates arguments in order and returns the first one that evaluates without an error—ideal for optional map keys."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Use conditional ternaries and try() for optional overrides",
            body: "<code>condition ? true_val : false_val</code> handles toggles, while <code>try()</code> avoids brittle key lookups.",
            file: "expr.tf",
            code: `variable "env" { default = "prod" }
variable "overrides" { default = {} }

locals {
  replicas = var.env == "prod" ? 3 : 1
  tier     = lookup(var.overrides, "tier", "standard")
}

output "summary" {
  value = { replicas = local.replicas, tier = local.tier }
}`,
            activeLines: [5, 6],
            runtimeTitle: "Conditional Eval",
            runtimeBadge: "try + ternary",
            viz: [
              {
                type: "mem",
                title: "Evaluated Values",
                items: [
                  { name: "local.replicas", type: "prod -> 3", value: "3", state: "ok" },
                  { name: "local.tier", type: "try() fallback", value: "\"standard\"", state: "new" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + summary = { replicas = 3, tier = \"standard\" }\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
