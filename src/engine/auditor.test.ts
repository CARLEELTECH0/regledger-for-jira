import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateIssueCompliance,
  extractPlainTextFromAdf,
  formatAuditCommentAdf,
  formatEvidencePacketMarkdown,
  IssueContext,
} from './auditor';
import { appendLedgerEntry, verifyLedgerChain } from './ledger';

test('extractPlainTextFromAdf extracts nested ADF text and inlineCard URLs', () => {
  const adf = {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Rollback via feature flag.' },
          {
            type: 'inlineCard',
            attrs: { url: 'https://example.atlassian.net/wiki/spaces/FIN/pages/101' },
          },
        ],
      },
    ],
  };

  const extracted = extractPlainTextFromAdf(adf);
  assert.match(extracted, /Rollback via feature flag\./);
  assert.match(extracted, /atlassian\.net\/wiki/);
  assert.equal(extractPlainTextFromAdf(null), '');
  assert.equal(extractPlainTextFromAdf('plain text'), 'plain text');
});

test('evaluateIssueCompliance passes Fintech PCI-DSS/NDPA when all 5 controls are satisfied', () => {
  const issue: IssueContext = {
    issueKey: 'FIN-42',
    projectKey: 'FIN',
    summary: 'Tokenize cardholder PAN before settlement webhook',
    description:
      'No raw PAN stored; uses tokenization for NDPA compliance. Rollback via feature flag kill-switch. QA passed in staging.',
    status: 'In Review',
    assigneeAccountId: 'user-dev-1',
    assigneeName: 'Dev Engineer',
    reporterAccountId: 'user-pm-2',
    reporterName: 'Product Lead',
    labels: ['security-verified'],
    comments: ['Unit tests and integration tests green on PR #88.'],
    linkedConfluencePages: [
      { title: 'PCI-DSS 4.0 Tokenization SOP', url: 'https://example.atlassian.net/wiki/sop' },
    ],
  };

  const report = evaluateIssueCompliance(issue, 'fintech_pci_ndpa');
  assert.equal(report.score, 100);
  assert.equal(report.verdict, 'PASS');
  assert.equal(report.criticalFailures.length, 0);
});

test('evaluateIssueCompliance blocks Fintech ticket on SoD violation and missing rollback/SOP', () => {
  const issue: IssueContext = {
    issueKey: 'FIN-99',
    projectKey: 'FIN',
    summary: 'Hotfix checkout API',
    description: 'Quick patch to payment webhook.',
    status: 'In Progress',
    assigneeAccountId: 'same-user',
    assigneeName: 'Solo Dev',
    reporterAccountId: 'same-user',
    reporterName: 'Solo Dev',
    labels: [],
    comments: [],
    linkedConfluencePages: [],
  };

  const report = evaluateIssueCompliance(issue, 'fintech_pci_ndpa');
  assert.equal(report.verdict, 'BLOCKED');
  assert.ok(report.criticalFailures.some((f) => f.startsWith('FIN-01')));
  assert.ok(report.criticalFailures.some((f) => f.startsWith('FIN-03')));
});

test('evaluateIssueCompliance supports Healthcare HIPAA dual sign-off override', () => {
  const issue: IssueContext = {
    issueKey: 'MED-12',
    projectKey: 'MED',
    summary: 'Sync patient lab PDF to EHR',
    description:
      'Minimum necessary ePHI fields only; AES-256 encryption and audit trail enabled. Downtime rollback documented.',
    status: 'Ready for Release',
    assigneeAccountId: 'same-user',
    reporterAccountId: 'same-user',
    labels: [],
    comments: [],
    linkedConfluencePages: [
      { title: 'Clinical Risk Analysis SOP', url: 'https://example.atlassian.net/wiki/med' },
    ],
    signOff: {
      reviewerName: 'Dr. Amaka (CISO)',
      signedOffAt: '2026-12-15T12:00:00.000Z',
      note: 'Reviewed ePHI encryption scope',
    },
  };

  const report = evaluateIssueCompliance(issue, 'healthcare_hipaa');
  assert.equal(report.score, 100);
  assert.equal(report.verdict, 'PASS');
});

test('SHA-256 hash-chained ledger detects tampering on any historical block', () => {
  const first = appendLedgerEntry([], {
    issueKey: 'FIN-42',
    projectKey: 'FIN',
    frameworkId: 'fintech_pci_ndpa',
    verdict: 'PASS',
    score: 100,
    actor: 'RegLedger-Engine',
    eventType: 'AUDIT',
    timestamp: '2026-12-15T10:00:00.000Z',
  });
  const second = appendLedgerEntry(first.chain, {
    issueKey: 'FIN-43',
    projectKey: 'FIN',
    frameworkId: 'fintech_pci_ndpa',
    verdict: 'BLOCKED',
    score: 20,
    actor: 'RegLedger-Engine',
    eventType: 'AUDIT',
    timestamp: '2026-12-15T10:05:00.000Z',
  });

  const ok = verifyLedgerChain(second.chain);
  assert.equal(ok.valid, true);
  assert.equal(ok.count, 2);

  // Tamper with block 0's score without recomputing chain
  const tampered = second.chain.map((e, idx) =>
    idx === 0 ? { ...e, score: 50 } : e
  );
  const broken = verifyLedgerChain(tampered);
  assert.equal(broken.valid, false);
  assert.equal(broken.brokenAtIndex, 0);
});

test('formatAuditCommentAdf and formatEvidencePacketMarkdown include ledger proof', () => {
  const report = evaluateIssueCompliance(
    {
      issueKey: 'FIN-42',
      projectKey: 'FIN',
      summary: 'Tokenize PAN',
      description: 'Rollback via feature flag. NDPA PII masked. QA passed.',
      status: 'Done',
      assigneeAccountId: 'a',
      reporterAccountId: 'b',
      labels: [],
      comments: [],
      linkedConfluencePages: [{ title: 'SOP', url: 'https://example.atlassian.net/wiki/1' }],
    },
    'fintech_pci_ndpa'
  );
  const { entry } = appendLedgerEntry([], {
    issueKey: 'FIN-42',
    projectKey: 'FIN',
    frameworkId: 'fintech_pci_ndpa',
    verdict: report.verdict,
    score: report.score,
    actor: 'Tester',
    eventType: 'AUDIT',
    timestamp: '2026-12-15T10:00:00.000Z',
  });

  const adf = formatAuditCommentAdf(report, entry);
  assert.equal(adf.type, 'doc');
  const md = formatEvidencePacketMarkdown(report, entry);
  assert.match(md, /SHA-256 Hash/);
  assert.match(md, new RegExp(entry.hash));
});
