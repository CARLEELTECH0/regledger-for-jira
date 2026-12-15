import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import {
  AuditReport,
  evaluateIssueCompliance,
  formatAuditCommentAdf,
  IssueContext,
  LinkedPage,
  SignOffRecord,
} from '../engine/auditor';
import { FrameworkId, isFrameworkId } from '../engine/frameworks';
import {
  appendLedgerEntry,
  ChainVerificationResult,
  LedgerEntry,
  verifyLedgerChain,
} from '../engine/ledger';

const FRAMEWORK_KEY_PREFIX = 'framework:';
const SIGNOFF_KEY_PREFIX = 'signoff:';
const LEDGER_KEY_PREFIX = 'ledger:';

export async function getProjectFramework(projectKey: string): Promise<FrameworkId> {
  const saved = await kvs.get<string>(`${FRAMEWORK_KEY_PREFIX}${projectKey}`);
  return isFrameworkId(saved) ? saved : 'fintech_pci_ndpa';
}

export async function setProjectFramework(
  projectKey: string,
  frameworkId: FrameworkId
): Promise<FrameworkId> {
  await kvs.set(`${FRAMEWORK_KEY_PREFIX}${projectKey}`, frameworkId);
  return frameworkId;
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
        _links?: { webui?: string; base?: string };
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

export async function fetchIssueContext(issueKey: string): Promise<IssueContext> {
  const res = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,assignee,reporter,labels,comment,project`
    );
  if (!res.ok) {
    throw new Error(`Failed to fetch Jira issue ${issueKey} (${res.status})`);
  }

  const data = (await res.json()) as {
    key: string;
    fields: {
      summary?: string;
      description?: unknown;
      status?: { name?: string };
      assignee?: { accountId?: string; displayName?: string } | null;
      reporter?: { accountId?: string; displayName?: string } | null;
      labels?: string[];
      comment?: { comments?: Array<{ body?: unknown }> };
      project?: { key?: string };
    };
  };

  const remotePages = await fetchRemoteConfluenceLinks(issueKey);
  const signOff = await getIssueSignOff(issueKey);
  const projectKey = data.fields.project?.key || issueKey.split('-')[0] || 'PROJ';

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
    comments: (data.fields.comment?.comments || []).map((c) => c.body),
    linkedConfluencePages: remotePages,
    signOff,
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
}> {
  const issue = await fetchIssueContext(issueKey);
  const frameworkId = frameworkOverride || (await getProjectFramework(issue.projectKey));
  const report = evaluateIssueCompliance(issue, frameworkId);
  const { entry, verification } = await appendProjectLedger(
    issue.projectKey,
    report,
    actor,
    'AUDIT'
  );
  return { report, ledgerEntry: entry, verification };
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

  const labelApplied =
    report.verdict === 'PASS' ? 'regledger-passed' : 'regledger-blocked';
  const labelToRemove =
    report.verdict === 'PASS' ? 'regledger-blocked' : 'regledger-passed';

  await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      update: {
        labels: [{ add: labelApplied }, { remove: labelToRemove }],
      },
    }),
  });

  return { commentPosted: true, labelApplied };
}

export async function saveComplianceSignOff(
  issueKey: string,
  reviewerName: string,
  note?: string
): Promise<{
  report: AuditReport;
  ledgerEntry: LedgerEntry;
  verification: ChainVerificationResult;
}> {
  const signOff: SignOffRecord = {
    reviewerName: reviewerName.trim(),
    signedOffAt: new Date().toISOString(),
    note: note?.trim(),
  };
  await kvs.set(`${SIGNOFF_KEY_PREFIX}${issueKey}`, signOff);

  const issue = await fetchIssueContext(issueKey);
  const frameworkId = await getProjectFramework(issue.projectKey);
  const report = evaluateIssueCompliance(issue, frameworkId);
  const { entry, verification } = await appendProjectLedger(
    issue.projectKey,
    report,
    reviewerName,
    'SIGNOFF',
    note
  );
  return { report, ledgerEntry: entry, verification };
}

export async function getProjectComplianceSnapshot(projectKey: string): Promise<{
  frameworkId: FrameworkId;
  issues: AuditReport[];
  ledger: LedgerEntry[];
  verification: ChainVerificationResult;
}> {
  const frameworkId = await getProjectFramework(projectKey);
  const jql = `project = "${projectKey}" ORDER BY updated DESC`;
  const res = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/search/jql?jql=${jql}&maxResults=12&fields=summary,description,status,assignee,reporter,labels,comment,project`
    );

  const reports: AuditReport[] = [];
  if (res.ok) {
    const data = (await res.json()) as {
      issues?: Array<{
        key: string;
        fields: {
          summary?: string;
          description?: unknown;
          status?: { name?: string };
          assignee?: { accountId?: string; displayName?: string } | null;
          reporter?: { accountId?: string; displayName?: string } | null;
          labels?: string[];
          comment?: { comments?: Array<{ body?: unknown }> };
        };
      }>;
    };

    for (const raw of data.issues || []) {
      const signOff = await getIssueSignOff(raw.key);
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
          comments: (raw.fields.comment?.comments || []).map((c) => c.body),
          linkedConfluencePages: [],
          signOff,
        },
        frameworkId
      );
      reports.push(report);
    }
  }

  const ledger = await getProjectLedger(projectKey);
  return {
    frameworkId,
    issues: reports,
    ledger,
    verification: verifyLedgerChain(ledger),
  };
}
