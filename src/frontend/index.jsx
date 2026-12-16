import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  CodeBlock,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  Textfield,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const VERDICT_APPEARANCE = {
  PASS: 'success',
  NEEDS_REVIEW: 'moved',
  BLOCKED: 'removed',
};

const FRAMEWORK_OPTIONS = [
  { label: 'Fintech (PCI-DSS 4.0 & NDPA)', value: 'fintech_pci_ndpa' },
  { label: 'Healthcare (HIPAA §164.312)', value: 'healthcare_hipaa' },
  { label: 'Enterprise SaaS (SOC 2 CC8.1)', value: 'soc2_cc81' },
];

const ROLE_OPTIONS = [
  { label: 'AppSec Lead', value: 'AppSec Lead' },
  { label: 'Data Protection Officer (DPO)', value: 'Data Protection Officer (DPO)' },
  { label: 'CISO', value: 'CISO' },
  { label: 'Clinical Safety Lead', value: 'Clinical Safety Lead' },
];

const IssuePanelView = ({ issueKey }) => {
  const [audit, setAudit] = useState(null);
  const [graph, setGraph] = useState(null);
  const [certResult, setCertResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Guided Compliance Input Form state
  const [rollbackPlan, setRollbackPlan] = useState('');
  const [dataImpact, setDataImpact] = useState('');
  const [sopUrl, setSopUrl] = useState('');
  const [testingEvidence, setTestingEvidence] = useState('');

  // Dual Sign-Off state
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerRole, setReviewerRole] = useState(ROLE_OPTIONS[0]);
  const [signOffNote, setSignOffNote] = useState('');
  const [banner, setBanner] = useState(null);

  const loadAudit = async () => {
    setLoading(true);
    try {
      const [auditRes, graphRes] = await Promise.all([
        invoke('getIssueAudit', { issueKey }),
        invoke('getTeamworkContext', { issueKey }).catch(() => null),
      ]);
      setAudit(auditRes);
      setGraph(graphRes);
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Audit failed' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (issueKey) void loadAudit();
  }, [issueKey]);

  const handleGuidedSubmit = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await invoke('submitGuidedEvidence', {
        issueKey,
        rollbackPlan,
        dataImpact,
        sopUrl,
        testingEvidence,
      });
      setAudit(res);
      setRollbackPlan('');
      setDataImpact('');
      setSopUrl('');
      setTestingEvidence('');
      setBanner({
        type: 'success',
        text: `Evidence saved to ${issueKey}, re-audited (${res.report.score}/100), and label "${res.labelApplied}" applied.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to save evidence' });
    } finally {
      setBusy(false);
    }
  };

  const handlePostComment = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await invoke('postAuditComment', { issueKey });
      setAudit(res);
      setBanner({
        type: 'success',
        text: `Audit comment posted and label "${res.labelApplied}" applied.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to post comment' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishCertificate = async () => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await invoke('publishConfluenceCertificate', { issueKey });
      setCertResult(res);
      setBanner({
        type: 'success',
        text: `Confluence Audit Certificate published (${res.title}).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Failed to publish Confluence certificate' });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOff = async () => {
    if (!reviewerName.trim()) {
      setBanner({ type: 'warning', text: 'Enter an independent reviewer name first.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await invoke('recordSignOff', {
        issueKey,
        reviewerName: reviewerName.trim(),
        reviewerRole: reviewerRole?.value || 'AppSec Lead',
        note: signOffNote.trim(),
      });
      setAudit(res);
      setReviewerName('');
      setSignOffNote('');
      setBanner({
        type: 'success',
        text: `Dual sign-off logged to SHA-256 ledger (#${res.ledgerEntry.index}).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message || 'Sign-off failed' });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !audit) {
    return (
      <Box padding="space.200">
        <Text>Running RegLedger regulatory audit for {issueKey}...</Text>
      </Box>
    );
  }

  const { report, ledgerEntry, verification, config } = audit;
  const controlRows = report.controls.map((c) => ({
    key: c.id,
    cells: [
      { key: 'id', content: <Text>{c.id}</Text> },
      { key: 'title', content: <Text>{c.title}</Text> },
      {
        key: 'status',
        content: (
          <Lozenge appearance={c.passed ? 'success' : 'removed'}>
            {c.passed ? 'PASS' : 'FAIL'}
          </Lozenge>
        ),
      },
      {
        key: 'detail',
        content: <Text>{c.passed ? c.evidence : c.remediation}</Text>,
      },
    ],
  }));

  return (
    <Box padding="space.150">
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center">
          <Heading as="h3">RegLedger Compliance</Heading>
          <Lozenge appearance={VERDICT_APPEARANCE[report.verdict] || 'default'}>
            {report.verdict} ({report.score}/100)
          </Lozenge>
        </Inline>

        <Text>
          {config?.organizationName ? `${config.organizationName} · ` : ''}
          {report.frameworkName}
        </Text>
        <ProgressBar value={report.score / 100} />

        {banner && (
          <SectionMessage appearance={banner.type}>
            <Text>{banner.text}</Text>
          </SectionMessage>
        )}

        {report.unresolvedBlockers?.length > 0 && (
          <SectionMessage appearance="error">
            <Text>
              Unresolved Jira blockers detected: {report.unresolvedBlockers.join(', ')}.
              Resolve blocking issues before release.
            </Text>
          </SectionMessage>
        )}

        <SectionMessage
          appearance={
            report.verdict === 'PASS'
              ? 'confirmation'
              : report.verdict === 'NEEDS_REVIEW'
              ? 'warning'
              : 'error'
          }
        >
          <Text>
            Passed {report.passedCount} of {report.totalCount} controls. Ledger Hash #
            {ledgerEntry.index}: {ledgerEntry.hash.slice(0, 16)}... (
            {verification.valid ? 'CHAIN VERIFIED' : 'TAMPER DETECTED'})
          </Text>
        </SectionMessage>

        <DynamicTable
          head={{
            cells: [
              { key: 'id', content: 'Control' },
              { key: 'title', content: 'Requirement' },
              { key: 'status', content: 'Status' },
              { key: 'detail', content: 'Evidence / Remediation' },
            ],
          }}
          rows={controlRows}
        />

        <Inline space="space.100">
          <Button appearance="primary" isDisabled={busy} onClick={loadAudit}>
            Re-Audit Ticket
          </Button>
          <Button appearance="default" isDisabled={busy} onClick={handlePostComment}>
            Post Audit Comment & Label
          </Button>
          <Button appearance="default" isDisabled={busy} onClick={handlePublishCertificate}>
            Publish Confluence Certificate
          </Button>
        </Inline>

        {certResult && (
          <SectionMessage appearance="confirmation">
            <Text>
              Certificate Page #{certResult.pageId}:{' '}
              <Link href={certResult.url}>{certResult.title}</Link>
            </Text>
          </SectionMessage>
        )}

        <Box paddingBlockStart="space.100">
          <Stack space="space.100">
            <Heading as="h4">Guided Compliance Input (Fix Missing Evidence)</Heading>
            <Textfield
              placeholder="Rollback / Kill-Switch Plan (e.g. Revert via feature flag PAYOUT_V2=false)"
              value={rollbackPlan}
              onChange={(e) => setRollbackPlan(e.target.value)}
            />
            <Textfield
              placeholder="Data / Privacy Impact (e.g. PAN tokenized; NDPA PII masked)"
              value={dataImpact}
              onChange={(e) => setDataImpact(e.target.value)}
            />
            <Textfield
              placeholder="Confluence SOP URL (e.g. https://your-site.atlassian.net/wiki/...)"
              value={sopUrl}
              onChange={(e) => setSopUrl(e.target.value)}
            />
            <Textfield
              placeholder="QA / Test Verification (e.g. Integration tests passed on staging PR #42)"
              value={testingEvidence}
              onChange={(e) => setTestingEvidence(e.target.value)}
            />
            <Button appearance="primary" isDisabled={busy} onClick={handleGuidedSubmit}>
              Save Evidence to Ticket & Re-Audit
            </Button>
          </Stack>
        </Box>

        {graph && (
          <Box paddingBlockStart="space.100">
            <Stack space="space.050">
              <Heading as="h4">
                Teamwork Graph Context ({graph.source} — {graph.nodesCount} nodes)
              </Heading>
              <Text>{graph.connectedEntities.join(' | ')}</Text>
            </Stack>
          </Box>
        )}

        <Box paddingBlockStart="space.100">
          <Stack space="space.100">
            <Heading as="h4">Dual Compliance Sign-Off</Heading>
            <Select
              options={ROLE_OPTIONS}
              value={reviewerRole}
              isDisabled={busy}
              onChange={(opt) => setReviewerRole(opt)}
            />
            <Textfield
              placeholder="Independent reviewer name (e.g. Ada Security Lead)"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
            />
            <Textfield
              placeholder="Approval note (optional)"
              value={signOffNote}
              onChange={(e) => setSignOffNote(e.target.value)}
            />
            <Button appearance="subtle" isDisabled={busy} onClick={handleSignOff}>
              Record Immutable Sign-Off
            </Button>
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
};

const ProjectPageView = ({ projectKey }) => {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  // Setup & Integrations state
  const [orgName, setOrgName] = useState('');
  const [confluenceSpace, setConfluenceSpace] = useState('');
  const [customId, setCustomId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customKeyword, setCustomKeyword] = useState('');

  const syncConfigFields = (res) => {
    if (res?.config) {
      setOrgName(res.config.organizationName || '');
      setConfluenceSpace(res.config.defaultConfluenceSpace || '');
    }
  };

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await invoke('getProjectDashboard', { projectKey });
      setDashboard(res);
      syncConfigFields(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (projectKey) void loadDashboard();
  }, [projectKey]);

  const handleFrameworkChange = async (option) => {
    const frameworkId = option?.value;
    if (!frameworkId) return;
    setBusy(true);
    try {
      const res = await invoke('setProjectFramework', { projectKey, frameworkId });
      setDashboard((prev) => ({ ...prev, ...res }));
      syncConfigFields(res);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSetup = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const existingCustom = dashboard?.config?.customControls || [];
      const nextCustom = [...existingCustom];
      if (customId.trim() && customTitle.trim() && customKeyword.trim()) {
        nextCustom.push({
          id: customId.trim().toUpperCase(),
          title: customTitle.trim(),
          citation: `${orgName || 'Organization'} Internal Policy`,
          requiredKeyword: customKeyword.trim(),
          severity: 'high',
          remediation: `Document ${customTitle.trim()} (${customKeyword.trim()}) on the ticket.`,
        });
      }

      const res = await invoke('saveProjectConfig', {
        projectKey,
        organizationName: orgName,
        frameworkId: dashboard.frameworkId,
        defaultConfluenceSpace: confluenceSpace,
        customControls: nextCustom,
      });
      setDashboard((prev) => ({ ...prev, ...res }));
      syncConfigFields(res);
      setCustomId('');
      setCustomTitle('');
      setCustomKeyword('');
      setStatusMsg({ type: 'success', text: 'Organization compliance setup saved.' });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to save config' });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !dashboard) {
    return (
      <Box padding="space.300">
        <Text>Loading RegLedger Audit Ledger for project {projectKey}...</Text>
      </Box>
    );
  }

  const issueRows = dashboard.issues.map((item) => ({
    key: item.issueKey,
    cells: [
      { key: 'key', content: <Text>{item.issueKey}</Text> },
      { key: 'summary', content: <Text>{item.summary}</Text> },
      {
        key: 'verdict',
        content: (
          <Lozenge appearance={VERDICT_APPEARANCE[item.verdict] || 'default'}>
            {item.verdict}
          </Lozenge>
        ),
      },
      { key: 'score', content: <Text>{item.score}/100</Text> },
    ],
  }));

  const ledgerRows = dashboard.ledger
    .slice()
    .reverse()
    .slice(0, 15)
    .map((entry) => ({
      key: `${entry.index}-${entry.hash}`,
      cells: [
        { key: 'idx', content: <Text>#{entry.index}</Text> },
        { key: 'issue', content: <Text>{entry.issueKey}</Text> },
        { key: 'event', content: <Text>{entry.eventType}</Text> },
        { key: 'verdict', content: <Text>{entry.verdict} ({entry.score})</Text> },
        { key: 'actor', content: <Text>{entry.actor}</Text> },
        { key: 'hash', content: <Text>{entry.hash.slice(0, 18)}...</Text> },
      ],
    }));

  const customRuleRows = (dashboard.config?.customControls || []).map((r) => ({
    key: r.id,
    cells: [
      { key: 'id', content: <Text>{r.id}</Text> },
      { key: 'title', content: <Text>{r.title}</Text> },
      { key: 'kw', content: <Text>{r.requiredKeyword}</Text> },
    ],
  }));

  const roleRows = (dashboard.securitySummary?.roles || []).map((r) => ({
    key: r.role,
    cells: [
      { key: 'role', content: <Text>{r.role}</Text> },
      { key: 'surface', content: <Text>{r.surface}</Text> },
      { key: 'resp', content: <Text>{r.responsibility}</Text> },
    ],
  }));

  return (
    <Box padding="space.300">
      <Stack space="space.200">
        <Inline spread="space-between" alignBlock="center">
          <Heading as="h2">
            RegLedger Audit Ledger — {dashboard.config?.organizationName || projectKey} ({projectKey})
          </Heading>
          <Lozenge appearance={dashboard.verification.valid ? 'success' : 'removed'}>
            {dashboard.verification.valid
              ? `SHA-256 CHAIN VERIFIED (${dashboard.verification.count} entries)`
              : `CHAIN BROKEN AT #${dashboard.verification.brokenAtIndex}`}
          </Lozenge>
        </Inline>

        {statusMsg && (
          <SectionMessage appearance={statusMsg.type}>
            <Text>{statusMsg.text}</Text>
          </SectionMessage>
        )}

        <Tabs id="regledger-project-tabs">
          <TabList>
            <Tab>Readiness & Audit Ledger</Tab>
            <Tab>Setup & Integrations</Tab>
            <Tab>Security & Roles</Tab>
          </TabList>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <Stack space="space.200">
                <Inline space="space.200" alignBlock="center">
                  <Select
                    options={FRAMEWORK_OPTIONS}
                    value={FRAMEWORK_OPTIONS.find((o) => o.value === dashboard.frameworkId)}
                    isDisabled={busy}
                    onChange={handleFrameworkChange}
                  />
                  <Button appearance="primary" isDisabled={busy} onClick={loadDashboard}>
                    Verify Chain Integrity & Refresh
                  </Button>
                </Inline>

                <Heading as="h3">Recent Tickets Compliance Readiness</Heading>
                <DynamicTable
                  head={{
                    cells: [
                      { key: 'key', content: 'Issue' },
                      { key: 'summary', content: 'Summary' },
                      { key: 'verdict', content: 'Verdict' },
                      { key: 'score', content: 'Score' },
                    ],
                  }}
                  rows={issueRows}
                  emptyView={<Text>No issues found in this project yet.</Text>}
                />

                <Heading as="h3">Tamper-Evident SHA-256 Audit Ledger</Heading>
                <DynamicTable
                  head={{
                    cells: [
                      { key: 'idx', content: 'Entry' },
                      { key: 'issue', content: 'Issue' },
                      { key: 'event', content: 'Event' },
                      { key: 'verdict', content: 'Result' },
                      { key: 'actor', content: 'Actor' },
                      { key: 'hash', content: 'SHA-256 Digest' },
                    ],
                  }}
                  rows={ledgerRows}
                  emptyView={<Text>Run an audit from any Jira ticket to append the first ledger block.</Text>}
                />
              </Stack>
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <Stack space="space.150">
                <Heading as="h3">Organization Compliance Profile</Heading>
                <Textfield
                  placeholder="Organization Name (e.g. PayStack Core / Lagos MedTech)"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                />
                <Textfield
                  placeholder="Default Confluence Space Key for Audit Certificates (e.g. COMP)"
                  value={confluenceSpace}
                  onChange={(e) => setConfluenceSpace(e.target.value)}
                />

                <Heading as="h4">Add Custom Organization Control (Optional)</Heading>
                <Inline space="space.100">
                  <Textfield
                    placeholder="Control ID (e.g. CBN-01)"
                    value={customId}
                    onChange={(e) => setCustomId(e.target.value)}
                  />
                  <Textfield
                    placeholder="Control Title (e.g. CBN Settlement Sign-Off)"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                  />
                  <Textfield
                    placeholder="Required Keywords (e.g. cbn,settlement)"
                    value={customKeyword}
                    onChange={(e) => setCustomKeyword(e.target.value)}
                  />
                </Inline>

                <Button appearance="primary" isDisabled={busy} onClick={handleSaveSetup}>
                  Save Setup & Custom Control
                </Button>

                {customRuleRows.length > 0 && (
                  <DynamicTable
                    head={{
                      cells: [
                        { key: 'id', content: 'Custom ID' },
                        { key: 'title', content: 'Policy Rule' },
                        { key: 'kw', content: 'Required Keywords' },
                      ],
                    }}
                    rows={customRuleRows}
                  />
                )}

                <Heading as="h3">CI/CD Release Gate Snippet (GitHub Actions)</Heading>
                <CodeBlock text={dashboard.ciCdSnippet || ''} language="yaml" />
              </Stack>
            </Box>
          </TabPanel>

          <TabPanel>
            <Box paddingBlockStart="space.200">
              <Stack space="space.200">
                <SectionMessage appearance="confirmation">
                  <Text>
                    {dashboard.securitySummary?.dataResidency}{' '}
                    {dashboard.securitySummary?.externalServers}{' '}
                    {dashboard.securitySummary?.sensitiveDataPolicy}{' '}
                    {dashboard.securitySummary?.mcpGovernance}
                  </Text>
                </SectionMessage>

                <Heading as="h3">Who Uses RegLedger Across Your Organization</Heading>
                <DynamicTable
                  head={{
                    cells: [
                      { key: 'role', content: 'Role' },
                      { key: 'surface', content: 'Where They Use It' },
                      { key: 'resp', content: 'Responsibility' },
                    ],
                  }}
                  rows={roleRows}
                />
              </Stack>
            </Box>
          </TabPanel>
        </Tabs>
      </Stack>
    </Box>
  );
};

const App = () => {
  const context = useProductContext();
  if (!context) {
    return (
      <Box padding="space.200">
        <Text>Loading RegLedger context...</Text>
      </Box>
    );
  }

  const extensionType = context?.extension?.type;
  const issueKey = context?.extension?.issue?.key;
  const projectKey = context?.extension?.project?.key;

  if (extensionType === 'jira:projectPage') {
    return <ProjectPageView projectKey={projectKey} />;
  }

  return <IssuePanelView issueKey={issueKey} />;
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
