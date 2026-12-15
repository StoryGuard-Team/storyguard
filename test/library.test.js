const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const Reader = require('../reader');

const source = fs.readFileSync(path.resolve(__dirname, '../library.js'), 'utf8');
const sample = { id: 'sample-lighthouse', name: '示例', chapters: [{ title: '示例一', text: '原文。' }] };
const text = '第一章 雨\n秘密线索一。\n第二章 灯\n线索二。\n最后一句。';
const file = () => new File([text], '私人书名.txt');
const v1 = 'storyguard-library-v1';
const v2 = 'storyguard-reader-v2';

// Each open loads the browser module in a new realm, with the same storage
// across reloads. Failures can be injected at transaction commit time.
function storage() {
  const rows = new Map(), settings = new Map();
  const database = {
    transaction() {
      const tx = { objectStore: () => ({
        getAll: () => ({ result: structuredClone([...rows.values()]) }),
        put: book => { rows.set(book.id, structuredClone(book)); return {}; },
        delete: id => {
          if (database.failDelete) tx.error = new Error('aborted');
          else rows.delete(id);
          return {};
        }
      }) };
      queueMicrotask(() => tx.error ? tx.onabort() : tx.oncomplete());
      return tx;
    }
  };
  const indexedDB = { open() {
    const req = { result: database };
    queueMicrotask(() => req.onsuccess());
    return req;
  } };
  const localStorage = {
    getItem: k => settings.get(k) ?? null,
    setItem: (k, v) => settings.set(k, v),
    removeItem: k => settings.delete(k)
  };
  return { settings, rows, database, indexedDB, localStorage };
}

async function open({ indexedDB, localStorage, window = {} } = {}) {
  const lib = vm.runInNewContext(source + '\nLibrary', {
    crypto: webcrypto, Reader, TextEncoder, TextDecoder, indexedDB, localStorage, window
  });
  await lib.open(sample);
  return lib;
}

test('progress follows the text across renames and reloads without exposing book data', async () => {
  const original = await open();
  await original.add(file());
  Object.assign(original.book, { current: 0, readThrough: 1, partial: 1,
    clues: [{ chapter: 2, paragraph: 1, quote: '秘密' }] });
  const backup = original.exportProgress();
  assert.doesNotMatch(backup, /秘密|私人书名|线索|quote/);
  const disk = storage();
  const lib = await open(disk);
  await lib.add(new File([text], '改名.txt'));
  assert.equal(lib.restoreProgress(backup), true);
  const loaded = await open(disk);
  assert.equal(loaded.exportProgress(), backup);
  assert.equal(loaded.book.name, '改名');
  assert.equal(Reader.progress(loaded.book).chapter, 1);
  assert.equal(loaded.book.clues[0].chapter, 2);
});

test('mismatched, oversized, malformed or out-of-bounds backups do not change the book', async () => {
  const lib = await open();
  const different = lib.exportProgress();
  await lib.add(file());
  const backup = lib.exportProgress();
  const valid = JSON.parse(backup);
  const coord = { chapter: 2, paragraph: 1 };
  for (const patch of [{ version: 2 }, { readThrough: -1 }, { current: 2 }, { current: true },
    { readThrough: 1, partial: 2 }, { readThrough: 2, partial: 1 }, { clues: [coord, coord] },
    { clues: [null] }, { clues: [{ ...coord, chapter: 3 }] }, { clues: [{ ...coord, paragraph: 3 }] }]) {
    assert.throws(() => lib.restoreProgress(JSON.stringify({ ...valid, ...patch })));
  }
  for (const invalid of [different, '{}', 'null', '{', ' '.repeat(65537)]) {
    assert.throws(() => lib.restoreProgress(invalid));
  }
  assert.equal(lib.exportProgress(), backup);
  await lib.add(new File([text + '另一版'], '私人书名.txt'));
  assert.throws(() => lib.restoreProgress(backup), /不匹配/);
});

test('removed v1 books stay removed after reload, including old progress; failed deletion rolls back', async () => {
  const disk = storage();
  const former = await open();
  await former.add(file());
  const { id } = former.book;
  const old = JSON.stringify({ activeId: id, books: [sample, former.book] });
  const oldPage = 'storyguard-progress:' + id.slice(5, 29);
  disk.settings.set(v1, old);
  disk.settings.set(oldPage, '1');
  const lib = await open(disk);
  lib.save();
  await assert.rejects(lib.remove(sample.id), /示例/);
  await assert.rejects(lib.remove('not-imported'), /没有/);
  disk.database.failDelete = true;
  await assert.rejects(lib.remove(id), /仍保留/);
  assert.equal(lib.book.id, id);
  assert.equal(disk.settings.get(v1), old);
  assert.ok(disk.rows.has(id));
  disk.database.failDelete = false;
  await lib.remove(id);
  assert.equal(lib.book.id, sample.id);
  assert.ok(!disk.rows.has(id) && !disk.settings.has(oldPage));
  assert.ok(!Object.hasOwn(JSON.parse(disk.settings.get(v2)).positions, id));
  const reload = await open(disk);
  assert.equal(reload.books.length, 1);
  await reload.add(file());
  assert.equal(reload.book.current, 0);
});

test('temporary imports support restore and removal even if both storage APIs are blocked', async () => {
  const lib = await open();
  await lib.add(file());
  const backup = lib.exportProgress();
  lib.book.readThrough = 1;
  assert.equal(lib.restoreProgress(backup), false);
  assert.equal(lib.book.readThrough, 0);
  await lib.remove(lib.book.id);
  assert.equal(lib.books.length, 1);
});

test('blocked IndexedDB does not discard positions of unavailable books', async () => {
  const disk = storage();
  const lib = await open(disk);
  await lib.add(file());
  lib.book.readThrough = 1;
  lib.save();
  const temporary = await open({ localStorage: disk.localStorage });
  assert.equal(temporary.save(), false);
  const loaded = await open(disk);
  loaded.select(lib.book.id);
  assert.equal(loaded.book.readThrough, 1);
});

test('UTF-16 text with either byte order and the UTF-8 version identify the same book', async () => {
  const lib = await open();
  await lib.add(file());
  const id = lib.book.id;
  const bytes = Buffer.from('\ufeff' + text, 'utf16le');
  await lib.add(new File([bytes], '简体.txt'));
  await lib.add(new File([bytes.swap16()], '繁体.TXT'));
  assert.equal(lib.books.length, 2);
  assert.equal(lib.book.id, id);
  await assert.rejects(lib.add(new File(['bad'], 'wrong.docx')), /TXT/);
  await assert.rejects(lib.add(new File([], 'empty.txt')), /空/);
});

test('offline PDF hook supports text and reports scanned, protected or broken files', async () => {
  const pdf = new File(['test'], '文档.pdf');
  const window = {};
  const lib = await open({ window });
  let count = 0;
  for (const [content, error] of [['', /OCR/], [new Error('invalid'), /完整/],
    [{ name: 'PasswordException' }, /密码/], ['可以阅读。', null]]) {
    window.StoryGuardPDF = async () => ({ getDocument: () => ({
      destroy: async () => { count++; },
      promise: Promise.resolve({ numPages: 1, getPage: async () => {
        if (typeof content !== 'string') throw content;
        return { getTextContent: async () => ({ items: [{ str: content }] }), cleanup() {} };
      } })
    }) });
    if (error) await assert.rejects(lib.add(pdf), error);
    else await lib.add(pdf);
  }
  assert.equal(count, 4);
  assert.equal(lib.books.length, 2);
  assert.equal(lib.book.chapters[0].text, '可以阅读。');
});
