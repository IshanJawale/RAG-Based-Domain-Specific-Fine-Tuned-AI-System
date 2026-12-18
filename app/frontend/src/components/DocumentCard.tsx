import { Download, Eye, PenLine } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { documentUrl } from '../api/client';
import type { Message } from '../api/types';
import { plural } from '../lib/format';
import { FillForm } from './FillForm';

// The preview is only needed when someone opens it
const DocumentPreviewDialog = lazy(() => import('./DocumentPreview'));

interface Props {
  chatId: string;
  idx: number;
  message: Message;
}

export function DocumentCard({ chatId, idx, message }: Props) {
  const doc = message.document;
  const [previewOpen, setPreviewOpen] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  if (!doc) return null;
  const needsFill = doc.known_format && doc.blanks > 0;

  return (
    <div className="doc" data-needs-fill={needsFill || undefined}>
      <span className="doc__sheet" aria-hidden="true">
        <i className="doc__title" />
        <i />
        <i />
        <i className="doc__blank" />
        <i />
        <i className="doc__short" />
      </span>
      <div className="doc__info">
        <p className="hud-label doc__kind">Word draft</p>
        <h3 className="display doc__type">{doc.type}</h3>
        {doc.known_format ? (
          needsFill ? (
            <span className="badge badge--blank">
              {plural(doc.blanks, 'detail', 'details')} to fill
            </span>
          ) : (
            <span className="badge badge--ok">All details filled</span>
          )
        ) : null}
        <div className="doc__actions">
          {needsFill ? (
            <button type="button" className="btn btn--glow" onClick={() => setFillOpen(true)}>
              <PenLine size={16} aria-hidden="true" /> Fill in details
            </button>
          ) : null}
          <a
            className={`btn ${needsFill ? '' : 'btn--glow'}`}
            href={documentUrl(chatId, idx)}
            download={doc.filename}
          >
            <Download size={16} aria-hidden="true" /> Download .docx
          </a>
          <button type="button" className="btn" onClick={() => setPreviewOpen(true)}>
            <Eye size={16} aria-hidden="true" /> Preview
          </button>
        </div>
      </div>
      {previewOpen ? (
        <Suspense fallback={null}>
          <DocumentPreviewDialog
            chatId={chatId}
            idx={idx}
            title={doc.type}
            onClose={() => setPreviewOpen(false)}
          />
        </Suspense>
      ) : null}
      {fillOpen ? (
        <FillForm chatId={chatId} idx={idx} title={doc.type} onClose={() => setFillOpen(false)} />
      ) : null}
    </div>
  );
}
