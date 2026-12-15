const sample = [
  { title: 'Chapter 1: The lighthouse', text: 'Mira found a brass key beneath the blue lantern.\n\nShe kept it in her coat.' },
  { title: 'Chapter 2: The harbor', text: 'The captain asked Mira about the key.\n\nMira did not answer.' }
];
const $ = selector => document.querySelector(selector);
let chapters = sample;
let current = 0;
let bookKey = 'sample';
let bookName = 'The lighthouse';
let bookId = null;
let maxReadChapter = 1;
async function postJson(route, body) {
  const response = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
async function registerBook(chaptersToRegister) {
  const data = await postJson('/api/book', { chapters: chaptersToRegister });
  bookId = data.bookId;
  maxReadChapter = data.maxReadChapter;
  return data;
}
let bookReady;
function progressKey() { return `storyguard-progress:${bookKey}`; }
function saveProgress() { localStorage.setItem(progressKey(), String(current)); }
function paragraphs(chapter) { return chapter.text.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean); }
function render() {
  const chapter = chapters[current];
  $('#chapterTitle').textContent = chapter.title;
  $('#chapterText').replaceChildren(...paragraphs(chapter).map((text, index) => {
    const p = document.createElement('p'); p.textContent = text; p.id = `paragraph-${current + 1}-${index + 1}`; return p;
  }));
  $('#chapterNumber').textContent = `${current + 1} / ${chapters.length}`;
  $('#progressText').textContent = `Chapter ${current + 1} / ${chapters.length}`;
  $('#progressBar').style.width = `${((current + 1) / chapters.length) * 100}%`;
  document.querySelectorAll('.chapter-item').forEach((item, i) => item.classList.toggle('active', i === current));
  $('#prev').disabled = current === 0;
  $('#next').disabled = current === chapters.length - 1;
  $('.sidebar h1').textContent = bookName;
  renderPeople();
}
function rebuildNav() {
  $('#chapters').replaceChildren(...chapters.map((chapter, i) => {
    const button = document.createElement('button'); button.className = 'chapter-item';
    const number = document.createElement('span'); number.textContent = String(i + 1).padStart(2, '0');
    button.append(number, document.createTextNode(chapter.title));
    button.onclick = () => go(i); return button;
  }));
}
async function go(index) {
  if (index < 0 || index >= chapters.length) return;
  try {
    await bookReady;
    for (let chapter = maxReadChapter + 1; chapter <= index + 1; chapter++) {
      const progress = await postJson('/api/progress', { bookId, chapter });
      maxReadChapter = progress.maxReadChapter;
    }
    current = index; saveProgress(); render();
  } catch (error) { alert(`Could not update reading progress: ${error.message}`); }
}
function renderPeople() {
  const visible = chapters.slice(0, current + 1).map(c => c.text).join('\n');
  const names = ['Mira', 'captain'].filter(name => visible.toLowerCase().includes(name.toLowerCase()));
  $('.people').replaceChildren();
  const heading = document.createElement('div'); heading.className = 'subhead'; heading.textContent = 'People in read chapters';
  $('.people').append(heading);
  if (!names.length) { const p = document.createElement('p'); p.textContent = 'No sample characters identified in read chapters.'; $('.people').append(p); }
  for (const name of names) { const p = document.createElement('div'); p.className = 'person'; p.textContent = name; $('.people').append(p); }
}
async function ask(question) {
  const box = $('#answer'); box.replaceChildren();
  const card = document.createElement('div'); card.className = 'answer-card'; card.textContent = 'Searching read passages...'; box.append(card);
  try {
    await bookReady;
    const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: question, bookId }) });
    const data = await response.json();
    card.textContent = response.ok ? data.answer : (data.error || 'Request failed');
    if (!response.ok) return;
    for (const item of data.evidence || []) {
      if (item.chapter > maxReadChapter) continue;
      const link = document.createElement('button'); link.className = 'evidence-link';
      link.textContent = `Chapter ${item.chapter}, paragraph ${item.paragraph} - ${item.text}`;
      link.onclick = () => { go(item.chapter - 1); const p = document.getElementById(`paragraph-${item.chapter}-${item.paragraph}`); p?.scrollIntoView({ behavior: 'smooth', block: 'center' }); p?.classList.add('highlight'); };
      box.append(link);
    }
  } catch (error) { card.textContent = `Connection failed: ${error.message}`; }
}
async function readBook(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (!window.pdfjsLib) await loadPdfJs();
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) { const page = await pdf.getPage(i); const content = await page.getTextContent(); pages.push(content.items.map(x => x.str).join(' ')); }
    return pages.join('\n\n');
  }
  return file.text();
}
function loadPdfJs() { return new Promise((resolve, reject) => {
  const script = document.createElement('script'); script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  script.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; resolve(); };
  script.onerror = () => reject(new Error('Unable to load PDF reader')); document.head.append(script);
}); }
function splitChapters(text, name) {
  const clean = text.replace(/\r/g, '').trim();
  const pattern = /(?:^|\n)\s*((?:\u7b2c\s*[0-9\u4e00-\u5341\u767e]+\s*\u7ae0|Chapter\s+\d+)[^\n]*)/gi;
  const matches = [...clean.matchAll(pattern)];
  if (!matches.length) return [{ title: name.replace(/\.(txt|pdf)$/i, ''), text: clean }];
  return matches.map((match, i) => ({ title: match[1].trim(), text: clean.slice(match.index + match[0].length, i + 1 < matches.length ? matches[i + 1].index : clean.length).trim() })).filter(c => c.text);
}
document.querySelectorAll('[data-q]').forEach(button => button.onclick = () => ask(button.dataset.q));
$('#ask').onclick = () => { const question = $('#question').value.trim(); if (question) ask(question); };
$('#prev').onclick = () => { if (current > 0) go(current - 1); };
$('#next').onclick = () => { if (current < chapters.length - 1) go(current + 1); };
$('#importBtn').onclick = () => $('#fileInput').click();
$('#fileInput').onchange = async event => { const file = event.target.files[0]; if (!file) return;
  try { const text = await readBook(file); const parsed = splitChapters(text, file.name); if (!parsed.length) throw new Error('No readable content found');
    chapters = parsed; bookName = file.name.replace(/\.(txt|pdf)$/i, '');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    bookKey = [...new Uint8Array(digest)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
    bookReady = registerBook(chapters);
    await bookReady;
    const saved = Number(localStorage.getItem(progressKey())); current = Number.isInteger(saved) && saved >= 0 && saved < maxReadChapter ? saved : 0;
    $('.author').textContent = `Local import - ${/\.pdf$/i.test(file.name) ? 'PDF' : 'TXT'}`;
    rebuildNav(); render(); $('#answer').textContent = 'Ask about the chapters you have read.';
  } catch (error) { alert(`Import failed: ${error.message}`); } event.target.value = '';
};
bookReady = registerBook(chapters).then(() => {
  const saved = Number(localStorage.getItem(progressKey()));
  if (Number.isInteger(saved) && saved >= 0 && saved < maxReadChapter) current = saved;
  render();
}).catch(error => { $('#answer').textContent = `Could not register book: ${error.message}`; });
const tools = document.querySelectorAll('.reader-tools .tool');
if (tools[0]) tools[0].onclick = () => document.documentElement.style.setProperty('--reader-size', '16px');
if (tools[1]) tools[1].onclick = () => document.documentElement.style.setProperty('--reader-size', '21px');
if (tools[2]) tools[2].onclick = () => document.body.classList.toggle('night');
rebuildNav(); render();
