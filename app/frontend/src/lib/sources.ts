import type { Message, Routing, Source } from '../api/types';

export type SourceBadge = 'ACT' | 'SC' | 'HC' | 'WEB';

export function badgeOf(s: Source): SourceBadge {
  if (s.kind === 'web') return 'WEB';
  if (s.type === 'SUPREME_COURT') return 'SC';
  if (s.type === 'HIGH_COURT') return 'HC';
  return s.kind === 'act' ? 'ACT' : 'HC';
}

export const BADGE_LABEL: Record<SourceBadge, string> = {
  ACT: 'Act',
  SC: 'Supreme Court',
  HC: 'High Court',
  WEB: 'Web',
};

export const isHttp = (url: string | null | undefined): url is string =>
  typeof url === 'string' && /^https?:\/\//i.test(url);

/** The "Section 482" or "livelaw.in" line under a source title. */
export function locationLine(s: Source): string {
  const section = s.section == null ? '' : String(s.section);
  if (s.kind === 'web') {
    try {
      return new URL(s.url ?? section).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }
  if (!section || section === 'N/A' || section === 'None') return '';
  const line = s.kind === 'act' ? `Section ${section}` : section;
  return line.includes(BADGE_LABEL[badgeOf(s)]) ? '' : line; // "High Court of India" already says it
}

/** Relevance 0..1 for the bar. Rerank scores are logits (about -5..8); distances shrink towards 0. */
export function relevance(s: Source): number | null {
  if (s.score == null || !Number.isFinite(s.score)) return null;
  if (s.scored_by === 'rerank') return 1 / (1 + Math.exp(-s.score / 2));
  return Math.exp(-Math.max(0, s.score));
}

export const SOURCE_LABELS: Record<string, string> = {
  LOCAL: 'Local corpus',
  WEB: 'Web',
  BOTH: 'Corpus and web',
};

export const INTENT_LABELS: Record<string, string> = {
  STATUTE: 'Bare act, statute or section',
  PRECEDENT: 'Case law and precedents',
  GENERAL_ADVICE: 'Practical legal scenario',
  CURRENT_INFORMATION: 'Needs live web information',
  GENERAL_KNOWLEDGE: 'General, non-legal query',
  UNKNOWN: 'Unclear intent',
  DRAFTING: 'Document drafting',
};

export const SCORE_EXPLAINER =
  'Local only at 3 or above, local plus web from -2 to 3, web only below -2 (legal questions keep their closest local passages).';

/** The one-line evidence notice under an answer. */
export function evidenceNote(msg: Message): string | null {
  const mode = msg.routing?.mode;
  if (mode === 'hybrid') return 'Answer combines the legal corpus with live web sources.';
  if (mode === 'web' || (!mode && msg.used_web)) return 'Answer is based on live web sources.';
  if (mode === 'none') return 'No supporting evidence was found for this answer.';
  return null;
}

export interface HowRow {
  term: string;
  value: string;
  note?: string;
}

export function howRows(r: Routing, modeLabels: Record<string, string>): HowRow[] {
  const rows: HowRow[] = [];
  if (r.source) rows.push({ term: 'Router plan', value: SOURCE_LABELS[r.source] ?? r.source });
  if (r.intent) rows.push({ term: 'Intent', value: INTENT_LABELS[r.intent] ?? r.intent });
  if (r.mode) rows.push({ term: 'Evidence used', value: modeLabels[r.mode] ?? r.mode });
  if (r.document_format) {
    rows.push({
      term: 'Document format',
      value: r.document_format.label,
      ...(r.document_format.basis ? { note: r.document_format.basis } : {}),
    });
  }
  if (r.follow_up)
    rows.push({ term: 'Follow-up', value: 'Treated as a follow-up to the previous question.' });
  if (r.reasoning) rows.push({ term: 'Router reasoning', value: r.reasoning });
  if (r.search_query) rows.push({ term: 'Searched as', value: r.search_query });
  if (r.decision) rows.push({ term: 'Decision', value: r.decision });
  if (r.top_local_score != null) {
    rows.push({
      term: 'Best local match',
      value: `${r.top_local_score.toFixed(2)}. ${SCORE_EXPLAINER}`,
    });
  }
  return rows;
}
