import { Check, Copy, ExternalLink } from 'lucide-react';
import { useId, useState } from 'react';
import type { Source } from '../api/types';
import { BADGE_LABEL, badgeOf, isHttp, locationLine, relevance } from '../lib/sources';
import { toast } from '../stores/toasts';

interface Props {
  source: Source;
  index: number;
  highlighted?: boolean;
  id?: string;
}

/** "Section 482, The Bharatiya Nagarik Suraksha Sanhita, 2023" */
export function citationText(s: Source): string {
  const where = locationLine(s);
  const section = s.kind === 'act' && s.section != null && where ? `${where}, ` : '';
  return `${section}${s.title}`;
}

export function SourceCard({ source, index, highlighted = false, id }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const excerptId = useId();
  const badge = badgeOf(source);
  const where = locationLine(source);
  const rel = relevance(source);
  const percent = rel == null ? null : Math.round(rel * 100);
  const [wasHighlighted, setWasHighlighted] = useState(false);
  if (highlighted !== wasHighlighted) {
    // a click on [n] in the answer opens the matching excerpt
    setWasHighlighted(highlighted);
    if (highlighted) setOpen(true);
  }
  const expanded = open;

  async function copy() {
    try {
      await navigator.clipboard.writeText(citationText(source));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast('Select the title and copy it');
    }
  }

  return (
    <li className="source" data-badge={badge} data-highlight={highlighted || undefined} id={id}>
      <div className="source__top">
        <span className="source__n tnum" aria-hidden="true">
          {index + 1}
        </span>
        <span className="badge" data-badge={badge} title={BADGE_LABEL[badge]}>
          {badge}
        </span>
        <span className="sr-only">
          Source {index + 1}, {BADGE_LABEL[badge]}.
        </span>
      </div>
      <h3 className="source__title display">
        {isHttp(source.url) ? (
          <a href={source.url} target="_blank" rel="noopener noreferrer">
            {source.title}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : (
          source.title
        )}
      </h3>
      {where ? <p className="source__line">{where}</p> : null}
      {percent != null ? (
        <div
          className="relevance"
          role="img"
          aria-label={`Relevance ${percent} percent`}
          title={`Relevance ${percent}%${source.score != null ? ` (${source.scored_by === 'rerank' ? 'rerank' : 'distance'} score ${source.score.toFixed(2)})` : ''}`}
        >
          <span className="relevance__bar" style={{ width: `${Math.max(6, percent)}%` }} />
        </div>
      ) : null}
      <div className="source__actions">
        {source.text ? (
          <button
            type="button"
            className="link-btn"
            aria-expanded={expanded}
            aria-controls={excerptId}
            onClick={() => setOpen((v) => !v)}
          >
            {expanded ? 'Hide excerpt' : 'Show excerpt'}
          </button>
        ) : null}
        <button
          type="button"
          className="link-btn"
          onClick={copy}
          aria-label={`Copy citation for source ${index + 1}`}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy citation'}
        </button>
      </div>
      {source.text ? (
        <p id={excerptId} className="source__excerpt" hidden={!expanded}>
          {source.text}
        </p>
      ) : null}
    </li>
  );
}
