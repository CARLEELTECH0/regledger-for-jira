import {
  ControlDefinition,
  ControlSeverity,
  CustomControlRule,
  FRAMEWORKS,
  FrameworkId,
} from './frameworks';
import { AuditVerdict, LedgerEntry } from './ledger';

export interface LinkedPage {
  id?: string;
  title: string;
  url: string;
}

export interface SignOffRecord {
  reviewerName: string;
  reviewerRole?: string;
  signedOffAt: string;
  note?: string;
}

export interface GuidedEvidenceInput {
  rollbackPlan?: string;
  dataImpact?: string;
  sopUrl?: string;
  testingEvidence?: string;
}

export interface CommentAuthorEntry {
  accountId?: string;
  displayName?: string;
  body: unknown;
}

export interface GraphSummary {
  source: 'teamwork_graph' | 'cross_product_fallback';
  nodesCount: number;
  edgesCount: number;
  connectedEntities: string[];
}

export interface IssueContext {
  issueKey: string;
  projectKey: string;
  summary: string;
  description: unknown;
  status: string;
  assigneeAccountId?: string;
  assigneeName?: string;
  reporterAccountId?: string;
  reporterName?: string;
  labels: string[];
  comments: unknown[];
  commentAuthors?: CommentAuthorEntry[];
  unresolvedBlockers?: string[];
  linkedConfluencePages: LinkedPage[];
  signOff?: SignOffRecord;
}

export interface ControlEvaluation {
  id: string;
  citation: string;
  title: string;
  weight: number;
  severity: ControlSeverity;
  passed: boolean;
  evidence: string;
  remediation: string;
  isCustom?: boolean;
}

export interface AuditReport {
  issueKey: string;
  projectKey: string;
  summary: string;
  frameworkId: FrameworkId;
  frameworkName: string;
  score: number;
  verdict: AuditVerdict;
  passedCount: number;
  totalCount: number;
  criticalFailures: string[];
  unresolvedBlockers: string[];
  controls: ControlEvaluation[];
  linkedConfluencePages: LinkedPage[];
  signOff?: SignOffRecord;
  evaluatedAt: string;
}

interface AdfNode {
  type?: string;
  text?: string;
  content?: AdfNode[];
  attrs?: Record<string, unknown>;
}

const NEGATION_OR_DEFERRAL_RE =
  /\b(no|not|without|missing|lack(?:ing)?|skip(?:ped|ping)?|todo|tbd|pending|later|none|never|won't|wouldn't|haven't|hasn't|didn't|untested|unverified|blocked|incomplete|not\s+applicable)\b/i;

export function extractPlainTextFromAdf(input: unknown): string {
  if (input == null) return '';
  if (typeof input === 'string') return input;
  if (typeof input !== 'object') return String(input);

  const node = input as AdfNode;
  const parts: string[] = [];

  if (typeof node.text === 'string') {
    parts.push(node.text);
  }
  if (node.type === 'inlineCard' && typeof node.attrs?.url === 'string') {
    parts.push(node.attrs.url);
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      const childText = extractPlainTextFromAdf(child);
      if (childText) parts.push(childText);
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function splitClauses(corpus: string): string[] {
  return corpus
    .split(/[\n.!?;—]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function combineCorpus(issue: IssueContext): string {
  const desc = extractPlainTextFromAdf(issue.description);
  const commentText = (issue.commentAuthors?.length
    ? issue.commentAuthors.map((c) => extractPlainTextFromAdf(c.body))
    : issue.comments.map((c) => extractPlainTextFromAdf(c))
  ).join('. ');
  const labelText = issue.labels.join(' ');
  const pageText = issue.linkedConfluencePages
    .map((p) => `${p.title} ${p.url}`)
    .join('. ');
  return [issue.summary, desc, commentText, labelText, pageText]
    .filter(Boolean)
    .join('. ');
}

function hasSeparationOfDuties(issue: IssueContext): { passed: boolean; evidence: string } {
  if (issue.signOff) {
    const roleTag = issue.signOff.reviewerRole ? ` [${issue.signOff.reviewerRole}]` : '';
    return {
      passed: true,
      evidence: `Dual compliance sign-off recorded by ${issue.signOff.reviewerName}${roleTag} at ${issue.signOff.signedOffAt}.`,
    };
  }
  if (!issue.assigneeAccountId) {
    return {
      passed: false,
      evidence: 'No assignee is set to verify independent implementation vs reporter.',
    };
  }
  if (
    issue.reporterAccountId &&
    issue.assigneeAccountId === issue.reporterAccountId
  ) {
    return {
      passed: false,
      evidence: `Reporter and assignee are the same user (${issue.assigneeName || issue.assigneeAccountId}) with no dual sign-off.`,
    };
  }
  return {
    passed: true,
    evidence: `Reporter (${issue.reporterName || issue.reporterAccountId || 'unknown'}) is independent from assignee (${issue.assigneeName || issue.assigneeAccountId}).`,
  };
}

function hasConfluenceSop(issue: IssueContext, corpus: string): { passed: boolean; evidence: string } {
  if (issue.linkedConfluencePages.length > 0) {
    const titles = issue.linkedConfluencePages.map((p) => p.title).join(', ');
    return {
      passed: true,
      evidence: `Linked Confluence page(s): ${titles}.`,
    };
  }
  if (/\/wiki\/|atlassian\.net\/wiki/i.test(corpus)) {
    return {
      passed: true,
      evidence: 'Confluence wiki reference detected in ticket content.',
    };
  }
  return {
    passed: false,
    evidence: 'No linked Confluence SOP, RFC, or risk analysis page found.',
  };
}

export function evaluateEvidenceWithNegation(
  corpus: string,
  positiveRegex: RegExp,
  passMessage: string,
  failMessage: string,
  allowPositivePhrases?: RegExp
): { passed: boolean; evidence: string } {
  const clauses = splitClauses(corpus);
  let negatedCatch: string | undefined;

  for (const clause of clauses) {
    const match = clause.match(positiveRegex);
    if (!match) continue;

    if (allowPositivePhrases && allowPositivePhrases.test(clause)) {
      return { passed: true, evidence: `${passMessage} (verified clause: "${clause.slice(0, 80)}").` };
    }

    if (NEGATION_OR_DEFERRAL_RE.test(clause)) {
      negatedCatch = clause;
      continue;
    }

    return { passed: true, evidence: `${passMessage} (matched: "${match[0]}").` };
  }

  if (negatedCatch) {
    return {
      passed: false,
      evidence: `Negation/deferral caught in ticket text: "${negatedCatch.slice(0, 90)}" — ${failMessage}`,
    };
  }

  return { passed: false, evidence: failMessage };
}

function evaluateQaAndPeerReview(
  issue: IssueContext,
  corpus: string
): { passed: boolean; evidence: string } {
  if (issue.commentAuthors?.length && issue.assigneeAccountId) {
    for (const c of issue.commentAuthors) {
      if (!c.accountId || c.accountId === issue.assigneeAccountId) continue;
      const text = extractPlainTextFromAdf(c.body);
      const res = evaluateEvidenceWithNegation(
        text,
        /\b(lgtm|approved|peer[\s-]?review(?:ed)?|qa[\s-]?pass(?:ed)?|verified|tests?\s+(?:pass|green))\b/i,
        `Independent peer-review evidence by ${c.displayName || c.accountId}`,
        ''
      );
      if (res.passed) return res;
    }
  }

  return evaluateEvidenceWithNegation(
    corpus,
    /\b(test(?:ed|ing|s)?\s+(?:pass(?:ed)?|green|verified|complete)|qa[\s-]?pass(?:ed)?|unit\s+test(?:s)?\s+pass|integration\s+test(?:s)?\s+pass|staging\s+verified|pr\s+#?\d+|peer[\s-]?review(?:ed)?|security[\s-]?verified)\b/i,
    'Testing/peer-review verification found',
    'No valid QA, passing test run, or peer-review verification evidence found.'
  );
}

function evaluateControl(
  control: ControlDefinition,
  issue: IssueContext,
  corpus: string
): ControlEvaluation {
  let check: { passed: boolean; evidence: string };

  switch (control.id) {
    case 'FIN-01':
    case 'MED-02':
    case 'SOC-01':
      check = hasSeparationOfDuties(issue);
      break;

    case 'FIN-02':
    case 'MED-03':
    case 'SOC-03':
      check = hasConfluenceSop(issue, corpus);
      break;

    case 'FIN-03':
    case 'MED-05':
    case 'SOC-04':
      check = evaluateEvidenceWithNegation(
        corpus,
        /\b(rollback|revert|backout|kill[\s-]?switch|feature[\s-]?flag|downtime\s+(?:plan|fallback)|contingency|failover|restore\s+procedure)\b/i,
        'Rollback/contingency steps documented',
        'No active rollback, revert, or contingency procedure detected.'
      );
      break;

    case 'FIN-04':
      check = evaluateEvidenceWithNegation(
        corpus,
        /\b(pii|cardholder|pan|pci|ndpa|gdpr|bvn|tokeniz(?:e|ed|ation)|encrypt(?:ed|ion)|mask(?:ed|ing))\b/i,
        'PII/cardholder data impact addressed',
        'No valid PII, NDPA, or cardholder data impact assessment found.',
        /\b(no\s+(?:pii|cardholder|pan)|zero\s+pii|does\s+not\s+(?:store|touch|process)\s+(?:pii|pan|cardholder))\b/i
      );
      break;

    case 'MED-01':
      check = evaluateEvidenceWithNegation(
        corpus,
        /\b(phi|ephi|hipaa|patient\s+data|minimum\s+necessary|de-?identif(?:ied|ication))\b/i,
        'PHI scope / minimum-necessary check documented',
        'No valid PHI/ePHI exposure or minimum-necessary assessment found.',
        /\b(no\s+(?:phi|ephi)|zero\s+phi|does\s+not\s+(?:store|touch|expose)\s+(?:phi|ephi))\b/i
      );
      break;

    case 'MED-04':
      check = evaluateEvidenceWithNegation(
        corpus,
        /\b(tls|aes(?:-\d+)?|encrypt(?:ed|ion)|audit\s+log(?:s|ging)?|audit\s+trail|kms|mfa|access\s+log(?:s)?)\b/i,
        'Encryption / audit trail controls documented',
        'No valid encryption (TLS/AES) or audit trail verification notes found.'
      );
      break;

    case 'FIN-05':
    case 'SOC-02':
      check = evaluateQaAndPeerReview(issue, corpus);
      break;

    case 'SOC-05':
      check = evaluateEvidenceWithNegation(
        corpus,
        /\b(low[\s-]?risk|medium[\s-]?risk|high[\s-]?risk|risk[\s-]?(?:tier|level|impact)|blast\s+radius)\b/i,
        'Change risk classification documented',
        'No change risk tier or blast-radius classification found.',
        /\bno\s+breaking\s+changes?\b/i
      );
      break;

    default:
      check = { passed: false, evidence: 'Unsupported control evaluator.' };
  }

  return {
    id: control.id,
    citation: control.citation,
    title: control.title,
    weight: control.weight,
    severity: control.severity,
    passed: check.passed,
    evidence: check.evidence,
    remediation: control.remediation,
  };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function evaluateCustomControl(
  rule: CustomControlRule,
  corpus: string
): ControlEvaluation {
  const keywords = rule.requiredKeyword
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const pattern =
    keywords.length > 0
      ? new RegExp(`(${keywords.map(escapeRegExp).join('|')})`, 'i')
      : /$^/;

  const check = evaluateEvidenceWithNegation(
    corpus,
    pattern,
    `Organization policy evidence matched (${rule.requiredKeyword})`,
    `Missing required organization control evidence (${rule.requiredKeyword}).`
  );

  return {
    id: rule.id,
    citation: rule.citation || 'Organization Policy',
    title: rule.title,
    weight: 15,
    severity: rule.severity || 'high',
    passed: check.passed,
    evidence: check.evidence,
    remediation: rule.remediation,
    isCustom: true,
  };
}

export function evaluateIssueCompliance(
  issue: IssueContext,
  frameworkId: FrameworkId = 'fintech_pci_ndpa',
  customControls: CustomControlRule[] = []
): AuditReport {
  const framework = FRAMEWORKS[frameworkId];
  const corpus = combineCorpus(issue);
  const baseControls = framework.controls.map((c) => evaluateControl(c, issue, corpus));
  const extraControls = customControls.map((r) => evaluateCustomControl(r, corpus));
  const controls = [...baseControls, ...extraControls];
  const unresolvedBlockers = issue.unresolvedBlockers || [];

  const totalWeight = controls.reduce((sum, c) => sum + c.weight, 0);
  const earnedWeight = controls.reduce((sum, c) => (c.passed ? sum + c.weight : sum), 0);
  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const criticalFailures = controls
    .filter((c) => !c.passed && c.severity === 'critical')
    .map((c) => `${c.id}: ${c.title}`);

  if (unresolvedBlockers.length > 0) {
    criticalFailures.push(`BLOCKERS: Unresolved blocker issue(s) (${unresolvedBlockers.join(', ')})`);
  }

  let verdict: AuditVerdict;
  if (score >= 80 && criticalFailures.length === 0) {
    verdict = 'PASS';
  } else if (score >= 60 && criticalFailures.length === 0) {
    verdict = 'NEEDS_REVIEW';
  } else {
    verdict = 'BLOCKED';
  }

  return {
    issueKey: issue.issueKey,
    projectKey: issue.projectKey,
    summary: issue.summary,
    frameworkId,
    frameworkName: framework.name,
    score,
    verdict,
    passedCount: controls.filter((c) => c.passed).length,
    totalCount: controls.length,
    criticalFailures,
    unresolvedBlockers,
    controls,
    linkedConfluencePages: issue.linkedConfluencePages,
    signOff: issue.signOff,
    evaluatedAt: new Date().toISOString(),
  };
}

export function formatGuidedEvidenceCommentAdf(
  input: GuidedEvidenceInput
): Record<string, unknown> {
  const lines: string[] = [];
  if (input.rollbackPlan?.trim()) {
    lines.push(`Rollback Plan: ${input.rollbackPlan.trim()}`);
  }
  if (input.dataImpact?.trim()) {
    lines.push(`Data / Privacy Impact: ${input.dataImpact.trim()}`);
  }
  if (input.testingEvidence?.trim()) {
    lines.push(`Verification / QA Evidence: ${input.testingEvidence.trim()}`);
  }
  if (input.sopUrl?.trim()) {
    lines.push(`Confluence SOP Reference: ${input.sopUrl.trim()}`);
  }

  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'RegLedger Guided Compliance Evidence Submitted',
            marks: [{ type: 'strong' }],
          },
        ],
      },
      {
        type: 'bulletList',
        content: lines.map((line) => ({
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: line }],
            },
          ],
        })),
      },
    ],
  };
}

export function formatAuditCommentAdf(
  report: AuditReport,
  ledgerEntry?: LedgerEntry
): Record<string, unknown> {
  const headerText = `RegLedger Audit (${report.frameworkName}) — Verdict: ${report.verdict} (${report.score}/100)`;
  const controlItems = report.controls.map((c) => ({
    type: 'listItem',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `[${c.passed ? 'PASS' : 'FAIL'}] ${c.id} (${c.citation}) — ${c.title}: ${c.passed ? c.evidence : c.remediation}`,
          },
        ],
      },
    ],
  }));

  if (report.unresolvedBlockers.length > 0) {
    controlItems.push({
      type: 'listItem',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: `[BLOCKER] Unresolved Jira blocking issues detected: ${report.unresolvedBlockers.join(', ')}`,
            },
          ],
        },
      ],
    });
  }

  const footerText = ledgerEntry
    ? `SHA-256 Ledger Proof #${ledgerEntry.index}: ${ledgerEntry.hash} (prev: ${ledgerEntry.prevHash.slice(0, 12)}...)`
    : `Evaluated at ${report.evaluatedAt}`;

  return {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: headerText,
            marks: [{ type: 'strong' }],
          },
        ],
      },
      {
        type: 'bulletList',
        content: controlItems,
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: footerText,
            marks: [{ type: 'code' }],
          },
        ],
      },
    ],
  };
}

export function formatEvidencePacketMarkdown(
  report: AuditReport,
  ledgerEntry?: LedgerEntry,
  organizationName?: string
): string {
  const lines = [
    `# RegLedger Compliance Evidence Packet: ${report.issueKey}`,
    ``,
  ];
  if (organizationName) {
    lines.push(`- **Organization:** ${organizationName}`);
  }
  lines.push(
    `- **Summary:** ${report.summary}`,
    `- **Framework:** ${report.frameworkName}`,
    `- **Verdict:** ${report.verdict} (${report.score}/100)`,
    `- **Controls Passed:** ${report.passedCount}/${report.totalCount}`,
    `- **Evaluated At:** ${report.evaluatedAt}`
  );

  if (report.unresolvedBlockers.length > 0) {
    lines.push(`- **Unresolved Blockers:** ${report.unresolvedBlockers.join(', ')}`);
  }
  if (report.signOff) {
    const roleSuffix = report.signOff.reviewerRole
      ? ` — ${report.signOff.reviewerRole}`
      : '';
    lines.push(
      `- **Dual Sign-Off:** ${report.signOff.reviewerName}${roleSuffix} (${report.signOff.signedOffAt})`
    );
  }
  if (ledgerEntry) {
    lines.push(`- **Ledger Entry #:** ${ledgerEntry.index}`);
    lines.push(`- **SHA-256 Hash:** \`${ledgerEntry.hash}\``);
    lines.push(`- **Prev Hash:** \`${ledgerEntry.prevHash}\``);
  }

  lines.push('', '## Control Breakdown', '');
  for (const c of report.controls) {
    lines.push(
      `- **[${c.passed ? 'PASS' : 'FAIL'}] ${c.id} (${c.citation}) — ${c.title}**`
    );
    lines.push(`  - Evidence: ${c.evidence}`);
    if (!c.passed) {
      lines.push(`  - Remediation: ${c.remediation}`);
    }
  }

  if (report.linkedConfluencePages.length > 0) {
    lines.push('', '## Linked Confluence SOPs', '');
    for (const page of report.linkedConfluencePages) {
      lines.push(`- [${page.title}](${page.url})`);
    }
  }

  return lines.join('\n');
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatConfluenceCertificateStorageXml(
  report: AuditReport,
  ledgerEntry?: LedgerEntry,
  graphSummary?: GraphSummary,
  organizationName?: string
): string {
  const statusColor =
    report.verdict === 'PASS'
      ? 'Green'
      : report.verdict === 'NEEDS_REVIEW'
      ? 'Yellow'
      : 'Red';

  const controlRows = report.controls
    .map(
      (c) => `<tr>
        <td><strong>${escapeXml(c.id)}</strong><br/><sub>${escapeXml(c.citation)}</sub></td>
        <td>${escapeXml(c.title)}</td>
        <td><strong>${c.passed ? 'PASS' : 'FAIL'}</strong></td>
        <td>${escapeXml(c.passed ? c.evidence : c.remediation)}</td>
      </tr>`
    )
    .join('\n');

  const graphSection = graphSummary
    ? `<h2>Teamwork Graph Context</h2>
       <p>Source: <strong>${escapeXml(graphSummary.source)}</strong> | Nodes: ${graphSummary.nodesCount} | Edges: ${graphSummary.edgesCount}</p>
       <ul>${graphSummary.connectedEntities.map((e) => `<li>${escapeXml(e)}</li>`).join('')}</ul>`
    : '';

  const signOffText = report.signOff
    ? `${report.signOff.reviewerName}${report.signOff.reviewerRole ? ` (${report.signOff.reviewerRole})` : ''} at ${report.signOff.signedOffAt}`
    : 'Not recorded';

  return `<ac:structured-macro ac:name="info">
  <ac:rich-text-body>
    <p><strong>RegLedger Regulatory Audit Certificate</strong>${organizationName ? ` · ${escapeXml(organizationName)}` : ''} — Issue <strong>${escapeXml(report.issueKey)}</strong> | Verdict: <ac:structured-macro ac:name="status"><ac:parameter ac:name="colour">${statusColor}</ac:parameter><ac:parameter ac:name="title">${escapeXml(report.verdict)} (${report.score}/100)</ac:parameter></ac:structured-macro></p>
  </ac:rich-text-body>
</ac:structured-macro>
<h2>Audit Metadata</h2>
<table>
  <tbody>
    ${organizationName ? `<tr><th>Organization</th><td>${escapeXml(organizationName)}</td></tr>` : ''}
    <tr><th>Jira Issue</th><td>${escapeXml(report.issueKey)} — ${escapeXml(report.summary)}</td></tr>
    <tr><th>Framework</th><td>${escapeXml(report.frameworkName)}</td></tr>
    <tr><th>Score &amp; Verdict</th><td>${report.score}/100 (${escapeXml(report.verdict)})</td></tr>
    <tr><th>Dual Sign-Off</th><td>${escapeXml(signOffText)}</td></tr>
    <tr><th>Evaluated At</th><td>${escapeXml(report.evaluatedAt)}</td></tr>
    <tr><th>SHA-256 Ledger Proof</th><td><code>${escapeXml(ledgerEntry ? `#${ledgerEntry.index} | ${ledgerEntry.hash}` : 'Pending')}</code></td></tr>
  </tbody>
</table>
<h2>Control Evaluation Matrix</h2>
<table>
  <thead>
    <tr><th>Control</th><th>Requirement</th><th>Status</th><th>Evidence / Remediation</th></tr>
  </thead>
  <tbody>
    ${controlRows}
  </tbody>
</table>
${graphSection}`;
}

export function generateCiCdGateYaml(projectKey: string): string {
  const safeKey = projectKey || 'FIN';
  return `# .github/workflows/regledger-release-gate.yml
name: RegLedger Compliance Release Gate
on:
  pull_request:
    branches: [main]
jobs:
  verify-jira-compliance:
    runs-on: ubuntu-latest
    steps:
      - name: Check Jira Issue ${safeKey}-* RegLedger Label
        env:
          JIRA_BASE_URL: \${{ secrets.JIRA_BASE_URL }}
          JIRA_EMAIL: \${{ secrets.JIRA_EMAIL }}
          JIRA_API_TOKEN: \${{ secrets.JIRA_API_TOKEN }}
        run: |
          ISSUE_KEY=$(echo "\${{ github.head_ref }}" | grep -oE '${safeKey}-[0-9]+' | head -n1)
          test -n "$ISSUE_KEY" || { echo "Branch name must contain ${safeKey}-<id>"; exit 1; }
          LABELS=$(curl -sf -u "$JIRA_EMAIL:$JIRA_API_TOKEN" "$JIRA_BASE_URL/rest/api/3/issue/$ISSUE_KEY?fields=labels" | jq -r '.fields.labels[]')
          echo "$LABELS" | grep -qx "regledger-passed" || { echo "Blocked by RegLedger compliance gate"; exit 1; }`;
}
