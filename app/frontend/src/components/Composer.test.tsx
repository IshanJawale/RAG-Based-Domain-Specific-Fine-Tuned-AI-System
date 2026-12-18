import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keys, queryClient } from '../lib/queryClient';
import { loadDraft } from '../lib/drafts';
import { status } from '../test/fixtures';
import { Composer } from './Composer';

function setup(props: Partial<React.ComponentProps<typeof Composer>> = {}) {
  const onSend = vi.fn();
  const onStop = vi.fn();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <Composer draftKey="chat-a" streaming={false} onSend={onSend} onStop={onStop} {...props} />
    </QueryClientProvider>,
  );
  return { onSend, onStop, ...view };
}

beforeEach(() => {
  queryClient.setQueryData(keys.status, status);
});

describe('Composer', () => {
  it('sends on Enter, keeps Shift+Enter for a new line, and clears the box', async () => {
    const user = userEvent.setup();
    const { onSend } = setup();
    const box = screen.getByRole('textbox', { name: 'Your question' });
    await user.type(box, 'line one{Shift>}{Enter}{/Shift}line two');
    expect(onSend).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith('line one\nline two');
    expect(box).toHaveValue('');
  });

  it('disables Send until there is text', async () => {
    const user = userEvent.setup();
    setup();
    const send = screen.getByRole('button', { name: 'Send question' });
    expect(send).toBeDisabled();
    await user.type(screen.getByRole('textbox'), 'Hi');
    expect(send).toBeEnabled();
  });

  it('keeps unsent text per chat in localStorage and restores it', async () => {
    const user = userEvent.setup();
    const first = setup();
    await user.type(screen.getByRole('textbox'), 'a long unfinished question');
    expect(loadDraft('chat-a')).toBe('a long unfinished question');
    first.unmount();
    setup();
    expect(screen.getByRole('textbox')).toHaveValue('a long unfinished question');
    first.unmount();
  });

  it('swaps the draft when the chat changes', async () => {
    const user = userEvent.setup();
    const { rerender } = setup();
    await user.type(screen.getByRole('textbox'), 'for chat a');
    rerender(
      <QueryClientProvider client={queryClient}>
        <Composer draftKey="chat-b" streaming={false} onSend={() => {}} onStop={() => {}} />
      </QueryClientProvider>,
    );
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(loadDraft('chat-a')).toBe('for chat a');
  });

  it('becomes Stop while streaming and calls onStop', async () => {
    const user = userEvent.setup();
    const { onStop } = setup({ streaming: true });
    expect(screen.queryByRole('button', { name: 'Send question' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Stop generating' }));
    expect(onStop).toHaveBeenCalled();
  });

  it('explains why sending is off when blocked', async () => {
    const user = userEvent.setup();
    const { onSend } = setup({ blocked: 'Another answer is still being written.' });
    await user.type(screen.getByRole('textbox'), 'question{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    expect(screen.getByText('Another answer is still being written.')).toBeInTheDocument();
  });
});
