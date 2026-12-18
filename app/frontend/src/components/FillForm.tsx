import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { api, documentUrl } from '../api/client';
import { useDocumentPreview } from '../api/queries';
import { FillResultSchema, type BlankField, type Chat } from '../api/types';
import { keys } from '../lib/queryClient';
import { plural } from '../lib/format';
import { toast } from '../stores/toasts';
import { Modal } from './Modal';

interface Props {
  chatId: string;
  idx: number;
  title: string;
  onClose: () => void;
}

interface FormProps {
  blanks: BlankField[];
  title: string;
  submitting: boolean;
  error: string;
  onSubmit: (values: Record<string, string>) => void;
  onCancel: () => void;
  formId: string;
}

/** The fields themselves, separate from the data loading so it can be tested on its own. */
export function FillFields({
  blanks,
  title,
  error,
  onSubmit,
  formId,
}: Omit<FormProps, 'submitting' | 'onCancel'>) {
  const [values, setValues] = useState<Record<string, string>>({});
  const base = useId();
  useEffect(() => {
    document.getElementById(formId)?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, [formId]);
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit(values);
  }
  return (
    <form id={formId} onSubmit={submit} className="form">
      <p className="muted">{title}. Leave a field empty to keep it blank.</p>
      {blanks.map((b) => {
        const id = `${base}-${b.name}`;
        const set = (v: string) => setValues((prev) => ({ ...prev, [b.name]: v }));
        return (
          <div className="field" key={b.name}>
            <label htmlFor={id}>{b.label}</label>
            {b.is_list ? (
              <textarea
                id={id}
                rows={3}
                value={values[b.name] ?? ''}
                onChange={(e) => set(e.target.value)}
              />
            ) : (
              <input
                id={id}
                type="text"
                autoComplete="off"
                value={values[b.name] ?? ''}
                onChange={(e) => set(e.target.value)}
              />
            )}
            <span className="help">
              {b.is_list ? `${b.description}. One item per line.` : b.description}
            </span>
          </div>
        );
      })}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export function FillForm({ chatId, idx, title, onClose }: Props) {
  const preview = useDocumentPreview(chatId, idx);
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const formId = useId();

  async function submit(values: Record<string, string>) {
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(documentUrl(chatId, idx, '/fill'), FillResultSchema, { values });
      queryClient.setQueryData<Chat>(keys.chat(chatId), (chat) =>
        chat
          ? { ...chat, messages: chat.messages.map((m, i) => (i === idx ? res.message : m)) }
          : chat,
      );
      void queryClient.invalidateQueries({ queryKey: keys.preview(chatId, idx) });
      void queryClient.invalidateQueries({ queryKey: keys.chats });
      toast(`Updated ${plural(res.updated, 'field', 'fields')}`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the document.');
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Fill in details"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            className="btn btn--glow"
            disabled={submitting || !preview.data}
          >
            {submitting ? 'Updating' : 'Update document'}
          </button>
        </>
      }
    >
      {preview.isPending ? <p className="muted">Loading the form</p> : null}
      {preview.isError ? <p className="form-error">{preview.error.message}</p> : null}
      {preview.data ? (
        <FillFields
          blanks={preview.data.blanks}
          title={title}
          error={error}
          onSubmit={(v) => void submit(v)}
          formId={formId}
        />
      ) : null}
    </Modal>
  );
}
