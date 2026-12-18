import { Check, Copy, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useCallback, useState } from 'react';
import type { Message } from '../api/types';
import { evidenceNote } from '../lib/sources';
import { useSettings } from '../stores/settings';
import { useStreams, type StreamState } from '../stores/streams';
import { useUi } from '../stores/ui';
import { HowAnswered, StepRuler } from './AnswerSteps';
import { Authorities } from './Authorities';
import { DocumentCard } from './DocumentCard';
import { Markdown } from './Markdown';

export function UserMessage({ text }: { text: string }) {
  return (
    <div className="you">
      <p className="you__text">{text}</p>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="link-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          // clipboard blocked: nothing to do
        }
      }}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copied ? 'Copied' : 'Copy answer'}
    </button>
  );
}

interface AssistantProps {
  chatId: string;
  idx: number;
  message: Message;
}

export function AssistantMessage({ chatId, idx, message }: AssistantProps) {
  const showSources = useSettings((s) => s.show_sources);
  const showRouting = useSettings((s) => s.show_routing);
  const researched = useStreams((s) => s.researched[`${chatId}:${idx}`]);
  const [highlight, setHighlight] = useState<number | null>(null);
  const sources = showSources ? (message.sources ?? []) : [];
  const idPrefix = `src-${idx}`;

  const onCite = useCallback(
    (n: number) => {
      setHighlight(n);
      requestAnimationFrame(() => {
        document
          .getElementById(`${idPrefix}-${n}`)
          ?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      });
    },
    [idPrefix],
  );

  const note = !message.error ? evidenceNote(message) : null;
  return (
    <article className="answer" data-has-sources={sources.length > 0 || undefined}>
      <div className="answer__main">
        {message.error ? (
          <div className="alert" role="alert">
            {message.error}
          </div>
        ) : (
          <Markdown text={message.content} onCite={sources.length ? onCite : undefined} />
        )}
        {note ? <p className="note">{note}</p> : null}
        {message.tool_used ? <p className="note">Tool used: {message.tool_used}</p> : null}
        <HowAnswered message={message} researched={researched} showRouting={showRouting} />
        {message.document ? <DocumentCard chatId={chatId} idx={idx} message={message} /> : null}
        <div className="answer__foot">
          {message.model ? <span className="answer__model">{message.model}</span> : null}
          {!message.error && message.content ? <CopyButton text={message.content} /> : null}
        </div>
      </div>
      {sources.length > 0 ? (
        <Authorities sources={sources} highlight={highlight} idPrefix={idPrefix} />
      ) : null}
    </article>
  );
}

interface LiveProps {
  stream: StreamState;
  onRetry: () => void;
  onDismiss: () => void;
}

/** The answer being written right now (or the reason it failed). */
export function LiveAnswer({ stream, onRetry, onDismiss }: LiveProps) {
  const openSettings = useUi((s) => s.openSettings);
  const failed = stream.status === 'error';
  const labels = stream.steps.map((s) => s.label);
  return (
    <article className="answer answer--live" data-state={stream.status}>
      <div className="answer__main">
        {!failed ? (
          <StepRuler labels={labels} live={stream.text === '' && stream.status === 'running'} />
        ) : null}
        {stream.text ? (
          <Markdown text={stream.text} streaming={stream.status === 'running'} />
        ) : null}
        {stream.status === 'stopping' ? <p className="note">Stopping</p> : null}
        {failed ? (
          <div className="alert" role="alert">
            <p>{stream.error}</p>
            <div className="alert__actions">
              <button type="button" className="btn" onClick={onRetry}>
                <RotateCcw size={15} aria-hidden="true" /> Retry
              </button>
              <button type="button" className="btn" onClick={() => openSettings('model')}>
                <SlidersHorizontal size={15} aria-hidden="true" /> Switch model
              </button>
              <button type="button" className="btn btn--quiet" onClick={onDismiss}>
                <X size={15} aria-hidden="true" /> Dismiss
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}
