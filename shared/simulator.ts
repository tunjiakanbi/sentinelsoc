import type { SecurityAlert, Severity } from './alert.js';

/**
 * Builds the alerts that arrive while a visitor has the console open.
 *
 * Alerts work through the ten templates in a shuffled order, so none repeats until all have
 * appeared. Each is filled in with a host, user and address picked by a pseudo-random
 * generator seeded from the visitor's session and the alert's number, so a session always
 * receives the same sequence and the output is easy to test.
 */

interface Template {
  severity: Severity;
  mitreTactic: string;
  title: string;
  summary: (v: Vars) => string;
  host: readonly string[];
  user: readonly string[];
  source: readonly string[];
  kql: (v: Vars) => string;
}

interface Vars {
  host: string;
  user: string;
  ip: string;
  n: number;
}

const EXTERNAL = [
  '45.155.205.12 · AS206728 (Bucharest, RO)',
  '103.145.13.90 · AS135905 (Hanoi, VN)',
  '194.26.29.114 · AS208091 (Moscow, RU)',
  '146.70.88.4 · AS9009 (Lagos, NG)',
  '23.94.211.37 · AS36352 (Buffalo, NY)',
];

const INTERNAL = [
  '10.24.42.77 · Corporate LAN (US-East)',
  '10.24.19.31 · EKS Node Subnet',
  '10.28.3.12 · EU Server VLAN',
];

const TEMPLATES: readonly Template[] = [
  {
    severity: 'Critical',
    mitreTactic: 'TA0040 · Impact',
    title: 'Mass File Rename with Ransomware Extension Pattern',
    summary: (v) =>
      `${v.n} files renamed to a random 6-character extension in under 90 seconds on ${v.host}; volume shadow copy deletion attempted.`,
    host: ['fs-share-03', 'fin-wks-022', 'hr-wks-007'],
    user: ['j.alvarez@sentinelsoc.io (Payroll Analyst)', 'k.mensah@sentinelsoc.io (HR Partner)'],
    source: INTERNAL,
    kql: (v) =>
      `DeviceFileEvents | where DeviceName == "${v.host}" | where ActionType == "FileRenamed" | summarize Renames=count() by bin(Timestamp, 1m)`,
  },
  {
    severity: 'Critical',
    mitreTactic: 'TA0004 · Privilege Escalation',
    title: 'Global Admin Role Assigned Outside Change Window',
    summary: (v) =>
      `Global Administrator role granted to a dormant account from ${v.ip}, with no linked change ticket and MFA registered 6 minutes earlier.`,
    host: ['entra-tenant-01'],
    user: ['svc-legacy-sync@sentinelsoc.io (Dormant)', 'temp.contractor04@sentinelsoc.io (Guest)'],
    source: EXTERNAL,
    kql: (v) =>
      `AuditLogs | where OperationName == "Add member to role" | where TargetResources has "${v.user.split(' ')[0]}" | project TimeGenerated, InitiatedBy, Result`,
  },
  {
    severity: 'High',
    mitreTactic: 'TA0010 · Exfiltration',
    title: 'Large Upload to Personal Cloud Storage',
    summary: (v) =>
      `${v.n} MB uploaded to a personal file-sharing domain from ${v.host} within 12 minutes, 4x this user's 30-day maximum.`,
    host: ['eng-mbp-114', 'sales-wks-031', 'fin-wks-019'],
    user: ['a.ivanova@sentinelsoc.io (Staff Engineer)', 'p.nwosu@sentinelsoc.io (Account Exec)'],
    source: INTERNAL,
    kql: (v) =>
      `DeviceNetworkEvents | where DeviceName == "${v.host}" | where RemoteUrl has_any ("mega.nz", "wetransfer.com") | summarize MB=sum(SentBytes)/1048576 by RemoteUrl`,
  },
  {
    severity: 'High',
    mitreTactic: 'TA0008 · Lateral Movement',
    title: 'Remote Service Creation via PsExec on Domain Controller',
    summary: (v) =>
      `New service PSEXESVC installed on ${v.host} from a workstation outside the admin tier; ${v.n} SMB sessions opened in the same minute.`,
    host: ['dc-us-east-01', 'dc-eu-02'],
    user: ['b.kowalski@sentinelsoc.io (IT Support)', 'helpdesk-07 (Local Admin)'],
    source: INTERNAL,
    kql: (v) =>
      `DeviceEvents | where DeviceName == "${v.host}" | where ActionType == "ServiceInstalled" | where AdditionalFields has "PSEXESVC"`,
  },
  {
    severity: 'High',
    mitreTactic: 'TA0006 · Credential Access',
    title: 'MFA Fatigue: Repeated Push Denials Then Approval',
    summary: (v) =>
      `${v.n} MFA push requests denied within 8 minutes, followed by an approval from ${v.ip.split(' ')[0]}.`,
    host: ['entra-tenant-01'],
    user: ['s.haddad@sentinelsoc.io (Treasury Lead)', 'l.tanaka@sentinelsoc.io (VP Ops)'],
    source: EXTERNAL,
    kql: (v) =>
      `SigninLogs | where UserPrincipalName == "${v.user.split(' ')[0]}" | where AuthenticationRequirement == "multiFactorAuthentication" | summarize count() by ResultType`,
  },
  {
    severity: 'Medium',
    mitreTactic: 'TA0003 · Persistence',
    title: 'New Inbox Forwarding Rule to External Domain',
    summary: (v) =>
      `Mailbox rule forwards messages containing "invoice" or "wire" to an external address; created from ${v.ip.split(' ')[0]}.`,
    host: ['exo-tenant-01'],
    user: ['d.okafor@sentinelsoc.io (Finance Dir)', 'm.rossi@sentinelsoc.io (AP Clerk)'],
    source: EXTERNAL,
    kql: (v) =>
      `CloudAppEvents | where ActionType == "New-InboxRule" | where AccountDisplayName has "${v.user.split('@')[0]}" | project Timestamp, RawEventData`,
  },
  {
    severity: 'Medium',
    mitreTactic: 'TA0007 · Discovery',
    title: 'AD Enumeration with BloodHound-Like LDAP Queries',
    summary: (v) =>
      `${v.n} LDAP queries for group membership and ACLs in 2 minutes from ${v.host}, matching SharpHound collection patterns.`,
    host: ['eng-wks-088', 'qa-vm-12'],
    user: ['intern.dev02@sentinelsoc.io (Intern)', 'r.chen@sentinelsoc.io (Sr. Accountant)'],
    source: INTERNAL,
    kql: (v) =>
      `IdentityQueryEvents | where DeviceName == "${v.host}" | where QueryType == "LDAP" | summarize Queries=count() by bin(Timestamp, 1m)`,
  },
  {
    severity: 'Medium',
    mitreTactic: 'TA0005 · Defense Evasion',
    title: 'Defender Real-Time Protection Disabled by Script',
    summary: (v) =>
      `Set-MpPreference -DisableRealtimeMonitoring executed on ${v.host} by a scheduled task created ${v.n} minutes earlier.`,
    host: ['kiosk-lobby-02', 'eng-wks-041'],
    user: ['SYSTEM (Scheduled Task)'],
    source: INTERNAL,
    kql: (v) =>
      `DeviceProcessEvents | where DeviceName == "${v.host}" | where ProcessCommandLine has "DisableRealtimeMonitoring" | project Timestamp, InitiatingProcessFileName`,
  },
  {
    severity: 'Low',
    mitreTactic: 'TA0043 · Reconnaissance',
    title: 'External Port Scan Against VPN Gateway',
    summary: (v) =>
      `${v.n} ports probed on the public VPN gateway from ${v.ip.split(' ')[0]}; all blocked at the perimeter firewall.`,
    host: ['vpn-gw-us-01'],
    user: ['n/a (Unauthenticated)'],
    source: EXTERNAL,
    kql: (v) =>
      `CommonSecurityLog | where DestinationHostName == "${v.host}" | where SourceIP == "${v.ip.split(' ')[0]}" | summarize Ports=dcount(DestinationPort)`,
  },
  {
    severity: 'Low',
    mitreTactic: 'TA0001 · Initial Access',
    title: 'Phishing Link Clicked, Page Blocked by Safe Links',
    summary: (v) =>
      `User clicked a credential-harvesting link in an email from a lookalike domain; Safe Links blocked the page ${v.n} seconds later.`,
    host: ['exo-tenant-01'],
    user: ['g.barros@sentinelsoc.io (Recruiter)', 'e.lindqvist@sentinelsoc.io (Designer)'],
    source: EXTERNAL,
    kql: (v) =>
      `UrlClickEvents | where AccountUpn == "${v.user.split(' ')[0]}" | where ActionType == "ClickBlocked" | project Timestamp, Url, ThreatTypes`,
  },
];

/** Mulberry32: small, fast and good enough to vary demo data. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The first seeded alert is ALT-9482, so generated alerts continue from ALT-9483. */
export const FIRST_GENERATED_NUMBER = 9483;

/** One new alert per interval while the visitor's queue is below the cap. */
export const GENERATE_INTERVAL_MS = 90_000;
export const MAX_OPEN_ALERTS = 20;
export const MAX_GENERATED_PER_REQUEST = 2;

/** The templates in a shuffled order for one round, fixed for a given session and round. */
function shuffledRound(sessionId: string, round: number): number[] {
  const next = random(hash(`${sessionId}:round:${round}`));
  const order = TEMPLATES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Which template the nth generated alert uses. Every template is used once per round of ten
 * before any repeats, and a round never starts with the template the previous one ended on.
 */
export function templateIndex(sessionId: string, index: number): number {
  const round = Math.floor(index / TEMPLATES.length);
  const order = shuffledRound(sessionId, round);
  if (round > 0) {
    const previous = shuffledRound(sessionId, round - 1);
    if (order[0] === previous[previous.length - 1]) [order[0], order[1]] = [order[1], order[0]];
  }
  return order[index % TEMPLATES.length];
}

export function generateAlert(sessionId: string, index: number, createdAt: Date): SecurityAlert {
  const next = random(hash(`${sessionId}:${index}`));
  const pick = <T,>(items: readonly T[]) => items[Math.floor(next() * items.length)];

  const template = TEMPLATES[templateIndex(sessionId, index)];
  const source = pick(template.source);
  const vars: Vars = {
    host: pick(template.host),
    user: pick(template.user),
    ip: source,
    n: 12 + Math.floor(next() * 400),
  };

  return {
    id: `ALT-${FIRST_GENERATED_NUMBER + index}`,
    severity: template.severity,
    title: template.title,
    summary: template.summary(vars),
    mitreTactic: template.mitreTactic,
    affectedAsset: vars.host,
    createdAt: createdAt.toISOString(),
    entities: {
      principalUser: vars.user,
      sourceIpAsn: source,
      targetHost: vars.host,
    },
    kqlQuery: template.kql(vars),
    assignedTo: null,
    assignedAt: null,
    containedAt: null,
  };
}

/** How many alerts are due since the last generation, within the per-request and queue caps. */
export function alertsDue(lastGeneratedAt: Date, now: Date, openCount: number): number {
  const due = Math.floor((now.getTime() - lastGeneratedAt.getTime()) / GENERATE_INTERVAL_MS);
  return Math.max(0, Math.min(due, MAX_GENERATED_PER_REQUEST, MAX_OPEN_ALERTS - openCount));
}
