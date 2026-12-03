const STOP = new Set(['什么','怎么','为什么','是否','有没有','目前','已经','这个','那个','可以','请问','一下','关于','内容','章节']);

function tokenize(text) {
  const words = String(text).toLowerCase().match(/[\p{Script=Han}]{2,}|[a-z0-9]{2,}/gu) || [];
  const terms = new Set();
  for (const word of words) {
    if (STOP.has(word)) continue;
    terms.add(word);
    if (/^[\p{Script=Han}]+$/u.test(word)) {
      for (let i = 0; i < word.length - 1; i++) {
        const pair = word.slice(i, i + 2);
        if (!STOP.has(pair)) terms.add(pair);
      }
    }
  }
  return [...terms];
}

function visiblePassages(chapters, maxReadChapter, maxReadParagraph) {
  if (!Number.isInteger(maxReadChapter) || maxReadChapter < 1 || maxReadChapter > chapters.length) throw new Error('阅读进度无效');
  const passages = [];
  for (let i = 0; i < maxReadChapter; i++) {
    const chapter = chapters[i];
    if (!chapter || typeof chapter.text !== 'string') throw new Error('章节内容无效');
    const paragraphs = chapter.text.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    const limit = i === maxReadChapter - 1 && Number.isInteger(maxReadParagraph) ? Math.max(0, Math.min(maxReadParagraph, paragraphs.length)) : paragraphs.length;
    for (let j = 0; j < limit; j++) passages.push({ chapter: i + 1, paragraph: j + 1, title: String(chapter.title || `第${i + 1}章`), text: paragraphs[j] });
  }
  return passages;
}

function retrieve(question, passages, limit = 3) {
  const terms = tokenize(question);
  return passages.map(p => ({ ...p, score: terms.reduce((n, term) => n + (p.text.toLowerCase().includes(term) ? term.length : 0), 0) }))
    .filter(p => p.score > 0).sort((a, b) => b.score - a.score || a.chapter - b.chapter || a.paragraph - b.paragraph)
    .slice(0, limit).map(({ score, ...p }) => p);
}

function analyze(input) {
  if (!input || typeof input.message !== 'string' || !input.message.trim() || input.message.length > 2000) throw new Error('请输入 1–2000 字的问题');
  if (!Array.isArray(input.chapters) || !input.chapters.length || input.chapters.length > 500) throw new Error('请提供有效章节');
  const visible = visiblePassages(input.chapters, input.max_read_chapter, input.max_read_paragraph);
  const evidence = retrieve(input.message, visible);
  if (!evidence.length) return { mode: 'evidence', answer: '在已读范围内没有找到能支持这个问题的原文，暂时无法确认。', evidence: [], status: 'insufficient' };
  return { mode: 'evidence', answer: `已读原文中找到 ${evidence.length} 处相关片段。请查看下方引用；这些片段只能证明原文所述内容，不能据此推断尚未揭晓的情节。`, evidence, status: 'evidence_found' };
}

module.exports = { tokenize, visiblePassages, retrieve, analyze };
