import type { Source } from '../api/types';
import { SourceCard } from './SourceCard';

interface Props {
  sources: Source[];
  highlight: number | null;
  idPrefix: string;
}

/** Wide screens: a sticky column beside the answer. Narrow: a scrollable strip under it (CSS decides). */
export function Authorities({ sources, highlight, idPrefix }: Props) {
  return (
    <aside className="authorities" aria-label={`Authorities (${sources.length})`}>
      <h2 className="authorities__head hud-label">
        Authorities <span className="tnum">{sources.length}</span>
      </h2>
      <ol className="authorities__list">
        {sources.map((s, i) => (
          <SourceCard
            key={`${s.title}-${i}`}
            source={s}
            index={i}
            highlighted={highlight === i + 1}
            id={`${idPrefix}-${i + 1}`}
          />
        ))}
      </ol>
    </aside>
  );
}
