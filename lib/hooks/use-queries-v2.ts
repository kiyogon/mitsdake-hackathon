/**
 * Phase 12.5: React Query hooks for v2 APIs
 * Phase 36: API統一方針 - types/api-responses.tsから型をインポート
 * Phase 40: タイミング定数統一
 */

import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { DEFAULT_STALE_TIME_MS } from '@/lib/constants/timing';
import type { Todo, TodoInsert, TodoUpdate, DailyFocusV2, Note, NoteInsert, NoteUpdate, RawMemo, Archive, ProjectTag, ProjectTagInsert, ProjectTagUpdate, GoogleCalendar, GoogleCalendarInsert, GoogleCalendarUpdate, NoteTag, NoteTagInsert, NoteTagUpdate } from '@/types/database';
import type {
  ApiResponse,
  V1CalendarResponse,
  V1KnowledgeItem,
  V1Tag,
} from '@/types/api-responses';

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
  projectTags: ['projectTags'] as const,
  noteTags: ['noteTags'] as const,
  googleCalendars: ['googleCalendars'] as const,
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

export function useRawMemo() {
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

// ==================== Profile ====================

export const profileQueryKey = ['profile'] as const;

export function useProfile() {
  return useQuery({
    queryKey: profileQueryKey,
    queryFn: async () => {
      const result = await fetchApi<{
        profile_memo: string;
        ai_organized_profile: string;
        scoring_prompt: string;
        updated_at: string | null;
      }>('/api/v2/profile');
      return result;
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { profile_memo?: string; scoring_prompt?: string }) =>
      fetchApi<void>('/api/v2/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileQueryKey });
    },
  });
}

// ==================== Stale Todos ====================

export function useStaleTodos() {
  return useQuery({
    queryKey: ['todos', 'stale'] as const,
    queryFn: async () => {
      const result = await fetchApi<{ todos: Todo[] }>('/api/v2/todos?status=active&stale_only=true');
      return result.todos;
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

// ==================== Project Tags ====================

export function useProjectTags() {
  return useQuery({
    queryKey: queryKeys.projectTags,
    queryFn: async () => {
      const result = await fetchApi<{ project_tags: ProjectTag[] }>('/api/v2/project-tags');
      return result.project_tags;
    },
  });
}

export function useCreateProjectTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<ProjectTagInsert, 'user_id'>) =>
      fetchApi<{ project_tag: ProjectTag }>('/api/v2/project-tags', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projectTags });
    },
  });
}

export function useUpdateProjectTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ProjectTagUpdate }) =>
      fetchApi<{ project_tag: ProjectTag }>(`/api/v2/project-tags/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projectTags });
    },
  });
}

export function useDeleteProjectTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      fetchApi<{ deleted: boolean }>(`/api/v2/project-tags/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.projectTags });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
  });
}

// ==================== Google Calendars ====================

export function useGoogleCalendars() {
  return useQuery({
    queryKey: queryKeys.googleCalendars,
    queryFn: async () => {
      const result = await fetchApi<{ calendars: GoogleCalendar[] }>('/api/v2/google-calendars');
      return result.calendars;
    },
  });
}

export function useCreateGoogleCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: GoogleCalendarInsert) =>
      fetchApi<{ calendar: GoogleCalendar }>('/api/v2/google-calendars', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.googleCalendars });
      queryClient.invalidateQueries({ queryKey: ['calendarEvents'] });
    },
  });
}

export function useUpdateGoogleCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: GoogleCalendarUpdate }) =>
      fetchApi<{ calendar: GoogleCalendar }>(`/api/v2/google-calendars/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.googleCalendars });
    },
  });
}

export function useDeleteGoogleCalendar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      fetchApi<{ deleted: boolean }>(`/api/v2/google-calendars/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.googleCalendars });
      queryClient.invalidateQueries({ queryKey: ['calendarEvents'] });
    },
  });
}

// ==================== Note Tags ====================

export function useNoteTags() {
  return useQuery({
    queryKey: queryKeys.noteTags,
    queryFn: async () => {
      const result = await fetchApi<{ note_tags: NoteTag[] }>('/api/v2/note-tags');
      return result.note_tags;
    },
  });
}

export function useCreateNoteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<NoteTagInsert, 'user_id'>) =>
      fetchApi<{ note_tag: NoteTag }>('/api/v2/note-tags', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.noteTags });
    },
  });
}

export function useUpdateNoteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: NoteTagUpdate }) =>
      fetchApi<{ note_tag: NoteTag }>(`/api/v2/note-tags/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.noteTags });
    },
  });
}

export function useDeleteNoteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      fetchApi<{ deleted: boolean }>(`/api/v2/note-tags/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.noteTags });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    },
  });
}

// ==================== Waiting Todos ====================

export function useWaitingTodos() {
  return useQuery({
    queryKey: ['todos', 'waiting'] as const,
    queryFn: async () => {
      const result = await fetchApi<{ waiting_todos: Todo[] }>('/api/v2/todos/waiting');
      return result.waiting_todos;
    },
  });
}


// ==================== Calendar Events ====================

export function useCalendarEvents() {
  const { data: calendars } = useGoogleCalendars();

  // 登録済みカレンダーのcalendar_idリスト（enabled=trueのみ）
  const enabledCalendarIds = (calendars || [])
    .filter((c) => c.enabled)
    .map((c) => c.calendar_id);

  // カレンダーが登録済みだが全て無効の場合はイベント取得しない
  const hasRegisteredCalendars = (calendars || []).length > 0;
  const hasEnabledCalendars = enabledCalendarIds.length > 0;

  return useQuery({
    queryKey: ['calendarEvents', enabledCalendarIds] as const,
    queryFn: async (): Promise<V1CalendarResponse> => {
      // 登録済みカレンダーがあるが有効なものがない場合、空を返す
      if (hasRegisteredCalendars && !hasEnabledCalendars) {
        return { events: [], source: "google" };
      }
      const params = new URLSearchParams();
      if (hasEnabledCalendars) {
        params.set('calendars', enabledCalendarIds.join(','));
      }
      const url = `/api/calendar/events${params.toString() ? `?${params}` : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch calendar events');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME_MS,
  });
}

// ==================== Knowledge (v1 API - no v2 equivalent) ====================

export function useKnowledge(stageFilter?: string) {
  return useQuery({
    queryKey: ['knowledge', stageFilter || 'all'] as const,
    queryFn: async (): Promise<V1KnowledgeItem[]> => {
      const params = new URLSearchParams();
      if (stageFilter && stageFilter !== 'all') {
        params.set('stage', stageFilter);
      }
      const res = await fetch(`/api/knowledge?${params}`);
      if (!res.ok) throw new Error('Failed to fetch knowledge');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME_MS,
  });
}

export function useTags() {
  return useQuery({
    queryKey: ['tags'] as const,
    queryFn: async (): Promise<V1Tag[]> => {
      const res = await fetch('/api/tags');
      if (!res.ok) throw new Error('Failed to fetch tags');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME_MS,
  });
}

// ==================== Query Invalidation Helpers ====================

/**
 * 精密なクエリ無効化フック
 * v2キーのみ使用
 */
export function useInvalidateQueries() {
  const queryClient = useQueryClient();

  return useMemo(() => ({
    dailyFocus: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
    activeTasks: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
    waitingTasks: () => {
      queryClient.invalidateQueries({ queryKey: ['todos', 'waiting'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
    },
    allTasks: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: ['todos', 'waiting'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.archives });
    },
    memo: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memo });
    },
    notes: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
    },
    calendar: () => {
      queryClient.invalidateQueries({ queryKey: ['calendarEvents'] });
    },
    all: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.todos });
      queryClient.invalidateQueries({ queryKey: ['todos', 'waiting'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.dailyFocus });
      queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      queryClient.invalidateQueries({ queryKey: queryKeys.memo });
      queryClient.invalidateQueries({ queryKey: queryKeys.archives });
      queryClient.invalidateQueries({ queryKey: ['calendarEvents'] });
    },
  }), [queryClient]);
}
