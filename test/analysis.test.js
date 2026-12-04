const test = require('node:test');
const assert = require('node:assert/strict');
const { analyze, visiblePassages } = require('../analysis');

const chapters = [
  { title: 'Chapter 1', text: 'Mira hid the brass key beneath the blue lantern.\n\nShe did not tell the captain.' },
  { title: 'Chapter 2', text: 'Mira gave the brass key to the captain.' }
];

test('future chapter never appears in evidence', () => {
  const result = analyze({ message: 'Where is the brass key?', max_read_chapter: 1, chapters });
  assert.ok(result.evidence.every(p => p.chapter <= 1));
  assert.ok(!JSON.stringify(result).includes('gave the brass key'));
});

test('paragraph limit hides unread part of current chapter', () => {
  const result = visiblePassages(chapters, 1, 1);
  assert.deepEqual(result.map(p => p.paragraph), [1]);
});

test('no lexical evidence means no invented answer', () => {
  const result = analyze({ message: 'Where is the spaceship?', max_read_chapter: 1, chapters });
  assert.equal(result.status, 'insufficient');
  assert.deepEqual(result.evidence, []);
});

test('progress cannot exceed available chapters', () => {
  assert.throws(() => analyze({ message: 'key', max_read_chapter: 3, chapters }), /Invalid reading progress/);
});

test('a shared object does not justify an answer about unread events', () => {
  const story = [
    { title: 'Chapter 1', text: 'Nora found the copper compass in the attic.' },
    { title: 'Chapter 2', text: 'A stranger took the compass aboard the ferry.' }
  ];
  const result = analyze({ message: 'Who took the compass aboard the ferry?', max_read_chapter: 1, chapters: story });
  assert.equal(result.status, 'insufficient');
  assert.deepEqual(result.evidence, []);
});
