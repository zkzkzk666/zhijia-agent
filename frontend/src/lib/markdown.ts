import { marked } from 'marked';
import hljs from 'highlight.js';
import katex from 'katex';
import 'highlight.js/styles/github.css';
import 'katex/dist/katex.min.css';

let libsReady = false;

export async function loadMarkdownLibs(): Promise<void> {
  if (libsReady) return;
  libsReady = true;
  marked.setOptions({
    breaks: true,
    gfm: true,
  });

  // Code highlighting via custom renderer (marked v15 removed `highlight` option)
  const renderer = new marked.Renderer();
  renderer.code = ({ text, lang }) => {
    const language = (lang || '').split(/\s+/)[0];
    let out = text;
    try {
      if (language && hljs.getLanguage(language)) {
        out = hljs.highlight(text, { language }).value;
      } else {
        out = hljs.highlightAuto(text).value;
      }
    } catch {
      out = text;
    }
    return `<pre><code class="hljs language-${language || 'plaintext'}">${out}</code></pre>`;
  };
  marked.use({ renderer });
}

export function renderMarkdown(text: string): string {
  if (!libsReady) loadMarkdownLibs();
  let html = marked.parse(text || '') as string;
  // KaTeX block: $$...$$
  html = html.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr) => {
    try { return katex.renderToString(expr, { displayMode: true, throwOnError: false }); } catch { return _m; }
  });
  // KaTeX inline: $...$
  html = html.replace(/(?<!\$)\$([^$\n]{1,80})\$/g, (_m, expr) => {
    try { return katex.renderToString(expr, { displayMode: false, throwOnError: false }); } catch { return _m; }
  });
  return html;
}

export function renderBubbleHTML(text: string, streaming: boolean): string {
  const html = renderMarkdown(text || '');
  return html + (streaming ? '<span class="cursor">▍</span>' : '');
}
