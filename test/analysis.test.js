const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze, visiblePassages } = require('../analysis');

const chapters = [
  { title: '第一章', text: '林舟看见姐姐把钥匙放进抽屉。\n\n他没有触碰钥匙。' },
  { title: '第二章', text: '陈雨拿走了钥匙。' }
];

test('future chapter never appears in evidence', () => {
  const result = analyze({ message: '谁拿走了钥匙？', max_read_chapter: 1, chapters });
  assert.ok(result.evidence.every(p => p.chapter <= 1));
  assert.ok(!JSON.stringify(result).includes('陈雨'));
});

test('paragraph limit hides unread part of current chapter', () => {
  const result = visiblePassages(chapters, 1, 1);
  assert.deepEqual(result.map(p => p.paragraph), [1]);
});

test('no lexical evidence means no invented answer', () => {
  const result = analyze({ message: '飞船什么时候起飞？', max_read_chapter: 1, chapters });
  assert.equal(result.status, 'insufficient');
  assert.deepEqual(result.evidence, []);
});

test('progress cannot exceed available chapters', () => {
  assert.throws(() => analyze({ message: '钥匙', max_read_chapter: 3, chapters }), /阅读进度无效/);
});
