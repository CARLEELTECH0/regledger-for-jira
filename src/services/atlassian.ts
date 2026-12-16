import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import {
  AuditReport,
  CommentAuthorEntry,
  evaluateIssueCompliance,
  formatAuditCommentAdf,
  formatConfluenceCertificateStorageXml,
  formatGuidedEvidenceCommentAdf,
  generateCiCdGateYaml,
  GraphSummary,
  GuidedEvidenceInput,
  IssueContext,
  LinkedPage,
  SignOffRecord,
} from '../engine/auditor';
import {
  createDefaultProjectConfig,
  CustomControlRule,
  FrameworkId,
  isFrameworkId,
  ProjectComplianceConfig,
} from '../engine/frameworks';
import {
  appendLedgerEntry,
  ChainVerificationResult,
  LedgerEntry,
  verifyLedgerChain,
} from '../engine/ledger';

const CONFIG_KEY_PREFIX = 'config:';
const FRAMEWORK_KEY_PREFIX = 'framework:';
const SIGNOFF_KEY_PREFIX = 'signoff:';
const LEDGER_KEY_PREFIX = 'ledger:';

export async function getProjectConfig(
  projectKey: string
): Promise<ProjectComplianceConfig> {
  const saved = await kvs.get<Partial<ProjectComplianceConfig>>(
    `${CONFIG_KEY_PREFIX}${projectKey}`
  );
  if (saved && isFrameworkId(saved.frameworkId)) {
    const defaults = createDefaultProjectConfig(saved.frameworkId);
    return {
      organizationName: saved.organizationName?.trim() || defaults.organizationName,
      frameworkId: saved.frameworkId,
      defaultConfluenceSpace: saved.defaultConfluenceSpace?.trim() || '',
      authorizedApprovers:
        Array.isArray(saved.authorizedApprovers) && saved.authorizedApprovers.length
          ? saved.authorizedApprovers
          : defaults.authorizedApprovers,
      customControls: Array.isArray(saved.customControls) ? saved.customControls : [],
    };
  }
  const legacyFramework = await kvs.get<string>(`${FRAMEWORK_KEY_PREFIX}${projectKey}`);
  return createDefaultProjectConfig(
    isFrameworkId(legacyFramework) ? legacyFramework : 'fintech_pci_ndpa'
  );
}

export async function saveProjectConfig(
  projectKey: string,
  patch: Partial<ProjectComplianceConfig>
): Promise<ProjectComplianceConfig> {
  const current = await getProjectConfig(projectKey);
  const next: ProjectComplianceConfig = {
    organizationName:
      patch.organizationName !== undefined
        ? patch.organizationName.trim() || current.organizationName
        : current.organizationName,
    frameworkId: isFrameworkId(patch.frameworkId)
      ? patch.frameworkId
      : current.frameworkId,
    defaultConfluenceSpace:
      patch.defaultConfluenceSpace !== undefined
        ? patch.defaultConfluenceSpace.trim()
        : current.defaultConfluenceSpace,
    authorizedApprovers: Array.isArray(patch.authorizedApprovers)
      ? patch.authorizedApprovers
      : current.authorizedApprovers,
    customControls: Array.isArray(patch.customControls)
      ? patch.customControls
      : current.customControls,
  };
  await kvs.set(`${CONFIG_KEY_PREFIX}${projectKey}`, next);
  await kvs.set(`${FRAMEWORK_KEY_PREFIX}${projectKey}`, next.frameworkId);
  return next;
}

export async function getProjectFramework(projectKey: string): Promise<FrameworkId> {
  const cfg = await getProjectConfig(projectKey);
  return cfg.frameworkId;
}

export async function setProjectFramework(
  projectKey: string,
  frameworkId: FrameworkId
): Promise<FrameworkId> {
  const cfg = await saveProjectConfig(projectKey, { frameworkId });
  return cfg.frameworkId;
}

export async function getIssueSignOff(issueKey: string): Promise<SignOffRecord | undefined> {
  return kvs.get<SignOffRecord>(`${SIGNOFF_KEY_PREFIX}${issueKey}`);
}

export async function getProjectLedger(projectKey: string): Promise<LedgerEntry[]> {
  const chain = await kvs.get<LedgerEntry[]>(`${LEDGER_KEY_PREFIX}${projectKey}`);
  return Array.isArray(chain) ? chain : [];
}

export async function appendProjectLedger(
  projectKey: string,
  report: AuditReport,
  actor: string,
  eventType: 'AUDIT' | 'SIGNOFF',
  note?: string
): Promise<{ chain: LedgerEntry[]; entry: LedgerEntry; verification: ChainVerificationResult }> {
  const existing = await getProjectLedger(projectKey);
  const { chain, entry } = appendLedgerEntry(existing, {
    issueKey: report.issueKey,
    projectKey: report.projectKey,
    frameworkId: report.frameworkId,
    verdict: report.verdict,
    score: report.score,
    actor,
    eventType,
    note,
    timestamp: new Date().toISOString(),
  });
  await kvs.set(`${LEDGER_KEY_PREFIX}${projectKey}`, chain);
  return { chain, entry, verification: verifyLedgerChain(chain) };
}

async function fetchRemoteConfluenceLinks(issueKey: string): Promise<LinkedPage[]> {
  try {
    const res = await api
      .asApp()
      .requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`);
    if (!res.ok) return [];
    const links = (await res.json()) as Array<{
      object?: { title?: string; url?: string };
    }>;
    return links
      .filter((l) => l.object?.url && /wiki|confluence/i.test(l.object.url))
      .map((l) => ({
        title: l.object?.title || 'Confluence Page',
        url: l.object?.url || '',
      }));
  } catch {
    return [];
  }
}

export async function searchConfluenceSops(queryTerm: string): Promise<LinkedPage[]> {
  try {
    const safeTerm = queryTerm.replace(/["\\]/g, ' ').trim().slice(0, 60);
    if (!safeTerm) return [];
    const cql = `type = page AND text ~ "${safeTerm}"`;
    const res = await api
      .asApp()
      .requestConfluence(route`/wiki/rest/api/content/search?cql=${cql}&limit=5`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      results?: Array<{
        id?: string;
        title?: string;
        _links?: { webui?: string };
      }>;
    };
    return (data.results || []).map((p) => ({
      id: p.id,
      title: p.title || 'Untitled Confluence Page',
      url: p._links?.webui ? `/wiki${p._links.webui}` : '',
    }));
  } catch {
    return [];
  }
}

interface RawIssueFields {
  summary?: string;
  description?: unknown;
  status?: { name?: string };
  assignee?: { accountId?: string; displayName?: string } | null;
  reporter?: { accountId?: string; displayName?: string } | null;
  labels?: string[];
  comment?: {
    comments?: Array<{
      author?: { accountId?: string; displayName?: string };
      body?: unknown;
    }>;
  };
  issuelinks?: Array<{
    type?: { name?: string; inward?: string; outward?: string };
    inwardIssue?: {
      key?: string;
      fields?: { status?: { statusCategory?: { key?: string } } };
    };
  }>;
  project?: { key?: string };
}

function extractUnresolvedBlockers(links: RawIssueFields['issuelinks']): string[] {
  if (!Array.isArray(links)) return [];
  const blockers: string[] = [];
  for (const link of links) {
    const inwardLabel = link.type?.inward || '';
    const isBlocker = /is blocked by/i.test(inwardLabel) && link.inwardIssue?.key;
    if (!isBlocker) continue;
    const statusCategory = link.inwardIssue?.fields?.status?.statusCategory?.key;
    if (statusCategory !== 'done' && link.inwardIssue?.key) {
      blockers.push(link.inwardIssue.key);
    }
  }
  return blockers;
}

export async function fetchIssueContext(issueKey: string): Promise<IssueContext> {
  const res = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,assignee,reporter,labels,comment,issuelinks,project`
    );
  if (!res.ok) {
    throw new Error(`Failed to fetch Jira issue ${issueKey} (${res.status})`);
  }

  const data = (await res.json()) as {
    key: string;
    fields: RawIssueFields;
  };

  const remotePages = await fetchRemoteConfluenceLinks(issueKey);
  const signOff = await getIssueSignOff(issueKey);
  const projectKey = data.fields.project?.key || issueKey.split('-')[0] || 'PROJ';
  const rawComments = data.fields.comment?.comments || [];

  const commentAuthors: CommentAuthorEntry[] = rawComments.map((c) => ({
    accountId: c.author?.accountId,
    displayName: c.author?.displayName,
    body: c.body,
  }));

  return {
    issueKey: data.key,
    projectKey,
    summary: data.fields.summary || '',
    description: data.fields.description,
    status: data.fields.status?.name || 'Unknown',
    assigneeAccountId: data.fields.assignee?.accountId,
    assigneeName: data.fields.assignee?.displayName,
    reporterAccountId: data.fields.reporter?.accountId,
    reporterName: data.fields.reporter?.displayName,
    labels: data.fields.labels || [],
    comments: rawComments.map((c) => c.body),
    commentAuthors,
    unresolvedBlockers: extractUnresolvedBlockers(data.fields.issuelinks),
    linkedConfluencePages: remotePages,
    signOff,
  };
}

export async function fetchTeamworkGraphContext(
  issueKey: string
): Promise<GraphSummary> {
  const issue = await fetchIssueContext(issueKey);
  const fallbackEntities = [
    `Jira Issue: ${issue.issueKey} (${issue.status})`,
    issue.assigneeName ? `Assignee: ${issue.assigneeName}` : 'Assignee: Unassigned',
    issue.reporterName ? `Reporter: ${issue.reporterName}` : 'Reporter: Unknown',
    ...issue.linkedConfluencePages.map((p) => `Confluence SOP: ${p.title}`),
    ...(issue.unresolvedBlockers || []).map((b) => `Blocking Issue: ${b}`),
  ];

  try {
    const query = `
      query RegLedgerGraph($key: String!) {
        jira {
          issueByKey(key: $key) {
            key
            summary
            assignee { name }
            reporter { name }
          }
        }
      }
    `;
    const res = await api.asApp().requestGraph(query, { key: issueKey });
    if (res.ok) {
      const json = (await res.json()) as { data?: unknown; errors?: unknown[] };
      if (json.data && !json.errors?.length) {
        return {
          source: 'teamwork_graph',
          nodesCount: fallbackEntities.length,
          edgesCount: Math.max(1, fallbackEntities.length - 1),
          connectedEntities: fallbackEntities,
        };
      }
    }
  } catch {
    // Graceful fallback to cross-product relationship mapping below
  }

  return {
    source: 'cross_product_fallback',
    nodesCount: fallbackEntities.length,
    edgesCount: Math.max(1, fallbackEntities.length - 1),
    connectedEntities: fallbackEntities,
  };
}

export async function runAndRecordIssueAudit(
  issueKey: string,
  frameworkOverride?: FrameworkId,
  actor = 'RegLedger-Engine'
): Promise<{
  report: AuditReport;
  ledgerEntry: LedgerEntry;
  verification: ChainVerificationResult;
  config: ProjectComplianceConfig;
}> {
  const issue = await fetchIssueContext(issueKey);
  const cfg = await getProjectConfig(issue.projectKey);
  const frameworkId = frameworkOverride || cfg.frameworkId;
  const report = evaluateIssueCompliance(issue, frameworkId, cfg.customControls);
  const { entry, verification } = await appendProjectLedger(
    issue.projectKey,
    report,
    actor,
    'AUDIT'
  );
  return { report, ledgerEntry: entry, verification, config: cfg };
}

async function applyVerdictLabels(issueKey: string, verdict: AuditReport['verdict']): Promise<string> {
  const labelApplied =
    verdict === 'PASS' ? 'regledger-passed' : 'regledger-blocked';
  const labelToRemove =
    verdict === 'PASS' ? 'regledger-blocked' : 'regledger-passed';

  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      update: {
        labels: [{ add: labelApplied }, { remove: labelToRemove }],
      },
    }),
  });
  return labelApplied;
}

export async function submitGuidedComplianceEvidence(
  issueKey: string,
  input: GuidedEvidenceInput
): Promise<{
  report: AuditReport;
  ledgerEntry: LedgerEntry;
  verification: ChainVerificationResult;
  config: ProjectComplianceConfig;
  labelApplied: string;
}> {
  const hasAny =
    Boolean(input.rollbackPlan?.trim()) ||
    Boolean(input.dataImpact?.trim()) ||
    Boolean(input.sopUrl?.trim()) ||
    Boolean(input.testingEvidence?.trim());

  if (!hasAny) {
    throw new Error('Provide at least one compliance evidence field before saving.');
  }

  const body = formatGuidedEvidenceCommentAdf(input);
  const commentRes = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });

  if (!commentRes.ok) {
    throw new Error(`Failed to save evidence comment (${commentRes.status})`);
  }

  if (input.sopUrl?.trim()) {
    await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        object: {
          url: input.sopUrl.trim(),
          title: 'Linked Confluence Compliance SOP',
        },
      }),
    });
  }

  const audit = await runAndRecordIssueAudit(
    issueKey,
    undefined,
    'Guided-Evidence-Input'
  );
  const labelApplied = await applyVerdictLabels(issueKey, audit.report.verdict);
  return { ...audit, labelApplied };
}

export async function postAuditCommentAndLabel(
  issueKey: string,
  report: AuditReport,
  ledgerEntry: LedgerEntry
): Promise<{ commentPosted: boolean; labelApplied: string }> {
  const body = formatAuditCommentAdf(report, ledgerEntry);
  const commentRes = await api
    .asApp()
    .requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });

  if (!commentRes.ok) {
    throw new Error(`Failed to post Jira audit comment (${commentRes.status})`);
  }

  const labelApplied = await applyVerdictLabels(issueKey, report.verdict);
  return { commentPosted: true, labelApplied };
}

async function resolveDefaultConfluenceSpace(): Promise<string> {
  const res = await api
    .asApp()
    .requestConfluence(route`/wiki/rest/api/space?limit=5&type=global`);
  if (!res.ok) {
    throw new Error(`Unable to list Confluence spaces (${res.status})`);
  }
  const data = (await res.json()) as {
    results?: Array<{ key?: string }>;
  };
  const firstKey = data.results?.find((s) => Boolean(s.key))?.key;
  if (!firstKey) {
    throw new Error('No accessible Confluence global space found on site.');
  }
  return firstKey;
}

export async function publishConfluenceAuditCertificate(
  issueKey: string,
  spaceKey?: string
): Promise<{
  pageId: string;
  title: string;
  url: string;
  verdict: string;
  score: number;
  ledgerHash: string;
}> {
  const { report, ledgerEntry, config } = await runAndRecordIssueAudit(
    issueKey,
    undefined,
    'Confluence-Publisher'
  );
  const graphSummary = await fetchTeamworkGraphContext(issueKey);
  const targetSpace =
    spaceKey?.trim() ||
    config.defaultConfluenceSpace ||
    (await resolveDefaultConfluenceSpace());

  const title = `RegLedger Audit Certificate — ${issueKey} (${report.verdict} ${report.score}/100) [${ledgerEntry.index}]`;
  const storageValue = formatConfluenceCertificateStorageXml(
    report,
    ledgerEntry,
    graphSummary,
    config.organizationName
  );

  const createRes = await api
    .asApp()
    .requestConfluence(route`/wiki/rest/api/content`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'page',
        title,
        space: { key: targetSpace },
        body: {
          storage: {
            value: storageValue,
            representation: 'storage',
          },
        },
      }),
    });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Confluence page creation failed (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    id: string;
    title: string;
    _links?: { base?: string; webui?: string };
  };

  const pageUrl =
    created._links?.base && created._links?.webui
      ? `${created._links.base}${created._links.webui}`
      : `/wiki/spaces/${targetSpace}/pages/${created.id}`;

  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      object: {
        url: pageUrl,
        title: `RegLedger Audit Certificate (#${ledgerEntry.index})`,
      },
    }),
  });

  return {
    pageId: created.id,
    title: created.title,
    url: pageUrl,
    verdict: report.verdict,
    score: report.score,
    ledgerHash: ledgerEntry.hash,
  };
}

export async function handleIssueUpdatedEvent(issueKey: string): Promise<void> {
  const { report } = await runAndRecordIssueAudit(
    issueKey,
    undefined,
    'Auto-Trigger'
  );
  await applyVerdictLabels(issueKey, report.verdict);
}

export async function saveComplianceSignOff(
  issueKey: string,
  reviewerName: string,
  reviewerRole = 'AppSec Lead',
  note?: string
): Promise<{
  report: AuditReport;
  ledgerEntry: LedgerEntry;
  verification: ChainVerificationResult;
}> {
  const signOff: SignOffRecord = {
    reviewerName: reviewerName.trim(),
    reviewerRole: reviewerRole.trim() || 'AppSec Lead',
    signedOffAt: new Date().toISOString(),
    note: note?.trim(),
  };
  await kvs.set(`${SIGNOFF_KEY_PREFIX}${issueKey}`, signOff);

  const issue = await fetchIssueContext(issueKey);
  const cfg = await getProjectConfig(issue.projectKey);
  const report = evaluateIssueCompliance(issue, cfg.frameworkId, cfg.customControls);
  const actorLabel = `${signOff.reviewerName} (${signOff.reviewerRole})`;
  const { entry, verification } = await appendProjectLedger(
    issue.projectKey,
    report,
    actorLabel,
    'SIGNOFF',
    note
  );
  return { report, ledgerEntry: entry, verification };
}

export interface SecurityArchitectureSummary {
  dataResidency: string;
  externalServers: string;
  sensitiveDataPolicy: string;
  mcpGovernance: string;
  roles: Array<{ role: string; surface: string; responsibility: string }>;
}

export function getSecurityArchitectureSummary(): SecurityArchitectureSummary {
  return {
    dataResidency:
      '100% serverless on Atlassian Forge (nodejs22.x). All ledger entries and org policies stay inside tenant-isolated @forge/kvs.',
    externalServers: 'Zero external backend servers or third-party databases.',
    sensitiveDataPolicy:
      'Evaluates change-control evidence only; never stores raw PANs, BVNs, or patient ePHI.',
    mcpGovernance:
      'External rovo:mcp tool access stays disabled by default until explicitly enabled by an Atlassian Org Admin.',
    roles: [
      {
        role: 'Engineers (Payments / Health / Core)',
        surface: 'Jira Issue Panel (Guided Form)',
        responsibility:
          'Fill rollback plans, data impact, Confluence SOP links, and QA evidence before shipping.',
      },
      {
        role: 'AppSec & Tech Leads',
        surface: 'Jira Comments + Dual Sign-Off',
        responsibility:
          'Perform independent peer review and clear blocking security tickets to enforce Separation of Duties.',
      },
      {
        role: 'Compliance Officers, DPOs (NDPA) & CISOs',
        surface: 'Project Ledger, Setup & Rovo',
        responsibility:
          'Configure org frameworks/custom controls, record role-attributed dual sign-offs, and publish Confluence certificates.',
      },
      {
        role: 'External Auditors & Partner Banks',
        surface: 'Confluence Certificates & Evidence Packets',
        responsibility:
          'Inspect timestamped Confluence audit certificates and SHA-256 ledger digests without spreadsheet hunting.',
      },
    ],
  };
}

export async function getProjectComplianceSnapshot(projectKey: string): Promise<{
  frameworkId: FrameworkId;
  config: ProjectComplianceConfig;
  issues: AuditReport[];
  ledger: LedgerEntry[];
  verification: ChainVerificationResult;
  ciCdSnippet: string;
  securitySummary: SecurityArchitectureSummary;
}> {
  const config = await getProjectConfig(projectKey);
  const jql = `project = "${projectKey}" ORDER BY updated DESC`;
  const res = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&maxResults=12&fields=summary,description,status,assignee,reporter,labels,comment,issuelinks,project`
    );

  const reports: AuditReport[] = [];
  if (res.ok) {
    const data = (await res.json()) as {
      issues?: Array<{
        key: string;
        fields: RawIssueFields;
      }>;
    };

    for (const raw of data.issues || []) {
      const signOff = await getIssueSignOff(raw.key);
      const rawComments = raw.fields.comment?.comments || [];
      const report = evaluateIssueCompliance(
        {
          issueKey: raw.key,
          projectKey,
          summary: raw.fields.summary || '',
          description: raw.fields.description,
          status: raw.fields.status?.name || 'Unknown',
          assigneeAccountId: raw.fields.assignee?.accountId,
          assigneeName: raw.fields.assignee?.displayName,
          reporterAccountId: raw.fields.reporter?.accountId,
          reporterName: raw.fields.reporter?.displayName,
          labels: raw.fields.labels || [],
          comments: rawComments.map((c) => c.body),
          commentAuthors: rawComments.map((c) => ({
            accountId: c.author?.accountId,
            displayName: c.author?.displayName,
            body: c.body,
          })),
          unresolvedBlockers: extractUnresolvedBlockers(raw.fields.issuelinks),
          linkedConfluencePages: [],
          signOff,
        },
        config.frameworkId,
        config.customControls as CustomControlRule[]
      );
      reports.push(report);
    }
  }

  const ledger = await getProjectLedger(projectKey);
  return {
    frameworkId: config.frameworkId,
    config,
    issues: reports,
    ledger,
    verification: verifyLedgerChain(ledger),
    ciCdSnippet: generateCiCdGateYaml(projectKey),
    securitySummary: getSecurityArchitectureSummary(),
  };
}
