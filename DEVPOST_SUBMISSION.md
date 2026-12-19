# Codegeist 2026 - Devpost Submission Kit

- **Hackathon:** Codegeist 2026: Build with context. Ship with confidence.
- **Deadline:** December 22, 2026 @ 12:00 PM PST (8:00 PM UTC / 9:00 PM WAT)
- **App Name:** RegLedger for Jira
- **Forge App ID:** `ari:cloud:ecosystem::app/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8` (deployed `v2.1.0` to `production`, Runs on Atlassian eligible)
- **Demo Video (YouTube, Public):** https://youtu.be/5B901ftSUHE
- **Live Forge Installation Link (Jira):** https://developer.atlassian.com/console/install/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8?signature=AYABeLgbCBNw%2BImPY61EXXuqYzcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBZPhod9X8w0iTATCQZP1e4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBqBZL8CJXYQnxykCAIBEIA79PAdkzDSpciq0ffhAF24cAH1GP2FnDGi4WYWmSFZep7PYolFb%2Bca2yb4eE%2BT1D9GF3jc8aNph6GaLSEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH8qB5k9tVax1G0XEaDPQZhAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMemlltNZs6yMEYT5iAgEQgDv26aqk5ZdKZ%2FKLTzDwDRCiZ%2BcpSGnhMzJ6rLZLkIQVGoOxdFGtkZzd8rJuDH2v4CgQgxmkhXSwIl9dzQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARmw6HjOewEr0T2WWL30t8YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyJPZtZS%2FvqjUsImiECARCAO4H5AnYeNMiSH2zXF6y6PPGWUAWquv17DKnwdmsVmVXGPIH5ahxhghjG6qidfFiKmP%2Bu38m4ufzm2nsAAgAAAAAMAAAQAAAAAAAAAAAAAAAAAL7Wn1cQIi5SxhUv78EkbIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8fBeyfbe28%2Bex%2Br2WYHYWsDIn4LJTQOKrFFrSuLwQQHRvcbUJPXZZpTQpqgfNeB5h6mYbYx7bu8QQxXHSd0%2Bit5I%3D&product=jira
- **Main Track:** Apps for Specialized Industries
- **Bonus Prize Selected:** Best Agents - Rovo/Assignable agents (also implements `rovo:mcp` and Teamwork Graph `requestGraph`)

---

## Devpost Story

## Inspiration
In fintech and healthcare, one rushed change inside Jira can cost millions. I see it up close in Nigeria and in global incident reports every year.

- In Nigeria, NIBSS reported 52.26 billion Naira lost to digital payment fraud in 2024 (including one internal incident over 30 billion Naira) and 25.85 billion Naira in 2025. The Nigeria Data Protection Commission (NDPC) also fined Fidelity Bank 555.8 million Naira, fined MultiChoice Nigeria 766.2 million Naira, and sent audit notices to more than 1,300 companies.
- Globally, IBM's July 2026 Cost of a Data Breach Report lists the average U.S. breach at $11.5M, with Healthcare ($6.64M) and Financial Services ($6.29M) as the two costliest industries. The U.S. HHS OCR breach portal logged roughly 141 million people exposed in 2025 and about 91 million so far in 2026.

Most of those mistakes do not happen because teams lack policies. They happen on a Friday evening when someone writes "no rollback plan yet" or "testing later" in a Jira ticket, approves their own fix, and ships while a security blocker and a Confluence SOP sit in other tabs. I built RegLedger for Jira so those checks happen right inside Jira before anything ships.

## What it does
RegLedger reads live Jira tickets, comments, issue links, Confluence pages, and Teamwork Graph context, then gates releases automatically.

- Checks tickets against Fintech (PCI-DSS 4.0 and NDPA), Healthcare (HIPAA 164.312), or SOC 2 CC8.1 controls. It understands negation and deferral, so phrases like "no rollback plan yet" or "QA is TBD" fail instead of passing a basic keyword check. It also blocks releases when an unresolved "is blocked by" ticket is still open, and listens for changes in the background with an `avi:jira:updated:issue` trigger.
- Adds a Guided Compliance Input form inside the Jira Issue Panel so engineers can paste rollback notes, data impact, a Confluence SOP URL, and test proof without leaving the ticket.
- Publishes a formatted Audit Certificate page directly to Confluence in one click, pulls in Teamwork Graph context and the SHA-256 ledger digest, and links that page back to the Jira issue.
- Exposes 6 actions to both Rovo (`@RegLedger Release Assistant`) and Atlassian MCP (`rovo:mcp`): `audit-issue-compliance`, `check-sop-coverage`, `generate-evidence-packet`, `record-compliance-signoff`, `publish-confluence-certificate`, and `inspect-teamwork-context`.
- Saves every check and independent reviewer sign-off in a SHA-256 hash-chained ledger inside `@forge/kvs`, shown in the Project Audit Ledger page. If someone alters an old entry, the chain check catches it.

## How we built it
RegLedger runs 100% on Atlassian Forge (`nodejs22.x`, Runs on Atlassian eligible) with Forge UI Kit 2 (`@forge/react` and `@forge/bridge`), `@forge/api`, `@forge/resolver`, `@forge/kvs`, `trigger`, `rovo:agent`, and `rovo:mcp`.

The compliance engine lives in pure TypeScript under `src/engine/`. It parses Jira ADF bodies and comments, checks comment authors for independent peer review, runs clause-level negation checks, formats Confluence Storage Format XHTML certificates, generates a starter GitHub Actions release-gate YAML, and verifies the Node `crypto` SHA-256 chain. Typecheck passes with 0 errors, all 9 unit tests pass, `forge lint` reports 0 errors, and version `2.1.0` is deployed to Forge production (`ari:cloud:ecosystem::app/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8`).

## Adoption, security, and team roles
Teams do not need to migrate tickets or stand up an external backend. After installing the app once on Jira Cloud, an admin opens the Setup and Integrations tab to set the organization name, pick a framework (PCI-DSS/NDPA, HIPAA, or SOC 2), pick a default Confluence space, add optional custom rules, and copy the GitHub Actions gate snippet.

Everything stays inside Atlassian's tenant-isolated `@forge/kvs` storage with no external servers or third-party databases. RegLedger only checks change-control evidence and does not store raw PANs, BVNs, or patient ePHI. External `rovo:mcp` tool access stays off unless an org admin turns it on.

- Engineers fill in rollback notes, data impact, SOP links, and test evidence right in the Jira Issue Panel.
- AppSec and tech leads review tickets independently and clear security blockers.
- Compliance officers, DPOs, and CISOs set custom rules, record role-based sign-offs, ask Rovo for ticket status, and publish Confluence certificates.
- External auditors and partner banks read the Confluence certificates and SHA-256 hashes instead of chasing spreadsheets.

## Challenges and what is next
The hardest part was keeping the negation checker strict enough to catch phrases like "no rollback yet" or "testing pending" without blocking real proof. The other big design job was keeping one small Forge codebase clean across UI Kit 2 panels, background triggers, Rovo chat, and MCP actions, and making sure the `rovo:agent` manifest passed Atlassian's policy rules.

Next, I want to add automatic Confluence SOP draft creation for blocked tickets, scheduled audit summaries, and an Atlassian Marketplace listing.

## How judges can test it
1. Install the live production app on any Jira Cloud site using the [Forge Installation Link](https://developer.atlassian.com/console/install/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8?signature=AYABeLgbCBNw%2BImPY61EXXuqYzcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBZPhod9X8w0iTATCQZP1e4QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBqBZL8CJXYQnxykCAIBEIA79PAdkzDSpciq0ffhAF24cAH1GP2FnDGi4WYWmSFZep7PYolFb%2Bca2yb4eE%2BT1D9GF3jc8aNph6GaLSEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH8qB5k9tVax1G0XEaDPQZhAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMemlltNZs6yMEYT5iAgEQgDv26aqk5ZdKZ%2FKLTzDwDRCiZ%2BcpSGnhMzJ6rLZLkIQVGoOxdFGtkZzd8rJuDH2v4CgQgxmkhXSwIl9dzQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEARmw6HjOewEr0T2WWL30t8YAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyJPZtZS%2FvqjUsImiECARCAO4H5AnYeNMiSH2zXF6y6PPGWUAWquv17DKnwdmsVmVXGPIH5ahxhghjG6qidfFiKmP%2Bu38m4ufzm2nsAAgAAAAAMAAAQAAAAAAAAAAAAAAAAAL7Wn1cQIi5SxhUv78EkbIz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL8fBeyfbe28%2Bex%2Br2WYHYWsDIn4LJTQOKrFFrSuLwQQHRvcbUJPXZZpTQpqgfNeB5h6mYbYx7bu8QQxXHSd0%2Bit5I%3D&product=jira) (App ID `ari:cloud:ecosystem::app/4eddeac5-3baa-4cd7-b60e-f181f4e75ed8`), or deploy from the [GitHub repo](https://github.com/CARLEELTECH0/regledger-for-jira) with `forge register && forge deploy && forge install`.
2. Open any Jira ticket and open **RegLedger Compliance**. Try writing "no rollback plan yet" to watch it block, then add evidence with the guided form, record a dual sign-off, post an audit comment and label, or click **Publish Confluence Certificate**.
3. Open **RegLedger Audit Ledger** in the project sidebar to switch frameworks, open the Setup and Integrations tab to add custom rules or copy the CI/CD snippet, and check the SHA-256 chain status.
4. Open Rovo and ask `@RegLedger Release Assistant` to summarize the release checklist, check Confluence SOP links and Teamwork Graph context, or generate a summary report.
