import { useId, useState, type FormEvent } from 'react';
import { renameChat } from '../api/queries';
import { toast } from '../stores/toasts';
import { Modal } from './Modal';

interface Props {
  chat: { id: string; title: string };
  onClose: () => void;
}

export function RenameDialog({ chat, onClose }: Props) {
  const [title, setTitle] = useState(chat.title);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const inputId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = title.trim();
    if (!next) return;
    if (next === chat.title) return onClose();
    setBusy(true);
    try {
      await renameChat(chat.id, next);
      toast('Chat renamed');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename the chat.');
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Rename chat"
      initialFocus="input"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            className="btn btn--glow"
            disabled={busy || !title.trim()}
          >
            Save
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={(e) => void submit(e)} className="form">
        <div className="field">
          <label htmlFor={inputId}>Title</label>
          <input
            id={inputId}
            type="text"
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
