import { useEffect, useState } from 'react';
import { Button, Input, Modal } from 'animal-island-ui-tailwind';
import { CustomTemplate } from '../types';
import { uid } from '../lib/storage';

interface TemplateModalProps {
  open: boolean;
  onClose: () => void;
  customTemplates: CustomTemplate[];
  setCustomTemplates: (fn: (t: CustomTemplate[]) => CustomTemplate[]) => void;
}

export default function TemplateModal(props: TemplateModalProps) {
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');

  useEffect(() => {
    if (props.open) { setName(''); setPrompt(''); }
  }, [props.open]);

  const add = () => {
    if (!name.trim() || !prompt.trim()) return;
    props.setCustomTemplates((prev) => [...prev, { id: uid('ct'), name: name.trim(), prompt: prompt.trim() }]);
    setName('');
    setPrompt('');
  };

  return (
    <Modal open={props.open} title="自定义提示词库" onClose={props.onClose} typewriter={false}
      footer={<Button type="primary" onClick={add}>保存为新模板</Button>}>
      <label>模板名称</label>
      <Input placeholder="例如：MIL 评审 / 接管分析" value={name} onChange={(e) => setName(e.target.value)} />
      <label>模板内容（提示词）</label>
      <textarea rows={6} placeholder="粘贴你的自定义 prompt…" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      <label>已保存的模板</label>
      <div className="tmpl-list">
        {!props.customTemplates.length && <p className="hint">暂无自定义模板</p>}
        {props.customTemplates.map((t, i) => (
          <div className="kb-item" key={t.id}>
            <span className="kb-name">⭐ {t.name}</span>
            <button className="mini danger" onClick={() => {
              if (confirm(`删除模板「${t.name}」？`)) {
                props.setCustomTemplates((prev) => prev.filter((_, idx) => idx !== i));
              }
            }}>🗑</button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
