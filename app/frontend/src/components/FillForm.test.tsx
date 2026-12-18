import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answer } from '../test/fixtures';
import { FillFields, FillForm } from './FillForm';

const blanks = [
  {
    name: 'recipient_address',
    label: 'Recipient address',
    description: "Recipient's address",
    is_list: false,
  },
  { name: 'facts', label: 'Facts', description: 'Key facts (list of strings)', is_list: true },
];

afterEach(() => vi.unstubAllGlobals());

describe('FillFields', () => {
  it('renders one labelled field per blank, a textarea for lists, and submits what was typed', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<FillFields blanks={blanks} title="Notice" error="" onSubmit={onSubmit} formId="f" />);
    const address = screen.getByLabelText('Recipient address');
    expect(address.tagName).toBe('INPUT');
    expect(screen.getByLabelText('Facts').tagName).toBe('TEXTAREA');
    expect(screen.getByText(/One item per line/)).toBeInTheDocument();
    expect(address).toHaveFocus();
    await user.type(address, '1 Lake Road');
    await user.type(screen.getByLabelText('Facts'), 'one{Enter}two');
    screen.getByRole('textbox', { name: 'Facts' }).closest('form')?.requestSubmit();
    expect(onSubmit).toHaveBeenCalledWith({ recipient_address: '1 Lake Road', facts: 'one\ntwo' });
  });

  it('shows a server error', () => {
    render(
      <FillFields
        blanks={blanks}
        title="Notice"
        error="Fill in at least one detail."
        onSubmit={() => {}}
        formId="f"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Fill in at least one detail.');
  });
});

describe('FillForm', () => {
  it('loads the blanks, posts the values and closes', async () => {
    const user = userEvent.setup();
    const previews = {
      type: 'Notice',
      filename: 'n.docx',
      blank_marker: '[●]',
      truncated: false,
      known_format: true,
      checklist: [],
      body: [],
      blanks: [blanks[0]],
    };
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        if (url.endsWith('/preview'))
          return new Response(JSON.stringify(previews), { status: 200 });
        return new Response(
          JSON.stringify({
            updated: 1,
            message: {
              ...answer,
              document: { type: 'Notice', filename: 'n.docx', blanks: 0, known_format: true },
            },
          }),
          { status: 200 },
        );
      }),
    );
    const onClose = vi.fn();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <FillForm chatId="demodoc" idx={1} title="Notice" onClose={onClose} />
      </QueryClientProvider>,
    );
    await user.type(await screen.findByLabelText('Recipient address'), 'The Collector');
    await user.click(screen.getByRole('button', { name: 'Update document' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls).toContain('POST /api/chats/demodoc/messages/1/document/fill');
  });
});
