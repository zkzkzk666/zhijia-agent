import { useState } from 'react';
import { Button, Input, Card, Title, Switch, Icon } from 'animal-island-ui-tailwind';
import { Session, KbFile, RoleInfo, Settings, CustomTemplate } from '../types';

interface SidebarProps {
  sessions: Session[];
  activeId: string | null;
  searchFilter: string;
  onSearchChange: (v: string) => void;
  onCreateSession: () => void;
  onSwitchSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onTogglePin: (id: string) => void;
  kb: KbFile[];
  onAddKb: (files: FileList) => void;
  onToggleKb: (name: string, enabled: boolean) => void;
  onDeleteKb: (name: string) => void;
  onImportBuiltinKb: () => void;
  customTemplates: CustomTemplate[];
  roles: Record<string, RoleInfo>;
  settings: Settings;
  onRoleChange: (role: string) => void;
  onOpenTemplates: () => void;
  presetTopics: string[];
  onPickTopic: (t: string) => void;
  onOpenSettings: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  sessionCount: number;
  msgCount: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export default function Sidebar(props: SidebarProps) {
  const [kbOpen, setKbOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);

  const kw = props.searchFilter.trim().toLowerCase();
  const filtered = kw ? props.sessions.filter((x) => (x.title || '').toLowerCase().includes(kw)) : props.sessions;
  const sorted = [...filtered].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">
          <Icon name="icon-chat" size={24} />
        </div>
        <div className="sidebar-brand-text">
          <h1>智驾辅助 Agent</h1>
          <span className="sidebar-brand-sub">智能驾驶领域专家助理</span>
        </div>
      </div>

      <Button type="primary" block size="middle" onClick={props.onCreateSession}>
        ＋ 新建会话
      </Button>

      <div className="sidebar-search">
        <Input
          size="middle"
          placeholder="🔍 搜索会话…"
          value={props.searchFilter}
          onChange={(e) => props.onSearchChange(e.target.value)}
          allowClear
        />
      </div>

      <div className="sidebar-section">
        <div className="section-head" onClick={() => setSessionsOpen((v) => !v)}>
          <span className="section-title">📚 会话 <span className="dim">({props.sessionCount})</span></span>
          <span className="chevron">{sessionsOpen ? '▾' : '▸'}</span>
        </div>
        {sessionsOpen && (
          <div className="session-list">
            {!sorted.length && <p className="hint">无匹配会话</p>}
            {sorted.map((s) => (
              <div
                key={s.id}
                className={`session-item${s.id === props.activeId ? ' active' : ''}`}
                onClick={() => props.onSwitchSession(s.id)}
              >
                <span className="session-title-text">{s.pinned ? '📌 ' : ''}{s.title || '新会话'}</span>
                <span className="session-actions">
                  <button className="mini" title={s.pinned ? '取消置顶' : '置顶'} onClick={(e) => { e.stopPropagation(); props.onTogglePin(s.id); }}>{s.pinned ? '★' : '☆'}</button>
                  <button className="mini" title="重命名" onClick={(e) => {
                    e.stopPropagation();
                    const t = prompt('重命名会话', s.title);
                    if (t) props.onRenameSession(s.id, t);
                  }}>✎</button>
                  <button className="mini danger" title="删除" onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`删除会话「${s.title}」？`)) props.onDeleteSession(s.id);
                  }}>🗑</button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sidebar-section">
        <div className="section-head" onClick={() => setKbOpen((v) => !v)}>
          <span className="section-title">📚 知识库 <span className="dim">({props.kb.length})</span></span>
          <span className="chevron">{kbOpen ? '▾' : '▸'}</span>
        </div>
        {kbOpen && (
          <>
            <div className="kb-list">
              {!props.kb.length && <p className="hint">暂无文件</p>}
              {props.kb.map((f) => (
                <div className="kb-item" key={f.name}>
                  <input
                    type="checkbox"
                    checked={f.enabled}
                    title="启用/停用"
                    onChange={(e) => props.onToggleKb(f.name, e.target.checked)}
                  />
                  <span className="kb-name" title={f.name}>{f.name}</span>
                  <span className="kb-size">{f.chunks.length}段</span>
                  <button className="mini danger" title="删除" onClick={() => {
                    if (confirm(`删除知识库文件「${f.name}」？`)) props.onDeleteKb(f.name);
                  }}>🗑</button>
                </div>
              ))}
            </div>
            <label className="upload-btn">
              ＋ 上传文件（.txt / .md）
              <input type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" multiple hidden
                onChange={(e) => { if (e.target.files?.length) props.onAddKb(e.target.files); e.target.value = ''; }} />
            </label>
            <Button type="dashed" block size="small" onClick={props.onImportBuiltinKb}>📚 导入内置知识库</Button>
            <p className="hint">提问时自动检索相关片段并注入上下文</p>
          </>
        )}
      </div>

      <div className="sidebar-section">
        <div className="section-head" onClick={() => setRolesOpen((v) => !v)}>
          <span className="section-title">🛠️ 角色模式</span>
          <span className="chevron">{rolesOpen ? '▾' : '▸'}</span>
        </div>
        {rolesOpen && (
          <div className="role-list">
            {Object.entries(props.roles).map(([key, r]) => (
              <button
                key={key}
                className={`role-chip${key === props.settings.role ? ' active' : ''}`}
                onClick={() => props.onRoleChange(key)}
              >
                <span className="role-icon">{r.icon}</span>
                <span>{r.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sidebar-section">
        <div className="section-head" onClick={() => setTopicsOpen((v) => !v)}>
          <span className="section-title">🍃 常用话题</span>
          <span className="chevron">{topicsOpen ? '▾' : '▸'}</span>
        </div>
        {topicsOpen && (
          <div className="topics">
            {props.presetTopics.map((t) => (
              <button key={t} className="topic-chip" onClick={() => props.onPickTopic(t)}>{t}</button>
            ))}
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <div className="footer-stats">会话 <b>{props.sessionCount}</b> · 消息 <b>{props.msgCount}</b></div>
        <div className="footer-btns">
          <Button type="dashed" size="small" style={{ flex: 1 }} onClick={props.onBackup}>💾 备份</Button>
          <Button type="dashed" size="small" style={{ flex: 1 }} onClick={() => {
            const inp = document.createElement('input');
            inp.type = 'file';
            inp.accept = 'application/json,.json';
            inp.onchange = () => inp.files?.[0] && props.onRestore(inp.files[0]);
            inp.click();
          }}>📂 恢复</Button>
        </div>
        <Button type="default" block size="small" onClick={props.onOpenSettings}>⚙️ 接口与参数设置</Button>
        <div className="footer-theme">
          <Switch
            size="small"
            checked={props.theme === 'dark'}
            onChange={props.onToggleTheme}
            checkedChildren="🌙"
            unCheckedChildren="☀️"
          />
        </div>
      </div>
    </aside>
  );
}
