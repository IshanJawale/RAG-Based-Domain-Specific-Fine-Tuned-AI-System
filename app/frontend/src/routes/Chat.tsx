import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useChat, useStatus } from '../api/queries';
import { Composer } from '../components/Composer';
import { EmptyState } from '../components/EmptyState';
import { AssistantMessage, LiveAnswer, UserMessage } from '../components/Message';
import { dismissStream, startAsk, stopAsk } from '../lib/ask';
import { effectiveSettings, toAskSettings, useSettings } from '../stores/settings';
import { NEW_KEY, selectBusy, useStreams } from '../stores/streams';

export default function Chat() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const status = useStatus();
  const chat = useChat(chatId);
  const stored = useSettings();
  const key = chatId ?? NEW_KEY;
  const stream = useStreams((s) => s.streams[key]);
  const busy = useStreams(selectBusy);
  const [prefill, setPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const [announce, setAnnounce] = useState('');

  const threadRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const messages = chat.data?.messages ?? [];
  const showPendingQuestion = Boolean(stream) && messages.length <= (stream?.baseCount ?? 0);
  const loadingChat = Boolean(chatId) && chat.isPending;
  const empty = messages.length === 0 && !stream && !loadingChat;

  const effective = effectiveSettings(stored, status.data);
  const ready = status.data?.state === 'ready';
  const blocked: string | null = !status.data
    ? null
    : status.data.state === 'loading'
      ? 'Loading the search index. You can type meanwhile.'
      : status.data.state === 'error'
        ? 'The search index did not load.'
        : busy && !stream
          ? 'Another answer is still being written.'
          : null;

  useEffect(() => {
    document.title = chat.data?.title ? `${chat.data.title} \u00B7 SEVA AI` : 'SEVA AI';
    return () => {
      document.title = 'SEVA AI';
    };
  }, [chat.data?.title]);

  // Follow the answer unless the reader scrolled up
  useLayoutEffect(() => {
    stick.current = true;
  }, [chatId]);
  useLayoutEffect(() => {
    const el = threadRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  });

  // "Answer ready" for screen readers when a stream finishes without an error
  const wasStreaming = useRef(false);
  useEffect(() => {
    const running = stream?.status === 'running';
    if (wasStreaming.current && !running && !stream) {
      const t = setTimeout(() => setAnnounce('The answer is ready.'), 0);
      return () => clearTimeout(t);
    }
    wasStreaming.current = running;
    if (running) {
      const t = setTimeout(() => setAnnounce(''), 0);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [stream]);

  const send = useCallback(
    (question: string) => {
      stick.current = true;
      void startAsk({
        chatId: chatId ?? null,
        question,
        settings: toAskSettings(effective),
        onChatCreated: (id) => {
          if (window.location.pathname === '/legal')
            navigate(`/legal/${encodeURIComponent(id)}`, { replace: true });
        },
      });
    },
    [chatId, effective, navigate],
  );

  const composer = (
    <Composer
      draftKey={key}
      streaming={stream?.status === 'running'}
      blocked={stream?.status === 'stopping' ? 'Stopping' : blocked}
      onSend={send}
      onStop={() => stopAsk(key)}
      prefill={prefill}
      focusOnMount={!chatId}
    />
  );

  if (chatId && chat.isError && !stream) {
    return (
      <main className="chat chat--missing" id="main">
        <div className="missing">
          <h1 className="display">Chat not found</h1>
          <p className="muted">{chat.error.message}</p>
          <Link className="btn btn--glow" to="/legal">
            Start a new chat
          </Link>
        </div>
      </main>
    );
  }

  const notice =
    status.data?.state === 'loading' ? (
      <p className="notice" role="status">
        Loading the search index. This can take a minute after a restart. You can type your question
        meanwhile.
      </p>
    ) : status.data?.state === 'error' ? (
      <p className="notice notice--error" role="alert">
        The search index did not load: {status.data.error}. Restart the app after fixing it.
      </p>
    ) : null;

  return (
    <main className="chat" id="main" data-mode={empty ? 'empty' : 'thread'}>
      {notice}
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>
      {empty ? (
        <div className="chat__scroll">
          <EmptyState
            composer={composer}
            total={status.data?.knowledge_base.total}
            disabled={!ready || busy}
            onPick={(q) => {
              if (ready && !busy) send(q);
              else setPrefill({ text: q, nonce: Date.now() });
            }}
          />
        </div>
      ) : (
        <>
          <div
            className="chat__scroll"
            ref={threadRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
            }}
          >
            <div className="thread">
              {chat.data ? <h1 className="display thread__title">{chat.data.title}</h1> : null}
              {loadingChat && !stream ? (
                <div className="thread__loading" aria-busy="true" aria-label="Loading the chat">
                  <span className="skeleton" />
                  <span className="skeleton skeleton--tall" />
                </div>
              ) : null}
              {messages.map((m, i) =>
                m.role === 'user' ? (
                  <UserMessage key={i} text={m.content} />
                ) : (
                  <AssistantMessage key={i} chatId={chat.data?.id ?? ''} idx={i} message={m} />
                ),
              )}
              {stream && showPendingQuestion ? <UserMessage text={stream.question} /> : null}
              {stream ? (
                <LiveAnswer
                  stream={stream}
                  onRetry={() => {
                    const q = stream.question;
                    dismissStream(key);
                    send(q);
                  }}
                  onDismiss={() => dismissStream(key)}
                />
              ) : null}
            </div>
          </div>
          <div className="dock">{composer}</div>
        </>
      )}
    </main>
  );
}
