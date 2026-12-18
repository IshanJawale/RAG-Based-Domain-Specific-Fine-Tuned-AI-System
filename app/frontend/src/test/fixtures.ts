import type { Message, Source, Status } from '../api/types';

export const status: Status = {
  state: 'ready',
  error: null,
  fake: true,
  models: ['Qwen3-VL-4B-Legal (Fine-Tuned)', 'Gemini 3.7 Flash (Cloud API)'],
  default_model: 'Qwen3-VL-4B-Legal (Fine-Tuned)',
  hpc: null,
  hpc_model: 'Qwen3-VL-Legal (HPC Cluster - RTX PRO 6000)',
  hpc_tunnel_command: 'ssh -N -L 8000:cn02:8000 user@host',
  web_search_available: true,
  knowledge_base: {
    total: 5676435,
    high_court: 5002082,
    supreme_court: 546547,
    acts: 127806,
    engine: 'LanceDB with BGE-small',
  },
  mode_labels: { local: 'Local corpus only', hybrid: 'Hybrid (local + web)' },
  phone_enabled: false,
  password_protected: false,
};

export const actSource: Source = {
  kind: 'act',
  type: 'ACT',
  title: 'The Bharatiya Nagarik Suraksha Sanhita, 2023',
  section: '482',
  url: null,
  score: 6.412,
  scored_by: 'rerank',
  text: 'Section 482: Direction for grant of bail to person apprehending arrest.',
};

export const webSource: Source = {
  kind: 'web',
  type: 'WEB',
  title: 'Anticipatory bail under BNSS',
  section: 'https://www.livelaw.in/columns/anticipatory-bail-bnss',
  url: 'https://www.livelaw.in/columns/anticipatory-bail-bnss',
  score: -0.84,
  scored_by: 'rerank',
  text: 'Section 482 BNSS keeps the structure of Section 438 CrPC.',
};

export const answer: Message = {
  role: 'assistant',
  content: 'Anticipatory bail is a direction to release a person on bail before arrest [1].',
  ts: 1,
  sources: [actSource, webSource],
  model: 'Qwen3-VL-4B-Legal (Fine-Tuned)',
};

export const ndjson = (events: object[]): string =>
  events.map((e) => JSON.stringify(e)).join('\n') + '\n';
