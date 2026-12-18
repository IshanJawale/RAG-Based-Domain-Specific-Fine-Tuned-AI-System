// Loaded on demand (React.lazy): the dialog that shows the drafted document with its blanks highlighted.
import { Fragment } from 'react';
import { useDocumentPreview } from '../api/queries';
import { Modal } from './Modal';

interface Props {
  chatId: string;
  idx: number;
  title: string;
  onClose: () => void;
}

function withBlanks(text: string, marker: string) {
  const parts = text.split(marker);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <mark className="blank">{marker}</mark> : null}
      {part}
    </Fragment>
  ));
}

export default function DocumentPreviewDialog({ chatId, idx, title, onClose }: Props) {
  const preview = useDocumentPreview(chatId, idx);
  const data = preview.data;
  return (
    <Modal open onClose={onClose} title={title} wide>
      {preview.isPending ? <p className="muted">Loading the preview</p> : null}
      {preview.isError ? <p className="form-error">{preview.error.message}</p> : null}
      {data ? (
        <>
          {/* a scrollable region must be reachable by keyboard so it can be scrolled */}
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
          <div className="paper" tabIndex={0} role="region" aria-label="Document preview">
            {data.body.map((p, i) => (
              <p key={i} className={p.bold ? 'paper__bold' : undefined}>
                {withBlanks(p.text, data.blank_marker)}
              </p>
            ))}
          </div>
          {data.truncated ? (
            <p className="muted small">
              The preview shows the first 150 paragraphs. The download has the whole document.
            </p>
          ) : null}
          {data.checklist.length > 0 ? (
            <section className="checklist">
              <h3 className="hud-label">Drafter&rsquo;s checklist</h3>
              <ul>
                {data.checklist.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
    </Modal>
  );
}
