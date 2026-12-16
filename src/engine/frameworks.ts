export type FrameworkId = 'fintech_pci_ndpa' | 'healthcare_hipaa' | 'soc2_cc81';

export type ControlSeverity = 'critical' | 'high' | 'medium';

export interface ControlDefinition {
  id: string;
  citation: string;
  title: string;
  weight: number;
  severity: ControlSeverity;
  remediation: string;
}

export interface CustomControlRule {
  id: string;
  title: string;
  citation: string;
  requiredKeyword: string;
  severity: ControlSeverity;
  remediation: string;
}

export interface ProjectComplianceConfig {
  organizationName: string;
  frameworkId: FrameworkId;
  defaultConfluenceSpace: string;
  authorizedApprovers: string[];
  customControls: CustomControlRule[];
}

export interface FrameworkDefinition {
  id: FrameworkId;
  name: string;
  shortLabel: string;
  industry: string;
  description: string;
  controls: ControlDefinition[];
}

export const DEFAULT_APPROVER_ROLES = [
  'AppSec Lead',
  'Data Protection Officer (DPO)',
  'CISO',
  'Clinical Safety Lead',
];

export function createDefaultProjectConfig(
  frameworkId: FrameworkId = 'fintech_pci_ndpa'
): ProjectComplianceConfig {
  return {
    organizationName: 'My Regulated Organization',
    frameworkId,
    defaultConfluenceSpace: '',
    authorizedApprovers: [...DEFAULT_APPROVER_ROLES],
    customControls: [],
  };
}

export const FRAMEWORKS: Record<FrameworkId, FrameworkDefinition> = {
  fintech_pci_ndpa: {
    id: 'fintech_pci_ndpa',
    name: 'Fintech Change Control (PCI-DSS 4.0 & NDPA)',
    shortLabel: 'Fintech (PCI-DSS / NDPA)',
    industry: 'Fintech & Payments',
    description:
      'Enforces payment-grade change separation, Confluence SOP linkage, rollback readiness, and cardholder/PII impact assessment.',
    controls: [
      {
        id: 'FIN-01',
        citation: 'PCI-DSS 4.0 Req 6.5.1 / 6.5.2',
        title: 'Separation of Duties (SoD)',
        weight: 25,
        severity: 'critical',
        remediation:
          'Assign an independent implementer different from the reporter, or record a dual compliance reviewer sign-off.',
      },
      {
        id: 'FIN-02',
        citation: 'PCI-DSS 4.0 Req 6.5.1',
        title: 'Linked Confluence SOP / Design Spec',
        weight: 20,
        severity: 'high',
        remediation:
          'Link an approved Confluence SOP, RFC, or architecture specification page to this Jira ticket.',
      },
      {
        id: 'FIN-03',
        citation: 'PCI-DSS 4.0 Req 6.5.1(c)',
        title: 'Rollback & Recovery Plan',
        weight: 20,
        severity: 'critical',
        remediation:
          'Document explicit rollback/revert steps or feature-flag kill switch in the ticket description or comments.',
      },
      {
        id: 'FIN-04',
        citation: 'NDPA Sec 24 & PCI-DSS Req 3',
        title: 'PII / Cardholder Data Impact Assessment',
        weight: 20,
        severity: 'high',
        remediation:
          'State whether PAN, BVN, token, or customer PII is touched and how encryption/masking is preserved.',
      },
      {
        id: 'FIN-05',
        citation: 'PCI-DSS 4.0 Req 6.5.1(b)',
        title: 'Security & QA Verification Evidence',
        weight: 15,
        severity: 'medium',
        remediation:
          'Include test evidence, staging verification, or a security-verified/qa-passed label or comment.',
      },
    ],
  },

  healthcare_hipaa: {
    id: 'healthcare_hipaa',
    name: 'Healthcare Change Control (HIPAA §164.312)',
    shortLabel: 'Healthcare (HIPAA)',
    industry: 'Healthcare & Clinical Systems',
    description:
      'Validates PHI minimization, dual clinical/security authorization, Confluence risk analysis, encryption, and downtime contingency.',
    controls: [
      {
        id: 'MED-01',
        citation: 'HIPAA §164.502(b) Minimum Necessary',
        title: 'PHI Exposure & Minimization Check',
        weight: 25,
        severity: 'critical',
        remediation:
          'Explicitly document PHI/ePHI scope (or confirm zero PHI impact) and minimum-necessary data access.',
      },
      {
        id: 'MED-02',
        citation: 'HIPAA §164.312(a)(1) Access Control',
        title: 'Dual Clinical / Security Sign-Off',
        weight: 25,
        severity: 'critical',
        remediation:
          'Ensure independent assignee/reporter separation or record a formal compliance reviewer sign-off.',
      },
      {
        id: 'MED-03',
        citation: 'HIPAA §164.308(a)(1) Risk Analysis',
        title: 'Linked Clinical SOP / Risk Analysis',
        weight: 20,
        severity: 'high',
        remediation:
          'Link a Confluence clinical SOP, DPIA, or security risk analysis page to this issue.',
      },
      {
        id: 'MED-04',
        citation: 'HIPAA §164.312(b)/(e) Audit & Encryption',
        title: 'Encryption & Audit Trail Verification',
        weight: 15,
        severity: 'medium',
        remediation:
          'Document TLS/AES encryption and audit logging behavior in the ticket description or verification notes.',
      },
      {
        id: 'MED-05',
        citation: 'HIPAA §164.308(a)(7) Contingency Plan',
        title: 'Downtime & Rollback Contingency',
        weight: 15,
        severity: 'high',
        remediation:
          'Add clinical downtime fallback or rollback steps so patient workflows cannot be disrupted.',
      },
    ],
  },

  soc2_cc81: {
    id: 'soc2_cc81',
    name: 'SOC 2 Change Management (CC8.1)',
    shortLabel: 'SOC 2 (CC8.1)',
    industry: 'Enterprise SaaS & Cloud',
    description:
      'Tracks change authorization, peer review/testing evidence, Confluence runbooks, rollback procedures, and risk tiering.',
    controls: [
      {
        id: 'SOC-01',
        citation: 'AICPA Trust Services CC8.1',
        title: 'Change Authorization & SoD',
        weight: 25,
        severity: 'critical',
        remediation:
          'Separate ticket reporter from assignee or record an independent compliance sign-off.',
      },
      {
        id: 'SOC-02',
        citation: 'AICPA CC8.1 Testing',
        title: 'Testing & Peer Review Evidence',
        weight: 20,
        severity: 'high',
        remediation:
          'Document automated test results, PR approval, or QA sign-off in comments or description.',
      },
      {
        id: 'SOC-03',
        citation: 'AICPA CC7.1 Documentation',
        title: 'Linked Runbook / Confluence Spec',
        weight: 20,
        severity: 'high',
        remediation:
          'Link the corresponding Confluence runbook, architecture doc, or release SOP.',
      },
      {
        id: 'SOC-04',
        citation: 'AICPA CC7.4 Recovery',
        title: 'Rollback Procedure',
        weight: 20,
        severity: 'critical',
        remediation:
          'Specify exact rollback steps or deployment revert strategy before production release.',
      },
      {
        id: 'SOC-05',
        citation: 'AICPA CC3.2 Risk Assessment',
        title: 'Change Risk Classification',
        weight: 15,
        severity: 'medium',
        remediation:
          'Include a risk tier/impact note (e.g., low/medium/high risk, blast radius, or priority label).',
      },
    ],
  },
};

export function isFrameworkId(value: unknown): value is FrameworkId {
  return (
    value === 'fintech_pci_ndpa' ||
    value === 'healthcare_hipaa' ||
    value === 'soc2_cc81'
  );
}
