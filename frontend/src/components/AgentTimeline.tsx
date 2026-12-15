import { useState } from 'react';
import { AgentTrace } from '../types';
import { renderMarkdown } from '../lib/markdown';

interface AgentTimelineProps {
  trace: AgentTrace;
}

const PHASE_LABELS: Record<string, string> = {
  plan: '📋 规划任务',
  execute: '🤖 专家执行',
  reflect: '🔍 评审检查',
  synthesize: '✍️ 综合答案',
};

export default function AgentTimeline({ trace }: AgentTimelineProps) {
  const [openSteps, setOpenSteps] = useState<Record<number, boolean>>({});

  const toggle = (id: number) => setOpenSteps((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <div className="agent-timeline">
      {/* 计划 */}
      {trace.plan.length > 0 && (
        <div className="agent-section">
          <div className="agent-section-title">{PHASE_LABELS.plan}</div>
          <div className="agent-plan">
            {trace.plan.map((step) => (
              <div className="agent-plan-item" key={step.id}>
                <span className="agent-plan-icon">{step.icon}</span>
                <span className="agent-plan-name">{step.name}</span>
                <span className="agent-plan-task">{step.task}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 专家执行 */}
      {trace.outputs.length > 0 && (
        <div className="agent-section">
          <div className="agent-section-title">{PHASE_LABELS.execute}</div>
          <div className="agent-steps">
            {trace.outputs.map((out) => {
              const tools = trace.tools.filter((t) => t.stepId === out.stepId);
              const open = !!openSteps[out.stepId];
              return (
                <div className="agent-step" key={out.stepId}>
                  <div className="agent-step-head" onClick={() => toggle(out.stepId)}>
                    <span className="agent-plan-icon">{out.icon}</span>
                    <span className="agent-step-name">{out.name}</span>
                    <span className="agent-step-toggle">{open ? '▾' : '▸'}</span>
                  </div>
                  {tools.length > 0 && (
                    <div className="agent-tools">
                      {tools.map((t, i) => (
                        <div className="agent-tool" key={i}>
                          <span className={`agent-tool-badge ${t.ok ? 'ok' : 'fail'}`}>
                            {t.ok ? '✓' : '✗'} {t.name}
                          </span>
                          <span className="agent-tool-args">{JSON.stringify(t.args)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {open && (
                    <div
                      className="agent-step-body"
                      dangerouslySetInnerHTML={{ __html: renderMarkdown(out.content || '') }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 反思 */}
      {trace.reflection && (
        <div className="agent-section">
          <div className="agent-section-title">{PHASE_LABELS.reflect}</div>
          <div className="agent-reflection">{trace.reflection}</div>
        </div>
      )}
    </div>
  );
}
