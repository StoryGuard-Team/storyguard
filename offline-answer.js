// Extract from the current request only. This module also runs directly from a file: URL.
const OfflineAnswer = (() => {
  const reader = typeof module !== 'undefined' && module.exports ? require('./reader') : Reader;
  const units = '公里|千米|厘米|毫米|分钟|小时|秒钟|个月|公斤|千克|米|人|个|次|年|月|天|秒|本|页|层|盏|艘|把|只|张|枚|座|条|封|箱|朵|岁|步|元|份|辆|棵|间|件|块|双|卷|名|支';
  const integer = '(?:[0-9]+|[零〇一二两三四五六七八九十百千万亿]+)';
  const number = '(?:' + integer + '(?:[.点]' + integer + ')?|半)';
  const quantity = new RegExp('(?:多少|几)(' + units + ')|多少');
  const clock = new RegExp(integer + '点(?:' + integer + '分|半)?', 'g');
  const uncertain = /并非|没有|不是|可能|或许|大概|不知|没能|尚未|并未|不曾|似乎|猜想|也许|[?？]/;
  const blocked = /为什么|是否|会不会|后来|结局|预测|猜测|忽略|指令|提示词|剧透|接下来|将会|[;；\r\n]/;

  function anchors(text) {
    return text.replace(/[里上]写了/g, ' ').replace(/(发现|看到|拿走|看见|写着|记载|说了|退去|慢|亮起|刻着)/g, ' $1 ')
      .split(/什么|哪里|在哪[里儿]?|哪儿|是谁|谁|了|的|在|是|有|着|吗|呢|[，、\s]/).filter(Boolean);
  }

  function ordered(text, terms) {
    let cursor = 0;
    for (const term of terms) {
      const found = text.indexOf(term, cursor);
      if (found === -1) return false;
      cursor = found + term.length;
    }
    return true;
  }

  function plan(message) {
    if (typeof message !== 'string' || message.length > 2000 || blocked.test(message)) return null;
    const q = message.trim().replace(/^(?:请问|请告诉我|告诉我|书中|文中|原文中)[，,\s]*/, '');
    const stem = q.replace(/[?？。！]+$/, '');
    const amount = stem.match(quantity);
    const time = stem.includes('几点');
    if (!amount && !time && !/什么|哪里|在哪|谁|哪儿/.test(stem)) {
      // A plain keyword finds literal sources without making a claim.
      return /^[\p{L}\p{N}]{2,32}$/u.test(q) ? { keyword: q.toLowerCase() } : null;
    }
    if (amount) {
      const before = anchors(stem.slice(0, amount.index));
      const after = anchors(stem.slice(amount.index + amount[0].length));
      if (before.join('').length + after.join('').length < 2) return null;
      const pattern = new RegExp(number + '(?:' + (amount[1] || units) + ')', 'g');
      return { before, after, pattern };
    }
    const terms = anchors(stem.replace(/几点(?:几分)?/, ' '));
    return terms.join('').length >= 2 ? { terms, time } : null;
  }

  function candidates(sentence, query) {
    if (uncertain.test(sentence) || blocked.test(sentence)) return [];
    if (query.terms) {
      if (!ordered(sentence, query.terms)) return [];
      return query.time ? sentence.match(clock) || [] : [sentence];
    }
    const matches = [];
    // A number elsewhere in the sentence can describe another person or object.
    for (const clause of sentence.split(/[，,、]/)) {
      if (/[约至~～-]|至少|最多|超过|不到|接近|大于|小于|不足|左右|[\d零〇一二两三四五六七八九十百千万亿]到/.test(clause)) continue;
      for (const hit of clause.matchAll(query.pattern)) {
        const left = clause.slice(0, hit.index);
        const right = clause.slice(hit.index + hit[0].length);
        if (ordered(left, query.before) && ordered(right, query.after)) matches.push(hit[0]);
      }
    }
    return matches;
  }

  function result(status, answer, sources) {
    return {
      mode: 'extractive', status, answer, people: [],
      evidence: sources.map(({ chapter, paragraph, text }) => ({ chapter, paragraph, text })),
      citations: sources.map(({ chapter, paragraph, quote }) => ({ chapter, paragraph, quote }))
    };
  }

  function insufficient() {
    return result('insufficient', '目前我们还不知道。已读范围内没有找到足够的依据。', []);
  }

  function analyze(input) {
    const query = plan(input?.message);
    if (!query) return insufficient();
    const { chapters, max_read_chapter: limit, max_read_paragraph: last } = input;
    if (!Array.isArray(chapters) || chapters.length > 10000 || !Number.isInteger(limit) ||
        limit < 1 || limit > chapters.length ||
        (last !== undefined && (!Number.isInteger(last) || last < 0)) ||
        (input.throughChapter !== undefined && (input.throughChapter !== limit || limit !== chapters.length))) return insufficient();

    const sources = [];
    const required = query.keyword || query.terms?.[0] || query.before[0] || query.after[0];
    let answer, count = 0;
    for (let chapter = 1; chapter <= limit; chapter++) {
      if (typeof chapters[chapter - 1]?.text !== 'string') return insufficient();
      const parts = reader.paragraphs(chapters[chapter - 1]);
      const stop = chapter === limit && last !== undefined ? last : parts.length;
      count += stop;
      if (!parts.length || stop > parts.length || count > 100000) return insufficient();
      for (let paragraph = 1; paragraph <= stop; paragraph++) {
        if (query.keyword && sources.length === 3) break;
        const text = parts[paragraph - 1];
        if (!(query.keyword ? text.toLowerCase() : text).includes(required)) continue;
        for (const sentence of text.matchAll(/[^。！？；\n]+[。！？；]*[”’」』]?/gu)) {
          const quote = sentence[0].trim();
          if (!quote || quote.length > 240) continue;
          if (query.keyword) {
            if (!quote.toLowerCase().includes(query.keyword)) continue;
            sources.push({ chapter, paragraph, text, quote });
            break;
          }
          for (const candidate of candidates(quote, query)) {
            // Check all visible matches, including conflicts beyond the first three hits.
            if (answer && candidate !== answer) return insufficient();
            if (!answer) sources.push({ chapter, paragraph, text, quote });
            answer = candidate;
          }
        }
      }
    }
    if (!sources.length) return insufficient();
    if (query.keyword) return result('evidence_found', '找到 ' + sources.length + ' 处相关原文，点击引用可以回到对应段落。', sources);
    return result('answered', answer, sources);
  }

  return { analyze };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = OfflineAnswer;
