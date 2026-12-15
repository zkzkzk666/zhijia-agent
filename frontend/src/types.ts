export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  time?: number;
  error?: boolean;
  reasoning?: string;
  meta?: string;
  agentTrace?: AgentTrace;
}

export interface Session {
  id: string;
  title: string;
  role: string;
  messages: Message[];
  createdAt: number;
  pinned: boolean;
  summary?: string;
}

export interface Settings {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number | null;
  topP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  systemPrompt: string;
  role: string;
  kbTopK: number;
  templateId: string;
  streamReasoning: boolean;
  style: string;
}

export interface Provider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface KbFile {
  name: string;
  enabled: boolean;
  chunks: string[];
  size: number;
}

export interface CustomTemplate {
  id: string;
  name: string;
  prompt: string;
}

export interface PendingFile {
  name: string;
  text: string;
  chars: number;
}

export interface PendingImage {
  name: string;
  mime: string;
  b64: string;
}

export interface RoleInfo {
  name: string;
  icon: string;
  desc: string;
}

export interface AgentStep {
  id: number;
  role: string;
  name: string;
  icon: string;
  task: string;
}

export type AgentEvent =
  | { type: 'phase'; phase: string }
  | { type: 'plan'; steps: AgentStep[] }
  | { type: 'step_start'; step: AgentStep }
  | { type: 'tool_call'; stepId: number; name: string; args: Record<string, unknown> }
  | { type: 'tool_result'; stepId: number; name: string; ok: boolean; result: string }
  | { type: 'step_end'; stepId: number; stepRole: string; content: string }
  | { type: 'reflection'; content: string }
  | { type: 'delta'; delta: string }
  | { type: 'done' }
  | { type: 'error'; error: string };

export interface AgentTrace {
  plan: AgentStep[];
  tools: { stepId: number; name: string; args: Record<string, unknown>; ok: boolean; result: string }[];
  outputs: { stepId: number; role: string; name: string; icon: string; content: string }[];
  reflection: string;
}
