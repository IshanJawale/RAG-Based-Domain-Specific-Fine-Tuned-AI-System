import type { NavigateFunction } from 'react-router';
import { deleteChatNow } from '../api/queries';
import { toast } from '../stores/toasts';
import { useUi } from '../stores/ui';

export const UNDO_MS = 6000;

/**
 * Deleting a chat hides it at once and offers Undo for a few seconds. The DELETE request is only sent when
 * the toast times out, so Undo needs no "restore" endpoint.
 */
export function deleteChatWithUndo(
  chat: { id: string; title: string },
  navigate: NavigateFunction,
  openChatId: string | undefined,
): void {
  const ui = useUi.getState();
  ui.hideChat(chat.id);
  const wasOpen = openChatId === chat.id;
  if (wasOpen) navigate('/legal', { replace: true });
  toast(`Deleted \u201C${chat.title}\u201D`, {
    ms: UNDO_MS,
    action: {
      label: 'Undo',
      run: () => {
        useUi.getState().unhideChat(chat.id);
        if (wasOpen) navigate(`/legal/${encodeURIComponent(chat.id)}`);
      },
    },
    onExpire: () => {
      deleteChatNow(chat.id)
        .catch((e: unknown) => toast(e instanceof Error ? e.message : 'Could not delete the chat.'))
        .finally(() => useUi.getState().unhideChat(chat.id));
    },
  });
}
