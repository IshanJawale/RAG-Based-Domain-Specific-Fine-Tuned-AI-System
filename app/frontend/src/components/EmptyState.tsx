import { FileText, MessageSquareText } from 'lucide-react';
import type { ReactNode } from 'react';
import { millions } from '../lib/format';
import { ASK_SUGGESTIONS, DRAFT_SUGGESTIONS, type Suggestion } from '../lib/suggestions';

interface Props {
  composer: ReactNode;
  total: number | undefined;
  disabled: boolean;
  onPick: (question: string) => void;
}

function Row({
  label,
  icon,
  items,
  disabled,
  onPick,
}: {
  label: string;
  icon: ReactNode;
  items: Suggestion[];
  disabled: boolean;
  onPick: (q: string) => void;
}) {
  return (
    <section className="suggest__row">
      <h2 className="hud-label suggest__label">
        {icon} {label}
      </h2>
      <ul className="suggest__list">
        {items.map((s) => (
          <li key={s.title}>
            <button
              type="button"
              className="tile"
              disabled={disabled}
              onClick={() => onPick(s.question)}
            >
              <span className="tile__title display">{s.title}</span>
              <span className="tile__text">{s.question}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EmptyState({ composer, total, disabled, onPick }: Props) {
  return (
    <div className="empty">
      <div className="empty__head">
        <p className="hud-label empty__kicker">Legal &middot; Qwen3-VL on this computer</p>
        <h1 className="display empty__title">Ask the law</h1>
        <p className="empty__sub">
          Answers come from Acts and court judgments on this computer. The assistant can also draft
          notices, petitions and applications as Word files.
        </p>
      </div>
      <div className="empty__composer">{composer}</div>
      <div className="suggest">
        <Row
          label="Ask"
          icon={<MessageSquareText size={14} aria-hidden="true" />}
          items={ASK_SUGGESTIONS}
          disabled={disabled}
          onPick={onPick}
        />
        <Row
          label="Draft"
          icon={<FileText size={14} aria-hidden="true" />}
          items={DRAFT_SUGGESTIONS}
          disabled={disabled}
          onPick={onPick}
        />
      </div>
      {total ? (
        <p className="empty__note tnum">
          {millions(total)} passages from Acts and Supreme Court and High Court judgments
        </p>
      ) : null}
    </div>
  );
}
