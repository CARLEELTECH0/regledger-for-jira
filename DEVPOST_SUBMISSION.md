# Codegeist 2026 — Devpost Submission Kit

- **Hackathon:** Codegeist 2026: Build with context. Ship with confidence.
- **Deadline:** December 22, 2026 @ 12:00 PM PST (9:00 PM WAT)
- **App Name:** RegLedger for Jira
- **Forge App ID:** `ari:cloud:ecosystem::app/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8` (deployed to `production`, *Runs on Atlassian* eligible)
- **Live Forge Installation Link (Jira):** https://developer.atlassian.com/console/install/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8?signature=AYABeLgbCBNw%2BImPY61EXXuqYzcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBZPhod9X8w0iTATCQZP1e4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBqBZL8CJXYQnxykCAIBEIA79PAdkzDSpciq0ffhAF24cAH1GP2FnDGi4WYWmSFZep7PYolFb%2Bca2yb4eE%2BT1D9GF3jc8aNph6GaLSEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH8qB5k9tVax1G0XEaDPQZhAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMemlltNZs6yMEYT5iAgEQgDv26aqk5ZdKZ%2FKLTzDwDRCiZ%2BcpSGnhMzJ6rLZLkIQVGoOxdFGtkZzd8rJuDH2v4CgQgxmkhXSwIl9dzQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARmw6HjOewEr0T2WWL30t8YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyJPZtZS%2FvqjUsImiECARCAO4H5AnYeNMiSH2zXF6y6PPGWUAWquv17DKnwdmsVmVXGPIH5ahxhghjG6qidfFiKmP%2Bu38m4ufzm2nsAAgAAAAAMAAAQAAAAAAAAAAAAAAAAAL7Wn1cQIi5SxhUv78EkbIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8fBeyfbe28%2Bex%2Br2WYHYWsDIn4LJTQOKrFFrSuLwQQHRvcbUJPXZZpTQpqgfNeB5h6mYbYx7bu8QQxXHSd0%2Bit5I%3D&product=jira
- **Main Track:** Apps for Specialized Industries
- **Bonus Prizes Targeted:**
  - Best Agents (Rovo) — `rovo:agent` + 6 `action` modules
  - Best App with Atlassian MCP — `rovo:mcp`
  - Best Teamwork Graph Integration — `requestGraph` + `read:graph:*` scopes

---

## Devpost Story (Copy & Paste)

### Inspiration
Across regulated industries—from fast-scaling fintechs in Lagos to healthcare networks in the United States—one rushed software change inside Jira can trigger a multi-million-dollar disaster:
- In **Nigeria**, NIBSS reported **₦52.26 billion** lost to digital payment fraud in 2024 (including a single >₦30B internal incident) and **₦25.85 billion** in 2025, while the **Nigeria Data Protection Commission (NDPC)** issued **₦555.8M** (Fidelity Bank) and **₦766.2M** (MultiChoice Nigeria) administrative fines and served audit notices to **1,300+ organizations**.
- Globally, **IBM's July 2026 Cost of a Data Breach Report** puts average U.S. breach costs at **$11.5M**, with **Healthcare ($6.64M)** and **Financial Services ($6.29M)** ranking #1 and #2 worldwide, and the **U.S. HHS OCR Portal** logged **~141M individuals exposed in 2025** and **~91M YTD in 2026**.

Yet engineering teams still rush Friday hotfixes in Jira writing *"no rollback plan yet"* or *"testing later"*, approving their own tickets while policy docs and security blockers sit in separate tabs. We built **RegLedger for Jira** to turn live Jira, Confluence, and Teamwork Graph context into an automated, tamper-evident compliance gate right inside Atlassian Cloud.

### What it does
- **Negation-Aware & Blocker-Aware Compliance Gate (`jira:issuePanel` + `trigger`):** Evaluates Jira tickets against **Fintech (PCI-DSS 4.0 & NDPA)**, **Healthcare (HIPAA §164.312)**, or **SOC 2 CC8.1** controls. Rejects deferral traps like *"We have no rollback plan yet"* or *"Testing is TBD"*, checks unresolved `is blocked by` links, recognizes independent peer-review comments, and auto-audits tickets in the background via `avi:jira:updated:issue`.
- **1-Click Confluence Audit Certificate + Teamwork Graph:** Publishes a formatted Storage Format XHTML Audit Certificate page directly to Confluence (including Teamwork Graph context and the SHA-256 ledger digest) and links it back to the Jira issue.
- **Rovo Agent + Atlassian MCP (`rovo:agent` & `rovo:mcp`):** Exposes 6 reusable tools (`audit-issue-compliance`, `check-sop-coverage`, `generate-evidence-packet`, `record-compliance-signoff`, `publish-confluence-certificate`, `inspect-teamwork-context`) to Rovo Chat and external MCP clients.
- **Tamper-Evident SHA-256 Audit Ledger (`jira:projectPage`):** Persists every audit and dual CISO/reviewer sign-off in a cryptographic hash-chained ledger in `@forge/kvs` that immediately detects any historical block mutation.

### How we built it
- **Platform:** Atlassian Forge (`nodejs22.x` native runtime) with Forge UI Kit (`@forge/react`, `@forge/bridge`), `@forge/api`, `@forge/resolver`, `@forge/kvs`, `trigger`, `rovo:agent`, and `rovo:mcp`.
- **Compliance Engine (`src/engine/`):** Pure TypeScript modules extracting Jira ADF text, Confluence links, comment authors, and issue blockers, paired with Node `crypto` SHA-256 hash-chain verification (`src/engine/ledger.ts`).
- **Verification:** `tsc --noEmit` (0 errors), 8/8 unit tests (`src/engine/auditor.test.ts`), and `@forge/manifest@13.10.0` `FullValidationProcessor` (`success: true`, `errors: []`).

### Challenges we ran into
- Ensuring keyword checks couldn't be fooled by negated/deferred text (*"no rollback yet"*, *"QA pending"*) required building a clause-level negation engine.
- Designing a single Forge architecture that serves human reviewers in Jira UI Kit, background event triggers, Rovo Chat, and external MCP clients cleanly.

### Accomplishments that we're proud of
- 100% serverless Atlassian Forge `nodejs22.x` app targeting the main *Specialized Industries* track plus 3 bonus pools (*Rovo Agent*, *Atlassian MCP*, *Teamwork Graph*).
- Cryptographic SHA-256 ledger proof verified both in unit tests and live in the UI.
- Real Confluence Audit Certificate creation linked back to Jira automatically.

### What's next for RegLedger for Jira
- Automated Confluence SOP draft generation for blocked tickets and Atlassian Marketplace listing.

---

## Out-of-the-Box Adoption, Security & Organizational Roles

- **Zero-Migration Adoption:** Teams install RegLedger once on Jira/Confluence Cloud, configure their Organization Name, Industry Rulepack (Fintech PCI-DSS/NDPA, Healthcare HIPAA, or SOC 2), Default Confluence Space, and optional Custom Controls in the **Setup & Integrations** tab, and drop the generated GitHub Actions release-gate YAML into CI/CD.
- **Zero-External-Server Security:** Runs 100% serverless on Atlassian Forge (`nodejs22.x`) with tenant-isolated `@forge/kvs` storage. Never ingests or stores raw PANs, BVNs, or patient ePHI, and keeps external `rovo:mcp` tools off until explicitly enabled by an Org Admin.
- **Who Uses It:**
  - **Engineers** use the **Guided Compliance Input Form** inside the Jira Issue Panel to capture rollback plans, data impact, SOP links, and QA proof while working.
  - **AppSec / Tech Leads** verify independent peer review and clear blockers.
  - **Compliance Officers, DPOs (NDPA) & CISOs** configure custom org controls, record role-attributed dual sign-offs, query Rovo, and publish Confluence Audit Certificates.
  - **External Auditors & Partner Banks** review timestamped Confluence certificates and SHA-256 ledger hashes.

---

## Testing Instructions for Judges
1. Install the live production Forge app onto any Jira Cloud site using the [Forge Installation Link](https://developer.atlassian.com/console/install/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8?signature=AYABeLgbCBNw%2BImPY61EXXuqYzcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBZPhod9X8w0iTATCQZP1e4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBqBZL8CJXYQnxykCAIBEIA79PAdkzDSpciq0ffhAF24cAH1GP2FnDGi4WYWmSFZep7PYolFb%2Bca2yb4eE%2BT1D9GF3jc8aNph6GaLSEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH8qB5k9tVax1G0XEaDPQZhAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMemlltNZs6yMEYT5iAgEQgDv26aqk5ZdKZ%2FKLTzDwDRCiZ%2BcpSGnhMzJ6rLZLkIQVGoOxdFGtkZzd8rJuDH2v4CgQgxmkhXSwIl9dzQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARmw6HjOewEr0T2WWL30t8YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyJPZtZS%2FvqjUsImiECARCAO4H5AnYeNMiSH2zXF6y6PPGWUAWquv17DKnwdmsVmVXGPIH5ahxhghjG6qidfFiKmP%2Bu38m4ufzm2nsAAgAAAAAMAAAQAAAAAAAAAAAAAAAAAL7Wn1cQIi5SxhUv78EkbIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8fBeyfbe28%2Bex%2Br2WYHYWsDIn4LJTQOKrFFrSuLwQQHRvcbUJPXZZpTQpqgfNeB5h6mYbYx7bu8QQxXHSd0%2Bit5I%3D&product=jira) (App ID: `ari:cloud:ecosystem::app/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8`), or deploy your own copy via `forge register && forge deploy && forge install`.
2. Open any Jira issue and click **RegLedger Compliance** to run a negation-aware audit, record an independent dual sign-off, post an ADF comment + label, or click **Publish Confluence Certificate**.
3. Open **RegLedger Audit Ledger** in the Jira project sidebar to switch between Fintech PCI-DSS/NDPA, Healthcare HIPAA, and SOC 2, and inspect the verified SHA-256 hash chain.
4. Open **Rovo** and ask `@RegLedger Release Assistant` to run a readiness audit, map Teamwork Graph context, or publish a Confluence Audit Certificate.
