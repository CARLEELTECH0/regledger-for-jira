import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Link,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Stack,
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

const IssuePanelView = ({ issueKey }) => {
  const [audit, setAudit] = useState(null);
  const [graph, setGraph] = useState(null);
  const [certResult, setCertResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reviewerName, setReviewerName] = useState('');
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
      setBanner({
        type: 'error',
        text: err.message || 'Failed to publish Confluence certificate',
      });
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

  const { report, ledgerEntry, verification } = audit;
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

        <Text>{report.frameworkName}</Text>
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

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await invoke('getProjectDashboard', { projectKey });
      setDashboard(res);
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

  return (
    <Box padding="space.300">
      <Stack space="space.250">
        <Inline spread="space-between" alignBlock="center">
          <Heading as="h2">RegLedger Audit Ledger — {projectKey}</Heading>
          <Lozenge appearance={dashboard.verification.valid ? 'success' : 'removed'}>
            {dashboard.verification.valid
              ? `SHA-256 CHAIN VERIFIED (${dashboard.verification.count} entries)`
              : `CHAIN BROKEN AT #${dashboard.verification.brokenAtIndex}`}
          </Lozenge>
        </Inline>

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
