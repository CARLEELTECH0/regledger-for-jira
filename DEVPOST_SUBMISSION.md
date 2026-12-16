# Codegeist 2026 — Devpost Submission Kit

- **Hackathon:** Codegeist 2026: Build with context. Ship with confidence.
- **Deadline:** December 22, 2026 @ 12:00 PM PST (9:00 PM WAT)
- **App Name:** RegLedger for Jira
- **Main Track:** Apps for Specialized Industries
- **Bonus Prizes Targeted:**
  - Best Agents (Rovo) — `rovo:agent` + 6 `action` modules
  - Best App with Atlassian MCP — `rovo:mcp`
  - Best Teamwork Graph Integration — `requestGraph` + `read:graph:*` scopes
- **Rendered Demo Video:** `/home/carleel/regledger-for-jira/demo/regledger-codegeist-2026-demo.mp4`

---

## Devpost Story (Copy & Paste)

### Inspiration
In the United States, regulated software teams face a massive compliance and breach crisis. According to **IBM's July 2026 Cost of a Data Breach Report**, the average U.S. data breach now costs **$11.5 million** (more than double the $4.99M global average), with **Healthcare ($6.64M)** and **Financial Services ($6.29M)** ranking #1 and #2 globally. Meanwhile, the **U.S. HHS OCR HIPAA Breach Portal** logged **~141 million individuals exposed across 811+ large breaches in 2025** and **~91 million across 637–660 breaches YTD in 2026**, and **PCI-DSS v4.0 Requirement 6.5** (mandatory since March 31, 2025) continues to flag U.S. fintechs for missing security impact documentation, Segregation of Duties (SoD) gaps, and missing rollback plans in Jira.

We built **RegLedger for Jira** to turn live Jira, Confluence, and Teamwork Graph context into an automated, tamper-evident compliance gate right inside Atlassian Cloud.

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

## Testing Instructions for Judges
1. Install the app on a Jira + Confluence Cloud site via the submitted Forge installation link (or deploy from this repository via `forge register && forge deploy && forge install`).
2. Open any Jira issue and click **RegLedger Compliance** to run a negation-aware audit, record an independent dual sign-off, post an ADF comment + label, or click **Publish Confluence Certificate**.
3. Open **RegLedger Audit Ledger** in the Jira project sidebar to switch between Fintech PCI-DSS/NDPA, Healthcare HIPAA, and SOC 2, and inspect the verified SHA-256 hash chain.
4. Open **Rovo** and ask `@RegLedger Compliance Auditor` to audit an issue, map Teamwork Graph context, or publish a Confluence Audit Certificate.
