const { paragraphs } = require('./reader');
const STOP = new Set('什么 怎么 为什么 是否 有没有 目前 已经 这个 那个 可以 请问 一下 关于 内容 章节 多少 哪里 时候'.split(' '));

class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function questionOf(input) {
  if (typeof input?.message !== 'string' || !input.message.trim() || input.message.length > 2000) {
    throw new InputError('请输入 1–2000 字的问题。');
  }
  return input.message.trim();
}

function tokenize(text) {
  const terms = new Set();
  for (const word of text.toLowerCase().match(/[\u3400-\u9fff]{2,}|[a-z0-9]{2,}/gu) || []) {
    if (STOP.has(word)) continue;
    terms.add(word);
    if (/^[\u3400-\u9fff]/u.test(word)) {
      for (let i = 0; i < word.length - 1; i++) {
        const pair = word.slice(i, i + 2);
        if (!STOP.has(pair)) terms.add(pair);
      }
    }
  }
  return [...terms];
}

function visiblePassages(chapters, maxChapter, maxParagraph) {
  if (!Array.isArray(chapters) || chapters.length > 10000 || !Number.isInteger(maxChapter) ||
      maxChapter < 0 || maxChapter > chapters.length ||
      (maxParagraph !== undefined && (!Number.isInteger(maxParagraph) || maxParagraph < 0 ||
        (!maxChapter && maxParagraph !== 0)))) {
    throw new InputError('阅读进度无效。');
  }
  const passages = [];
  for (let i = 0; i < maxChapter; i++) {
    if (typeof chapters[i]?.text !== 'string') throw new InputError('章节内容无效。');
    const parts = paragraphs(chapters[i]);
    const count = i + 1 === maxChapter && maxParagraph !== undefined ? maxParagraph : parts.length;
    if (!parts.length || count > parts.length) throw new InputError('段落进度无效。');
    if (passages.length + count > 100000) throw new InputError('已读段落超过十万段，请分卷导入。', 413);
    for (let j = 0; j < count; j++) {
      passages.push({ chapter: i + 1, paragraph: j + 1, text: parts[j] });
    }
  }
  return passages;
}

function prepare(input) {
  const message = questionOf(input);
  const { chapters, throughChapter, max_read_chapter: maxChapter, max_read_paragraph: maxParagraph } = input;
  if (throughChapter !== undefined && (throughChapter !== chapters?.length ||
      (maxChapter !== undefined && throughChapter !== maxChapter))) {
    throw new InputError('已读章节与提交范围不符。');
  }
  if (chapters === undefined && throughChapter === undefined && maxChapter === undefined &&
      maxParagraph === undefined) return { message, passages: [] };
  return { message, passages: visiblePassages(chapters, maxChapter ?? throughChapter, maxParagraph) };
}

// Compatibility for the original FastAPI reader. Rebuild each row so unknown fields
// and unread text cannot escape to the retrieval service or a model.
function preparePassages(input) {
  const message = questionOf(input);
  const { chapter, paragraph, passages } = input;
  const positive = n => Number.isSafeInteger(n) && n > 0;
  if (!positive(chapter) || !positive(paragraph) || !Array.isArray(passages) || passages.length > 100000) {
    throw new InputError('章节或段落无效。', 422);
  }
  const seen = new Set();
  const visible = [];
  for (const p of passages) {
    if (!positive(p?.chapter) || !positive(p?.paragraph) || typeof p.text !== 'string' || !p.text.trim()) {
      throw new InputError('原文段落无效。', 422);
    }
    if (p.chapter > chapter || (p.chapter === chapter && p.paragraph > paragraph)) continue;
    const key = p.chapter + ':' + p.paragraph;
    if (seen.has(key)) throw new InputError('段落编号重复。', 422);
    seen.add(key);
    visible.push({ chapter: p.chapter, paragraph: p.paragraph, text: p.text });
  }
  return { message, passages: visible };
}

function retrieve(question, passages) {
  const terms = tokenize(question);
  if (!terms.length) return [];
  const best = [];
  for (const passage of passages) {
    const body = passage.text.toLowerCase();
    const score = terms.reduce((n, term) => n + (body.includes(term) ? term.length : 0), 0);
    if (!score) continue;
    best.push({ passage, score });
    best.sort((a, b) => b.score - a.score || a.passage.chapter - b.passage.chapter ||
      a.passage.paragraph - b.passage.paragraph);
    if (best.length > 3) best.pop();
  }
  return best.map(item => item.passage);
}

function resultFor(evidence, mode = 'evidence') {
  return {
    mode, status: evidence.length ? 'evidence_found' : 'insufficient',
    answer: evidence.length ? `找到 ${evidence.length} 处相关原文，点击引用可以回到对应段落。`
      : '目前我们还不知道。已读范围内没有找到足够的依据。',
    evidence, people: [],
    citations: evidence.map(({ chapter, paragraph, text }) => ({ chapter, paragraph, quote: text }))
  };
}

function analyze(input) {
  const { message, passages } = prepare(input);
  return resultFor(retrieve(message, passages));
}

module.exports = { InputError, tokenize, visiblePassages, prepare, preparePassages, retrieve, resultFor, analyze };
