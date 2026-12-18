import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { clearAllChats, useStatus } from '../api/queries';
import { formatIndian } from '../lib/format';
import { effectiveSettings, useSettings, type StoredSettings } from '../stores/settings';
import { toast } from '../stores/toasts';
import { useUi } from '../stores/ui';
import { Modal } from './Modal';

type ToggleKey = 'use_web' | 'enable_agent' | 'use_context' | 'show_sources' | 'show_routing';

const TOGGLES: [ToggleKey, string, string][] = [
  [
    'use_web',
    'Web search',
    'Add live web results when the legal corpus is weak, and let the agent search the web. Off keeps every answer on the local corpus, and nothing leaves this computer for search.',
  ],
  [
    'enable_agent',
    'Agent tool calling',
    'Lets the assistant draft Word documents, calculate Section 34 CPC interest and damages, and look up bare acts and precedents.',
  ],
  [
    'use_context',
    'Use chat context',
    'Resolves follow-ups such as \u201Cand the punishment?\u201D using earlier messages in this chat.',
  ],
  [
    'show_sources',
    'Show retrieved citations',
    'Lists the authorities behind each answer beside it.',
  ],
  [
    'show_routing',
    'Show routing reasoning',
    'Adds \u201CHow this was answered\u201D under each answer.',
  ],
];

function Switch({
  id,
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="setting">
      <label className="setting__name" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="switch"
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-help`}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span id={`${id}-help`} className="help">
        {help}
      </span>
    </div>
  );
}

function Range({
  id,
  label,
  help,
  min,
  max,
  step,
  value,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="setting setting--range">
      <label className="setting__name" htmlFor={id}>
        {label}
      </label>
      <output htmlFor={id} className="tnum">
        {value}
      </output>
      <span id={`${id}-help`} className="help">
        {help}
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-describedby={`${id}-help`}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function SettingsDrawer() {
  const open = useUi((s) => s.settingsOpen);
  const focus = useUi((s) => s.settingsFocus);
  const close = useUi((s) => s.closeSettings);
  return (
    <Modal
      open={open}
      onClose={close}
      title="Settings"
      kind="drawer"
      initialFocus={focus === 'model' ? '#set-model' : '#set-use_web, #set-model'}
    >
      <SettingsBody />
    </Modal>
  );
}

function SettingsBody() {
  const status = useStatus();
  const stored = useSettings();
  const set = (patch: Partial<StoredSettings>) => stored.set(patch);
  const base = useId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmClear, setConfirmClear] = useState(false);
  const s = status.data;
  if (!s) return <p className="muted">Loading</p>;
  const eff = effectiveSettings(stored, s);
  const kb = s.knowledge_base;
  const hpcSelected = eff.model === s.hpc_model;

  async function clear() {
    try {
      await clearAllChats();
      void queryClient.invalidateQueries({ queryKey: ['chats'] });
      setConfirmClear(false);
      toast('All chats deleted');
      navigate('/legal');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete the chats.');
    }
  }

  return (
    <div className="settings">
      <div className="field">
        <label htmlFor="set-model">Model</label>
        <select
          id="set-model"
          value={eff.model}
          onChange={(e) => set({ model: e.target.value })}
          aria-describedby={`${base}-model`}
        >
          {s.models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <span id={`${base}-model`} className="help">
          Fine-tuned and base models run on this computer. The HPC model runs on the Plaksha cluster
          through an SSH tunnel. Gemini needs an API key and uses the internet.
        </span>
        {s.hpc ? (
          <dl className="kv kv--inline">
            <div>
              <dt>HPC server</dt>
              <dd>Online ({s.hpc.host || 'cn02'})</dd>
            </div>
            <div>
              <dt>GPU</dt>
              <dd>{s.hpc.device || 'RTX PRO 6000'}</dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd>{s.hpc.active_model || 'Qwen3-VL-Legal'}</dd>
            </div>
            <div>
              <dt>VRAM</dt>
              <dd>{s.hpc.vram_allocated_gb ?? 0} GB</dd>
            </div>
          </dl>
        ) : null}
        {!s.hpc && hpcSelected ? (
          <div className="warn">
            <p>
              The HPC tunnel is not connected. Run this on your laptop, then pick the model again:
            </p>
            <code>{s.hpc_tunnel_command}</code>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(s.hpc_tunnel_command);
                  toast('Command copied');
                } catch {
                  toast('Select the command and copy it');
                }
              }}
            >
              Copy command
            </button>
          </div>
        ) : null}
      </div>

      <section className="drawer-section">
        <h3 className="hud-label">Answers</h3>
        {TOGGLES.map(([key, label, help]) => {
          const unavailable = key === 'use_web' && !s.web_search_available;
          return (
            <Switch
              key={key}
              id={`set-${key}`}
              label={label}
              help={
                unavailable
                  ? 'Unavailable. Set TAVILY_API_KEY in .env to turn on web search.'
                  : help
              }
              checked={unavailable ? false : eff[key]}
              disabled={unavailable}
              onChange={(v) => set({ [key]: v })}
            />
          );
        })}
        <Range
          id="set-top_k_retrieval"
          label="Retrieval candidates"
          help="Passages fetched before reranking. More is slower and can find more."
          min={10}
          max={50}
          step={5}
          value={stored.top_k_retrieval}
          onChange={(v) => set({ top_k_retrieval: v })}
        />
        <Range
          id="set-top_k_rerank"
          label="Reranked passages"
          help="Passages the answer is written from."
          min={3}
          max={10}
          step={1}
          value={stored.top_k_rerank}
          onChange={(v) => set({ top_k_rerank: v })}
        />
      </section>

      <section className="drawer-section">
        <h3 className="hud-label">Legal knowledge base</h3>
        <dl className="kv kv--inline">
          <div>
            <dt>Indexed passages</dt>
            <dd className="tnum">{formatIndian(kb.total)}</dd>
          </div>
          <div>
            <dt>High Court judgments</dt>
            <dd className="tnum">{formatIndian(kb.high_court)}</dd>
          </div>
          <div>
            <dt>Supreme Court judgments</dt>
            <dd className="tnum">{formatIndian(kb.supreme_court)}</dd>
          </div>
          <div>
            <dt>Central and State Acts</dt>
            <dd className="tnum">{formatIndian(kb.acts)}</dd>
          </div>
          <div>
            <dt>Search engine</dt>
            <dd>{kb.engine}</dd>
          </div>
        </dl>
      </section>

      <section className="drawer-section">
        <h3 className="hud-label">Chats</h3>
        <p className="help">
          Chats are saved on this computer in app/chat_history. Generated documents stay in
          generated_documents/.
        </p>
        {confirmClear ? (
          <div className="confirm" role="alertdialog" aria-label="Confirm clearing all chats">
            <p>Every saved legal chat will be removed. This cannot be undone.</p>
            <div className="confirm__actions">
              <button type="button" className="btn btn--danger" onClick={() => void clear()}>
                Delete all chats
              </button>
              <button type="button" className="btn" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn--danger-quiet"
            onClick={() => setConfirmClear(true)}
          >
            Clear all chats
          </button>
        )}
      </section>

      {s.fake ? (
        <p className="help">Demo mode: answers are sample text and no model is running.</p>
      ) : null}
    </div>
  );
}
