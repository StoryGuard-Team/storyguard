const STOP = new Set(['what', 'why', 'how', 'when', 'where', 'chapter', 'about', 'the', 'is', 'are', 'was', 'were', 'who', 'did', 'does']);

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
  if (!Number.isInteger(maxReadChapter) || maxReadChapter < 1 || maxReadChapter > chapters.length) throw new Error('Invalid reading progress');
  const passages = [];
  for (let i = 0; i < maxReadChapter; i++) {
    const chapter = chapters[i];
    if (!chapter || typeof chapter.text !== 'string') throw new Error('Invalid chapter content');
    const paragraphs = chapter.text.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    const limit = i === maxReadChapter - 1 && Number.isInteger(maxReadParagraph) ? Math.max(0, Math.min(maxReadParagraph, paragraphs.length)) : paragraphs.length;
    for (let j = 0; j < limit; j++) passages.push({ chapter: i + 1, paragraph: j + 1, title: String(chapter.title || `_${i + 1}_`), text: paragraphs[j] });
  }
  return passages;
}

function retrieve(question, passages, limit = 3) {
  const terms = tokenize(question);
  return passages.map(p => ({ ...p, matched: terms.filter(term => p.text.toLowerCase().includes(term)) }))
    .filter(p => p.matched.length >= Math.max(Math.min(2, terms.length), Math.ceil(terms.length * 0.75)))
    .map(p => ({ ...p, score: p.matched.reduce((n, term) => n + term.length, 0) })).sort((a, b) => b.score - a.score || a.chapter - b.chapter || a.paragraph - b.paragraph)
    .slice(0, limit).map(({ score, matched, ...p }) => p);
}

function analyze(input) {
  if (!input || typeof input.message !== 'string' || !input.message.trim() || input.message.length > 2000) throw new Error('Enter a question of 1 to 2000 characters');
  if (!Array.isArray(input.chapters) || !input.chapters.length || input.chapters.length > 500) throw new Error('Invalid chapters');
  const visible = visiblePassages(input.chapters, input.max_read_chapter, input.max_read_paragraph);
  const evidence = retrieve(input.message, visible);
  if (!evidence.length) return { mode: 'evidence', answer: 'No supporting passage was found within the reading progress.', evidence: [], status: 'insufficient' };
  return { mode: 'evidence', answer: `Found ${evidence.length} relevant passage(s) within the reading progress. Check the source before drawing conclusions.`, evidence, status: 'evidence_found' };
}

module.exports = { tokenize, visiblePassages, retrieve, analyze };
