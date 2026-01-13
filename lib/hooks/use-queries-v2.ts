/**
 * Phase 12.5: React Query hooks for v2 APIs
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Todo, TodoInsert, TodoUpdate, DailyFocusV2, Note, NoteInsert, NoteUpdate, RawMemo, Archive } from '@/types/database';

// ==================== API Response Types ====================

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

// ==================== Fetch helpers ====================

async function fetchApi<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  const json: ApiResponse<T> = await res.json();
  if (!json.success || !json.data) {
    throw new Error(json.error?.message || 'API Error');
  }
  return json.data;
}

// ==================== Query Keys ====================

export const queryKeys = {
  todos: ['todos'] as const,
  todo: (id: string) => ['todos', id] as const,
  dailyFocus: ['dailyFocus'] as const,
  notes: ['notes'] as const,
  note: (id: string) => ['notes', id] as const,
  memo: ['memo'] as const,
  archives: ['archives'] as const,
};

// ==================== Todos ====================

export function useTodos() {
  return useQuery({
    queryKey: queryKeys.todos,
    queryFn: async () => {
      const result = await fetchApi<{ todos: Todo[] }>('/api/v2/todos');
      return result.todos;
    },
  });
}

export function useTodo(id: string) {
  return useQuery({
    queryKey: queryKeys.todo(id),
    queryFn: async () => {
      const result = await fetchApi<{ todo: Todo }>(`/api/v2/todos/${id}`);
      return result.todo;
    },
    enabled: !!id,
  });
}

export function useCreateTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: TodoInsert) =>
      fetchApi<Todo>('/api/v2/todos', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
  });
}

export function useUpdateTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: TodoUpdate }) =>
      fetchApi<Todo>(`/api/v2/todos/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.todo(id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
    },
  });
}

export function useDeleteTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      fetchApi<{ deleted: boolean }>(`/api/v2/todos/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
    },
  });
}

export function useCompleteTodo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      fetchApi<{ archived: Archive }>(`/api/v2/todos/${id}/complete`, {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.archives });
    },
  });
}

// ==================== Daily Focus ====================

export function useDailyFocus() {
  return useQuery({
    queryKey: queryKeys.dailyFocus,
    queryFn: () => fetchApi<{ daily_focus: DailyFocusV2; todos: Todo[] }>('/api/v2/daily-focus'),
  });
}

export function useRegenerateDailyFocus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      fetchApi<{ daily_focus: DailyFocusV2; todos: Todo[] }>('/api/v2/daily-focus/regenerate', {
        method: 'POST',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
  });
}

// ==================== Notes ====================

export function useNotes() {
  return useQuery({
    queryKey: queryKeys.notes,
    queryFn: async () => {
      const result = await fetchApi<{ notes: Note[] }>('/api/v2/notes');
      return result.notes;
    },
  });
}

export function useNote(id: string) {
  return useQuery({
    queryKey: queryKeys.note(id),
    queryFn: async () => {
      const result = await fetchApi<{ note: Note }>(`/api/v2/notes/${id}`);
      return result.note;
    },
    enabled: !!id,
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: { content: string; pinned?: boolean }) => {
      const result = await fetchApi<{ note: Note }>('/api/v2/notes', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      return result.note;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    },
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: NoteUpdate }) => {
      const result = await fetchApi<{ note: Note }>(`/api/v2/notes/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      return result.note;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      queryClient.invalidateQueries({ queryKey: queryKeys.note(id) });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      fetchApi<{ deleted: boolean }>(`/api/v2/notes/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    },
  });
}

// ==================== Memo ====================

export function useMemo() {
  return useQuery({
    queryKey: queryKeys.memo,
    queryFn: async () => {
      const result = await fetchApi<{ memo: RawMemo }>('/api/v2/memo');
      return result.memo;
    },
  });
}

export function useUpdateMemo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: string) =>
      fetchApi<RawMemo>('/api/v2/memo', {
        method: 'PUT',
        body: JSON.stringify({ content }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memo });
    },
  });
}

export function useSortMemo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      fetchApi<{ candidates: Array<{ original_text: string; kind: 'todo' | 'note'; title: string; suggested_due_date: string | null }> }>(
        '/api/v2/memo/sort',
        { method: 'POST' }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memo });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    },
  });
}

// ==================== Archives ====================

export function useArchives() {
  return useQuery({
    queryKey: queryKeys.archives,
    queryFn: async () => {
      const result = await fetchApi<{ archives: Archive[] }>('/api/v2/archives');
      return result.archives;
    },
  });
}
