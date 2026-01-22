/**
 * Phase 12.5: React Query hooks for v2 APIs
 */

import { useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Todo, TodoInsert, TodoUpdate, DailyFocusV2, Note, NoteInsert, NoteUpdate, RawMemo, Archive, ProjectTag, ProjectTagInsert, ProjectTagUpdate, GoogleCalendar, GoogleCalendarInsert, GoogleCalendarUpdate } from '@/types/database';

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
  projectTags: ['projectTags'] as const,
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
    },
  });
}

// ==================== V1 API Hooks (for main page) ====================
// These hooks use v1 APIs with staleTime for caching

export const v1QueryKeys = {
  dailyFocus: ['v1', 'dailyFocus'] as const,
  calendarEvents: ['v1', 'calendarEvents'] as const,
  memo: ['v1', 'memo'] as const,
  activeTasks: ['v1', 'tasks', 'active'] as const,
  waitingTasks: ['v1', 'tasks', 'waiting'] as const,
};

// Default stale time: 30 seconds (cache is fresh for 30s)
const DEFAULT_STALE_TIME = 30 * 1000;

interface V1DailyFocusResponse {
  daily_focus: {
    id: string;
    user_id: string;
    date: string;
    task_id_1: string | null;
    task_id_2: string | null;
    task_id_3: string | null;
    todo_ids?: string[];
    created_at: string;
    updated_at: string;
  } | null;
  tasks: Array<{
    id: string;
    user_id: string;
    title: string;
    status: string;
    next_step: string | null;
    due_type: string;
    due_at: string | null;
    estimate_min: number | null;
    created_at: string;
    updated_at: string;
    completed_at: string | null;
    category: string;
    completed_next_steps: string[] | null;
    completion_criteria: string | null;
    last_touched_at: string | null;
    priority_score: number | null;
  }>;
}

export function useV1DailyFocus() {
  return useQuery({
    queryKey: v1QueryKeys.dailyFocus,
    queryFn: async (): Promise<V1DailyFocusResponse> => {
      const res = await fetch('/api/daily-focus');
      if (!res.ok) throw new Error('Failed to fetch daily focus');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

interface CalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  isAllDay: boolean;
}

interface V1CalendarResponse {
  events: CalendarEvent[];
  source: 'google' | 'mock';
}

export function useV1CalendarEvents() {
  return useQuery({
    queryKey: v1QueryKeys.calendarEvents,
    queryFn: async (): Promise<V1CalendarResponse> => {
      const res = await fetch('/api/calendar/events');
      if (!res.ok) throw new Error('Failed to fetch calendar events');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

interface V1MemoResponse {
  unsorted: string;
}

export function useV1Memo() {
  return useQuery({
    queryKey: v1QueryKeys.memo,
    queryFn: async (): Promise<V1MemoResponse> => {
      const res = await fetch('/api/memo');
      if (!res.ok) throw new Error('Failed to fetch memo');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

interface V1TasksResponse {
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    due_date: string | null;
    next_step: string | null;
    created_at: string;
    updated_at?: string;
    last_action_at?: string;
  }>;
}

export function useV1ActiveTasks() {
  return useQuery({
    queryKey: v1QueryKeys.activeTasks,
    queryFn: async (): Promise<V1TasksResponse> => {
      const res = await fetch('/api/tasks?status=active');
      if (!res.ok) throw new Error('Failed to fetch active tasks');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

export function useV1WaitingTasks() {
  return useQuery({
    queryKey: v1QueryKeys.waitingTasks,
    queryFn: async (): Promise<V1TasksResponse> => {
      const res = await fetch('/api/tasks?status=waiting');
      if (!res.ok) throw new Error('Failed to fetch waiting tasks');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

// Invalidate all v1 queries
export function useInvalidateV1Queries() {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['v1'] });
  }, [queryClient]);
}

// All tasks (active, waiting, someday) for tasks page
export function useV1AllTasks() {
  return useQuery({
    queryKey: ['v1', 'tasks', 'all'],
    queryFn: async (): Promise<V1TasksResponse> => {
      const res = await fetch('/api/tasks?status=active,waiting,someday');
      if (!res.ok) throw new Error('Failed to fetch all tasks');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

// Knowledge items
interface KnowledgeItem {
  id: string;
  user_id?: string;
  title: string;
  url?: string | null;
  content?: string | null;
  stage: 'trial' | 'proved';
  pinned?: boolean;
  tags: Array<{ id: string; name: string }>;
  created_at: string;
  updated_at?: string;
}

export function useV1Knowledge(stageFilter?: string) {
  return useQuery({
    queryKey: ['v1', 'knowledge', stageFilter || 'all'],
    queryFn: async (): Promise<KnowledgeItem[]> => {
      const params = new URLSearchParams();
      if (stageFilter && stageFilter !== 'all') {
        params.set('stage', stageFilter);
      }
      const res = await fetch(`/api/knowledge?${params}`);
      if (!res.ok) throw new Error('Failed to fetch knowledge');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

// Tags
interface Tag {
  id: string;
  name: string;
}

export function useV1Tags() {
  return useQuery({
    queryKey: ['v1', 'tags'],
    queryFn: async (): Promise<Tag[]> => {
      const res = await fetch('/api/tags');
      if (!res.ok) throw new Error('Failed to fetch tags');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}

// Notes (v1 API)
interface V1Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

interface V1NotesResponse {
  notes: V1Note[];
}

export function useV1Notes() {
  return useQuery({
    queryKey: ['v1', 'notes'],
    queryFn: async (): Promise<V1NotesResponse> => {
      const res = await fetch('/api/notes');
      if (!res.ok) throw new Error('Failed to fetch notes');
      return res.json();
    },
    staleTime: DEFAULT_STALE_TIME,
  });
}
