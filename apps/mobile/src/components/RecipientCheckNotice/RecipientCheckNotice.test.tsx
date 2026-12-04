/**
 * Noventia's recipient check on the send review, the mobile twin: a review
 * shows the reason and its proof; a block adds the full address and offers
 * "Send anyway" while it holds Confirm; links open in the browser.
 * Addresses here are synthetic.
 */
import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { RecipientAdvice } from '@salmon/shared';

jest.mock('@salmon/shared', () =>
  require('../../../test-utils/sharedWith').sharedWith({
    ...jest.requireActual('../../../test-utils/themeTokens'),
  })
);

jest.mock('react-native-reanimated', () => require('../../../test-utils/reanimatedStub'));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { RecipientCheckNotice } from './RecipientCheckNotice';

const ADDRESS = 'RecipientSyntheticAddress111111111111111111';

const advice = (decision: RecipientAdvice['decision']): RecipientAdvice => ({
  decision,
  reason: {
    code: 'not_a_wallet',
    decision,
    messageCode: 'verdict.recipient.token_mint',
    text: 'This address is a token mint.',
    params: {},
    factIds: [],
    proofs: [{ kind: 'solana-account', address: ADDRESS, slot: 300000000 }],
  },
});

describe('RecipientCheckNotice', () => {
  let openURL: jest.SpyInstance;

  beforeEach(() => {
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  });

  afterEach(() => {
    openURL.mockRestore();
  });

  it('shows a review with the reason and no Send anyway', () => {
    render(
      <RecipientCheckNotice
        advice={advice('review')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={jest.fn()}
      />
    );

    expect(screen.getByText('send.noventia.reviewTitle')).toBeTruthy();
    expect(screen.getByTestId('send-review-noventia-reason')).toBeTruthy();
    expect(screen.queryByTestId('send-review-noventia-address')).toBeNull();
    expect(screen.queryByTestId('send-review-noventia-send-anyway')).toBeNull();
  });

  it('opens the proof and the address page in the browser', () => {
    render(
      <RecipientCheckNotice
        advice={advice('review')}
        address={ADDRESS}
        holdsConfirm={false}
        onSendAnyway={jest.fn()}
      />
    );

    fireEvent.press(screen.getByTestId('send-review-noventia-proof'));
    expect(openURL).toHaveBeenLastCalledWith(`https://explorer.solana.com/address/${ADDRESS}`);
    fireEvent.press(screen.getByTestId('send-review-noventia-source'));
    expect(openURL).toHaveBeenLastCalledWith(`https://noventia.app/a/${ADDRESS}`);
  });

  it('shows a block with the full address, and Send anyway while it holds Confirm', () => {
    const onSendAnyway = jest.fn();
    render(
      <RecipientCheckNotice
        advice={advice('block')}
        address={ADDRESS}
        holdsConfirm
        onSendAnyway={onSendAnyway}
      />
    );

    expect(screen.getByText('send.noventia.blockTitle')).toBeTruthy();
    expect(screen.getByTestId('send-review-noventia-address')).toBeTruthy();
    fireEvent.press(screen.getByTestId('send-review-noventia-send-anyway'));
    expect(onSendAnyway).toHaveBeenCalledTimes(1);
  });
});
