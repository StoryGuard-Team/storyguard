const sample = [
  {title:'第一章 回声',text:'凌晨四点十七分，雾从海面漫上来。顾舟在灯塔的值班记录里发现一行陌生的字：潮汐线正在后退。'},
  {title:'第二章 潮汐线',text:'顾舟沿着堤岸走了很久，潮汐线确实在后退，露出一排黑色石桩。\n\n沈遥站在雾里：“昨晚开始，海水每小时退去三米。”\n\n顾舟注意到石桩上刻着一只闭着的眼睛。'},
  {title:'第三章 旧式测深仪',text:'沈遥把测深仪放在石桩旁，屏幕上出现了一串重复的时间。'},
  {title:'第四章 蓝色信号',text:'他们回到灯塔时，蓝光已经移到了海面。'},
  {title:'第五章 观测站',text:'观测站的门没有锁。墙上的地图保持着崭新的颜色。'},
  {title:'第六章 无人的船',text:'一艘没有编号的小船停在港口。'},
  {title:'第七章 潮声',text:'潮水开始回来了。顾舟在潮声里听见自己的名字。'},
  {title:'第八章 灯塔之外',text:'雾散开时，海面出现了一条新的航道。'}
];
const $ = selector => document.querySelector(selector);
let chapters = sample;
let current = 0;
let bookKey = 'sample';
let bookName = '雾中灯塔';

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
  $('#progressText').textContent = `第 ${current + 1} / ${chapters.length} 章`;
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
function go(index) { current = index; saveProgress(); render(); }
function renderPeople() {
  const visible = chapters.slice(0, current + 1).map(c => c.text).join('\n');
  const names = ['顾舟', '沈遥'].filter(name => visible.includes(name));
  $('.people').replaceChildren();
  const heading = document.createElement('div'); heading.className = 'subhead'; heading.innerHTML = '<b>已读人物</b>';
  $('.people').append(heading);
  if (!names.length) { const p = document.createElement('p'); p.textContent = '当前已读范围暂无可识别的演示人物。'; $('.people').append(p); }
  for (const name of names) { const p = document.createElement('div'); p.className = 'person'; p.textContent = name; $('.people').append(p); }
}
async function ask(question) {
  const box = $('#answer'); box.replaceChildren();
  const card = document.createElement('div'); card.className = 'answer-card'; card.textContent = '正在检索已读原文…'; box.append(card);
  try {
    const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: question, max_read_chapter: current + 1, chapters }) });
    const data = await response.json();
    card.textContent = response.ok ? data.answer : (data.error || '请求失败');
    if (!response.ok) return;
    if (data.mode === 'evidence') { const note = document.createElement('small'); note.textContent = '证据检索模式：请阅读原文，不自动判断剧情结论。'; card.append(note); }
    for (const item of data.evidence || []) {
      if (item.chapter > current + 1) continue;
      const link = document.createElement('button'); link.className = 'evidence-link';
      link.textContent = `第${item.chapter}章第${item.paragraph}段 · ${item.text}`;
      link.onclick = () => { go(item.chapter - 1); const p = document.getElementById(`paragraph-${item.chapter}-${item.paragraph}`); p?.scrollIntoView({ behavior: 'smooth', block: 'center' }); p?.classList.add('highlight'); };
      box.append(link);
    }
  } catch (error) { card.textContent = `连接失败：${error.message}`; }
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
  script.onerror = () => reject(new Error('无法加载 PDF 解析组件')); document.head.append(script);
}); }
function splitChapters(text, name) {
  const clean = text.replace(/\r/g, '').trim();
  const pattern = /(?:^|\n)\s*((?:第\s*[0-9一二三四五六七八九十百千]+章|Chapter\s+\d+)[^\n]*)/gi;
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
  try { const text = await readBook(file); const parsed = splitChapters(text, file.name); if (!parsed.length) throw new Error('没有找到可阅读的内容');
    chapters = parsed; bookName = file.name.replace(/\.(txt|pdf)$/i, '');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    bookKey = [...new Uint8Array(digest)].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
    const saved = Number(localStorage.getItem(progressKey())); current = Number.isInteger(saved) && saved >= 0 && saved < chapters.length ? saved : 0;
    $('.author').textContent = `本地导入 · ${/\.pdf$/i.test(file.name) ? 'PDF' : 'TXT'}`;
    rebuildNav(); render(); $('#answer').textContent = '请基于已读内容提问。';
  } catch (error) { alert(`导入失败：${error.message}`); } event.target.value = '';
};
const saved = Number(localStorage.getItem(progressKey())); if (Number.isInteger(saved) && saved >= 0 && saved < chapters.length) current = saved;
const tools = document.querySelectorAll('.reader-tools .tool');
if (tools[0]) tools[0].onclick = () => document.documentElement.style.setProperty('--reader-size', '16px');
if (tools[1]) tools[1].onclick = () => document.documentElement.style.setProperty('--reader-size', '21px');
if (tools[2]) tools[2].onclick = () => document.body.classList.toggle('night');
rebuildNav(); render();
