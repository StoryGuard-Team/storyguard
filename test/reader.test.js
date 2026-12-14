const test = require('node:test');
const assert = require('node:assert/strict');
const { splitChapters, paragraphs, setProgress, requestFor, validSource, progress } = require('../reader');
const { prepare, analyze } = require('../analysis');

function book() {
  const chapters = splitChapters('第一章 夜雨\r\n顾舟看见了灯塔。\r\n\r\n第二章 潮汐\r\n海面平静。\r\n沈遥说海水退去三米。\r\n第三章 秘密\r\n密信出现。', '灯塔.txt');
  return { id: 'a', chapters, current: 0, readThrough: 0, partial: 0 };
}

test('a single newline and a blank line both delimit paragraphs; preserve prefaces', () => {
  assert.equal(book().chapters.length, 3);
  assert.equal(paragraphs(book().chapters[1]).length, 2);
  assert.deepEqual(splitChapters('题记\nChapter 1\n正文', 'a.txt').map(c => c.text), ['题记', '正文']);
  assert.throws(() => splitChapters(' \n', 'empty.txt'));
});

test('opening a chapter does not mark it as read or bypass a gap', () => {
  const b = book();
  b.current = 2;
  setProgress(b, 1);
  assert.deepEqual(requestFor(b, '密信').chapters, []);
  assert.equal(analyze(requestFor(b, '密信')).status, 'insufficient');
});

test('browser trims at the last confirmed paragraph; rewind shrinks the request', () => {
  const b = book();
  setProgress(b, 1);
  b.current = 1;
  setProgress(b, 1);
  assert.deepEqual(progress(b), { chapter: 2, paragraph: 1 });
  assert.doesNotMatch(JSON.stringify(requestFor(b, '海水')), /沈遥|三米|密信|秘密/);
  assert.equal(analyze(requestFor(b, '海水')).status, 'insufficient');
  setProgress(b, 2);
  assert.equal(analyze(requestFor(b, '海水')).evidence[0].paragraph, 2);
  b.current = 0;
  assert.doesNotMatch(JSON.stringify(requestFor(b, '海水')), /沈遥|三米/);
  assert.equal(b.readThrough, 2);
});

test('an explicit rollback clears later progress and disallows future citations', () => {
  const b = book();
  b.readThrough = 3;
  b.current = 1;
  setProgress(b, 1);
  const item = { chapter: 2, paragraph: 2, quote: '海水' };
  assert.equal(validSource(item, b.chapters, progress(b)), false);
  b.current = 2;
  assert.equal(b.readThrough, 1);
  assert.equal(requestFor(b, '海水').max_read_paragraph, 1);
  assert.equal(validSource({ ...item, paragraph: 1, quote: '平静' }, b.chapters, progress(b)), true);
});

test('server independently rejects invalid or conflicting limits', () => {
  const base = { chapters: book().chapters, message: '海水', max_read_chapter: 2 };
  for (const limit of [true, '1', 0.5, -1, 3, null]) {
    assert.throws(() => prepare({ ...base, max_read_paragraph: limit }));
  }
  assert.throws(() => prepare({ ...base, throughChapter: 3 }));
  assert.doesNotMatch(JSON.stringify(prepare({ ...base, max_read_paragraph: 1 })), /沈遥|三米|密信/);
});
