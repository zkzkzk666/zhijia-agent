import { useEffect, useRef, useState } from 'react';
import { Button, Input, Select, Title, Icon, Tooltip, Switch } from 'animal-island-ui-tailwind';
import { Session, RoleInfo, Settings, PendingFile, PendingImage } from '../types';
import { renderMarkdown, renderBubbleHTML } from '../lib/markdown';
import AgentTimeline from './AgentTimeline';

interface ChatAreaProps {
  session: Session;
  roles: Record<string, RoleInfo>;
  statusOnline: boolean;
  statusText: string;
  streaming: boolean;
  webSearchOn: boolean;
  onToggleWebSearch: () => void;
  agentMode: boolean;
  onToggleAgentMode: () => void;
  agentPhase: string;
  onClear: () => void;
  onExportMd: () => void;
  onExportHtml: () => void;
  onRegenerate: () => void;
  onNewSession: () => void;
  onSwitchSession: (id: string) => void;
  onSubmit: (text: string) => void;
  onStop: () => void;
  onDeleteMessage: (idx: number) => void;
  onEditMessage: (idx: number, content: string) => void;
  onCompress: () => void;
  onSwitchModel: (model: string) => void;
  settings: Settings;
  presetTopics: string[];
  onPickTopic: (t: string) => void;
  pendingFiles: PendingFile[];
  pendingImages: PendingImage[];
  onAttachFiles: (files: FileList) => void;
  onRemoveFile: (i: number) => void;
  onRemoveImage: (i: number) => void;
  onFileToKb: (i: number) => void;
  setToast: (msg: string) => void;
  msgSearchOpen: boolean;
  onToggleMsgSearch: () => void;
}

const MODEL_OPTIONS = ['gpt-4o-mini', 'deepseek-chat', 'qwen-plus', 'gpt-4o'];

export default function ChatArea(props: ChatAreaProps) {
  const { session } = props;
  const [input, setInput] = useState('');
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const [msgs, setMsgs] = useState(session.messages);
  const [msgSearchKw, setMsgSearchKw] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    setMsgs(session.messages);
    if (messagesRef.current) messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [session.messages, session.id]);

  // auto-resize input
  useEffect(() => {
    const el = document.getElementById('chat-input');
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 150) + 'px';
    }
  }, [input]);

  // attach copy buttons to code blocks
  useEffect(() => {
    if (!msgs.length) return;
    document.querySelectorAll('.bubble pre').forEach((pre) => {
      if (pre.querySelector('.code-copy')) return;
      const btn = document.createElement('button');
      btn.className = 'code-copy';
      btn.textContent = '复制';
      btn.onclick = () => {
        navigator.clipboard.writeText(pre.querySelector('code')?.textContent || '').then(() => {
          btn.textContent = '✓ 已复制';
          btn.classList.add('copied');
          setTimeout(() => { btn.textContent = '复制'; btn.classList.remove('copied'); }, 1200);
        });
      };
      pre.appendChild(btn);
    });
  }, [msgs]);

  const modelOptions = [...new Set([...(props.settings.model ? [props.settings.model] : []), ...MODEL_OPTIONS])];

  const doSubmit = () => {
    const text = input.trim();
    if (!text && !props.pendingFiles.length && !props.pendingImages.length) return;
    if (props.streaming) return;
    props.onSubmit(text);
    setInput('');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      doSubmit();
    }
  };

  const handleVoice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      props.setToast('当前浏览器不支持语音输入');
      return;
    }
    if (voiceListening) { recognitionRef.current?.stop(); return; }
    try {
      const rec = new SR();
      recognitionRef.current = rec;
      rec.lang = 'zh-CN';
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e: any) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) setInput((v) => v + e.results[i][0].transcript);
        }
      };
      rec.onend = () => setVoiceListening(false);
      rec.onerror = () => { setVoiceListening(false); props.setToast('语音识别出错'); };
      rec.start();
      setVoiceListening(true);
      props.setToast('请说话…');
    } catch {
      props.setToast('语音不可用（需 Chrome/Edge）');
    }
  };

  return (
    <main className="chat-area">
      <header className="chat-header">
        <div className="header-left">
          <Icon name="icon-chat" size={18} bounce={props.streaming} />
          <span className={`status-dot${props.statusOnline ? ' online' : ''}`}></span>
          <span className="status-text">{props.agentMode && props.agentPhase ? `🤝 ${props.agentPhase}` : props.statusText || (props.streaming ? '生成中…' : '未连接')}</span>
        </div>
        <div className="header-right">
          <Select
            value={props.settings.model}
            options={modelOptions.map((m) => ({ key: m, label: m }))}
            onChange={props.onSwitchModel}
          />
          <Tooltip title={props.webSearchOn ? '关闭联网搜索' : '开启联网搜索'} placement="bottom">
            <Button type={props.webSearchOn ? 'primary' : 'default'} size="small" onClick={props.onToggleWebSearch}>🌐</Button>
          </Tooltip>
          <Tooltip title={props.agentMode ? '退出多 Agent 模式' : '多 Agent 协同（规划-执行-反思-综合）'} placement="bottom">
            <Button type={props.agentMode ? 'primary' : 'default'} size="small" onClick={props.onToggleAgentMode}>🤝</Button>
          </Tooltip>
          <Tooltip title="清空当前会话" placement="bottom">
            <Button type="default" size="small" onClick={props.onClear}>🗑️</Button>
          </Tooltip>
          <Tooltip title="导出 Markdown" placement="bottom">
            <Button type="default" size="small" onClick={props.onExportMd}>📄</Button>
          </Tooltip>
          <Tooltip title="导出 HTML" placement="bottom">
            <Button type="default" size="small" onClick={props.onExportHtml}>🖨️</Button>
          </Tooltip>
          <Tooltip title="搜索本会话消息" placement="bottom">
            <Button type="default" size="small" onClick={props.onToggleMsgSearch}>🔍</Button>
          </Tooltip>
        </div>
      </header>

      <div className="session-title-line">
        <Title size="middle" color="brown">{session.title}</Title>
      </div>

      {props.msgSearchOpen && (
        <div className="msg-search-bar">
          <Input
            placeholder="🔍 搜索本会话消息…"
            value={msgSearchKw}
            onChange={(e) => setMsgSearchKw(e.target.value)}
            allowClear
          />
        </div>
      )}

      <div className="messages" ref={messagesRef}>
        {!msgs.length && (
          <div className="welcome">
            <div className="welcome-card">
              <div className="welcome-icon">
                <Icon name="icon-chat" size={40} bounce />
              </div>
              <h2>你好，我是智驾辅助 Agent</h2>
              <p>选择角色模式、加载知识库，或直接输入问题。输入 <code>/help</code> 查看斜杠命令。</p>
              <div className="topics">
                {props.presetTopics.map((t) => (
                  <button key={t} className="topic-chip" onClick={() => props.onPickTopic(t)}>{t}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {msgs.map((m, i) => {
          if (m.role === 'system') {
            return <div className="system-note" key={i}>{m.content}</div>;
          }
          const isUser = m.role === 'user';
          const isStreaming = m.meta === 'streaming';
          return (
            <div className={`message ${isUser ? 'user' : 'assistant'}`} key={i}>
              <div className={`avatar ${isUser ? 'user-av' : ''}`}>{isUser ? '👤' : '🍃'}</div>
              <div className="msg-body">
                {m.reasoning && (
                  <div className="reasoning-box">
                    <details>
                      <summary>💭 思考过程</summary>
                      <div className="reasoning-body">{m.reasoning}</div>
                    </details>
                  </div>
                )}
                {m.agentTrace && m.agentTrace.plan.length > 0 && (
                  <AgentTimeline trace={m.agentTrace} />
                )}
                {isStreaming ? (
                  <div className="bubble" dangerouslySetInnerHTML={{ __html: renderBubbleHTML(m.content, true) }} />
                ) : (
                  <div className={`bubble${m.error ? ' error' : ''}`} dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content || '') }} />
                )}
                {!isStreaming && (
                  <div className="msg-meta">
                    <span className="msg-time">{m.time ? new Date(m.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                    <span className="msg-actions">
                      {!isUser && (
                        <button className="mini" title="重新生成" onClick={props.onRegenerate}>↻</button>
                      )}
                      <button className="mini" title="复制" onClick={() => { navigator.clipboard.writeText(m.content).then(() => props.setToast('已复制')); }}>📋</button>
                      <button className="mini" title="编辑" onClick={() => {
                        const t = prompt('编辑这条消息', m.content);
                        if (t !== null) props.onEditMessage(i, t);
                      }}>✎</button>
                      <button className="mini danger" title="删除" onClick={() => {
                        if (confirm('删除这条消息？')) props.onDeleteMessage(i);
                      }}>🗑</button>
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {(props.pendingFiles.length > 0 || props.pendingImages.length > 0) && (
        <div className="attach-chip">
          {props.pendingFiles.map((f, i) => (
            <span className="attach-item" key={'f' + i}>
              📎 {f.name}
              <button className="mini" onClick={() => props.onFileToKb(i)} title="加入知识库">＋KB</button>
              <button className="mini danger" onClick={() => props.onRemoveFile(i)}>✕</button>
            </span>
          ))}
          {props.pendingImages.map((img, i) => (
            <span className="attach-item" key={'i' + i}>
              🖼 {img.name}
              <button className="mini danger" onClick={() => props.onRemoveImage(i)}>✕</button>
            </span>
          ))}
        </div>
      )}

      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); doSubmit(); }}>
        <div className="input-wrap">
          <Button type="default" size="middle" onClick={() => document.getElementById('attach-input')?.click()} title="上传文件/图片到对话">📎</Button>
          <input id="attach-input" type="file" multiple hidden accept="*" onChange={(e) => {
            if (e.target.files?.length) props.onAttachFiles(e.target.files);
            e.target.value = '';
          }} />
          <textarea
            id="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="输入问题，或输入 / 查看命令。Enter 发送，Shift+Enter 换行…"
            rows={1}
          />
          <Button type="default" size="middle" onClick={handleVoice} title="语音输入">🎤</Button>
          {props.streaming ? (
            <Button type="primary" danger size="middle" onClick={props.onStop}>停止</Button>
          ) : (
            <Button type="primary" size="middle" htmlType="submit">发送</Button>
          )}
        </div>
        <div className="form-footer">
          <span className="hint">Enter 发送 · Shift+Enter 换行 · 支持 Markdown / 文件 / 知识库</span>
        </div>
      </form>
    </main>
  );
}
