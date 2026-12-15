# RegLedger for Jira

**Regulatory Change-Control & Tamper-Evident Evidence Engine for Fintech & Healthcare Teams**  
Built for **Codegeist 2026: Build with context. Ship with confidence.**  
- **Main Track:** Apps for Specialized Industries (Fintech PCI-DSS 4.0 / NDPA & Healthcare HIPAA)
- **Bonus Tracks:** Best Rovo Agent (`rovo:agent`) + Best Atlassian MCP App (`rovo:mcp`)

---

## Why RegLedger?

Regulated engineering teams in **Fintech** (PCI-DSS 4.0, NDPA/GDPR) and **Healthcare** (HIPAA §164.312) ship changes in Jira every day while auditors demand proof that:
1. **Separation of Duties (SoD)** held (or an independent compliance reviewer signed off),
2. **Confluence SOPs / Risk Analyses** are linked to the change ticket,
3. **Rollback & PII/PHI impact** are documented *before* release, and
4. **Audit evidence is tamper-evident**.

**RegLedger for Jira** runs natively on **Atlassian Forge (`nodejs22.x`)** to evaluate live Jira + Confluence context, surface remediation inside Jira, expose 4 agentic tools to **Rovo** and external **MCP** clients, and record every audit & sign-off into a **SHA-256 hash-chained ledger** in Forge Key-Value Store (`@forge/kvs`).

---

## Architecture

```mermaid
flowchart LR
    Jira["Jira Issue Panel & Project Page<br/>(@forge/react UI Kit)"] --> Resolver["Forge Resolver<br/>(src/index.ts)"]
    Rovo["Rovo Agent & Atlassian MCP<br/>(rovo:agent + rovo:mcp)"] --> Actions["Forge Actions<br/>(audit, sop, packet, signoff)"]
    Resolver --> Engine["Compliance Engine<br/>(PCI-DSS/NDPA, HIPAA, SOC 2)"]
    Actions --> Engine
    Engine --> API["Jira & Confluence REST APIs<br/>(@forge/api)"]
    Engine --> Ledger["SHA-256 Hash-Chained Ledger<br/>(@forge/kvs)"]
```

---

## Features

- **3 Industry Compliance Frameworks (`src/engine/frameworks.ts`):**
  - `fintech_pci_ndpa`: PCI-DSS 4.0 Req 6.5 & NDPA Sec 24 (SoD, Confluence SOP, Rollback, Cardholder/PII Impact, Security/QA Verification)
  - `healthcare_hipaa`: HIPAA §164.312 / §164.308 (PHI Minimization, Dual Sign-Off, Clinical SOP, Encryption/Audit Trail, Downtime Contingency)
  - `soc2_cc81`: SOC 2 Change Control CC8.1
- **Native Forge UI Kit (`src/frontend/index.jsx`):**
  - **Jira Issue Panel (`jira:issuePanel`):** Live compliance score (0–100), verdict (`PASS` / `NEEDS_REVIEW` / `BLOCKED`), per-control remediation table, 1-click ADF audit comment + `regledger-passed`/`regledger-blocked` label, and dual compliance sign-off form.
  - **Jira Project Page (`jira:projectPage`):** Multi-ticket readiness dashboard, framework switcher, and live **SHA-256 Chain Verification** status.
- **Rovo Agent + Atlassian MCP (`manifest.yml`):**
  - `audit-issue-compliance`
  - `check-sop-coverage`
  - `generate-evidence-packet`
  - `record-compliance-signoff`

---

## Local Verification & Deployment

### 1. Run Typecheck, Unit Tests, and Forge Lint
```bash
source ~/.nvm/nvm.sh && nvm use 24
npm install
npm run typecheck
npm test
npm run lint:forge
```

### 2. Deploy to Your Atlassian Cloud Site
1. Create a free Atlassian Cloud developer site (Jira + Confluence) and generate an API token at `https://id.atlassian.com/manage-profile/security/api-tokens`.
2. Log in and register the app UUID:
   ```bash
   npx forge login
   npx forge register
   ```
3. Deploy and install on your Jira + Confluence site:
   ```bash
   npx forge deploy
   npx forge install
   ```

---

## License

MIT — see [LICENSE](./LICENSE).
