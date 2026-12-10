export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  time?: number;
  error?: boolean;
  reasoning?: string;
  meta?: string;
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
