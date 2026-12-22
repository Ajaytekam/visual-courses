export const chaptersEco = [
  {
    n: "14",
    title: "OpenTofu & Ephemeral Secrets",
    lessons: [
      {
        id: "opentofu-eco",
        title: "OpenTofu, Encryption & Ecosystem",
        subtitle: "Open-source IaC compatibility, client-side state encryption, and early provider variables.",
        quiz: {
          q: "What security enhancement does OpenTofu offer directly in configuration?",
          options: [
            "Native client-side state & plan file encryption before uploading to remote backends",
            "Automatic IAM admin escalation",
            "Disabling lockfiles"
          ],
          answer: 0,
          explain: "Client-side state encryption ensures sensitive attributes in tfstate/plan files remain encrypted before touching S3/GCS/Blob."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Standard HCL2 configs work across Terraform and OpenTofu",
            body: "Keeping clean HCL2 syntax, pinned registries, and modular roots ensures seamless portability across tools.",
            file: "tofu.tf",
            code: `locals {
  iac_features = ["state encryption", "moved/import/removed", "provider-defined functions"]
}

output "highlights" {
  value = local.iac_features
}`,
            activeLines: [2],
            runtimeTitle: "IaC Ecosystem",
            runtimeBadge: "HCL2",
            viz: [
              {
                type: "mem",
                title: "Key Capabilities",
                items: [
                  { name: "State Security", type: "encryption", value: "AEAD client-side", state: "ok" },
                  { name: "Refactoring", type: "declarative", value: "moved + import + removed", state: "new" }
                ]
              }
            ],
            stdout: "Changes to Outputs:\n  + highlights = [...]\n",
            status: { text: "plan ok", tone: "ok" }
          }
        ]
      },
      {
        id: "ephemeral-secrets",
        title: "Keeping Secrets Out of tfstate",
        subtitle: "Use write-only / ephemeral values or cloud secret managers instead of plain DB passwords in HCL.",
        quiz: {
          q: "Why should applications fetch runtime DB credentials from Secrets Manager / Key Vault / Secret Manager / OCI Vault rather than Terraform variables?",
          options: [
            "Anything evaluated into normal resource attributes gets persisted in plaintext JSON inside tfstate",
            "Terraform cannot read strings longer than 16 chars",
            "Secret managers automatically write HCL files"
          ],
          answer: 0,
          explain: "Even sensitive=true variables end up stored in tfstate; provision the secret shell/rotation policy in IaC and keep secret values ephemeral or managed externally."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Provision secret containers in IaC; populate versions out-of-band or ephemerally",
            body: "Create the vault/secret container in Terraform and reference its ARN/ID so credentials never sit inside Git or state.",
            file: "secrets.tf",
            code: `resource "aws_secretsmanager_secret" "db_url" {
  name                    = "prod/billing/db-url"
  recovery_window_in_days = 7
}`,
            activeLines: [1, 2, 3],
            runtimeTitle: "Secret Boundary",
            runtimeBadge: "no plaintext",
            viz: [
              {
                type: "mem",
                title: "Separation of Concerns",
                items: [
                  { name: "Terraform owns", type: "metadata", value: "secret container + IAM policy", state: "ok" },
                  { name: "Vault owns", type: "secret value", value: "rotated out-of-band ✓", state: "new" }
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
    n: "15",
    title: "In-Browser HCL2 & DAG Engine",
    lessons: [
      {
        id: "tf-wasm",
        title: "How This Browser HCL2 + Plan WASM Works",
        subtitle: "hashicorp/hcl/v2 + go-cty + DAG wave topological sorter running in a 2 MB Web Worker.",
        quiz: {
          q: "What does our browser Terraform WASM worker actually evaluate vs simulate?",
          options: [
            "It runs real HCL2 syntax parsing, cty expression/function evaluation, and DAG wave sorting offline without cloud API calls",
            "It sends your AWS keys to a remote Terraform server",
            "It provisions real billable servers in your cloud account"
          ],
          answer: 0,
          explain: "Everything executes locally in browser WASM via hashicorp/hcl/v2 + go-cty—zero network calls and zero cloud spend."
        },
        steps: [
          {
            tag: "RUNTIME",
            title: "Real HCL2 diagnostics, cty math, and multi-wave DAG planning in WASM",
            body: "Click <b>▶ Plan</b> (or introduce a syntax typo and re-plan!) to inspect real <code>hcl/v2</code> diagnostics and topological waves computed in milliseconds.",
            file: "wasm_demo.tf",
            code: `variable "prefix" { default = "10.80.0.0/16" }

resource "oci_core_vcn" "hub" {
  cidr_blocks = [var.prefix]
}

resource "oci_core_subnet" "spoke" {
  vcn_id     = oci_core_vcn.hub.id
  cidr_block = cidrsubnet(var.prefix, 8, 5)
}

output "spoke_cidr" {
  value = cidrsubnet(var.prefix, 8, 5)
}`,
            activeLines: [3, 8, 9, 13],
            runtimeTitle: "WASM Plan Engine",
            runtimeBadge: "hcl/v2 + cty",
            viz: [
              {
                type: "flow",
                title: "In-Browser Stages",
                nodes: [
                  { label: "hclsyntax.ParseConfig", state: "done" },
                  { label: "go-cty eval", state: "done" },
                  { label: "DAG Wave Sort", state: "active" },
                  { label: "Plan Diff Output", state: "done" }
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
