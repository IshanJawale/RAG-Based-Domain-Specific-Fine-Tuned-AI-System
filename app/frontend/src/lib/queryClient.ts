import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        !(error instanceof ApiError && error.status > 0 && error.status < 500) && count < 2,
    },
  },
});

export const keys = {
  status: ['status'] as const,
  chats: ['chats'] as const,
  chat: (id: string) => ['chat', id] as const,
  phone: ['phone'] as const,
  preview: (id: string, idx: number) => ['preview', id, idx] as const,
};
