import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Background, Button, Input, Switch, Modal, Card, Select, Tooltip,
  Title, Divider, Loading, Icon,
} from 'animal-island-ui-tailwind';
import 'animal-island-ui-tailwind/style';
import './styles/app.css';

import { Message, Session, Settings, Provider, KbFile, CustomTemplate, RoleInfo, PendingFile, PendingImage, AgentTrace } from './types';
import {
  STORE_KEY, SETTINGS_KEY, KB_KEY, PROVIDERS_KEY, CUSTOM_TMPL_KEY,
  safeGet, safeSet, loadJSON, downloadText, uid, escapeHtml,
} from './lib/storage';
import { TEMPLATES, findTemplate, STYLE_PROMPTS } from './lib/templates';
import { chunkText, kbContextFor } from './lib/kb';
import { renderMarkdown, loadMarkdownLibs } from './lib/markdown';
import { streamChat, summarizeMessages, extractFile, importBuiltinKb, webSearch, streamAgent } from './lib/api';
import Sidebar from './components/Sidebar';
import ChatArea from './components/ChatArea';
import SettingsModal from './components/SettingsModal';
import TemplateModal from './components/TemplateModal';
import Toast from './components/Toast';

const DEFAULT_SETTINGS: Settings = {
  baseUrl: '', apiKey: '', model: '',
  temperature: 0.7, maxTokens: null, topP: 1,
  frequencyPenalty: 0, presencePenalty: 0,
  systemPrompt: '', role: 'general', kbTopK: 3,
  templateId: 'none', streamReasoning: false, style: '',
};

export default function App() {
  const [sessions, setSessions] = useState<Session[]>(() => {
    const loaded: Session[] = loadJSON<Session[]>(STORE_KEY, []);
    return loaded.length ? loaded : [];
  });
  const [activeId, setActiveId] = useState<string | null>(() => {
    const loaded: Session[] = loadJSON<Session[]>(STORE_KEY, []);
    return loaded[0]?.id ?? null;
  });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [activeProviderId, setActiveProviderId] = useState<string | null>(null);
  const [kb, setKb] = useState<KbFile[]>([]);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplate[]>([]);
  const [roles, setRoles] = useState<Record<string, RoleInfo>>({});
  const [presetTopics, setPresetTopics] = useState<string[]>([]);
  const [serverHasKey, setServerHasKey] = useState(false);
  const [statusText, setStatusText] = useState('未连接');
  const [statusOnline, setStatusOnline] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [webSearchOn, setWebSearchOn] = useState(false);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [agentMode, setAgentMode] = useState(false);
  const [agentPhase, setAgentPhase] = useState<string>('');
  const abortRef = useRef<AbortController | null>(null);

  /* ---------- persistence ---------- */
  useEffect(() => {
    if (!sessions.length) {
      setSessions([createSessionObj('新会话')]);
      setActiveId(sessions[0]?.id ?? null);
    }
  }, [sessions.length]);

  useEffect(() => {
    const s = loadJSON<Partial<Settings>>(SETTINGS_KEY, {});
    setSettings((prev) => ({ ...prev, ...s }));
  }, []);

  useEffect(() => {
    const provs = loadJSON<Provider[]>(PROVIDERS_KEY, []);
    setProviders(provs);
    const active = safeGet(PROVIDERS_KEY + '.active');
    setActiveProviderId(active || provs[0]?.id || null);
  }, []);

  useEffect(() => {
    setKb(loadJSON<KbFile[]>(KB_KEY, []));
    setCustomTemplates(loadJSON<CustomTemplate[]>(CUSTOM_TMPL_KEY, []));
  }, []);

  useEffect(() => {
    safeSet(STORE_KEY, JSON.stringify(sessions));
  }, [sessions]);
  useEffect(() => {
    safeSet(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);
  useEffect(() => {
    safeSet(KB_KEY, JSON.stringify(kb));
  }, [kb]);
  useEffect(() => {
    safeSet(CUSTOM_TMPL_KEY, JSON.stringify(customTemplates));
  }, [customTemplates]);
  useEffect(() => {
    safeSet(PROVIDERS_KEY, JSON.stringify(providers));
    if (activeProviderId) safeSet(PROVIDERS_KEY + '.active', activeProviderId);
  }, [providers, activeProviderId]);

  /* ---------- load libs for markdown ---------- */
  useEffect(() => {
    loadMarkdownLibs();
    const saved = safeGet('zj.theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme((saved as 'light' | 'dark') || (prefersDark ? 'dark' : 'light'));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    safeSet('zj.theme', theme);
  }, [theme]);

  /* ---------- fetch server settings ---------- */
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/settings');
        const data = await res.json();
        setRoles(data.roles || {});
        setPresetTopics(data.preset_topics || []);
        setServerHasKey(!!data.has_api_key);
        setSettings((prev) => {
          const next = { ...prev };
          if (!next.baseUrl) next.baseUrl = data.base_url;
          if (!next.model) next.model = data.model;
          return next;
        });
        if (data.has_api_key) {
          setStatusOnline(true);
          setStatusText('服务端已配置 API Key');
        } else {
          setStatusOnline(false);
          setStatusText('请配置 API Key');
        }
      } catch {
        setStatusOnline(false);
        setStatusText('无法获取服务端配置');
      }
    })();
  }, []);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  const getActive = useCallback((): Session => {
    const found = sessions.find((s) => s.id === activeId) || sessions[0];
    if (found) return found;
    return {
      id: uid('s'),
      title: '新会话',
      role: settings.role,
      messages: [],
      createdAt: Date.now(),
      pinned: false,
    };
  }, [sessions, activeId, settings.role]);

  const setActive = useCallback((fn: (s: Session) => Session) => {
    setSessions((prev) => prev.map((s) => s.id === activeId ? fn(s) : s));
  }, [activeId]);

  const persistActive = useCallback((mut: Partial<Session>) => {
    setActive((s) => ({ ...s, ...mut }));
  }, [setActive]);

  function createSessionObj(title = '新会话'): Session {
    return {
      id: uid('s'),
      title,
      role: settings.role,
      messages: [],
      createdAt: Date.now(),
      pinned: false,
    };
  }

  const createSession = useCallback(() => {
    const s = createSessionObj();
    setSessions((prev) => [s, ...prev]);
    setActiveId(s.id);
  }, [settings.role]);

  const switchSession = useCallback((id: string) => {
    abortRef.current?.abort();
    setStreaming(false);
    setActiveId(id);
  }, []);

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => {
      if (prev.length <= 1) {
        const fresh = createSessionObj();
        setActiveId(fresh.id);
        return [fresh];
      }
      const idx = prev.findIndex((x) => x.id === id);
      const next = prev.filter((x) => x.id !== id);
      setActiveId(next[Math.max(0, idx - 1)].id);
      return next;
    });
  }, [settings.role]);

  const renameSession = useCallback((id: string, title: string) => {
    setSessions((prev) => prev.map((s) => s.id === id ? { ...s, title: title.trim() || '新会话' } : s));
  }, []);

  const togglePin = useCallback((id: string) => {
    setSessions((prev) => prev.map((s) => s.id === id ? { ...s, pinned: !s.pinned } : s));
  }, []);

  const clearSession = useCallback(() => {
    persistActive({ title: '新会话', messages: [] });
    toast('已清空当前会话');
  }, [persistActive, toast]);

  const exportSession = useCallback(() => {
    const s = getActive();
    if (!s.messages.length) return toast('当前会话没有消息');
    const lines = [`# ${s.title}`, '', `> 导出时间：${new Date().toLocaleString('zh-CN')}`, '> 角色：' + (roles[s.role]?.name || s.role), ''];
    s.messages.forEach((m) => {
      lines.push(m.role === 'user' ? '## 👤 用户' : '## 🍃 智驾 Agent', '', m.content, '');
    });
    downloadText(`${s.title || 'session'}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    toast('已导出 Markdown');
  }, [getActive, roles, toast]);

  const exportHtml = useCallback(() => {
    const s = getActive();
    if (!s.messages.length) return toast('当前会话没有消息');
    const isDark = theme === 'dark';
    const style = `body{font-family:'Segoe UI','Microsoft YaHei',sans-serif;max-width:900px;margin:0 auto;padding:24px;background:${isDark ? '#0f172a' : '#fdf8e3'};color:${isDark ? '#e2e8f0' : '#794f27'};line-height:1.7}.msg{margin:16px 0;padding:14px 18px;border-radius:12px;border:2px solid #d4c9b4}.user{background:${isDark ? '#1e293b' : '#e6f9f6'}}.assistant{background:${isDark ? '#1e3a5f' : '#fffdf5'}}pre{background:${isDark ? '#0b1220' : '#f7f9fc'};padding:12px;border-radius:8px;overflow:auto}code{font-family:Consolas,monospace}`;
    const parts = [`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${s.title}</title>`, `<style>${style}</style></head><body>`];
    parts.push(`<h1>${s.title}</h1>`);
    parts.push(`<p><small>导出时间：${new Date().toLocaleString('zh-CN')} · 角色：${roles[s.role]?.name || s.role}</small></p>`);
    s.messages.forEach((m) => {
      parts.push(`<div class="msg ${m.role === 'user' ? 'user' : 'assistant'}">${renderMarkdown(m.content || '')}</div>`);
    });
    parts.push('</body></html>');
    downloadText(`${s.title || 'session'}.html`, parts.join('\n'), 'text/html;charset=utf-8');
    toast('已导出 HTML');
  }, [getActive, roles, toast, theme]);

  const backupAll = useCallback(() => {
    const data = { app: 'zhijia-agent', version: 2, time: new Date().toISOString(), sessions, settings, kb };
    downloadText(`zhijia-backup-${Date.now()}.json`, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    toast('已备份全部数据');
  }, [sessions, settings, kb, toast]);

  const restoreAll = useCallback(async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.sessions)) throw new Error('格式不正确');
      setSessions(data.sessions);
      setActiveId(data.sessions[0]?.id || null);
      if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      if (data.kb) setKb(data.kb);
      toast('已恢复备份');
    } catch (e) {
      toast(`恢复失败：${(e as Error).message}`);
    }
  }, [toast]);

  /* ---------- KB handlers ---------- */
  const addKbFile = useCallback(async (files: FileList | File[]) => {
    const list = Array.from(files);
    for (const file of list) {
      try {
        const text = await file.text();
        const chunks = chunkText(text);
        if (!chunks.length) { toast(`「${file.name}」为空`); continue; }
        setKb((prev) => [...prev, { name: file.name, enabled: true, chunks, size: file.size }]);
        toast(`已导入「${file.name}」(${chunks.length}段)`);
      } catch (e) {
        toast(`读取「${file.name}」失败：${(e as Error).message}`);
      }
    }
  }, [toast]);

  const toggleKbFile = useCallback((name: string, enabled: boolean) => {
    setKb((prev) => prev.map((f) => f.name === name ? { ...f, enabled } : f));
  }, []);

  const deleteKbFile = useCallback((name: string) => {
    setKb((prev) => prev.filter((f) => f.name !== name));
  }, []);

  const importBuiltin = useCallback(async () => {
    try {
      const data = await importBuiltinKb();
      if (!data.items || !data.items.length) { toast('暂无内置知识库'); return; }
      const existing = new Set(kb.map((f) => f.name));
      let added = 0;
      data.items.forEach((doc: { name: string; text: string }) => {
        if (existing.has(doc.name)) return;
        const chunks = chunkText(doc.text);
        if (!chunks.length) return;
        setKb((prev) => [...prev, { name: doc.name, enabled: true, chunks, size: doc.text.length }]);
        existing.add(doc.name);
        added++;
      });
      toast(added ? `已导入 ${added} 篇内置知识库文档 📚` : '内置文档已全部导入，无需重复');
    } catch (e) {
      toast(`导入失败：${(e as Error).message}`);
    }
  }, [kb, toast]);

  /* ---------- attach files ---------- */
  const handleAttach = useCallback(async (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      if (file.type.startsWith('image/')) {
        try {
          const b64 = await readFileAsBase64(file);
          setPendingImages((prev) => [...prev, { name: file.name, mime: file.type || 'image/png', b64 }]);
          toast(`已加载图片「${file.name}」`);
        } catch { toast(`「${file.name}」读取失败`); }
        continue;
      }
      try {
        const data = await extractFile(file);
        setPendingFiles((prev) => [...prev, { name: data.filename, text: data.text, chars: data.chars }]);
        toast(`已读取「${data.filename}」(${data.chars}字符)`);
      } catch (e) {
        toast(`「${file.name}」失败：${(e as Error).message}`);
      }
    }
  }, [toast]);

  /* ---------- chat ---------- */
  const submit = useCallback(async (text: string) => {
    if (!text && !pendingFiles.length && !pendingImages.length) return;
    if (streaming) return;

    const content = text + pendingFiles.map((f) => `\n\n===== 附件「${f.name}」的内容 =====\n${f.text}`).join('');
    const cleanText = text || '[附件]';

    const active = getActive();
    const images = [...pendingImages];
    const newSession: Session = {
      ...active,
      title: active.title === '新会话' ? cleanText.slice(0, 20) : active.title,
      messages: [...active.messages, { role: 'user', content, time: Date.now() }],
    };
    setSessions((prev) => prev.map((s) => s.id === active.id ? newSession : s));
    setPendingFiles([]);
    setPendingImages([]);

    await sendToLLM(newSession, images);
  }, [streaming, pendingFiles, pendingImages, getActive, settings]);

  const sendToLLM = useCallback(async (s: Session, images: PendingImage[]) => {
    if (streaming) return;
    setStreaming(true);

    const lastUserMsg = [...s.messages].reverse().find((m) => m.role === 'user');
    const kbCtx = lastUserMsg ? kbContextFor(kb, lastUserMsg.content, settings.kbTopK || 3) : '';
    const template = findTemplate(settings.templateId, customTemplates);
    const styleText = settings.style ? STYLE_PROMPTS[settings.style] || '' : '';
    const customPrompt = (settings.systemPrompt || '').trim() || null;
    const templatePrompt = [template.prompt, styleText].filter(Boolean).join('\n\n') || null;

    let searchContext = '';
    if (webSearchOn && lastUserMsg) {
      setStatusText('联网搜索中…');
      try {
        const q = (lastUserMsg.content || '').slice(0, 100);
        const data = await webSearch(q, 5);
        if (data.results && data.results.length) {
          searchContext = '\n\n=== 以下是网络搜索结果（可能与问题相关），请参考它们并在引用时标注来源 ===\n' +
            data.results.map((x: { title: string; url: string; snippet: string }, i: number) => `${i + 1}. [${x.title}](${x.url})\n${x.snippet || ''}`).join('\n');
        } else {
          searchContext = '\n\n（已尝试联网搜索，但未获取到可用结果）';
        }
      } catch { searchContext = ''; }
    }

    let summaryContext = '';
    if (s.messages.length >= 24 && s.summary) {
      summaryContext = '\n\n=== 较早对话摘要（已压缩以节省上下文） ===\n' + s.summary;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    // Optimistically append assistant placeholder
    const assistantMsgId = Date.now();
    setSessions((prev) => prev.map((sess) => {
      if (sess.id !== s.id) return sess;
      return { ...sess, messages: [...sess.messages, { role: 'assistant', content: '', time: assistantMsgId, meta: 'streaming' }] };
    }));

    try {
      const payload = {
        messages: s.messages.map(({ role, content }) => ({ role, content })),
        base_url: settings.baseUrl || null,
        api_key: settings.apiKey || null,
        model: settings.model || null,
        role: s.role || settings.role || 'general',
        system_prompt: customPrompt,
        template_prompt: templatePrompt,
        kb_context: kbCtx,
        search_context: searchContext,
        summary_context: summaryContext,
        images: images || [],
        temperature: parseFloat(String(settings.temperature)) || 0.7,
        max_tokens: settings.maxTokens ? parseInt(String(settings.maxTokens)) : null,
        top_p: settings.topP != null ? parseFloat(String(settings.topP)) : 1,
        frequency_penalty: settings.frequencyPenalty != null ? parseFloat(String(settings.frequencyPenalty)) : 0,
        presence_penalty: settings.presencePenalty != null ? parseFloat(String(settings.presencePenalty)) : 0,
        stream_reasoning: !!settings.streamReasoning,
      };

      if (agentMode) {
        const trace: AgentTrace = { plan: [], tools: [], outputs: [], reflection: '' };
        let finalContent = '';
        await streamAgent(payload, controller.signal, (ev) => {
          if (ev.type === 'plan') trace.plan = ev.steps;
          else if (ev.type === 'tool_call') trace.tools.push({ stepId: ev.stepId, name: ev.name, args: ev.args, ok: false, result: '' });
          else if (ev.type === 'tool_result') {
            const t = trace.tools.find((x) => x.name === ev.name && x.stepId === ev.stepId && x.result === '');
            if (t) { t.ok = ev.ok; t.result = ev.result; }
          } else if (ev.type === 'step_end') {
            trace.outputs.push({ stepId: ev.stepId, role: ev.stepRole, name: '', icon: '', content: ev.content });
          } else if (ev.type === 'reflection') trace.reflection = ev.content;
          else if (ev.type === 'delta') finalContent += ev.delta;
          else if (ev.type === 'phase') setAgentPhase(ev.phase);
          setSessions((prev) => prev.map((sess) => {
            if (sess.id !== s.id) return sess;
            const msgs = sess.messages.slice();
            const last = msgs[msgs.length - 1];
            if (!last || last.meta !== 'streaming') return sess;
            msgs[msgs.length - 1] = {
              ...last,
              content: finalContent,
              agentTrace: {
                plan: trace.plan, tools: [...trace.tools],
                outputs: [...trace.outputs].map((o, i) => ({
                  ...o,
                  name: trace.plan.find((p) => p.id === o.stepId)?.name || o.name,
                  icon: trace.plan.find((p) => p.id === o.stepId)?.icon || o.icon,
                })),
                reflection: trace.reflection,
              },
            };
            return { ...sess, messages: msgs };
          }));
        });
        setSessions((prev) => prev.map((sess) => {
          if (sess.id !== s.id) return sess;
          const msgs = sess.messages.slice();
          const last = msgs[msgs.length - 1];
          if (!last || last.meta !== 'streaming') return sess;
          msgs[msgs.length - 1] = { role: 'assistant', content: last.content, time: last.time, agentTrace: last.agentTrace };
          return { ...sess, messages: msgs };
        }));
      } else {
        await streamChat(payload, controller.signal, (piece) => {
          setSessions((prev) => prev.map((sess) => {
            if (sess.id !== s.id) return sess;
            const msgs = sess.messages.slice();
            const last = msgs[msgs.length - 1];
            if (!last || last.meta !== 'streaming') return sess;
            if (piece.reasoning) {
              msgs[msgs.length - 1] = { ...last, reasoning: (last.reasoning || '') + piece.reasoning };
            }
            if (piece.delta) {
              msgs[msgs.length - 1] = { ...last, content: last.content + piece.delta };
            }
            return { ...sess, messages: msgs };
          }));
        });

        setSessions((prev) => prev.map((sess) => {
          if (sess.id !== s.id) return sess;
          const msgs = sess.messages.slice();
          const last = msgs[msgs.length - 1];
          if (!last || last.meta !== 'streaming') return sess;
          const finalMsg: Message = { role: 'assistant', content: last.content, time: last.time, ...(last.reasoning ? { reasoning: last.reasoning } : {}) };
          msgs[msgs.length - 1] = finalMsg;
          return { ...sess, messages: msgs };
        }));
      }
    } catch (e) {
      const err = e as Error;
      if (err.name !== 'AbortError') {
        setSessions((prev) => prev.map((sess) => {
          if (sess.id !== s.id) return sess;
          const msgs = sess.messages.slice();
          const last = msgs[msgs.length - 1];
          if (!last || last.meta !== 'streaming') return sess;
          msgs[msgs.length - 1] = { ...last, content: `⚠️ 请求失败：${err.message}`, error: true, time: Date.now() };
          return { ...sess, messages: msgs };
        }));
      } else {
        setSessions((prev) => prev.map((sess) => {
          if (sess.id !== s.id) return sess;
          const msgs = sess.messages.slice();
          const last = msgs[msgs.length - 1];
          if (!last || last.meta !== 'streaming') return sess;
          if (!last.content) msgs.pop();
          return { ...sess, messages: msgs };
        }));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setStatusOnline(true);
      setStatusText(webSearchOn ? '已连接（联网开启）' : '已连接');
    }
  }, [streaming, kb, settings, customTemplates, webSearchOn, getActive, agentMode]);

  const regenerateLast = useCallback(async () => {
    const active = getActive();
    const msgs = active.messages;
    if (!msgs.length || msgs[msgs.length - 1].role !== 'assistant') return;
    const trimmed: Session = { ...active, messages: msgs.slice(0, -1) };
    setSessions((prev) => prev.map((s) => s.id === active.id ? trimmed : s));
    await sendToLLM(trimmed, []);
  }, [getActive, sendToLLM]);

  /* ---------- compression ---------- */
  const doCompress = useCallback(async (manual: boolean) => {
    const s = getActive();
    if (s.messages.length < (manual ? 6 : 16)) {
      if (manual) toast('对话太短，无需压缩');
      return;
    }
    if (!manual && s.summary) return;
    if (!manual && s.messages.length >= 16) {
      const tailCount = 6;
      const toCompress = s.messages.slice(0, Math.max(0, s.messages.length - tailCount));
      if (toCompress.length < 8) return;
      setStatusText('正在压缩历史…');
      try {
        const data = await summarizeMessages({
          messages: toCompress.map(({ role, content }) => ({ role, content })),
          base_url: settings.baseUrl || null, api_key: settings.apiKey || null, model: settings.model || null,
        });
        if (data.summary) {
          const keep = s.messages.slice(Math.max(0, s.messages.length - tailCount));
          setSessions((prev) => prev.map((sess) => sess.id === s.id ? { ...sess, summary: data.summary, messages: [{ role: 'system', content: '(早前对话已压缩)' }, ...keep] } : sess));
          toast('对话过长，已自动压缩早期记忆 ✓');
        }
      } catch { /* 压缩失败不阻塞 */ }
    } else if (manual) {
      setStatusText('正在压缩历史…');
      try {
        const data = await summarizeMessages({
          messages: s.messages.slice(0, -2).map(({ role, content }) => ({ role, content })),
          base_url: settings.baseUrl || null, api_key: settings.apiKey || null, model: settings.model || null,
        });
        if (!data.summary) throw new Error('无摘要返回');
        setSessions((prev) => prev.map((sess) => sess.id === s.id ? { ...sess, summary: data.summary, messages: [{ role: 'system', content: '(早前对话已压缩)' }, ...sess.messages.slice(-4)] } : sess));
        setStatusText(webSearchOn ? '已连接（联网开启）' : '已连接');
        toast('已压缩历史记忆 ✓');
      } catch (e) {
        setStatusText('已连接');
        toast(`压缩失败：${(e as Error).message}`);
      }
    }
  }, [getActive, settings, toast, webSearchOn]);

  /* ---------- commands ---------- */
  const handleCommand = useCallback((text: string): boolean => {
    const cmd = text.toLowerCase().trim();
    switch (cmd) {
      case '/help':
        appendCommandReply([
          '/help - 显示此帮助', '/new - 新建会话', '/clear - 清空当前会话',
          '/export - 导出当前会话为 Markdown', '/theme - 切换主题',
          '/role - 显示当前角色', '/kb - 显示知识库状态',
        ].join('\n'));
        return true;
      case '/new': createSession(); return true;
      case '/clear': clearSession(); return true;
      case '/export': exportSession(); return true;
      case '/theme': setTheme((t) => t === 'dark' ? 'light' : 'dark'); return true;
      case '/role': appendCommandReply(`当前角色：${roles[getActive().role]?.name || getActive().role}`); return true;
      case '/kb':
        appendCommandReply(kb.length
          ? '知识库文件：\n' + kb.map((f) => `- ${f.name}（${f.chunks.length}段，${f.enabled ? '启用' : '停用'}）`).join('\n')
          : '知识库为空，点击左侧「上传文件」导入 .txt/.md。');
        return true;
      case '/compress': doCompress(true); return true;
      case '/websearch':
        setWebSearchOn((v) => {
          const next = !v;
          appendCommandReply(next ? '已开启联网搜索 🌐' : '已关闭联网搜索');
          return next;
        });
        return true;
      default: return false;
    }
  }, [createSession, clearSession, exportSession, roles, getActive, kb, doCompress]);

  function appendCommandReply(text: string) {
    const active = getActive();
    setSessions((prev) => prev.map((s) => s.id === active.id ? { ...s, messages: [...s.messages, { role: 'assistant', content: text, time: Date.now(), meta: 'command' }] } : s));
  }

  const activeSession = getActive();

  return (
    <div className={`app-shell theme-${theme}`}>
      <Background type="dots-teal" />
      <div className="app-layout">
        <Sidebar
          sessions={sessions}
          activeId={activeId}
          searchFilter={searchFilter}
          onSearchChange={setSearchFilter}
          onCreateSession={createSession}
          onSwitchSession={switchSession}
          onDeleteSession={deleteSession}
          onRenameSession={renameSession}
          onTogglePin={togglePin}
          kb={kb}
          onAddKb={addKbFile}
          onToggleKb={toggleKbFile}
          onDeleteKb={deleteKbFile}
          onImportBuiltinKb={importBuiltin}
          customTemplates={customTemplates}
          roles={roles}
          settings={settings}
          onRoleChange={(role) => {
            setSettings((prev) => ({ ...prev, role, templateId: 'none' }));
            const active = getActive();
            setSessions((prev) => prev.map((s) => s.id === active.id ? { ...s, role } : s));
          }}
          onOpenTemplates={() => setTemplateModalOpen(true)}
          presetTopics={presetTopics}
          onPickTopic={(t) => submit(t)}
          onOpenSettings={() => setSettingsOpen(true)}
          onBackup={backupAll}
          onRestore={restoreAll}
          sessionCount={sessions.length}
          msgCount={sessions.reduce((n, s) => n + s.messages.length, 0)}
          theme={theme}
          onToggleTheme={() => setTheme((t) => t === 'dark' ? 'light' : 'dark')}
        />

        <ChatArea
          session={activeSession}
          roles={roles}
          statusOnline={statusOnline}
          statusText={statusText}
          streaming={streaming}
          webSearchOn={webSearchOn}
          onToggleWebSearch={() => setWebSearchOn((v) => !v)}
          agentMode={agentMode}
          onToggleAgentMode={() => { abortRef.current?.abort(); setStreaming(false); setAgentMode((v) => !v); }}
          agentPhase={agentPhase}
          onClear={clearSession}
          onExportMd={exportSession}
          onExportHtml={exportHtml}
          onRegenerate={regenerateLast}
          onNewSession={createSession}
          onSwitchSession={switchSession}
          onSubmit={submit}
          onStop={() => abortRef.current?.abort()}
          onDeleteMessage={(idx) => {
            const active = getActive();
            setSessions((prev) => prev.map((s) => s.id === active.id ? { ...s, messages: s.messages.filter((_, i) => i !== idx) } : s));
          }}
          onEditMessage={(idx, content) => {
            const active = getActive();
            setSessions((prev) => prev.map((s) => {
              if (s.id !== active.id) return s;
              const msgs = s.messages.slice();
              const m = msgs[idx];
              if (!m) return s;
              msgs[idx] = { ...m, content, time: Date.now() };
              if (m.role === 'user' && msgs[idx + 1]?.role === 'assistant') msgs.splice(idx + 1, 1);
              return { ...s, messages: msgs };
            }));
          }}
          onCompress={() => doCompress(true)}
          onSwitchModel={(model) => setSettings((prev) => ({ ...prev, model }))}
          settings={settings}
          presetTopics={presetTopics}
          onPickTopic={submit}
          pendingFiles={pendingFiles}
          pendingImages={pendingImages}
          onAttachFiles={handleAttach}
          onRemoveFile={(i) => setPendingFiles((prev) => prev.filter((_, idx) => idx !== i))}
          onRemoveImage={(i) => setPendingImages((prev) => prev.filter((_, idx) => idx !== i))}
          onFileToKb={(i) => {
            setPendingFiles((prev) => {
              const f = prev[i];
              if (!f) return prev;
              const chunks = chunkText(f.text);
              setKb((kbPrev) => [...kbPrev, { name: f.name, enabled: true, chunks, size: f.text.length }]);
              return prev.filter((_, idx) => idx !== i);
            });
          }}
          setToast={toast}
          msgSearchOpen={msgSearchOpen}
          onToggleMsgSearch={() => setMsgSearchOpen((v) => !v)}
        />
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        setSettings={setSettings}
        providers={providers}
        activeProviderId={activeProviderId}
        setActiveProviderId={setActiveProviderId}
        setProviders={setProviders}
        setStatusOnline={setStatusOnline}
        setStatusText={setStatusText}
        serverHasKey={serverHasKey}
      />

      <TemplateModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        customTemplates={customTemplates}
        setCustomTemplates={setCustomTemplates}
      />

      <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />
    </div>
  );
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result);
      const b64 = s.split(',')[1] || '';
      resolve(b64);
    };
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}
