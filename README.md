# RegLedger for Jira

**Regulatory Change-Control & Tamper-Evident Evidence Engine for Fintech & Healthcare Teams**  
Built for **Codegeist 2026: Build with context. Ship with confidence.**  
- **Main Track:** Apps for Specialized Industries (Fintech PCI-DSS 4.0 / NDPA & Healthcare HIPAA)
- **Bonus Tracks:** Best Rovo Agent (`rovo:agent`) + Best Atlassian MCP App (`rovo:mcp`) + Teamwork Graph Context

---

## Why RegLedger? (Real 2025–2026 U.S. Data)

- **$11.5M average U.S. data breach cost** (+11% YoY; more than 2× the $4.99M global average) — *IBM / Ponemon Cost of a Data Breach Report, July 2026*
- **#1 & #2 costliest industries globally:** Healthcare (**$6.64M**) and Financial Services (**$6.29M**) — *IBM Report, July 2026*
- **~141M individuals exposed (811+ large breaches in 2025)** and **~91M individuals (637–660 breaches YTD in 2026)** in U.S. healthcare — *U.S. HHS OCR HIPAA Breach Portal*
- **PCI-DSS v4.0 Requirement 6.5 (mandatory since March 31, 2025):** Unvetted Jira changes missing security impact assessments, Segregation of Duties (SoD), or rollback procedures remain a primary driver of U.S. fintech audit findings.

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
