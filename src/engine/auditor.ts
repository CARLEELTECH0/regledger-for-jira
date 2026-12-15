import {
  ControlDefinition,
  ControlSeverity,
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
  signedOffAt: string;
  note?: string;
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

function combineCorpus(issue: IssueContext): string {
  const desc = extractPlainTextFromAdf(issue.description);
  const commentText = issue.comments
    .map((c) => extractPlainTextFromAdf(c))
    .join(' ');
  const labelText = issue.labels.join(' ');
  const pageText = issue.linkedConfluencePages
    .map((p) => `${p.title} ${p.url}`)
    .join(' ');
  return `${issue.summary} ${desc} ${commentText} ${labelText} ${pageText}`.trim();
}

function hasSeparationOfDuties(issue: IssueContext): { passed: boolean; evidence: string } {
  if (issue.signOff) {
    return {
      passed: true,
      evidence: `Dual compliance sign-off recorded by ${issue.signOff.reviewerName} at ${issue.signOff.signedOffAt}.`,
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

function evaluatePattern(
  corpus: string,
  regex: RegExp,
  passMessage: string,
  failMessage: string
): { passed: boolean; evidence: string } {
  const match = corpus.match(regex);
  if (match) {
    return { passed: true, evidence: `${passMessage} (matched: "${match[0]}").` };
  }
  return { passed: false, evidence: failMessage };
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
      check = evaluatePattern(
        corpus,
        /\b(rollback|revert|backout|kill[\s-]?switch|feature[\s-]?flag|downtime|contingency|failover|restore)\b/i,
        'Rollback/contingency steps documented',
        'No rollback, revert, or contingency procedure detected in description or comments.'
      );
      break;

    case 'FIN-04':
      check = evaluatePattern(
        corpus,
        /\b(pii|cardholder|pan|pci|ndpa|gdpr|bvn|tokeniz|encrypt|masking|no\s+pii|no\s+cardholder)\b/i,
        'PII/cardholder data impact addressed',
        'No PII, NDPA, or cardholder data impact assessment found.'
      );
      break;

    case 'MED-01':
      check = evaluatePattern(
        corpus,
        /\b(phi|ephi|hipaa|patient|minimum\s+necessary|de-?identif|no\s+phi)\b/i,
        'PHI scope / minimum-necessary check documented',
        'No PHI/ePHI exposure or minimum-necessary assessment found.'
      );
      break;

    case 'MED-04':
      check = evaluatePattern(
        corpus,
        /\b(tls|aes|encrypt|audit\s+log|audit\s+trail|kms|mfa|access\s+log)\b/i,
        'Encryption / audit trail controls documented',
        'No encryption (TLS/AES) or audit trail verification notes found.'
      );
      break;

    case 'FIN-05':
    case 'SOC-02':
      check = evaluatePattern(
        corpus,
        /\b(test(ed|ing)?|qa[\s-]?pass(ed)?|unit\s+test|integration\s+test|staging|pr\s+#?\d+|peer[\s-]?review|security[\s-]?verified)\b/i,
        'Testing/peer-review verification found',
        'No QA, automated test, or peer-review verification evidence found.'
      );
      break;

    case 'SOC-05':
      check = evaluatePattern(
        corpus,
        /\b(low[\s-]?risk|medium[\s-]?risk|high[\s-]?risk|risk[\s-]?(tier|level|impact)|blast\s+radius|no\s+breaking)\b/i,
        'Change risk classification documented',
        'No change risk tier or blast-radius classification found.'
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

export function evaluateIssueCompliance(
  issue: IssueContext,
  frameworkId: FrameworkId = 'fintech_pci_ndpa'
): AuditReport {
  const framework = FRAMEWORKS[frameworkId];
  const corpus = combineCorpus(issue);
  const controls = framework.controls.map((c) => evaluateControl(c, issue, corpus));

  const totalWeight = controls.reduce((sum, c) => sum + c.weight, 0);
  const earnedWeight = controls.reduce((sum, c) => (c.passed ? sum + c.weight : sum), 0);
  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const criticalFailures = controls
    .filter((c) => !c.passed && c.severity === 'critical')
    .map((c) => `${c.id}: ${c.title}`);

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
    controls,
    linkedConfluencePages: issue.linkedConfluencePages,
    signOff: issue.signOff,
    evaluatedAt: new Date().toISOString(),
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
  ledgerEntry?: LedgerEntry
): string {
  const lines = [
    `# RegLedger Compliance Evidence Packet: ${report.issueKey}`,
    ``,
    `- **Summary:** ${report.summary}`,
    `- **Framework:** ${report.frameworkName}`,
    `- **Verdict:** ${report.verdict} (${report.score}/100)`,
    `- **Controls Passed:** ${report.passedCount}/${report.totalCount}`,
    `- **Evaluated At:** ${report.evaluatedAt}`,
  ];

  if (report.signOff) {
    lines.push(
      `- **Dual Sign-Off:** ${report.signOff.reviewerName} (${report.signOff.signedOffAt})`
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
