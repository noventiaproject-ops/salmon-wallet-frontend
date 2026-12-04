import type { RecipientAdvice } from '../../blockchain/solana/noventia-recipient';

/**
 * Props for the RecipientCheckNotice component (base - platform-agnostic).
 *
 * Noventia's recipient check on the send review, shown only for a `review`
 * or a `block` (an `allow`, a check that is off, slow or failed shows
 * nothing). A `review` carries the reason and its on-chain proof, and Confirm
 * stays open. A `block` carries the reason, the full address and the proof,
 * and Confirm waits for "Send anyway". Both link to Noventia's page about the
 * address ("Checked by Noventia"). Built on WarningNotice on both twins.
 */
export interface RecipientCheckNoticePropsBase {
  /** The advice from `useSendFlowState().recipientCheck`. */
  advice: RecipientAdvice;
  /** The address about to be paid, in full. */
  address: string;
  /** Block only: true while Confirm waits for "Send anyway". */
  holdsConfirm: boolean;
  /** Block only: the user read the reason and sends anyway. */
  onSendAnyway: () => void;
}
