import { AgentEvent } from '../types';

export interface ChatPiece {
  delta?: string;
  reasoning?: string;
  error?: string;
}

export interface ChatPayload {
  messages: { role: string; content: string }[];
  base_url: string | null;
  api_key: string | null;
  model: string | null;
  role?: string;
  system_prompt?: string | null;
  template_prompt?: string | null;
  kb_context?: string;
  search_context?: string;
  summary_context?: string;
  images?: { name: string; mime: string; b64: string }[];
  temperature?: number;
  max_tokens?: number | null;
  top_p?: number | null;
  frequency_penalty?: number | null;
  presence_penalty?: number | null;
  stream_reasoning?: boolean;
}

export async function streamChat(
  payload: ChatPayload,
  signal: AbortSignal,
  onPiece: (piece: ChatPiece) => void,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop()!;
    for (const line of parts) {
      if (!line.startsWith('data:')) continue;
      const payload2 = line.slice(5).trim();
      if (payload2 === '[DONE]') continue;
      const data = JSON.parse(payload2) as ChatPiece;
      if (data.error) throw new Error(data.error);
      onPiece(data);
    }
  }
}

export async function summarizeMessages(payload: {
  messages: { role: string; content: string }[];
  base_url: string | null;
  api_key: string | null;
  model: string | null;
}): Promise<{ summary: string }> {
  const res = await fetch('/api/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function extractFile(file: File): Promise<{ filename: string; text: string; chars: number }> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/extract', { method: 'POST', body: fd });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

export async function importBuiltinKb(): Promise<{ items: { name: string; text: string }[] }> {
  const res = await fetch('/api/kb');
  return res.json();
}

export async function webSearch(q: string, maxResults: number): Promise<{ results: { title: string; url: string; snippet: string }[] }> {
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&max_results=${maxResults}`);
  return res.json();
}

export async function streamAgent(
  payload: ChatPayload,
  signal: AbortSignal,
  onEvent: (ev: AgentEvent) => void,
): Promise<void> {
  const res = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop()!;
    for (const line of parts) {
      if (!line.startsWith('data:')) continue;
      const payload2 = line.slice(5).trim();
      if (payload2 === '[DONE]') continue;
      const data = JSON.parse(payload2) as AgentEvent;
      if (data.type === 'error') throw new Error(data.error);
      onEvent(data);
    }
  }
}
