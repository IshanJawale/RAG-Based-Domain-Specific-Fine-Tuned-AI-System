import { describe, expect, it } from 'vitest';
import {
  ChatListSchema,
  ChatSchema,
  DocumentPreviewSchema,
  PhoneSchema,
  StatusSchema,
} from './types';
import { answer, status } from '../test/fixtures';

describe('zod schemas', () => {
  it('accepts the status the server sends', () => {
    expect(StatusSchema.parse(status).models).toHaveLength(2);
  });

  it('rejects a status without its model list', () => {
    const { models: _models, ...broken } = status;
    expect(StatusSchema.safeParse(broken).success).toBe(false);
  });

  it('accepts a chat list and a chat with stored messages', () => {
    const summary = { id: 'demo', title: 'T', updated: 1, label: 'Today, 10:01', group: 'Today' };
    expect(ChatListSchema.parse({ chats: [summary] }).chats[0]?.id).toBe('demo');
    const chat = ChatSchema.parse({
      ...summary,
      messages: [
        { role: 'user', content: 'q', ts: 1 },
        {
          ...answer,
          routing: null,
          document: { type: 'Notice', filename: 'a.docx', blanks: 3, known_format: true },
        },
      ],
    });
    expect(chat.messages[1]?.document?.blanks).toBe(3);
  });

  it('allows the optional fields older chats lack, but not a wrong role', () => {
    expect(
      ChatSchema.safeParse({
        id: 'x',
        title: 't',
        updated: 1,
        label: '',
        group: '',
        messages: [{ role: 'user', content: 'q' }],
      }).success,
    ).toBe(true);
    expect(
      ChatSchema.safeParse({
        id: 'x',
        title: 't',
        updated: 1,
        label: '',
        group: '',
        messages: [{ role: 'system', content: 'q' }],
      }).success,
    ).toBe(false);
  });

  it('parses a document preview and the phone panel', () => {
    const preview = DocumentPreviewSchema.parse({
      type: 'Notice',
      filename: 'n.docx',
      blank_marker: '[●]',
      truncated: false,
      known_format: true,
      checklist: ['Check dates'],
      body: [{ text: 'To [●]', bold: true }],
      blanks: [
        {
          name: 'recipient_address',
          label: 'Recipient address',
          description: "Recipient's address",
          is_list: false,
        },
      ],
    });
    expect(preview.blanks[0]?.name).toBe('recipient_address');
    expect(PhoneSchema.parse({ enabled: true, tunnel_pending: false, links: [] }).links).toEqual(
      [],
    );
  });
});
