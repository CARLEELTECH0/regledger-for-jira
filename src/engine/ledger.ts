import { createHash } from 'crypto';
import { FrameworkId } from './frameworks';

export const GENESIS_HASH = '0'.repeat(64);

export type AuditVerdict = 'PASS' | 'NEEDS_REVIEW' | 'BLOCKED';

export interface LedgerPayload {
  issueKey: string;
  projectKey: string;
  frameworkId: FrameworkId;
  verdict: AuditVerdict;
  score: number;
  actor: string;
  eventType: 'AUDIT' | 'SIGNOFF';
  note?: string;
  timestamp: string;
}

export interface LedgerEntry extends LedgerPayload {
  index: number;
  prevHash: string;
  hash: string;
}

export interface ChainVerificationResult {
  valid: boolean;
  count: number;
  brokenAtIndex?: number;
  headHash: string;
}

export function canonicalizePayload(prevHash: string, payload: LedgerPayload): string {
  return JSON.stringify({
    prevHash,
    issueKey: payload.issueKey,
    projectKey: payload.projectKey,
    frameworkId: payload.frameworkId,
    verdict: payload.verdict,
    score: payload.score,
    actor: payload.actor,
    eventType: payload.eventType,
    note: payload.note ?? '',
    timestamp: payload.timestamp,
  });
}

export function computeEntryHash(prevHash: string, payload: LedgerPayload): string {
  return createHash('sha256')
    .update(canonicalizePayload(prevHash, payload))
    .digest('hex');
}

export function appendLedgerEntry(
  existingChain: LedgerEntry[],
  payload: LedgerPayload
): { chain: LedgerEntry[]; entry: LedgerEntry } {
  const prevEntry = existingChain[existingChain.length - 1];
  const prevHash = prevEntry ? prevEntry.hash : GENESIS_HASH;
  const index = existingChain.length;
  const hash = computeEntryHash(prevHash, payload);

  const entry: LedgerEntry = {
    ...payload,
    index,
    prevHash,
    hash,
  };

  return {
    chain: [...existingChain, entry],
    entry,
  };
}

export function verifyLedgerChain(chain: LedgerEntry[]): ChainVerificationResult {
  if (chain.length === 0) {
    return { valid: true, count: 0, headHash: GENESIS_HASH };
  }

  for (let i = 0; i < chain.length; i++) {
    const entry = chain[i];
    const expectedPrevHash = i === 0 ? GENESIS_HASH : chain[i - 1].hash;

    if (entry.prevHash !== expectedPrevHash || entry.index !== i) {
      return {
        valid: false,
        count: chain.length,
        brokenAtIndex: i,
        headHash: chain[chain.length - 1].hash,
      };
    }

    const expectedHash = computeEntryHash(entry.prevHash, {
      issueKey: entry.issueKey,
      projectKey: entry.projectKey,
      frameworkId: entry.frameworkId,
      verdict: entry.verdict,
      score: entry.score,
      actor: entry.actor,
      eventType: entry.eventType,
      note: entry.note,
      timestamp: entry.timestamp,
    });

    if (entry.hash !== expectedHash) {
      return {
        valid: false,
        count: chain.length,
        brokenAtIndex: i,
        headHash: chain[chain.length - 1].hash,
      };
    }
  }

  return {
    valid: true,
    count: chain.length,
    headHash: chain[chain.length - 1].hash,
  };
}
