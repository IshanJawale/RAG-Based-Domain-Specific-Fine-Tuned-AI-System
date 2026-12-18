import { useQuery } from '@tanstack/react-query';
import { api, chatUrl, documentUrl } from './client';
import {
  ChatListSchema,
  ChatSchema,
  ChatSummarySchema,
  DocumentPreviewSchema,
  OkSchema,
  PhoneSchema,
  StatusSchema,
  type ChatSummary,
} from './types';
import { keys, queryClient } from '../lib/queryClient';

export function useStatus() {
  return useQuery({
    queryKey: keys.status,
    queryFn: () => api.get('/api/status', StatusSchema),
    // the search index loads in the background: keep asking until it is ready
    refetchInterval: (q) => (q.state.data?.state === 'loading' ? 2000 : false),
    staleTime: 60_000,
  });
}

export function useChats() {
  return useQuery({
    queryKey: keys.chats,
    queryFn: async () => (await api.get('/api/chats', ChatListSchema)).chats,
  });
}

export function useChat(id: string | undefined) {
  return useQuery({
    queryKey: keys.chat(id ?? ''),
    queryFn: () => api.get(chatUrl(id ?? ''), ChatSchema),
    enabled: Boolean(id),
  });
}

export function usePhone(enabled = true) {
  return useQuery({
    queryKey: keys.phone,
    queryFn: () => api.get('/api/phone', PhoneSchema),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useDocumentPreview(chatId: string, idx: number, enabled = true) {
  return useQuery({
    queryKey: keys.preview(chatId, idx),
    queryFn: () => api.get(documentUrl(chatId, idx, '/preview'), DocumentPreviewSchema),
    enabled,
    staleTime: 0,
  });
}

export async function renameChat(id: string, title: string): Promise<ChatSummary> {
  const summary = await api.patch(chatUrl(id), ChatSummarySchema, { title });
  queryClient.setQueryData(keys.chat(id), (old: unknown) =>
    old && typeof old === 'object' ? { ...old, title: summary.title } : old,
  );
  await queryClient.invalidateQueries({ queryKey: keys.chats });
  return summary;
}

export async function deleteChatNow(id: string): Promise<void> {
  await api.del(chatUrl(id), OkSchema);
  queryClient.removeQueries({ queryKey: keys.chat(id) });
  await queryClient.invalidateQueries({ queryKey: keys.chats });
}

export async function clearAllChats(): Promise<void> {
  await api.del('/api/chats', OkSchema);
  queryClient.removeQueries({ queryKey: ['chat'] });
  await queryClient.invalidateQueries({ queryKey: keys.chats });
}
