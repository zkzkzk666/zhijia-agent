import { useEffect, useState } from 'react';
import { Button, Input, Modal, Switch, Select, Checkbox } from 'animal-island-ui-tailwind';
import { Settings, Provider } from '../types';
import { STYLE_OPTIONS } from '../lib/templates';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  setSettings: (fn: (s: Settings) => Settings) => void;
  providers: Provider[];
  activeProviderId: string | null;
  setActiveProviderId: (id: string | null) => void;
  setProviders: (fn: (p: Provider[]) => Provider[]) => void;
  setStatusOnline: (v: boolean) => void;
  setStatusText: (v: string) => void;
  serverHasKey: boolean;
}

export default function SettingsModal(props: SettingsModalProps) {
  const [baseUrl, setBaseUrl] = useState(props.settings.baseUrl);
  const [apiKey, setApiKey] = useState(props.settings.apiKey);
  const [model, setModel] = useState(props.settings.model);
  const [temperature, setTemperature] = useState(props.settings.temperature);
  const [topP, setTopP] = useState(props.settings.topP);
  const [maxTokens, setMaxTokens] = useState(props.settings.maxTokens ?? '');
  const [freqPenalty, setFreqPenalty] = useState(props.settings.frequencyPenalty);
  const [presencePenalty, setPresencePenalty] = useState(props.settings.presencePenalty);
  const [kbTopK, setKbTopK] = useState(props.settings.kbTopK);
  const [streamReasoning, setStreamReasoning] = useState(props.settings.streamReasoning);
  const [style, setStyle] = useState(props.settings.style);
  const [systemPrompt, setSystemPrompt] = useState(props.settings.systemPrompt);
  const [providerSel, setProviderSel] = useState<string>(props.activeProviderId || 'manual');

  useEffect(() => {
    if (!props.open) return;
    setBaseUrl(props.settings.baseUrl);
    setApiKey(props.settings.apiKey);
    setModel(props.settings.model);
    setTemperature(props.settings.temperature);
    setTopP(props.settings.topP);
    setMaxTokens(props.settings.maxTokens ?? '');
    setFreqPenalty(props.settings.frequencyPenalty);
    setPresencePenalty(props.settings.presencePenalty);
    setKbTopK(props.settings.kbTopK);
    setStreamReasoning(props.settings.streamReasoning);
    setStyle(props.settings.style);
    setSystemPrompt(props.settings.systemPrompt);
    setProviderSel(props.activeProviderId || 'manual');
  }, [props.open, props.settings, props.activeProviderId]);

  const providerOptions = [
    { key: 'manual', label: '手动配置（临时）' },
    ...props.providers.map((p) => ({ key: p.id, label: `${p.name} — ${p.model}` })),
  ];

  const applyProvider = (id: string) => {
    setProviderSel(id);
    const p = props.providers.find((x) => x.id === id);
    if (p) {
      setBaseUrl(p.baseUrl);
      setApiKey(p.apiKey);
      setModel(p.model);
      props.setActiveProviderId(id);
    }
  };

  const saveProvider = () => {
    const name = prompt('为此接口配置命名，例如：DeepSeek 官方 / 公司网关');
    if (!name) return;
    const p: Provider = { id: 'p' + Date.now(), name, baseUrl, apiKey, model };
    if (!p.baseUrl && !p.apiKey && !p.model) return;
    props.setProviders((prev) => [...prev, p]);
    props.setActiveProviderId(p.id);
    setProviderSel(p.id);
  };

  const delProvider = () => {
    const id = providerSel;
    if (!id || id === 'manual') return;
    const p = props.providers.find((x) => x.id === id);
    if (!p) return;
    if (!confirm(`删除配置「${p.name}」？`)) return;
    props.setProviders((prev) => prev.filter((x) => x.id !== id));
    if (props.activeProviderId === id) props.setActiveProviderId(null);
    setProviderSel('manual');
  };

  const save = () => {
    props.setSettings((prev) => ({
      ...prev,
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      model: model.trim(),
      temperature: parseFloat(String(temperature)) || 0.7,
      topP: parseFloat(String(topP)) || 1,
      maxTokens: maxTokens ? parseInt(String(maxTokens)) : null,
      frequencyPenalty: parseFloat(String(freqPenalty)) || 0,
      presencePenalty: parseFloat(String(presencePenalty)) || 0,
      kbTopK: parseInt(String(kbTopK)) || 3,
      streamReasoning,
      style: style || '',
      systemPrompt: systemPrompt.trim(),
    }));
    const hasKey = !!apiKey.trim();
    props.setStatusOnline(hasKey || props.serverHasKey);
    props.setStatusText(hasKey ? '已连接（浏览器配置）' : props.serverHasKey ? '将使用服务端配置' : '未配置 API Key');
    props.onClose();
  };

  return (
    <Modal open={props.open} title="接口与参数设置" onClose={props.onClose} typewriter={false}
      footer={
        <>
          <Button onClick={props.onClose}>取消</Button>
          <Button type="primary" onClick={save}>保存</Button>
        </>
      }>
      <div className="modal-scroll">
        <label>已保存接口配置</label>
        <div className="provider-bar">
          <Select value={providerSel} options={providerOptions} onChange={applyProvider} />
          <Button type="dashed" size="small" onClick={saveProvider}>＋</Button>
          <Button type="default" danger size="small" onClick={delProvider}>🗑</Button>
        </div>

        <label>Base URL</label>
        <Input placeholder="https://api.openai.com/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        <label>API Key</label>
        <Input type="password" placeholder="sk-..." value={apiKey} onChange={(e) => setApiKey(e.target.value)} allowClear />
        <label>模型</label>
        <Input placeholder="gpt-4o-mini" value={model} onChange={(e) => setModel(e.target.value)} />

        <label>温度（0~2，越高越发散） <span className="slider-value">{Number(temperature).toFixed(1)}</span></label>
        <input type="range" className="slider" min="0" max="2" step="0.1" value={temperature}
          onChange={(e) => setTemperature(parseFloat(e.target.value))} />

        <div className="param-row">
          <div>
            <label>Top-P（0~1） <span className="slider-value">{Number(topP).toFixed(2)}</span></label>
            <input type="range" className="slider" min="0" max="1" step="0.05" value={topP}
              onChange={(e) => setTopP(parseFloat(e.target.value))} />
          </div>
          <div>
            <label>最大输出 Tokens</label>
            <Input type="number" min={1} placeholder="留空不限" value={String(maxTokens)}
              onChange={(e) => setMaxTokens(e.target.value)} />
          </div>
        </div>

        <div className="param-row">
          <div>
            <label>频率惩罚（-2~2） <span className="slider-value">{Number(freqPenalty).toFixed(1)}</span></label>
            <input type="range" className="slider" min="-2" max="2" step="0.1" value={freqPenalty}
              onChange={(e) => setFreqPenalty(parseFloat(e.target.value))} />
          </div>
          <div>
            <label>存在惩罚（-2~2） <span className="slider-value">{Number(presencePenalty).toFixed(1)}</span></label>
            <input type="range" className="slider" min="-2" max="2" step="0.1" value={presencePenalty}
              onChange={(e) => setPresencePenalty(parseFloat(e.target.value))} />
          </div>
        </div>

        <label>知识库注入片段数（每次提问最多注入几段）</label>
        <Input type="number" min={1} max={10} value={String(kbTopK)} onChange={(e) => setKbTopK(parseInt(e.target.value) || 3)} />

        <label className="check-row">
          <input type="checkbox" checked={streamReasoning} onChange={(e) => setStreamReasoning(e.target.checked)} />
          显示思维链（推理过程，DeepSeek-R1 等模型支持）
        </label>

        <label>回复偏好（语气 / 长度）</label>
        <Select value={style} options={STYLE_OPTIONS.map((s) => ({ key: s.value, label: s.label }))} onChange={setStyle} />

        <label>自定义系统提示词（覆盖角色模式）</label>
        <textarea rows={4} placeholder="可粘贴你的专属 prompt…" value={systemPrompt}
          onChange={(e) => setSystemPrompt(e.target.value)} />

        <p className="hint">API Key 仅保存在浏览器本地，留空则使用服务端 .env 配置。</p>
      </div>
    </Modal>
  );
}
