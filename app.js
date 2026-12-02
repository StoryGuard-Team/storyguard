let chapters=[
 {title:'\u7b2c\u4e00\u7ae0\u56de\u58f0',text:'\u51cc\u6668\u56db\u70b9\u5341\u4e03\u5206\uff0c\u96fe\u4ece\u6d77\u9762\u6f2b\u4e0a\u6765\u3002\u987e\u821f\u5728\u706f\u5854\u7684\u503c\u73ed\u8bb0\u5f55\u91cc\u53d1\u73b0\u4e86\u4e00\u884c\u964c\u751f\u7684\u5b57\uff1a\u6f6e\u6c50\u7ebf\u6b63\u5728\u540e\u9000\u3002'},
 {title:'\u7b2c\u4e8c\u7ae0\u6f6e\u6c50\u7ebf',text:'\u987e\u821f\u6cbf\u7740\u5824\u5cb8\u8d70\u4e86\u5f88\u4e45\uff0c\u6f6e\u6c50\u7ebf\u786e\u5b9e\u5728\u540e\u9000\uff0c\u9732\u51fa\u4e00\u6392\u9ed1\u8272\u77f3\u6869\u3002\n\n\u6c88\u9065\u7ad9\u5728\u96fe\u91cc\uff1a\u201c\u6628\u665a\u5f00\u59cb\uff0c\u6d77\u6c34\u6bcf\u5c0f\u65f6\u9000\u53bb\u4e09\u7c73\u3002\u201d\n\n\u987e\u821f\u6ce8\u610f\u5230\u77f3\u6869\u4e0a\u523b\u7740\u4e00\u53ea\u95ed\u7740\u7684\u773c\u775b\u3002'},
 {title:'\u7b2c\u4e09\u7ae0\u65e7\u5f0f\u6d4b\u6df1\u4eea',text:'\u6c88\u9065\u628a\u6d4b\u6df1\u4eea\u653e\u5728\u77f3\u6869\u65c1\uff0c\u5c4f\u5e55\u4e0a\u51fa\u73b0\u4e86\u4e00\u4e32\u91cd\u590d\u7684\u65f6\u95f4\u3002'},
 {title:'\u7b2c\u56db\u7ae0\u84dd\u8272\u4fe1\u53f7',text:'\u4ed6\u4eec\u56de\u5230\u706f\u5854\u65f6\uff0c\u84dd\u5149\u5df2\u7ecf\u79fb\u5230\u4e86\u6d77\u9762\u3002'},
 {title:'\u7b2c\u4e94\u7ae0\u89c2\u6d4b\u7ad9',text:'\u89c2\u6d4b\u7ad9\u7684\u95e8\u6ca1\u6709\u9501\u3002\u5899\u4e0a\u7684\u5730\u56fe\u4fdd\u6301\u7740\u5d2d\u65b0\u7684\u989c\u8272\u3002'},
 {title:'\u7b2c\u516d\u7ae0\u65e0\u4eba\u7684\u8239',text:'\u4e00\u8258\u6ca1\u6709\u7f16\u53f7\u7684\u5c0f\u8239\u505c\u5728\u6e2f\u53e3\u3002'},
 {title:'\u7b2c\u4e03\u7ae0\u6f6e\u58f0',text:'\u6f6e\u6c34\u5f00\u59cb\u56de\u6765\u4e86\u3002\u987e\u821f\u5728\u6f6e\u58f0\u91cc\u542c\u89c1\u81ea\u5df1\u7684\u540d\u5b57\u3002'},
 {title:'\u7b2c\u516b\u7ae0\u706f\u5854\u4e4b\u5916',text:'\u96fe\u6563\u5f00\u65f6\uff0c\u6d77\u9762\u51fa\u73b0\u4e86\u4e00\u6761\u65b0\u7684\u822a\u9053\u3002'}
];
const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'storyguard-library-v1';
const sample = { id: 'sample-lighthouse', name: '雾中灯塔', chapters, current: 0, readThrough: 0 };
let library = [sample];
let activeId = sample.id;
let requestSequence = 0;
let controller;

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved && Array.isArray(saved.books)) {
    const valid = saved.books.filter(book => book && typeof book.id === 'string' &&
      typeof book.name === 'string' && Array.isArray(book.chapters) && book.chapters.length &&
      book.chapters.every(chapter => typeof chapter.title === 'string' && typeof chapter.text === 'string'));
    if (valid.length) {
      library = valid.map(book => ({
        ...book,
        current: Number.isInteger(book.current) ? Math.max(0, Math.min(book.current, book.chapters.length - 1)) : 0,
        readThrough: Number.isInteger(book.readThrough) ? Math.max(0, Math.min(book.readThrough, book.chapters.length)) : 0
      }));
      activeId = library.some(book => book.id === saved.activeId) ? saved.activeId : library[0].id;
    }
  }
} catch (error) {
  console.warn('无法恢复阅读记录', error);
}

function currentBook() { return library.find(book => book.id === activeId); }
function allowedChapter() {
  const book = currentBook();
  return Math.min(book.readThrough, book.current + 1);
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ books: library, activeId }));
    return true;
  } catch (error) {
    alert('浏览器存储空间不足，阅读记录未保存。请减少导入文件大小或释放浏览器存储空间。');
    return false;
  }
}
function resetResults() {
  requestSequence++;
  if (controller) controller.abort();
  controller = null;
  $('#ask').disabled = false;
  $('#answer').textContent = '';
  $('#peopleList').textContent = '提问后显示有原文依据的人物。';
}
function textElement(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function showChapter(index) {
  const book = currentBook();
  if (index < 0 || index >= book.chapters.length) return;
  book.current = index;
  resetResults();
  save();
  render();
}
function render() {
  const book = currentBook();
  const scope = allowedChapter();
  const select = $('#bookSelect');
  select.replaceChildren();
  library.forEach(item => {
    const option = textElement('option', item.name);
    option.value = item.id;
    select.appendChild(option);
  });
  select.value = activeId;
  $('#bookTitle').textContent = book.name;
  $('#bookInfo').textContent = '共 ' + book.chapters.length + ' 章';
  $('#chapterTitle').textContent = book.chapters[book.current].title;
  $('#chapterText').replaceChildren(...book.chapters[book.current].text.split(/\n\s*\n/).map(p => textElement('p', p)));
  $('#chapterNumber').textContent = (book.current + 1) + ' / ' + book.chapters.length;
  $('#progressText').textContent = book.readThrough + ' / ' + book.chapters.length + ' 章';
  $('#progressBar').style.width = (book.readThrough / book.chapters.length * 100) + '%';
  $('#scope').textContent = scope ? '可引用至第 ' + scope + ' 章' : '尚未确认读完章节';
  $('#prev').disabled = book.current === 0;
  $('#next').disabled = book.current === book.chapters.length - 1;
  const mark = $('#markRead');
  mark.disabled = book.current !== book.readThrough;
  mark.textContent = book.current < book.readThrough ? '本章已读完' : '标记本章已读';
  $('#markHint').textContent = book.current > book.readThrough ? '请先按顺序确认读完第 ' + (book.readThrough + 1) + ' 章。' : '';
  const nav = $('#chapters');
  nav.replaceChildren();
  book.chapters.forEach((chapter, i) => {
    const button = textElement('button', String(i + 1).padStart(2, '0') + '  ' + chapter.title, 'chapter-item');
    if (i === book.current) {
      button.classList.add('active');
      button.setAttribute('aria-current', 'page');
    }
    button.onclick = () => showChapter(i);
    nav.appendChild(button);
  });
}
function validEvidence(item, book, maxChapter) {
  return item && Number.isInteger(item.chapter) && item.chapter >= 1 &&
    item.chapter <= maxChapter && typeof item.quote === 'string' &&
    item.quote.trim().length > 0 && book.chapters[item.chapter - 1].text.includes(item.quote);
}
function evidenceButton(item) {
  const button = textElement('button', '第 ' + item.chapter + ' 章 · ' + item.quote, 'citation');
  button.onclick = () => {
    showChapter(item.chapter - 1);
    const paragraphs = Array.from($('#chapterText').querySelectorAll('p'));
    const paragraph = paragraphs.find(node => node.textContent.includes(item.quote));
    const mark = textElement('mark', item.quote, 'source-highlight');
    if (paragraph) {
      const text = paragraph.textContent;
      const offset = text.indexOf(item.quote);
      paragraph.replaceChildren(
        document.createTextNode(text.slice(0, offset)),
        mark,
        document.createTextNode(text.slice(offset + item.quote.length))
      );
    } else {
      const quote = document.createElement('p');
      quote.appendChild(mark);
      $('#chapterText').prepend(quote);
    }
    mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  return button;
}
async function ask() {
  const message = $('#question').value.trim();
  if (!message) { $('#answer').textContent = '请输入问题。'; return; }
  resetResults();
  const book = currentBook();
  const throughChapter = allowedChapter();
  const sequence = requestSequence;
  controller = new AbortController();
  $('#ask').disabled = true;
  $('#answer').textContent = '正在查找已读内容……';
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ bookId: book.id, throughChapter, message, chapters: book.chapters.slice(0, throughChapter) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '服务暂时不可用');
    if (sequence !== requestSequence) return;
    if (!['answered', 'insufficient'].includes(data.status) || typeof data.answer !== 'string') throw new Error('服务返回的格式不正确');
    const citations = Array.isArray(data.citations) ? data.citations : [];
    if (data.status === 'answered' && (!citations.length || !citations.every(item => validEvidence(item, book, throughChapter)))) {
      throw new Error('回答的引用无法在允许范围内核对');
    }
    if (!citations.every(item => validEvidence(item, book, throughChapter))) throw new Error('引用无法在允许范围内核对');
    const card = document.createElement('div');
    card.className = 'answer-card';
    card.append(textElement('b', data.status === 'insufficient' ? '已读内容不足' : '回答'), textElement('p', data.answer));
    citations.forEach(item => card.appendChild(evidenceButton(item)));
    $('#answer').replaceChildren(card);
    const people = Array.isArray(data.people) ? data.people.filter(item =>
      validEvidence(item, book, throughChapter) && typeof item.name === 'string' &&
      item.quote.includes(item.name) && typeof item.description === 'string') : [];
    $('#peopleList').replaceChildren();
    if (!people.length) $('#peopleList').textContent = '暂无可核对的人物信息。';
    people.forEach(person => {
      const row = document.createElement('div');
      row.className = 'person-entry';
      row.append(textElement('b', person.name), evidenceButton(person));
      $('#peopleList').appendChild(row);
    });
  } catch (error) {
    if (error.name !== 'AbortError' && sequence === requestSequence) $('#answer').textContent = '暂时无法回答：' + error.message + '，请重试。';
  } finally {
    if (sequence === requestSequence) { $('#ask').disabled = false; controller = null; }
  }
}
async function readBook(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (!window.pdfjsLib) await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; resolve(); };
      script.onerror = () => reject(new Error('无法加载 PDF 解析组件'));
      document.head.appendChild(script);
    });
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => item.str).join(' '));
    }
    return pages.join('\n\n');
  }
  return file.text();
}
function splitChapters(text, name) {
  const clean = text.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').trim();
  if (!clean) throw new Error('没有提取到正文');
  const matches = [...clean.matchAll(/(?:^|\n)[ \t]*((?:第\s*[0-9一二三四五六七八九十百千]+章|Chapter\s+\d+)[^\n]*)/gi)];
  if (!matches.length) return [{ title: name.replace(/\.(txt|pdf)$/i, ''), text: clean }];
  const result = matches.map((match, i) => ({
    title: match[1].trim(),
    text: clean.slice(match.index + match[0].length, i + 1 < matches.length ? matches[i + 1].index : clean.length).trim()
  })).filter(chapter => chapter.text);
  if (!result.length) throw new Error('章节中没有正文');
  return result;
}
$('#bookSelect').onchange = event => { activeId = event.target.value; resetResults(); save(); render(); };
$('#prev').onclick = () => showChapter(currentBook().current - 1);
$('#next').onclick = () => showChapter(currentBook().current + 1);
$('#markRead').onclick = () => {
  const book = currentBook();
  if (book.current !== book.readThrough) return;
  book.readThrough++;
  resetResults(); save(); render();
};
$('#ask').onclick = ask;
$('#importBtn').onclick = () => $('#fileInput').click();
$('#fileInput').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const text = await readBook(file);
    const parsed = splitChapters(text, file.name);
    const bytes = new TextEncoder().encode(text);
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), value => value.toString(16).padStart(2, '0')).join('');
    const id = 'book-' + hash;
    if (!library.some(book => book.id === id)) library.push({ id, name: file.name.replace(/\.(txt|pdf)$/i, ''), chapters: parsed, current: 0, readThrough: 0 });
    activeId = id;
    resetResults(); save(); render();
  } catch (error) { alert('导入失败：' + error.message); }
  event.target.value = '';
};
$('#smaller').onclick = () => document.documentElement.style.setProperty('--reader-size', '16px');
$('#larger').onclick = () => document.documentElement.style.setProperty('--reader-size', '21px');
$('#night').onclick = () => document.body.classList.toggle('night');
resetResults();
render();
