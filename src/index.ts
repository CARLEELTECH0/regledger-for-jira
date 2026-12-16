import Resolver from '@forge/resolver';
import { formatEvidencePacketMarkdown, GuidedEvidenceInput } from './engine/auditor';
import {
  CustomControlRule,
  FRAMEWORKS,
  isFrameworkId,
  ProjectComplianceConfig,
} from './engine/frameworks';
import {
  fetchIssueContext,
  fetchTeamworkGraphContext,
  getProjectComplianceSnapshot,
  getProjectConfig,
  handleIssueUpdatedEvent,
  postAuditCommentAndLabel,
  publishConfluenceAuditCertificate,
  runAndRecordIssueAudit,
  saveComplianceSignOff,
  saveProjectConfig,
  searchConfluenceSops,
  setProjectFramework,
  submitGuidedComplianceEvidence,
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

resolver.define('submitGuidedEvidence', async (req) => {
  const payload = (req.payload || {}) as GuidedEvidenceInput & { issueKey?: string };
  if (!payload.issueKey) {
    throw new Error('issueKey is required');
  }
  return submitGuidedComplianceEvidence(payload.issueKey, {
    rollbackPlan: payload.rollbackPlan,
    dataImpact: payload.dataImpact,
    sopUrl: payload.sopUrl,
    testingEvidence: payload.testingEvidence,
  });
});

resolver.define('getTeamworkContext', async (req) => {
  const { issueKey } = (req.payload || {}) as { issueKey?: string };
  if (!issueKey) {
    throw new Error('issueKey is required');
  }
  return fetchTeamworkGraphContext(issueKey);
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

resolver.define('publishConfluenceCertificate', async (req) => {
  const { issueKey, spaceKey } = (req.payload || {}) as {
    issueKey?: string;
    spaceKey?: string;
  };
  if (!issueKey) {
    throw new Error('issueKey is required');
  }
  return publishConfluenceAuditCertificate(issueKey, spaceKey);
});

resolver.define('recordSignOff', async (req) => {
  const { issueKey, reviewerName, reviewerRole, note } = (req.payload || {}) as {
    issueKey?: string;
    reviewerName?: string;
    reviewerRole?: string;
    note?: string;
  };
  if (!issueKey || !reviewerName) {
    throw new Error('issueKey and reviewerName are required');
  }
  return saveComplianceSignOff(issueKey, reviewerName, reviewerRole, note);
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

resolver.define('saveProjectConfig', async (req) => {
  const payload = (req.payload || {}) as Partial<ProjectComplianceConfig> & {
    projectKey?: string;
    customControls?: CustomControlRule[];
  };
  if (!payload.projectKey) {
    throw new Error('projectKey is required');
  }
  await saveProjectConfig(payload.projectKey, {
    organizationName: payload.organizationName,
    frameworkId: payload.frameworkId,
    defaultConfluenceSpace: payload.defaultConfluenceSpace,
    authorizedApprovers: payload.authorizedApprovers,
    customControls: payload.customControls,
  });
  return getProjectComplianceSnapshot(payload.projectKey);
});

export const handler = resolver.getDefinitions();

/**
 * Event-Driven Auto-Audit Trigger (avi:jira:updated:issue)
 */
export async function issueUpdatedTrigger(event: {
  issue?: { key?: string };
}) {
  const issueKey = event?.issue?.key;
  if (!issueKey) return;
  try {
    await handleIssueUpdatedEvent(issueKey);
  } catch (err) {
    console.error(`[RegLedger Auto-Trigger] Failed for ${issueKey}:`, err);
  }
}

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
  const { report, ledgerEntry, verification, config } = await runAndRecordIssueAudit(
    payload.issueKey,
    override,
    'Rovo-MCP-Agent'
  );
  return {
    organizationName: config.organizationName,
    issueKey: report.issueKey,
    framework: report.frameworkName,
    verdict: report.verdict,
    score: report.score,
    criticalFailures: report.criticalFailures,
    unresolvedBlockers: report.unresolvedBlockers,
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
  const { report, ledgerEntry, verification, config } = await runAndRecordIssueAudit(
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
    markdownPacket: formatEvidencePacketMarkdown(
      report,
      ledgerEntry,
      config.organizationName
    ),
  };
}

export async function recordComplianceSignoff(payload: {
  issueKey?: string;
  reviewerName?: string;
  reviewerRole?: string;
  note?: string;
}) {
  if (!payload?.issueKey || !payload?.reviewerName) {
    return { error: 'issueKey and reviewerName are required' };
  }
  const result = await saveComplianceSignOff(
    payload.issueKey,
    payload.reviewerName,
    payload.reviewerRole || 'Compliance Officer',
    payload.note
  );
  const cfg = await getProjectConfig(result.report.projectKey);
  return {
    organizationName: cfg.organizationName,
    issueKey: result.report.issueKey,
    verdict: result.report.verdict,
    score: result.report.score,
    signOff: result.report.signOff,
    ledgerIndex: result.ledgerEntry.index,
    ledgerHash: result.ledgerEntry.hash,
    ledgerChainValid: result.verification.valid,
  };
}

export async function publishConfluenceCertificateAction(payload: {
  issueKey?: string;
  spaceKey?: string;
}) {
  if (!payload?.issueKey) {
    return { error: 'issueKey is required' };
  }
  return publishConfluenceAuditCertificate(payload.issueKey, payload.spaceKey);
}

export async function inspectTeamworkContextAction(payload: {
  issueKey?: string;
}) {
  if (!payload?.issueKey) {
    return { error: 'issueKey is required' };
  }
  return fetchTeamworkGraphContext(payload.issueKey);
}
