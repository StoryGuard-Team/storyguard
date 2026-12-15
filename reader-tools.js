// Shared controls for the server edition and the standalone file.
function renderParagraph(text, number, editable) {
  const p = element('p', '');
  p.id = 'paragraph-' + number;
  const marker = element(editable ? 'button' : 'span', String(number), 'paragraph-number');
  if (editable) {
    marker.title = '标记已读至第 ' + number + ' 段';
    marker.setAttribute('aria-label', marker.title);
    marker.onclick = () => updateProgress(number);
  }
  p.append(marker, element('span', text, 'passage'));
  return p;
}

function updateProgress(value) {
  const b = Library.book;
  const old = Reader.progress(b);
  if (b.current > b.readThrough || Library.settings.shield) return;
  if (b.current < b.readThrough || (old.chapter === b.current + 1 && value < old.paragraph)) {
    if (!confirm('退回这里会撤销后面的已读标记，后文收藏会暂时隐藏。确认退回？')) {
      $('#paragraphLimit').value = String(old.paragraph);
      return;
    }
    $('#question').value = '';
  }
  Reader.setProgress(b, value);
  render();
}

function restoreView() {
  const b = Library.book;
  if (b.current === b.readThrough && b.partial > 0) {
    $('#paragraph-' + b.partial)?.scrollIntoView({ block: 'center' });
  }
}

function resumeReading() {
  const book = Library.book;
  go(Math.min(book.readThrough, book.chapters.length - 1));
  restoreView();
}

// Use the same boundary as question answering, including on rewinds.
function* findMatches(book, query) {
  const limit = Reader.progress(book);
  for (let c = 1; c <= limit.chapter; c++) {
    const parts = Reader.paragraphs(book.chapters[c - 1]);
    const count = c === limit.chapter ? limit.paragraph : parts.length;
    for (let i = 0; i < count; i++) {
      const at = parts[i].indexOf(query);
      if (at === -1) continue;
      yield {
        chapter: c, paragraph: i + 1, quote: query,
        before: parts[i].slice(Math.max(0, at - 24), at),
        after: parts[i].slice(at + query.length, at + query.length + 40)
      };
    }
  }
}

let matches, nextHit, findTimer;
function clearSearch() {
  clearTimeout(findTimer);
  matches = nextHit = null;
  $('#findInput').value = '';
  $('#findResults').replaceChildren();
  $('#moreResults').hidden = true;
  $('#findStatus').textContent = '只在本机查找已读原句，点击结果定位。';
}

function nextMatches() {
  if (!matches) return;
  const list = $('#findResults');
  for (let i = 0; i < 20 && !nextHit.done; i++) {
    const hit = nextHit.value;
    const btn = citation(hit);
    btn.querySelector('span').replaceChildren(hit.before, element('mark', hit.quote), hit.after);
    list.appendChild(btn);
    nextHit = matches.next();
  }
  $('#moreResults').hidden = nextHit.done;
  $('#findStatus').textContent = list.childElementCount
    ? `已找到 ${list.childElementCount} 段，点击结果定位。`
    : '已读范围内未找到这段原文，试试更短的词。';
}

function setTool(search) {
  $('#questions').hidden = search;
  $('#findPanel').hidden = !search;
  $('#findTab').setAttribute('aria-pressed', search);
  $('#askTab').setAttribute('aria-pressed', !search);
  if (search) $('#findInput').focus();
}

async function importBook(file) {
  if (!file || $('#importBtn').disabled) return;
  $('#importBtn').disabled = true;
  $('#manage').disabled = true;
  notify('正在本机解析书籍…');
  try {
    await Library.add(file);
    notify('');
    changeBook();
  } catch (error) { notify('导入失败。' + error.message); }
  finally { $('#importBtn').disabled = false; $('#manage').disabled = false; }
}

function bindShelf() {
  const dialog = $('#bookDialog');
  const message = $('#bookMessage');
  $('#manage').onclick = () => {
    message.textContent = '';
    $('#manageBook').textContent = '《' + Library.book.name + '》';
    $('#removeBook').hidden = Library.book.id === sampleId;
    dialog.showModal();
  };
  $('#exportProgress').onclick = () => {
    try {
      const data = new Blob([Library.exportProgress()], { type: 'application/json' });
      const link = document.createElement('a');
      link.download = 'StoryGuard-' + Library.book.name.slice(0, 50) + '-阅读进度.json';
      link.href = URL.createObjectURL(data);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      message.textContent = '已生成进度备份，请保留原书文件。';
    } catch (e) { message.textContent = e.message; }
  };
  $('#restoreProgress').onclick = () => $('#progressFile').click();
  $('#progressFile').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const book = Library.book;
    try {
      if (file.size > 65536) throw new Error('进度文件过大，请选择导出的 JSON 文件。');
      const data = await file.text();
      if (!dialog.open || book !== Library.book) return;
      if (!confirm('恢复备份将替换这本书当前的进度和收藏。确认恢复？')) return;
      Library.restoreProgress(data);
      dialog.close();
      changeBook();
    } catch (e) { message.textContent = e.message; }
  };
  $('#removeBook').onclick = async () => {
    if (!confirm('从本机书架移除《' + Library.book.name + '》及其进度和收藏？原文件会保留。')) return;
    $('#removeBook').disabled = true;
    try {
      await Library.remove(Library.book.id);
      dialog.close();
      changeBook();
    } catch (e) { message.textContent = e.message; }
    finally { $('#removeBook').disabled = false; }
  };
  const hasBook = e => e.dataTransfer?.types.includes('Files');
  window.addEventListener('dragover', e => {
    if (!hasBook(e)) return;
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) $('#dropZone').hidden = false;
  });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) $('#dropZone').hidden = true; });
  window.addEventListener('drop', e => {
    if (!hasBook(e)) return;
    e.preventDefault();
    $('#dropZone').hidden = true;
    if (document.querySelector('dialog[open]')) return;
    if (e.dataTransfer.files.length !== 1) return notify('每次请拖入一本书。');
    importBook(e.dataTransfer.files[0]);
  });
}

function focusReading(active) {
  $('.app').classList.toggle('focused', active);
  $('#focusMode').setAttribute('aria-pressed', active);
  $('#focusMode').textContent = active ? '退出专注' : '专注';
}

function bindTools() {
  bindShelf();
  $('#openGuide').onclick = () => $('#guide').showModal();
  $('#resume').onclick = $('#returnToRead').onclick = resumeReading;
  $('#catchUp').onclick = () => {
    const book = Library.book;
    if (book.current <= book.readThrough) return;
    if (!confirm(`确认已读完前 ${book.current} 章？这些章节将全部纳入搜索与问答，本章仍为未读。`)) return;
    book.readThrough = book.current;
    book.partial = 0;
    render();
  };
  $('#jumpForm').onsubmit = e => {
    e.preventDefault();
    go(Number($('#jumpNumber').value) - 1);
  };
  $('#locateProgress').onclick = () => {
    if (Library.book.current !== 0) go(0);
    panel('reading');
    const target = Library.settings.shield ? $('.reveal') : $('.paragraph-number');
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
  };
  $('#focusMode').onclick = () => focusReading(!$('.app').classList.contains('focused'));
  $('#findTab').onclick = () => setTool(true);
  $('#askTab').onclick = () => setTool(false);
  $('#moreResults').onclick = nextMatches;
  $('#findInput').oninput = () => {
    clearTimeout(findTimer);
    $('#findResults').replaceChildren();
    $('#moreResults').hidden = true;
    findTimer = setTimeout(() => {
      const query = $('#findInput').value.trim();
      if (!query) return clearSearch();
      matches = findMatches(Library.book, query);
      nextHit = matches.next();
      nextMatches();
    }, 130);
  };
  document.addEventListener('keydown', e => {
    if (e.isComposing || e.defaultPrevented || document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      focusReading(false);
      panel('help');
      setTool(true);
      $('#findInput').select();
      return;
    }
    if (e.key === 'Escape') {
      focusReading(false);
      if (!$('#findPanel').hidden) { clearSearch(); setTool(false); }
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest('textarea,input,select,summary') ||
        $('.app').dataset.panel !== 'reading' || getSelection()?.toString()) return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      go(Library.book.current + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
}
