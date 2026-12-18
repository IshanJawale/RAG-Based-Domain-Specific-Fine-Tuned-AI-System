// The API contract, written once. Every response is validated at runtime so a backend change fails loudly.
// Shapes are taken from app/server.py. Optional fields are the ones the server omits for some answers
// (agent answers, web-only answers, stored chats from older versions).
import { z } from 'zod';

const nullish = <T extends z.ZodType>(schema: T) => schema.nullish();

export const StatusSchema = z.object({
  state: z.enum(['loading', 'ready', 'error']),
  error: nullish(z.string()),
  fake: z.boolean(),
  models: z.array(z.string()),
  default_model: z.string(),
  hpc: nullish(
    z.object({
      host: nullish(z.string()),
      device: nullish(z.string()),
      active_model: nullish(z.string()),
      vram_allocated_gb: nullish(z.number()),
    }),
  ),
  hpc_model: z.string(),
  hpc_tunnel_command: z.string(),
  web_search_available: z.boolean(),
  knowledge_base: z.object({
    total: z.number(),
    high_court: z.number(),
    supreme_court: z.number(),
    acts: z.number(),
    engine: z.string(),
  }),
  mode_labels: z.record(z.string(), z.string()),
  phone_enabled: z.boolean(),
  password_protected: z.boolean(),
});
export type Status = z.infer<typeof StatusSchema>;

export const ChatSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  updated: z.number(),
  label: z.string(),
  group: z.string(),
});
export type ChatSummary = z.infer<typeof ChatSummarySchema>;

export const ChatListSchema = z.object({ chats: z.array(ChatSummarySchema) });

export const SourceSchema = z.object({
  kind: z.string(), // 'act' | 'court' | 'web'
  type: nullish(z.string()), // ACT | SUPREME_COURT | HIGH_COURT | WEB
  title: z.string(),
  section: nullish(z.union([z.string(), z.number()])),
  url: nullish(z.string()),
  score: nullish(z.number()),
  scored_by: nullish(z.string()),
  text: nullish(z.string()),
});
export type Source = z.infer<typeof SourceSchema>;

export const RoutingSchema = z.object({
  source: nullish(z.string()),
  intent: nullish(z.string()),
  reasoning: nullish(z.string()),
  mode: nullish(z.string()),
  decision: nullish(z.string()),
  top_local_score: nullish(z.number()),
  search_query: nullish(z.string()),
  document_format: nullish(z.object({ label: z.string(), basis: nullish(z.string()) })),
  follow_up: nullish(z.boolean()),
});
export type Routing = z.infer<typeof RoutingSchema>;

export const DocumentInfoSchema = z.object({
  type: z.string(),
  filename: z.string(),
  blanks: z.number(),
  known_format: z.boolean(),
});
export type DocumentInfo = z.infer<typeof DocumentInfoSchema>;

export const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  ts: nullish(z.number()),
  routing: nullish(RoutingSchema),
  sources: nullish(z.array(SourceSchema)),
  used_web: nullish(z.boolean()),
  tool_used: nullish(z.string()),
  model: nullish(z.string()),
  error: nullish(z.string()),
  document_type: nullish(z.string()),
  document: nullish(DocumentInfoSchema),
});
export type Message = z.infer<typeof MessageSchema>;

export const ChatSchema = ChatSummarySchema.extend({ messages: z.array(MessageSchema) });
export type Chat = z.infer<typeof ChatSchema>;

export const PhoneLinkSchema = z.object({
  url: z.string(),
  label: z.string(),
  kind: z.string(),
  qr: z.string(),
});
export type PhoneLink = z.infer<typeof PhoneLinkSchema>;

export const PhoneSchema = z.object({
  enabled: z.boolean(),
  tunnel_pending: z.boolean(),
  links: z.array(PhoneLinkSchema),
});
export type Phone = z.infer<typeof PhoneSchema>;

export const BlankFieldSchema = z.object({
  name: z.string(),
  label: z.string(),
  description: z.string(),
  is_list: z.boolean(),
});
export type BlankField = z.infer<typeof BlankFieldSchema>;

export const DocumentPreviewSchema = z.object({
  type: z.string(),
  filename: z.string(),
  blank_marker: z.string(),
  body: z.array(z.object({ text: z.string(), bold: z.boolean() })),
  truncated: z.boolean(),
  checklist: z.array(z.string()),
  blanks: z.array(BlankFieldSchema),
  known_format: z.boolean(),
});
export type DocumentPreview = z.infer<typeof DocumentPreviewSchema>;

export const FillResultSchema = z.object({ updated: z.number(), message: MessageSchema });
export type FillResult = z.infer<typeof FillResultSchema>;

export const OkSchema = z.object({ ok: z.boolean() });

/** Settings sent with every question (the server clamps and validates them again). */
export interface AskSettings {
  model: string;
  use_web: boolean;
  enable_agent: boolean;
  use_context: boolean;
  top_k_retrieval: number;
  top_k_rerank: number;
}

export interface AskRequest {
  chat_id: string | null;
  question: string;
  settings: AskSettings;
}

/** The NDJSON events of POST /api/ask. */
export const AskEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('chat'), chat: z.object({ id: z.string(), title: z.string() }) }),
  z.object({ type: z.literal('step'), label: z.string() }),
  z.object({ type: z.literal('phase'), label: z.string() }),
  z.object({ type: z.literal('token'), text: z.string() }),
  z.object({ type: z.literal('replace'), text: z.string() }),
  z.object({ type: z.literal('done'), message: MessageSchema }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);
export type AskEvent = z.infer<typeof AskEventSchema>;
