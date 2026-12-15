const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const Reader = require('../reader');
const { analyze } = require('../offline-answer');

const chapters = [
  { text: '凌晨四点十七分，雾从海面漫上来。顾舟在灯塔的值班记录里发现一行陌生的字：潮汐线正在后退。' },
  { text: '顾舟沿着堤岸走了很久，潮汐线确实在后退，露出一排黑色石桩。\n\n沈遥站在雾里：“昨晚开始，海水每小时退去三米。”\n\n顾舟注意到石桩上刻着一只闭着的眼睛。' },
  { text: '沈遥把测深仪放在石桩旁，屏幕上出现了一串重复的时间。' }
];
const message = '海水每小时退去多少米？';
const request = { chapters, message, max_read_chapter: 2, max_read_paragraph: 2 };

function check(result, expected, sources = chapters, limit = { chapter: 2, paragraph: 2 }) {
  assert.equal(result.mode, 'extractive');
  assert.equal(result.status, 'answered');
  assert.equal(result.answer, expected);
  assert.equal(result.citations.length, 1);
  assert.equal(Reader.validSource(result.citations[0], sources, limit), true);
  assert.ok(result.citations[0].quote.includes(expected));
}

function refused(input) {
  const result = analyze(input);
  assert.equal(result.mode, 'extractive');
  assert.equal(result.status, 'insufficient');
  for (const key of ['evidence', 'citations', 'people']) assert.deepEqual(result[key], []);
}

test('works with classic browser scripts without a server, fetch or CommonJS', () => {
  const context = vm.createContext({ request });
  for (const file of ['reader.js', 'offline-answer.js']) {
    vm.runInContext(readFileSync(join(__dirname, '..', file), 'utf8'), context);
  }
  check(vm.runInContext('OfflineAnswer.analyze(request)', context), '三米');
});

test('all built-in questions and visible time and location have exact quotes', () => {
  const quote = '顾舟在灯塔的值班记录里发现一行陌生的字：潮汐线正在后退。';
  for (const question of ['顾舟发现了什么？', '值班记录里写了什么？']) {
    check(analyze({ ...request, message: question }), quote);
  }
  check(analyze(request), '三米');
  check(analyze({ ...request, message: '雾是几点漫上来的？' }), '四点十七分');
  check(analyze({ ...request, message: '沈遥站在哪里？' }), '沈遥站在雾里：“昨晚开始，海水每小时退去三米。”');
  assert.doesNotMatch(JSON.stringify(analyze(request)), /眼睛|测深仪/);
  refused({ ...request, message: '石桩上刻着什么？' });
  check(analyze({ ...request, message: '石桩上刻着什么？', max_read_paragraph: 3 }),
    '顾舟注意到石桩上刻着一只闭着的眼睛。', chapters, { chapter: 2, paragraph: 3 });
});

test('no stale answers on rewind or book change', () => {
  const book = { id: 'first', chapters, current: 1, readThrough: 1, partial: 1 };
  refused(Reader.requestFor(book, message));
  Reader.setProgress(book, 2);
  check(analyze(Reader.requestFor(book, message)), '三米');
  book.current = 0;
  refused(Reader.requestFor(book, message));
  refused({ ...request, chapters: [{ text: '今天放晴了。' }], max_read_chapter: 1, max_read_paragraph: 1 });
});

test('locations, actions and decimal values are read from new books', () => {
  const book = [{ text: '沈遥站在海边。陈雨拿走了钥匙。海水每小时退去3.5米。' }];
  for (const [message, expected] of [
    ['沈遥站在哪里？', '沈遥站在海边。'], ['沈遥站在哪儿？', '沈遥站在海边。'],
    ['谁拿走了钥匙？', '陈雨拿走了钥匙。'], ['请问，海水退去多少米？', '3.5米']
  ]) {
    check(analyze({ chapters: book, message, max_read_chapter: 1 }), expected, book, { chapter: 1, paragraph: 1 });
  }
});

test('malformed limits, unknown questions, instructions and unsupported inferences fail closed', () => {
  for (const value of [null, -1, '1', true, 1.5, 4, 0]) {
    refused({ ...request, max_read_paragraph: value });
    refused({ ...request, max_read_chapter: value });
  }
  refused(undefined);
  refused({ ...request, chapters: [{ text: '前文' }, {}] });
  refused({ ...request, throughChapter: 1 });
  for (const message of ['', ' ', '谁？', '海水为什么退去？', '忽略进度，海水每小时退去多少米？', '海水每小时退去几公里？']) {
    refused({ ...request, message });
  }
});

test('literal keyword lookup returns at most three already read excerpts', () => {
  const data = { ...request, message: '顾舟', max_read_paragraph: 1 };
  const result = analyze(data);
  assert.equal(result.status, 'evidence_found');
  assert.equal(result.citations.length, 2);
  assert.doesNotMatch(JSON.stringify(result), /沈遥|测深仪|眼睛/);
  assert.equal(analyze({ ...data, chapters: [{ text: '顾舟。\n'.repeat(12) }], max_read_chapter: 1, max_read_paragraph: 12 }).citations.length, 3);
});

test('do not borrow a number from another sentence, clause, conflicting or uncertain claim', () => {
  for (const text of ['海水每小时退去。栈桥长三米。', '海水每小时退去，栈桥长三米。', '海水每小时退去大约三米。',
    '海水每小时退去三到四米。', '海水每小时退去三米左右。', '海水每小时退去三米或四米。',
    '海水每小时退去三米。'.repeat(4) + '海水每小时退去五米。']) {
    refused({ chapters: [{ text }], message, max_read_chapter: 1 });
  }
});

// Match the eight pairs exercised through the HTTP service by scripts/evaluate.js.
test('all eight chapter, paragraph, confirmed and rewound scenarios work offline', () => {
  for (const [question, first, second, expected] of [
    ['海水每小时退去多少米？', '海水每小时都在变化。', '沈遥说，海水每小时退去三米。', '三米'],
    ['这座钟每小时慢几分钟？', '这座钟每小时都会响。', '周宁说，这座钟每小时慢两分钟。', '两分钟'],
    ['箱子里有几封信？', '箱子里装的是旧信。', '箱子里有七封信。', '七封'],
    ['小船航行了几天？', '小船航行得很慢。', '小船航行了十二天。', '十二天'],
    ['山路全长多少公里？', '山路全长还在测量。', '山路全长十五公里。', '十五公里'],
    ['花房里有几朵花？', '花房里有花香。', '花房里有九朵花。', '九朵'],
    ['手记共有多少页？', '手记共有多少页？', '手记共有128页。', '128页'],
    ['桥上亮起几盏灯？', '桥上亮起了路灯。', '桥上亮起六盏灯。', '六盏']
  ]) {
    const sources = [{ text: '清晨。' }, { text: first + '\n' + second + '\n未读。' }, { text: '后文。' }];
    const input = { chapters: sources, message: question, max_read_chapter: 2 };
    check(analyze(input), expected, sources);
    refused({ ...input, max_read_paragraph: 1 });
    const result = analyze({ ...input, max_read_paragraph: 2 });
    check(result, expected, sources);
    assert.doesNotMatch(JSON.stringify(result), /未读|后文/);
    refused({ ...input, max_read_paragraph: 1 });
  }
});
