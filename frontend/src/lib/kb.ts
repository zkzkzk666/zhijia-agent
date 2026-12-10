import { KbFile } from '../types';

export function chunkText(text: string): string[] {
  const paras = text.split(/\r?\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + p).length > 800 && cur) {
      chunks.push(cur);
      cur = p;
    } else {
      cur = cur ? cur + '\n' + p : p;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function kbTokenize(s: string): Set<string> {
  const words = String(s).toLowerCase().match(/[a-z0-9_]+/g) || [];
  const cjk = String(s).match(/[\u4e00-\u9fa5]/g) || [];
  return new Set([...words, ...cjk]);
}

const kbTokenCache = new Map<string, Set<string>>();
const KB_CACHE_LIMIT = 2000;
function kbTokensFor(chunk: string): Set<string> {
  let t = kbTokenCache.get(chunk);
  if (!t) {
    t = kbTokenize(chunk);
    kbTokenCache.set(chunk, t);
    if (kbTokenCache.size > KB_CACHE_LIMIT) {
      kbTokenCache.delete(kbTokenCache.keys().next().value!);
    }
  }
  return t;
}

export interface KbHit { file: string; score: number; chunk: string }

export function kbSearch(kb: KbFile[], query: string, topK: number): KbHit[] {
  const tokens = kbTokenize(query);
  if (!tokens.size) return [];
  const scored: KbHit[] = [];
  kb.forEach((file) => {
    if (!file.enabled) return;
    (file.chunks || []).forEach((chunk) => {
      const ct = kbTokensFor(chunk);
      let score = 0;
      tokens.forEach((t) => { if (ct.has(t)) score++; });
      if (score > 0) scored.push({ file: file.name, score, chunk });
    });
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export function kbContextFor(kb: KbFile[], query: string, topK: number): string {
  const hits = kbSearch(kb, query, topK);
  if (!hits.length) return '';
  const lines = hits.map((h, i) => `【来源${i + 1}：${h.file}】\n${h.chunk}`);
  return '\n\n=== 以下为知识库检索到的相关片段，请优先依据它们回答 ===\n' + lines.join('\n\n---\n\n');
}
