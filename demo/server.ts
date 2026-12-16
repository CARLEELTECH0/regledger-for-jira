import http from 'http';
import fs from 'fs';
import path from 'path';
import {
  AuditReport,
  evaluateIssueCompliance,
  formatAuditCommentAdf,
  formatConfluenceCertificateStorageXml,
  formatEvidencePacketMarkdown,
  formatGuidedEvidenceCommentAdf,
  generateCiCdGateYaml,
  GraphSummary,
  IssueContext,
} from '../src/engine/auditor';
import {
  createDefaultProjectConfig,
  CustomControlRule,
  FRAMEWORKS,
  FrameworkId,
  isFrameworkId,
  ProjectComplianceConfig,
} from '../src/engine/frameworks';
import {
  appendLedgerEntry,
  LedgerEntry,
  verifyLedgerChain,
} from '../src/engine/ledger';

const PORT = Number(process.env.DEMO_PORT || 4173);

interface DemoState {
  frameworkId: FrameworkId;
  config: ProjectComplianceConfig;
  issues: Record<string, IssueContext>;
  ledger: LedgerEntry[];
  publishedCert?: {
    pageId: string;
    title: string;
    url: string;
    htmlPreview: string;
    ledgerHash: string;
  };
  postedComment?: {
    issueKey: string;
    label: string;
    adf: Record<string, unknown>;
  };
}

function createInitialState(): DemoState {
  const fin42: IssueContext = {
    issueKey: 'FIN-42',
    projectKey: 'FIN',
    summary: 'Tokenize cardholder PAN before settlement webhook',
    description:
      'Update settlement payout service to tokenize PANs. We have no rollback plan yet. Testing is TBD and cardholder PII assessment is pending.',
    status: 'In Review',
    assigneeAccountId: 'u-khalil',
    assigneeName: 'Khalil O. (Payments Eng)',
    reporterAccountId: 'u-khalil',
    reporterName: 'Khalil O. (Payments Eng)',
    labels: ['fintech-core', 'regledger-blocked'],
    comments: [],
    commentAuthors: [],
    unresolvedBlockers: ['SEC-101'],
    linkedConfluencePages: [],
  };

  const med12: IssueContext = {
    issueKey: 'MED-12',
    projectKey: 'MED',
    summary: 'Sync patient lab PDF to EHR portal',
    description:
      'Minimum necessary ePHI fields only; AES-256 encryption and audit trail enabled. Downtime contingency and rollback documented.',
    status: 'Ready for Release',
    assigneeAccountId: 'u-ada',
    assigneeName: 'Ada N. (Health Platform)',
    reporterAccountId: 'u-tunde',
    reporterName: 'Dr. Tunde (Clinical Lead)',
    labels: ['hipaa-ephi', 'regledger-passed'],
    comments: [],
    commentAuthors: [
      {
        accountId: 'u-sec',
        displayName: 'Chidi AppSec',
        body: 'Peer reviewed encryption scope and audit logging; QA passed in staging.',
      },
    ],
    unresolvedBlockers: [],
    linkedConfluencePages: [
      {
        id: '8821',
        title: 'HIPAA §164.312 Clinical Risk Analysis SOP',
        url: 'https://regledger-demo.atlassian.net/wiki/spaces/MED/pages/8821',
      },
    ],
    signOff: {
      reviewerName: 'Dr. Amaka (CISO)',
      signedOffAt: '2026-12-16T08:05:00.000Z',
      note: 'Verified minimum-necessary ePHI scope',
    },
  };

  const state: DemoState = {
    frameworkId: 'fintech_pci_ndpa',
    config: createDefaultProjectConfig('fintech_pci_ndpa'),
    issues: { 'FIN-42': fin42, 'MED-12': med12 },
    ledger: [],
  };

  const r1 = evaluateIssueCompliance(fin42, 'fintech_pci_ndpa');
  state.ledger = appendLedgerEntry(state.ledger, {
    issueKey: 'FIN-42',
    projectKey: 'FIN',
    frameworkId: 'fintech_pci_ndpa',
    verdict: r1.verdict,
    score: r1.score,
    actor: 'Auto-Trigger (avi:jira:updated:issue)',
    eventType: 'AUDIT',
    timestamp: '2026-12-16T08:10:00.000Z',
  }).chain;

  const r2 = evaluateIssueCompliance(med12, 'healthcare_hipaa');
  state.ledger = appendLedgerEntry(state.ledger, {
    issueKey: 'MED-12',
    projectKey: 'MED',
    frameworkId: 'healthcare_hipaa',
    verdict: r2.verdict,
    score: r2.score,
    actor: 'Dr. Amaka (CISO)',
    eventType: 'SIGNOFF',
    note: 'Verified minimum-necessary ePHI scope',
    timestamp: '2026-12-16T08:12:00.000Z',
  }).chain;

  return state;
}

let state = createInitialState();

function buildGraphSummary(issue: IssueContext): GraphSummary {
  const entities = [
    `Jira Issue: ${issue.issueKey} (${issue.status})`,
    `Assignee: ${issue.assigneeName || 'Unassigned'}`,
    `Reporter: ${issue.reporterName || 'Unknown'}`,
    ...issue.linkedConfluencePages.map((p) => `Confluence SOP: ${p.title}`),
    ...(issue.unresolvedBlockers || []).map((b) => `Blocking Issue: ${b}`),
  ];
  return {
    source: 'teamwork_graph',
    nodesCount: entities.length,
    edgesCount: Math.max(1, entities.length - 1),
    connectedEntities: entities,
  };
}

function recordAudit(issueKey: string, actor: string, fw?: FrameworkId): {
  report: AuditReport;
  entry: LedgerEntry;
} {
  const issue = state.issues[issueKey];
  const frameworkId = fw || state.frameworkId;
  const report = evaluateIssueCompliance(
    issue,
    frameworkId,
    state.config.customControls
  );
  const appended = appendLedgerEntry(state.ledger, {
    issueKey: report.issueKey,
    projectKey: report.projectKey,
    frameworkId: report.frameworkId,
    verdict: report.verdict,
    score: report.score,
    actor,
    eventType: 'AUDIT',
    timestamp: new Date().toISOString(),
  });
  state.ledger = appended.chain;
  return { report, entry: appended.entry };
}

function sendJson(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/') {
    const html = fs.readFileSync(path.join(__dirname, 'showcase.html'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/state') {
    const activeKey = url.searchParams.get('issueKey') || 'FIN-42';
    const issue = state.issues[activeKey] || state.issues['FIN-42'];
    const fw: FrameworkId =
      activeKey === 'MED-12' ? 'healthcare_hipaa' : state.frameworkId;
    const report = evaluateIssueCompliance(issue, fw, state.config.customControls);
    const verification = verifyLedgerChain(state.ledger);
    const graph = buildGraphSummary(issue);
    const projectReports = Object.values(state.issues).map((iss) =>
      evaluateIssueCompliance(
        iss,
        iss.issueKey === 'MED-12' ? 'healthcare_hipaa' : state.frameworkId,
        state.config.customControls
      )
    );
    sendJson(res, 200, {
      frameworkId: state.frameworkId,
      config: state.config,
      ciCdSnippet: generateCiCdGateYaml(issue.projectKey),
      frameworks: Object.values(FRAMEWORKS),
      issue,
      report,
      graph,
      ledger: state.ledger,
      verification,
      projectReports,
      publishedCert: state.publishedCert,
      postedComment: state.postedComment,
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/reset') {
    state = createInitialState();
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/remediate') {
    const body = await readBody(req);
    const issueKey = String(body.issueKey || 'FIN-42');
    const issue = state.issues[issueKey];
    if (!issue) return sendJson(res, 404, { error: 'Not found' });

    issue.description =
      'Tokenize raw PAN before webhook dispatch; zero raw cardholder PII stored (NDPA Sec 24 compliant). Rollback via feature flag kill-switch documented. QA passed in staging.';
    issue.reporterAccountId = 'u-pm-amina';
    issue.reporterName = 'Amina B. (Product Lead)';
    issue.unresolvedBlockers = [];
    issue.linkedConfluencePages = [
      {
        id: '4409',
        title: 'PCI-DSS 4.0 & NDPA Payout Tokenization SOP',
        url: 'https://regledger-demo.atlassian.net/wiki/spaces/FIN/pages/4409',
      },
    ];
    issue.commentAuthors = [
      {
        accountId: 'u-sec-tunde',
        displayName: 'Tunde AppSec',
        body: 'LGTM, peer reviewed and all integration tests pass on PR #104.',
      },
    ];
    issue.labels = ['fintech-core', 'regledger-passed'];

    const { report, entry } = recordAudit(
      issueKey,
      'Auto-Trigger (avi:jira:updated:issue)'
    );
    sendJson(res, 200, { ok: true, report, entry });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/guided-evidence') {
    const body = await readBody(req);
    const issueKey = String(body.issueKey || 'FIN-42');
    const issue = state.issues[issueKey];
    if (!issue) return sendJson(res, 404, { error: 'Not found' });

    const rollbackPlan = String(body.rollbackPlan || '').trim();
    const dataImpact = String(body.dataImpact || '').trim();
    const sopUrl = String(body.sopUrl || '').trim();
    const testingEvidence = String(body.testingEvidence || '').trim();

    const guidedAdf = formatGuidedEvidenceCommentAdf({
      rollbackPlan,
      dataImpact,
      sopUrl,
      testingEvidence,
    });
    issue.comments.push(guidedAdf);
    if (sopUrl) {
      issue.linkedConfluencePages.push({
        id: 'custom-sop',
        title: 'Linked Confluence Compliance SOP',
        url: sopUrl,
      });
    }
    const { report, entry } = recordAudit(issueKey, 'Guided-Evidence-Input');
    issue.labels = issue.labels
      .filter((l) => l !== 'regledger-passed' && l !== 'regledger-blocked')
      .concat(report.verdict === 'PASS' ? 'regledger-passed' : 'regledger-blocked');
    sendJson(res, 200, { ok: true, report, entry });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/config') {
    const body = await readBody(req);
    if (typeof body.organizationName === 'string' && body.organizationName.trim()) {
      state.config.organizationName = body.organizationName.trim();
    }
    if (typeof body.defaultConfluenceSpace === 'string') {
      state.config.defaultConfluenceSpace = body.defaultConfluenceSpace.trim();
    }
    if (isFrameworkId(body.frameworkId)) {
      state.frameworkId = body.frameworkId;
      state.config.frameworkId = body.frameworkId;
    }
    if (Array.isArray(body.customControls)) {
      state.config.customControls = body.customControls as CustomControlRule[];
    }
    sendJson(res, 200, { ok: true, config: state.config });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/signoff') {
    const body = await readBody(req);
    const issueKey = String(body.issueKey || 'FIN-42');
    const reviewerName = String(body.reviewerName || 'Dr. Amaka');
    const reviewerRole = String(body.reviewerRole || 'CISO');
    const note = String(body.note || 'Approved for regulated production release');
    const issue = state.issues[issueKey];
    if (!issue) return sendJson(res, 404, { error: 'Not found' });

    issue.signOff = {
      reviewerName,
      reviewerRole,
      signedOffAt: new Date().toISOString(),
      note,
    };
    const report = evaluateIssueCompliance(
      issue,
      state.frameworkId,
      state.config.customControls
    );
    const appended = appendLedgerEntry(state.ledger, {
      issueKey: report.issueKey,
      projectKey: report.projectKey,
      frameworkId: report.frameworkId,
      verdict: report.verdict,
      score: report.score,
      actor: `${reviewerName} (${reviewerRole})`,
      eventType: 'SIGNOFF',
      note,
      timestamp: new Date().toISOString(),
    });
    state.ledger = appended.chain;
    sendJson(res, 200, {
      ok: true,
      report,
      entry: appended.entry,
      verification: verifyLedgerChain(state.ledger),
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/post-comment') {
    const body = await readBody(req);
    const issueKey = String(body.issueKey || 'FIN-42');
    const { report, entry } = recordAudit(issueKey, 'Jira-Comment-Action');
    const adf = formatAuditCommentAdf(report, entry);
    const label = report.verdict === 'PASS' ? 'regledger-passed' : 'regledger-blocked';
    state.postedComment = { issueKey, label, adf };
    sendJson(res, 200, { ok: true, label, adf, entry });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/publish-cert') {
    const body = await readBody(req);
    const issueKey = String(body.issueKey || 'FIN-42');
    const issue = state.issues[issueKey];
    const { report, entry } = recordAudit(issueKey, 'Confluence-Publisher');
    const graph = buildGraphSummary(issue);
    const xml = formatConfluenceCertificateStorageXml(report, entry, graph);
    state.publishedCert = {
      pageId: '99204',
      title: `RegLedger Audit Certificate — ${issueKey} (${report.verdict} ${report.score}/100) [${entry.index}]`,
      url: `https://regledger-demo.atlassian.net/wiki/spaces/FIN/pages/99204`,
      htmlPreview: xml,
      ledgerHash: entry.hash,
    };
    sendJson(res, 200, { ok: true, cert: state.publishedCert, entry });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/rovo-mcp') {
    const body = await readBody(req);
    const tool = String(body.tool || 'audit-issue-compliance');
    const issueKey = String(body.issueKey || 'FIN-42');
    const issue = state.issues[issueKey];
    const { report, entry } = recordAudit(issueKey, 'Rovo-MCP-Agent');
    const verification = verifyLedgerChain(state.ledger);

    let output: unknown;
    if (tool === 'generate-evidence-packet') {
      output = {
        issueKey,
        verdict: report.verdict,
        score: report.score,
        ledgerHash: entry.hash,
        ledgerChainValid: verification.valid,
        markdownPacket: formatEvidencePacketMarkdown(report, entry),
      };
    } else if (tool === 'inspect-teamwork-context') {
      output = buildGraphSummary(issue);
    } else {
      output = {
        issueKey,
        framework: report.frameworkName,
        verdict: report.verdict,
        score: report.score,
        controlsPassed: `${report.passedCount}/${report.totalCount}`,
        ledgerHash: entry.hash,
        ledgerChainValid: verification.valid,
      };
    }
    sendJson(res, 200, { ok: true, tool, output });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/framework') {
    const body = await readBody(req);
    if (isFrameworkId(body.frameworkId)) {
      state.frameworkId = body.frameworkId;
    }
    sendJson(res, 200, { ok: true, frameworkId: state.frameworkId });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/tamper') {
    if (state.ledger.length > 0) {
      state.ledger = state.ledger.map((e, idx) =>
        idx === 0 ? { ...e, score: 99, verdict: 'PASS' } : e
      );
    }
    sendJson(res, 200, {
      ok: true,
      verification: verifyLedgerChain(state.ledger),
      ledger: state.ledger,
    });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`RegLedger Demo Harness running at http://localhost:${PORT}`);
});
