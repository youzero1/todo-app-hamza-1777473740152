'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Todo } from '@/types';
import { getSupabaseClient } from '@/lib/supabase';
import TodoItem from '@/components/TodoItem';

type FilterType = 'all' | 'active' | 'completed';

export default function TodoApp() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [useLocalStorage, setUseLocalStorage] = useState(false);

  const supabase = getSupabaseClient();

  const loadTodosFromLocalStorage = useCallback((): Todo[] => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = localStorage.getItem('todos');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }, []);

  const saveTodosToLocalStorage = useCallback((todosToSave: Todo[]) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('todos', JSON.stringify(todosToSave));
    } catch {
      // Silently fail
    }
  }, []);

  const loadTodos = useCallback(async () => {
    if (supabase) {
      const { data, error } = await supabase
        .from('todos')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Supabase query failed, falling back to local storage:', error.message);
        setUseLocalStorage(true);
        setTodos(loadTodosFromLocalStorage());
      } else {
        setTodos(
          (data || []).map((row: Record<string, unknown>) => ({
            id: String(row.id),
            text: String(row.text || row.title || ''),
            completed: Boolean(row.completed || row.is_complete),
            created_at: String(row.created_at || new Date().toISOString()),
          }))
        );
      }
    } else {
      setUseLocalStorage(true);
      setTodos(loadTodosFromLocalStorage());
    }
    setIsLoading(false);
  }, [supabase, loadTodosFromLocalStorage]);

  useEffect(() => {
    loadTodos();
  }, [loadTodos]);

  useEffect(() => {
    if (useLocalStorage) {
      saveTodosToLocalStorage(todos);
    }
  }, [todos, useLocalStorage, saveTodosToLocalStorage]);

  const addTodo = async () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;

    const newTodo: Todo = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      text: trimmed,
      completed: false,
      created_at: new Date().toISOString(),
    };

    if (supabase && !useLocalStorage) {
      const { data, error } = await supabase
        .from('todos')
        .insert({ text: trimmed, completed: false })
        .select()
        .single();

      if (error) {
        console.warn('Insert failed, using local storage:', error.message);
        setUseLocalStorage(true);
        setTodos((prev) => [newTodo, ...prev]);
      } else if (data) {
        const row = data as Record<string, unknown>;
        setTodos((prev) => [
          {
            id: String(row.id),
            text: String(row.text || row.title || ''),
            completed: Boolean(row.completed || row.is_complete),
            created_at: String(row.created_at || new Date().toISOString()),
          },
          ...prev,
        ]);
      }
    } else {
      setTodos((prev) => [newTodo, ...prev]);
    }

    setInputValue('');
  };

  const toggleTodo = async (id: string) => {
    const todo = todos.find((t) => t.id === id);
    if (!todo) return;

    if (supabase && !useLocalStorage) {
      const { error } = await supabase
        .from('todos')
        .update({ completed: !todo.completed })
        .eq('id', id);

      if (error) {
        console.warn('Toggle failed:', error.message);
      }
    }

    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const deleteTodo = async (id: string) => {
    if (supabase && !useLocalStorage) {
      const { error } = await supabase.from('todos').delete().eq('id', id);
      if (error) {
        console.warn('Delete failed:', error.message);
      }
    }

    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  const clearCompleted = async () => {
    const completedIds = todos.filter((t) => t.completed).map((t) => t.id);
    if (completedIds.length === 0) return;

    if (supabase && !useLocalStorage) {
      const { error } = await supabase.from('todos').delete().in('id', completedIds);
      if (error) {
        console.warn('Clear completed failed:', error.message);
      }
    }

    setTodos((prev) => prev.filter((t) => !t.completed));
  };

  const filteredTodos = todos.filter((todo) => {
    if (filter === 'active') return !todo.completed;
    if (filter === 'completed') return todo.completed;
    return true;
  });

  const activeCount = todos.filter((t) => !t.completed).length;
  const completedCount = todos.filter((t) => t.completed).length;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      addTodo();
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
          <p className="text-sm text-gray-500">Loading todos…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      {/* Header */}
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-gray-900">
          <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
            Todo
          </span>{' '}
          App
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          {useLocalStorage
            ? 'Using local storage (Supabase not connected)'
            : 'Connected to Supabase'}
        </p>
      </div>

      {/* Input */}
      <div className="mb-6 flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="What needs to be done?"
          className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 shadow-sm outline-none transition-all duration-200 placeholder:text-gray-400 focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100"
        />
        <button
          onClick={addTodo}
          disabled={!inputValue.trim()}
          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add
        </button>
      </div>

      {/* Filters */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
          {(['all', 'active', 'completed'] as FilterType[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-all duration-200 ${
                filter === f
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400">
            {activeCount} left · {completedCount} done
          </span>
          {completedCount > 0 && (
            <button
              onClick={clearCompleted}
              className="text-xs text-red-400 transition-colors hover:text-red-600"
            >
              Clear completed
            </button>
          )}
        </div>
      </div>

      {/* Todo list */}
      {filteredTodos.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 py-16">
          <svg
            className="mb-3 h-12 w-12 text-gray-200"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
            />
          </svg>
          <p className="text-sm text-gray-400">
            {filter === 'all'
              ? 'No todos yet. Add one above!'
              : filter === 'active'
              ? 'No active todos.'
              : 'No completed todos.'}
          </p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {filteredTodos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              onToggle={toggleTodo}
              onDelete={deleteTodo}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
