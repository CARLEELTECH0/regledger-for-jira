# Codegeist 2026 — Devpost Submission Kit

- **Hackathon:** Codegeist 2026: Build with context. Ship with confidence.
- **Deadline:** December 22, 2026 @ 12:00 PM PST (9:00 PM WAT)
- **App Name:** RegLedger for Jira
- **Main Track:** Apps for Specialized Industries
- **Bonus Prizes Targeted:**
  - Best Agents (Rovo) — `rovo:agent` + 4 `action` modules
  - Best App with Atlassian MCP — `rovo:mcp` + `app.rovo` metadata

---

## Devpost Story (Copy & Paste)

### Inspiration
Engineering teams in regulated industries—especially Fintech (PCI-DSS 4.0, NDPA/GDPR) and Healthcare (HIPAA)—ship software inside Jira every day, yet compliance reviews still happen in spreadsheets right before an audit. When a production change lacks separation of duties, a linked Confluence SOP, or a rollback plan, teams either stall releases or ship audit findings. We built **RegLedger for Jira** to turn Jira + Confluence context into an instant, tamper-evident compliance gate.

### What it does
- **Issue-Level Regulatory Audit (`jira:issuePanel`):** Automatically evaluates any Jira ticket against **Fintech (PCI-DSS 4.0 & NDPA)**, **Healthcare (HIPAA §164.312)**, or **SOC 2 CC8.1** controls, computes a weighted 0–100 score (`PASS`, `NEEDS_REVIEW`, or `BLOCKED`), and posts structured ADF audit comments and labels (`regledger-passed` / `regledger-blocked`).
- **Project Compliance & Tamper-Evident Ledger (`jira:projectPage`):** Gives compliance leads a project-wide readiness board, industry framework selector, and an immutable **SHA-256 hash-chained audit ledger** stored in Forge Key-Value Store (`@forge/kvs`) with live chain integrity verification.
- **Rovo Agent + Atlassian MCP (`rovo:agent` & `rovo:mcp`):** Exposes 4 reusable tools (`audit-issue-compliance`, `check-sop-coverage`, `generate-evidence-packet`, `record-compliance-signoff`) to Rovo Chat and external MCP clients (Claude Desktop / Cursor) so AI workflows can verify compliance before shipping.

### How we built it
- **Platform:** Atlassian Forge (`nodejs22.x` native runtime) with Forge UI Kit (`@forge/react`, `@forge/bridge`), `@forge/api`, `@forge/resolver`, and `@forge/kvs`.
- **Compliance Engine (`src/engine/`):** Pure TypeScript evaluators extracting Jira Atlassian Document Format (ADF) text, remote Confluence links, comments, and separation-of-duties metadata, paired with a cryptographic SHA-256 hash-chain verifier (`src/engine/ledger.ts`).
- **Verification:** Strict TypeScript (`tsc --noEmit`), Node.js unit tests (`src/engine/auditor.test.ts`), and `forge lint`.

### Challenges we ran into
Designing a single Forge app that serves both human compliance reviewers inside Jira UI Kit and autonomous AI clients via `rovo:agent` and `rovo:mcp` required clean separation between the pure compliance engine, Jira/Confluence API orchestration, and Forge manifest schema compliance.

### Accomplishments that we're proud of
- Zero-external-server architecture: 100% serverless on Atlassian Forge `nodejs22.x`.
- Real cryptographic tamper detection: mutating any historical audit entry immediately breaks the SHA-256 hash chain on verification.
- Dual-mode AI integration: the exact same compliance actions power both the in-app **RegLedger Compliance Auditor** Rovo Agent and the **RegLedger Compliance MCP** server.

### What's next for RegLedger for Jira
- Automated Confluence SOP template generation for blocked tickets.
- Webhook-triggered Jira workflow validators and Marketplace listing.

---

## < 5-Minute YouTube Demo Video Script

1. **0:00 – 0:30 (Hook & Problem):** Show a Fintech Jira ticket (`FIN-42`) missing a rollback plan and assigned to the same person who reported it. Open the **RegLedger Compliance** panel—it immediately flags `BLOCKED` due to `FIN-01` (SoD) and `FIN-03` (Rollback).
2. **0:30 – 1:45 (Fix & Re-Audit):** Add rollback notes + link a Confluence SOP page, record an independent **Dual Compliance Sign-Off**, click **Re-Audit Ticket**, and show the score jump to `100/100 (PASS)`. Click **Post Audit Comment & Label** to write the ADF audit trail + `regledger-passed` label.
3. **1:45 – 2:45 (Project Ledger & Tamper-Evident SHA-256 Chain):** Switch to **RegLedger Audit Ledger** (`jira:projectPage`), toggle between Fintech (PCI-DSS/NDPA) and Healthcare (HIPAA), and show the verified SHA-256 hash chain.
4. **2:45 – 4:00 (Rovo Agent & MCP Bonus Tracks):** Open Rovo Chat, invoke **RegLedger Compliance Auditor** (`"Audit this ticket and generate an evidence packet"`), show the returned Markdown packet + SHA-256 digest, and briefly show the `rovo:mcp` tools in `manifest.yml`.

---

## Testing Instructions for Judges
1. Install the app on a Jira + Confluence Cloud site via the submitted Forge installation link (or deploy from this repository via `forge register && forge deploy && forge install`).
2. Open any Jira issue and click **RegLedger Compliance** in the right/center panel to run an audit, record a dual sign-off, or post an audit comment.
3. Open **RegLedger Audit Ledger** in the Jira project sidebar to switch frameworks and inspect the verified SHA-256 hash chain.
4. Open **Rovo** and ask `@RegLedger Compliance Auditor` to audit an issue, check Confluence SOP coverage, or generate an evidence packet.
