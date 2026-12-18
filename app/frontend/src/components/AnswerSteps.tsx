import type { Message } from '../api/types';
import { howRows } from '../lib/sources';
import { useStatus } from '../api/queries';
import type { Researched } from '../stores/streams';

interface RulerProps {
  labels: string[];
  /** While live, the last step is the one in progress */
  live: boolean;
}

/** The viewfinder ruler: one tick lights up per research step, labels underneath. */
export function StepRuler({ labels, live }: RulerProps) {
  if (labels.length === 0 && live) {
    return (
      <div className="ruler ruler--empty" role="status">
        <span className="ruler__label">Starting</span>
      </div>
    );
  }
  return (
    <ol className="ruler" aria-label="Research steps">
      {labels.map((label, i) => {
        const current = live && i === labels.length - 1;
        return (
          <li
            key={`${i}-${label}`}
            className="ruler__step"
            data-state={current ? 'current' : 'done'}
          >
            <span className="ruler__tick" aria-hidden="true" />
            <span className="ruler__label">
              {label}
              <span className="sr-only">{current ? ' (in progress)' : ' (done)'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

interface HowProps {
  message: Message;
  researched?: Researched | undefined;
  showRouting: boolean;
}

/** Collapsed "How this was answered": the steps (this session only) and the router's reasoning. */
export function HowAnswered({ message, researched, showRouting }: HowProps) {
  const status = useStatus();
  const rows =
    showRouting && message.routing ? howRows(message.routing, status.data?.mode_labels ?? {}) : [];
  const steps = researched?.steps ?? [];
  if (!showRouting || (rows.length === 0 && steps.length === 0)) return null;
  return (
    <details className="how">
      <summary>
        <span>How this was answered</span>
        {researched ? (
          <span className="how__time tnum">{researched.seconds.toFixed(1)} s</span>
        ) : null}
      </summary>
      <div className="how__body">
        {steps.length > 0 ? <StepRuler labels={steps} live={false} /> : null}
        {rows.length > 0 ? (
          <dl className="kv">
            {rows.map((r) => (
              <div key={r.term}>
                <dt>{r.term}</dt>
                <dd>
                  {r.value}
                  {r.note ? <span className="kv__note">{r.note}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </details>
  );
}
