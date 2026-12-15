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
const sampleId = 'sample-lighthouse';
let pending;
let config;
let showTitles = false;
const portable = typeof OfflineAnswer !== 'undefined';

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function notify(text) {
  $('#notice').textContent = text;
  $('#notice').hidden = !text;
}

function panel(name) {
  $('.app').dataset.panel = name;
  for (const button of document.querySelectorAll('.mobile-nav button')) {
    button.setAttribute('aria-pressed', button.dataset.panel === name);
  }
}

function save() {
  const ok = Library.save();
  $('#saveStatus').textContent = ok ? '已保存在本机' : '存储不可用，仅本次有效';
  if (!ok) notify('浏览器存储不可用或空间不足。请保留原文件，刷新后本次进度可能丢失。');
}

function preferences() {
  const settings = Library.settings;
  const size = Math.max(15, Math.min(29, Number(settings.fontSize) || 19));
  document.documentElement.style.setProperty('--reader-size', size + 'px');
  document.body.classList.toggle('night', !!settings.night);
  $('#night').setAttribute('aria-pressed', !!settings.night);
  $('#smaller').disabled = size <= 15;
  $('#larger').disabled = size >= 29;
}

function resetAnswers() {
  pending?.abort();
  pending = null;
  $('#answer').replaceChildren();
  $('#proof').hidden = true;
  $('#proof').open = false;
  $('#proofLines').replaceChildren();
  $('#ask').disabled = !config;
  $('#ask').removeAttribute('aria-busy');
  renderPeople([]);
}

function chapterName(title) {
  return title.replace(/^(?:第\s*[0-9零〇一二两三四五六七八九十百千万]+\s*[章回卷节]|Chapter\s+\d+)[\s：:、.·-]*/i, '') || title;
}

function renderNavigation() {
  const b = Library.book;
  const nav = $('#chapters');
  const visibleChapter = Reader.progress(b).chapter;
  nav.replaceChildren();
  const nodes = document.createDocumentFragment();
  b.chapters.forEach((chapter, i) => {
    const current = i === b.current;
    const hidden = Library.settings.shield
      ? i + 1 > visibleChapter
      : !showTitles && !current && i >= b.readThrough && !(i === b.readThrough && b.partial);
    const button = element('button', '', 'chapter-item');
    const title = hidden ? '第 ' + (i + 1) + ' 章' : chapterName(chapter.title);
    button.append(element('span', String(i + 1).padStart(2, '0')), element('b', title));
    if (current) button.setAttribute('aria-current', 'page');
    if (i < b.readThrough) button.append(element('span', '✓', 'done'));
    if (hidden) button.classList.add('masked');
    button.onclick = () => go(i);
    nodes.appendChild(button);
  });
  nav.appendChild(nodes);
  const active = nav.querySelector('[aria-current]');
  if (active && nav.clientHeight) nav.scrollTop = active.offsetTop - nav.clientHeight / 2;
  $('#toggleTitles').textContent = showTitles ? '隐藏未读标题' : '显示未读标题';
  $('#toggleTitles').setAttribute('aria-pressed', showTitles);
  $('#toggleTitles').hidden = !!Library.settings.shield;
}

function render() {
  const b = Library.book;
  const index = b.current;
  const chapter = b.chapters[index];
  const parts = Reader.paragraphs(chapter);
  const limit = Reader.progress(b);
  const here = limit.chapter === index + 1 ? limit.paragraph : 0;
  const shield = !!Library.settings.shield;
  clearSearch();
  if (index === 0 && !limit.chapter) setTool(false);
  $('#shield').setAttribute('aria-pressed', shield);
  $('#shield').textContent = shield ? '显示全文' : '隐藏未读';
  resetAnswers();
  $('#bookSelect').replaceChildren(...Library.books.map(item => new Option(item.name, item.id)));
  $('#bookSelect').value = b.id;
  $('#bookTitle').textContent = b.name;
  $('#bookCount').textContent = Library.books.length + ' 本';
  $('#bookInfo').textContent = (b.id === sampleId ? '示例小说' : '本地导入') + ' · ' + b.chapters.length + ' 章';
  $('#chapterLabel').textContent = '第 ' + (index + 1) + ' 章';
  $('#chapterTitle').textContent = shield && !here ? '未读章节' : chapterName(chapter.title);
  $('#chapterNumber').textContent = `${index + 1} / ${b.chapters.length}`;
  $('#progressText').textContent = `${b.readThrough} / ${b.chapters.length} 章`;
  $('#progressBar').max = b.chapters.length;
  $('#progressBar').value = b.readThrough + (b.partial ? b.partial / Reader.paragraphs(b.chapters[b.readThrough]).length : 0);
  $('#scope').textContent = limit.chapter ? `可引用至第 ${limit.chapter} 章 · 第 ${limit.paragraph} 段` : '尚未确认阅读进度';
  $('#scopeHint').textContent = limit.chapter ? '只在这个范围内查找原文。' : '读完一段，点击段号或标记整章，即可提问。';
  $('#locateProgress').hidden = !!limit.chapter;
  $('#jumpForm').hidden = b.chapters.length < 12;
  $('#jumpNumber').max = b.chapters.length;
  $('#jumpNumber').value = '';
  const endpoint = Math.min(b.readThrough, b.chapters.length - 1);
  const gap = index > b.readThrough;
  $('#gapNotice').hidden = !gap;
  $('#catchUp').textContent = `补记前 ${index} 章已读`;
  $('#resume').hidden = endpoint === index && !b.partial;
  $('#resume').textContent = `继续阅读 · 第 ${endpoint + 1} 章${b.partial ? '第 ' + b.partial + ' 段' : ''} →`;
  $('#returnToRead').hidden = endpoint === index;
  $('#returnToRead').textContent = gap ? `返回第 ${endpoint + 1} 章确认进度 →` : `回到阅读进度 · 第 ${endpoint + 1} 章 →`;
  const limitSelect = $('#paragraphLimit');
  limitSelect.replaceChildren(new Option('尚未读完一段', '0'));
  const content = document.createDocumentFragment();
  const options = document.createDocumentFragment();
  parts.forEach((text, i) => {
    if (!shield || i < here) {
      const p = renderParagraph(text, i + 1, !shield && !gap);
      if (i + 1 === here) p.classList.add('boundary');
      content.appendChild(p);
    }
    options.appendChild(new Option('第 ' + (i + 1) + ' 段', String(i + 1)));
  });
  if (shield && index === b.readThrough && here < parts.length) {
    const reveal = element('button', `只展开第 ${here + 1} 段`, 'reveal');
    reveal.onclick = () => {
      const next = renderParagraph(parts[here], here + 1, false);
      reveal.before(next);
      reveal.textContent = `确认已读第 ${here + 1} 段`;
      $('#markHint').textContent = '这段尚未加入问答范围。确认已读后才会引用。';
      reveal.onclick = () => {
        Reader.setProgress(b, here + 1);
        render();
        ($('#chapterText .reveal') || $('#next')).focus({ preventScroll: true });
      };
    };
    content.appendChild(reveal);
  }
  $('#chapterText').replaceChildren(content);
  limitSelect.append(options);
  limitSelect.value = String(here);
  limitSelect.disabled = shield || index > b.readThrough;
  $('#prev').disabled = index === 0;
  $('#next').disabled = index === b.chapters.length - 1;
  $('#markRead').disabled = shield || index !== b.readThrough;
  $('#markRead').textContent = index < b.readThrough ? '✓ 本章已读完' : '标记本章已读';
  $('#markHint').textContent = index > b.readThrough ? `还有未确认的章节。可在本章开头补记进度，或回到第 ${b.readThrough + 1} 章。`
    : index < b.readThrough ? '回看时，回答范围会随当前章节收紧。' : '点击段号标记读到这里，翻页不会自动增加进度。';
  if (shield && index === b.readThrough) $('#markHint').textContent = '逐段展开并确认已读，其他段落保持隐藏。';
  renderNavigation();
  renderClues();
  $('#suggestions').replaceChildren();
  if (limit.chapter && b.id === sampleId) {
    const prompts = ['顾舟发现了什么？', '值班记录里写了什么？'];
    if (limit.chapter > 2 || (limit.chapter === 2 && limit.paragraph >= 2)) prompts[1] = '海水每小时退去多少米？';
    for (const prompt of prompts) {
      const button = element('button', prompt);
      button.onclick = () => {
        $('#question').value = prompt;
        if (['extractive', 'evidence'].includes(config?.provider) && !pending) $('#askForm').requestSubmit();
        else $('#question').focus();
      };
      $('#suggestions').append(button);
    }
  }
  save();
}

function go(index) {
  const book = Library.book;
  if (index < 0 || index >= book.chapters.length) return;
  if (index < book.current) $('#question').value = '';
  book.current = index;
  panel('reading');
  render();
  $('.reader').scrollTop = 0;
  window.scrollTo(0, 0);
}

function renderClues() {
  const b = Library.book;
  const limit = Reader.progress(b);
  const list = $('#clueList');
  list.replaceChildren();
  for (const p of b.clues) {
    if (p.chapter > limit.chapter || (p.chapter === limit.chapter && p.paragraph > limit.paragraph)) continue;
    const quote = Reader.paragraphs(b.chapters[p.chapter - 1])[p.paragraph - 1];
    if (!quote) continue;
    const row = element('div', '', 'clue');
    const remove = element('button', '移除', 'remove');
    remove.onclick = () => toggleClue(p);
    row.append(citation({ ...p, quote }), remove);
    list.appendChild(row);
  }
  $('#clueCount').textContent = list.childElementCount + ' 条可见';
  if (!list.childElementCount) list.textContent = '在回答下收藏原文。回看前文时，后面的线索会自动隐藏。';
}

function savedClue(item) {
  return Library.book.clues.findIndex(p => p.chapter === item.chapter && p.paragraph === item.paragraph);
}

function toggleClue(item) {
  const b = Library.book;
  const index = savedClue(item);
  if (index !== -1) b.clues.splice(index, 1);
  else {
    if (b.clues.length >= 100) return notify('每本书最多收藏 100 段，请先移除部分线索。');
    b.clues.unshift({ chapter: item.chapter, paragraph: item.paragraph });
  }
  for (const button of document.querySelectorAll('#answer .pin')) {
    const active = savedClue({ chapter: Number(button.dataset.chapter), paragraph: Number(button.dataset.paragraph) }) !== -1;
    button.textContent = active ? '已收藏 · 取消' : '＋ 收藏线索';
    button.setAttribute('aria-pressed', active);
  }
  save();
  renderClues();
}

function renderProof(request, data) {
  const count = request.chapters.reduce((n, chapter) => n + Reader.paragraphs(chapter).length, 0);
  const cloud = { agentarts: 'AgentArts', deepseek: 'DeepSeek' }[data.mode];
  const service = portable ? '浏览器本地' : config.retriever === 'fastapi' ? 'FastAPI' : 'Node';
  $('#proofLines').replaceChildren(
    element('div', (portable ? '本页已检索 ' : '已发送至本机：') + count + ' 段，止于第 ' + request.max_read_chapter + ' 章第 ' + request.max_read_paragraph + ' 段'),
    element('div', service + ' 检索 · 核对通过 ' + (data.citations?.length || 0) + ' 条引用'),
    element('div', cloud ? '已调用 ' + cloud + '，发送问题和候选原文'
      : (data.mode === 'extractive' ? '本机规则抽取 · 未调用云模型' : '未调用云模型'))
  );
  $('#proof').hidden = false;
}

function citation(item) {
  const button = element('button', '', 'citation');
  button.append(element('b', `第 ${item.chapter} 章 · 第 ${item.paragraph} 段　↗`), element('span', item.quote));
  button.onclick = () => {
    if (item.chapter !== Library.book.current + 1) go(item.chapter - 1);
    panel('reading');
    const p = $('#paragraph-' + item.paragraph + ' .passage');
    if (!p) return;
    const text = p.textContent;
    const index = text.indexOf(item.quote);
    if (index < 0) return;
    $('#chapterText mark')?.replaceWith($('#chapterText mark').textContent);
    p.replaceChildren(text.slice(0, index), element('mark', item.quote), text.slice(index + item.quote.length));
    p.querySelector('mark').scrollIntoView({ block: 'center' });
  };
  return button;
}

function renderPeople(people) {
  const book = Library.book;
  const limit = Reader.progress(book);
  const list = $('#peopleList');
  list.replaceChildren();
  const verified = new Map();
  if (book.id === sampleId) {
    for (const [name, chapter, paragraph] of [['顾舟', 1, 1], ['沈遥', 2, 2]]) {
      const target = { name, chapter, paragraph, quote: name };
      if (Reader.validSource(target, book.chapters, limit)) verified.set(name, target);
    }
  }
  for (const p of people) {
    if (Reader.validSource(p, book.chapters, limit) && typeof p.name === 'string' && p.quote?.includes(p.name)) {
      verified.set(p.name, p);
    }
  }
  for (const item of verified.values()) {
    const link = citation(item);
    link.className = 'person';
    link.replaceChildren(element('span', item.name.slice(0, 1)), element('b', item.name),
      element('small', `第 ${item.chapter} 章 · ${item.paragraph} 段 ↗`));
    list.appendChild(link);
  }
  if (!verified.size) list.textContent = '有原文依据的人物会显示在这里。';
}

async function ask(event) {
  event.preventDefault();
  const message = $('#question').value.trim();
  const book = Library.book;
  const limit = Reader.progress(book);
  resetAnswers();
  const box = $('#answer');
  if (!message) { $('#question').focus(); box.textContent = '请先输入问题。'; return; }
  if (!limit.chapter) { box.textContent = '还没有可以引用的原文。请在正文下方标记已读位置。'; return; }
  const request = new AbortController();
  pending = request;
  $('#ask').disabled = true;
  $('#ask').setAttribute('aria-busy', 'true');
  box.textContent = '正在查找已读原文…';
  try {
    const payload = Reader.requestFor(book, message);
    let data;
    if (portable) data = OfflineAnswer.analyze(payload);
    else {
      const response = await fetch('/api/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: request.signal,
        body: JSON.stringify(payload)
      });
      data = await response.json();
      if (!response.ok) throw new Error(data.error || '请求失败，请重试。');
    }
    if (pending !== request) return;
    if (data.status === 'insufficient') {
      renderProof(payload, data);
      box.textContent = '目前我们还不知道。已读范围内没有找到足够的依据。';
      return;
    }
    const cited = data.citations;
    if (!['answered', 'evidence_found'].includes(data.status) || !Array.isArray(cited) ||
        !cited.length || !cited.every(item => typeof item?.quote === 'string' && Reader.validSource(item, book.chapters, limit)) ||
        (data.status === 'answered' && (typeof data.answer !== 'string' || !data.answer.trim() ||
          !cited.some(item => item.quote.includes(data.answer))))) {
      throw new Error('无法在已读原文中核对回答。');
    }
    renderProof(payload, data);
    box.replaceChildren(element('strong', data.status === 'answered' ? data.answer : `找到 ${cited.length} 处相关原文`));
    for (const source of cited) {
      const active = savedClue(source) !== -1;
      const pin = element('button', active ? '已收藏 · 取消' : '＋ 收藏线索', 'pin');
      pin.dataset.chapter = source.chapter;
      pin.dataset.paragraph = source.paragraph;
      pin.setAttribute('aria-pressed', active);
      pin.onclick = () => toggleClue(source);
      box.append(citation(source), pin);
    }
    renderPeople(Array.isArray(data.people) ? data.people : []);
  } catch (error) {
    if (pending === request) box.textContent = '暂时无法回答。' + error.message;
  } finally {
    if (pending === request) {
      $('#ask').disabled = false;
      $('#ask').removeAttribute('aria-busy');
      pending = null;
    }
  }
}

function changeBook() {
  $('#question').value = '';
  showTitles = false;
  $('#clues').open = false;
  setTool(false);
  go(Library.book.current);
  restoreView();
}

async function init() {
  await Library.open({ id: sampleId, name: '雾中灯塔', chapters: sample });
  $('#localHint')?.remove();
  preferences();
  render();
  bindTools();
  restoreView();
  for (const button of document.querySelectorAll('.mobile-nav button')) {
    button.onclick = () => { panel(button.dataset.panel); window.scrollTo(0, 0); };
  }
  $('#bookSelect').onchange = event => { Library.select(event.target.value); changeBook(); };
  $('#toggleTitles').onclick = () => { showTitles = !showTitles; renderNavigation(); };
  $('#shield').onclick = () => {
    Library.settings.shield = !Library.settings.shield;
    showTitles = false;
    $('#question').value = '';
    render();
  };
  $('#prev').onclick = () => go(Library.book.current - 1);
  $('#next').onclick = () => go(Library.book.current + 1);
  $('#markRead').onclick = () => {
    const book = Library.book;
    if (book.current !== book.readThrough) return;
    Reader.setProgress(book, Reader.paragraphs(book.chapters[book.current]).length);
    render();
  };
  $('#paragraphLimit').onchange = event => {
    const value = Number(event.target.value);
    updateProgress(value);
  };
  $('#askForm').onsubmit = ask;
  $('#question').onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !$('#ask').disabled) {
      event.preventDefault();
      $('#askForm').requestSubmit();
    }
  };
  $('#importBtn').disabled = false;
  $('#importBtn').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    await importBook(file);
  };
  for (const [selector, delta] of [['#smaller', -2], ['#larger', 2]]) {
    $(selector).onclick = () => {
      Library.settings.fontSize = Math.max(15, Math.min(29, (Library.settings.fontSize || 19) + delta));
      preferences(); save();
    };
  }
  $('#night').onclick = () => { Library.settings.night = !Library.settings.night; preferences(); save(); };
  if (portable) config = { provider: 'extractive', retriever: 'browser' };
  else {
    const response = await fetch('/api/config');
    if (!response.ok) throw new Error('无法读取问答配置。');
    config = await response.json();
  }
  const mode = config.provider === 'evidence'
    ? (config.retriever === 'fastapi' ? 'FastAPI 本机检索' : '本机原文检索')
    : config.provider === 'extractive' ? '本机智能体 · 原文抽取'
    : (config.provider === 'agentarts' ? 'AgentArts' : 'DeepSeek') + ' · 发送问题和已读片段';
  $('#mode').textContent = portable ? '离线 · 本机摘录' : mode;
  $('#guideMode').textContent = portable
    ? '免安装版只在当前浏览器中检索和摘录，不联网。更换文件位置或浏览器前，可在书架的“管理”里导出阅读进度。'
    : '当前模式为' + mode + '。可在书架的“管理”里备份阅读进度。';
  $('#ask').disabled = false;
}

init().catch(() => notify(portable ? '打开失败，请用新版 Chrome 或 Edge 重新打开此文件。'
  : '阅读器加载不完整，请确认本地服务已启动后刷新。'));
