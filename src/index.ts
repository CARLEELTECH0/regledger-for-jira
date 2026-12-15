import Resolver from '@forge/resolver';
import { formatEvidencePacketMarkdown } from './engine/auditor';
import { FRAMEWORKS, isFrameworkId } from './engine/frameworks';
import {
  fetchIssueContext,
  getProjectComplianceSnapshot,
  postAuditCommentAndLabel,
  runAndRecordIssueAudit,
  saveComplianceSignOff,
  searchConfluenceSops,
  setProjectFramework,
} from './services/atlassian';

const resolver = new Resolver();

resolver.define('getIssueAudit', async (req) => {
  const { issueKey, frameworkId } = (req.payload || {}) as {
    issueKey?: string;
    frameworkId?: string;
  };
  if (!issueKey) {
    throw new Error('issueKey is required');
  }
  const override = isFrameworkId(frameworkId) ? frameworkId : undefined;
  return runAndRecordIssueAudit(issueKey, override, 'Jira-Panel');
});

resolver.define('postAuditComment', async (req) => {
  const { issueKey } = (req.payload || {}) as { issueKey?: string };
  if (!issueKey) {
    throw new Error('issueKey is required');
  }
  const audit = await runAndRecordIssueAudit(issueKey, undefined, 'Jira-Comment-Action');
  const posted = await postAuditCommentAndLabel(
    issueKey,
    audit.report,
    audit.ledgerEntry
  );
  return { ...audit, ...posted };
});

resolver.define('recordSignOff', async (req) => {
  const { issueKey, reviewerName, note } = (req.payload || {}) as {
    issueKey?: string;
    reviewerName?: string;
    note?: string;
  };
  if (!issueKey || !reviewerName) {
    throw new Error('issueKey and reviewerName are required');
  }
  return saveComplianceSignOff(issueKey, reviewerName, note);
});

resolver.define('getProjectDashboard', async (req) => {
  const { projectKey } = (req.payload || {}) as { projectKey?: string };
  if (!projectKey) {
    throw new Error('projectKey is required');
  }
  const snapshot = await getProjectComplianceSnapshot(projectKey);
  return {
    ...snapshot,
    frameworks: Object.values(FRAMEWORKS).map((f) => ({
      id: f.id,
      name: f.name,
      shortLabel: f.shortLabel,
      industry: f.industry,
    })),
  };
});

resolver.define('setProjectFramework', async (req) => {
  const { projectKey, frameworkId } = (req.payload || {}) as {
    projectKey?: string;
    frameworkId?: string;
  };
  if (!projectKey || !isFrameworkId(frameworkId)) {
    throw new Error('Valid projectKey and frameworkId are required');
  }
  await setProjectFramework(projectKey, frameworkId);
  return getProjectComplianceSnapshot(projectKey);
});

export const handler = resolver.getDefinitions();

/**
 * Rovo Agent & Atlassian MCP Action Handlers
 */
export async function auditIssueCompliance(payload: {
  issueKey?: string;
  frameworkId?: string;
}) {
  if (!payload?.issueKey) {
    return { error: 'issueKey is required' };
  }
  const override = isFrameworkId(payload.frameworkId)
    ? payload.frameworkId
    : undefined;
  const { report, ledgerEntry, verification } = await runAndRecordIssueAudit(
    payload.issueKey,
    override,
    'Rovo-MCP-Agent'
  );
  return {
    issueKey: report.issueKey,
    framework: report.frameworkName,
    verdict: report.verdict,
    score: report.score,
    criticalFailures: report.criticalFailures,
    controls: report.controls.map((c) => ({
      id: c.id,
      citation: c.citation,
      title: c.title,
      passed: c.passed,
      evidence: c.evidence,
      remediation: c.passed ? undefined : c.remediation,
    })),
    ledgerHash: ledgerEntry.hash,
    ledgerChainValid: verification.valid,
  };
}

export async function checkSopCoverage(payload: { issueKey?: string }) {
  if (!payload?.issueKey) {
    return { error: 'issueKey is required' };
  }
  const issue = await fetchIssueContext(payload.issueKey);
  const candidateSops = await searchConfluenceSops(issue.summary);
  return {
    issueKey: issue.issueKey,
    linkedPagesCount: issue.linkedConfluencePages.length,
    linkedPages: issue.linkedConfluencePages,
    suggestedConfluenceSops: candidateSops,
    hasSopCoverage: issue.linkedConfluencePages.length > 0,
  };
}

export async function generateEvidencePacket(payload: { issueKey?: string }) {
  if (!payload?.issueKey) {
    return { error: 'issueKey is required' };
  }
  const { report, ledgerEntry, verification } = await runAndRecordIssueAudit(
    payload.issueKey,
    undefined,
    'Rovo-MCP-Evidence'
  );
  return {
    issueKey: report.issueKey,
    verdict: report.verdict,
    score: report.score,
    ledgerHash: ledgerEntry.hash,
    ledgerChainValid: verification.valid,
    markdownPacket: formatEvidencePacketMarkdown(report, ledgerEntry),
  };
}

export async function recordComplianceSignoff(payload: {
  issueKey?: string;
  reviewerName?: string;
  note?: string;
}) {
  if (!payload?.issueKey || !payload?.reviewerName) {
    return { error: 'issueKey and reviewerName are required' };
  }
  const result = await saveComplianceSignOff(
    payload.issueKey,
    payload.reviewerName,
    payload.note
  );
  return {
    issueKey: result.report.issueKey,
    verdict: result.report.verdict,
    score: result.report.score,
    signOff: result.report.signOff,
    ledgerIndex: result.ledgerEntry.index,
    ledgerHash: result.ledgerEntry.hash,
    ledgerChainValid: result.verification.valid,
  };
}
