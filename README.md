# RegLedger for Jira

**Regulatory Change-Control & Tamper-Evident Evidence Engine for Fintech & Healthcare Teams**  
Built for **Codegeist 2026: Build with context. Ship with confidence.**  
- **Main Track:** Apps for Specialized Industries (Fintech PCI-DSS 4.0 / NDPA & Healthcare HIPAA)
- **Bonus Tracks:** Best Rovo Agent (`rovo:agent`) + Best Atlassian MCP App (`rovo:mcp`) + Teamwork Graph Context

---

## Why RegLedger? (Real Data: Nigeria + Global)

- **Nigeria Fintech Fraud (NIBSS):** Digital payment fraud across Nigerian banks and fintechs surged to **₦52.26 billion** in 2024 (including a single >₦30B internal incident) and remained **₦25.85 billion** in 2025.
- **Nigeria NDPA Enforcement (NDPC):** The Nigeria Data Protection Commission fined **Fidelity Bank Plc ₦555.8 million** (Aug 2024) and **MultiChoice Nigeria ₦766.2 million** (Jul 2025), and served compliance audit notices to **1,300+ banks, fintechs, and organizations**.
- **Global Breach Cost (IBM Cost of a Data Breach Report, July 2026):** Average U.S. breach cost hit **$11.5M**, with **Healthcare ($6.64M)** and **Financial Services ($6.29M)** ranking #1 and #2 worldwide.
- **Global Healthcare Exposure (U.S. HHS OCR):** **~141M individuals** exposed across 811+ large breaches in 2025 and **~91M individuals** across 637–660 breaches YTD in 2026.

**RegLedger for Jira** runs natively on **Atlassian Forge (`nodejs22.x`)** to evaluate live Jira + Confluence + Teamwork Graph context, enforce negation-aware compliance gates automatically on issue updates, publish 1-click Confluence Audit Certificates, expose **6 reusable tools** to **Rovo** and external **MCP** clients, and record every audit & sign-off into a **SHA-256 hash-chained ledger** in Forge Key-Value Store (`@forge/kvs`).

---

## Architecture

```mermaid
flowchart LR
    Trigger["Jira Auto-Audit Trigger<br/>(avi:jira:updated:issue)"] --> Engine
    Jira["Jira Issue Panel & Project Page<br/>(@forge/react UI Kit)"] --> Resolver["Forge Resolver<br/>(src/index.ts)"]
    Rovo["Rovo Agent & Atlassian MCP<br/>(rovo:agent + rovo:mcp)"] --> Actions["6 Forge Actions<br/>(audit, sop, packet, signoff, cert, twg)"]
    Resolver --> Engine["Negation-Aware Compliance Engine<br/>(PCI-DSS/NDPA, HIPAA, SOC 2)"]
    Actions --> Engine
    Engine --> API["Jira, Confluence & Teamwork Graph<br/>(@forge/api)"]
    Engine --> Ledger["SHA-256 Hash-Chained Ledger<br/>(@forge/kvs)"]
```

---

## Key Capabilities (v2)

- **Negation-Aware & Blocker-Aware Engine (`src/engine/auditor.ts`):**
  - Rejects deferral traps (*"We have no rollback plan yet"*, *"Testing is TBD"*, *"Skipped QA"*) instead of passing on naive keyword matches.
  - Detects unresolved Jira `is blocked by` links and independent peer-review comments (`author !== assignee`).
  - Supports **Fintech (PCI-DSS 4.0 & NDPA)**, **Healthcare (HIPAA §164.312)**, and **SOC 2 CC8.1**.
- **Event-Driven Auto-Audit (`trigger`):** Automatically evaluates `avi:jira:updated:issue` and applies `regledger-passed` / `regledger-blocked`.
- **1-Click Confluence Audit Certificate:** Publishes formatted Storage Format XHTML certificates directly to Confluence and links them back to the Jira issue.
- **Teamwork Graph Context:** Queries `api.asApp().requestGraph` with cross-product fallback to map connected people, issues, and Confluence SOPs.
- **Rovo Agent + Atlassian MCP (`manifest.yml`):** Exposes `audit-issue-compliance`, `check-sop-coverage`, `generate-evidence-packet`, `record-compliance-signoff`, `publish-confluence-certificate`, and `inspect-teamwork-context`.
- **Tamper-Evident SHA-256 Ledger (`src/engine/ledger.ts`):** Hash-chained audit blocks in `@forge/kvs` with instant integrity verification.
- **Out-of-the-Box Guided Inputs, Custom Org Controls & CI/CD Gate:**
  - **Guided Compliance Input Form** inside the Jira Issue Panel so engineers can fill missing rollback, privacy/PHI, SOP URL, and QA evidence in one click.
  - **Setup & Integrations Tab** on the Project Page for Organization Name, Default Confluence Space, Custom Organization Controls (e.g., CBN/internal rules), and copy-paste GitHub Actions release gate YAML.
  - **Security & Roles Tab** documenting zero-external-server Forge tenancy and the 4-role operating model (Engineers, AppSec/Tech Leads, Compliance/DPO/CISO, External Auditors).

---

## Local Verification, Demo Video & Deployment

### 1. Run Typecheck, Unit Tests, and Forge Lint
```bash
source ~/.nvm/nvm.sh && nvm use 24
npm install
npm run typecheck
npm test
npm run lint:forge
```

### 2. Demo Video Generation (`demo/`)
- Run the interactive local compliance showcase against the real engine (`npx tsx demo/server.ts`), or regenerate the narrated 1080p demo:
  ```bash
  KOKORO_MODELS_DIR=./models python3 demo/generate_audio.py --provider kokoro
  python3 demo/record_video.py
  ```
- Or use ElevenLabs (`ELEVENLABS_API_KEY` set in env):
  ```bash
  python3 demo/generate_audio.py --provider elevenlabs --voice khalil
  python3 demo/record_video.py
  ```

### 3. Deploy to Your Atlassian Cloud Site
1. Create a free Atlassian Cloud developer site (Jira + Confluence) and generate an API token at `https://id.atlassian.com/manage-profile/security/api-tokens`.
2. Log in, register, deploy, and install:
   ```bash
   npx forge login
   npx forge register
   npx forge deploy
   npx forge install
   ```

---

## License

MIT — see [LICENSE](./LICENSE).
