/**
 * Noventia recipient check: one call before the review's Confirm.
 *
 * `POST https://core.noventia.app/v1/public/recipient` (https://noventia.xyz/developers)
 * says what the address about to be paid is, compared with the sender's own
 * history, as one verdict: `allow`, `review` or `block`. The shapes below are
 * the subset of `@noventia/core-api` 1.50 (`PublicRecipientResponse`,
 * `Verdict`) this screen reads.
 *
 * The check advises and the user decides. Noventia holds no funds and signs
 * nothing:
 * - `allow`: nothing is shown, the review is as it was;
 * - `review`: one notice with the reason and its proof; Confirm stays open;
 * - `block`: the reason, the full address and the proof; Confirm waits for
 *   "Send anyway", then the user can send.
 *
 * Fail-open: with no key configured, or when the check takes longer than
 * 1.5 s, the service is down, it answers an error or something this module
 * cannot read, the answer is `null` and the review is exactly as without
 * the check.
 *
 * @module blockchain/solana/noventia-recipient
 */
import { getNoventiaApiKey } from '../../api/config';

export type NoventiaDecision = 'allow' | 'review' | 'block';

export type NoventiaProof =
  | { readonly kind: 'solana-tx'; readonly signature: string; readonly slot?: number }
  | { readonly kind: 'solana-account'; readonly address: string; readonly slot: number };

interface NoventiaReason {
  readonly code: string;
  readonly decision: NoventiaDecision;
  readonly messageCode: string;
  readonly text: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly factIds: readonly string[];
  readonly proofs: readonly NoventiaProof[];
}

interface NoventiaRecipientResponse {
  readonly verdict: {
    readonly decision: NoventiaDecision;
    readonly complete: boolean;
    readonly reasons: readonly NoventiaReason[];
  };
}

export interface NoventiaRecipientRequest {
  readonly from: string;
  readonly to: string;
  /** Absent for SOL. */
  readonly mint?: string;
  /** A whole number in the token's smallest units. */
  readonly amount?: string;
}

/** What the review shows: a `review` or a `block`, with its strictest reason. */
export interface RecipientAdvice {
  readonly decision: Exclude<NoventiaDecision, 'allow'>;
  readonly reason: NoventiaReason;
}

const NOVENTIA_API_URL = 'https://core.noventia.app';
/** The host pattern a browser grants before the check may call Noventia. */
export const NOVENTIA_API_HOST_PATTERN = `${NOVENTIA_API_URL}/*`;
/** Past this, the send screen behaves as if the check did not exist. */
export const RECIPIENT_CHECK_TIMEOUT_MS = 1500;

/**
 * Where a platform asks the user before the wallet may call Noventia. The
 * extension holds {@link NOVENTIA_API_HOST_PATTERN} as an optional host
 * permission, so an update never asks every user for it; mobile has nothing
 * to ask and passes none.
 */
export interface RecipientCheckAccess {
  /** Whether the check may call Noventia now. Never prompts. */
  granted: () => Promise<boolean>;
  /**
   * Called from the tap that opens the review, the one moment a browser
   * shows its prompt. Asks the user once at most; resolves with whether the
   * check may run.
   */
  request: () => Promise<boolean>;
}

/** Whether a check will run at all: a Noventia API key is configured. */
export function isRecipientCheckEnabled(): boolean {
  return !!getNoventiaApiKey();
}

const DECISIONS: readonly NoventiaDecision[] = ['allow', 'review', 'block'];

function isProof(value: unknown): value is NoventiaProof {
  if (!value || typeof value !== 'object') return false;
  const proof = value as Record<string, unknown>;
  if (proof.kind === 'solana-tx') return typeof proof.signature === 'string';
  if (proof.kind === 'solana-account') {
    return typeof proof.address === 'string' && typeof proof.slot === 'number';
  }
  return false;
}

/**
 * The answer as the review reads it, or `null` when there is nothing to show:
 * an `allow`, or an answer that is not the shape the core publishes.
 */
export function toRecipientAdvice(response: unknown): RecipientAdvice | null {
  const verdict = (response as NoventiaRecipientResponse | null)?.verdict;
  if (!verdict || !DECISIONS.includes(verdict.decision)) return null;
  if (verdict.decision === 'allow') return null;
  // Reasons come strictest first.
  const reason = Array.isArray(verdict.reasons) ? verdict.reasons[0] : undefined;
  if (!reason || typeof reason.text !== 'string' || reason.text.trim() === '') return null;
  const proofs = Array.isArray(reason.proofs) ? reason.proofs.filter(isProof) : [];
  return { decision: verdict.decision, reason: { ...reason, proofs } };
}

/**
 * One call per transfer. Never throws: any failure, and any answer that takes
 * longer than {@link RECIPIENT_CHECK_TIMEOUT_MS}, resolves to `null`.
 */
export async function checkRecipientWithNoventia(
  request: NoventiaRecipientRequest
): Promise<RecipientAdvice | null> {
  const apiKey = getNoventiaApiKey();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RECIPIENT_CHECK_TIMEOUT_MS);
  try {
    const res = await fetch(`${NOVENTIA_API_URL}/v1/public/recipient`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return toRecipientAdvice(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Where a proof opens: the transaction, or the account it was read at. */
export function noventiaProofUrl(proof: NoventiaProof): string {
  return proof.kind === 'solana-tx'
    ? `https://explorer.solana.com/tx/${encodeURIComponent(proof.signature)}`
    : `https://explorer.solana.com/address/${encodeURIComponent(proof.address)}`;
}

/** Noventia's public page about an address: its facts, the reasons and how to appeal. */
export function noventiaAddressUrl(address: string): string {
  return `https://noventia.app/a/${encodeURIComponent(address)}`;
}
