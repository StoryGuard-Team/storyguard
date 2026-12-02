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
let current=1;const $=s=>document.querySelector(s);
let requestVersion = 0;
let importedBook = false;

function paragraphs(chapter) {
  return chapter.text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
}

function resetAnswer() {
  requestVersion++;
  $('#answer').textContent = '';
  // 内置人物卡只适用于示例书，两位角色都出现后再显示。
  $('.people').hidden = importedBook || current < 1 ||
    (current === 1 && Number($('#paragraphLimit').value) < 2);
}

function render() {
  const chapter = chapters[current];
  const parts = paragraphs(chapter);
  $('#chapterTitle').textContent = chapter.title;
  $('#chapterText').replaceChildren();
  $('#paragraphLimit').replaceChildren();
  parts.forEach((text, i) => {
    const p = document.createElement('p');
    p.textContent = text;
    $('#chapterText').append(p);
    $('#paragraphLimit').add(new Option('第 ' + (i + 1) + ' 段', String(i + 1)));
  });
  $('#chapterNumber').textContent = (current + 1) + ' / ' + chapters.length;
  $('#progressText').textContent = '第 ' + (current + 1) + ' / ' + chapters.length + ' 章';
  $('#progressBar').style.width = ((current + 1) / chapters.length * 100) + '%';
  document.querySelectorAll('.chapter-item').forEach((x, i) => x.classList.toggle('active', i === current));
  resetAnswer();
}

function rebuildNav() {
  const nav = $('#chapters');
  nav.replaceChildren();
  chapters.forEach((c, i) => {
    const button = document.createElement('button');
    button.className = 'chapter-item';
    const number = document.createElement('span');
    number.textContent = String(i + 1).padStart(2, '0');
    button.append(number, c.title);
    button.onclick = () => { current = i; saveProgress(); render(); };
    nav.append(button);
  });
}

async function answer(message) {
  const version = ++requestVersion;
  const paragraph = Number($('#paragraphLimit').value);
  const passages = chapters.slice(0, current + 1).flatMap((chapter, i) => {
    const parts = paragraphs(chapter);
    return (i === current ? parts.slice(0, paragraph) : parts)
      .map((text, j) => ({ chapter: i + 1, paragraph: j + 1, text }));
  });
  const panel = $('#answer');
  panel.textContent = '正在查找已读原文…';
  try {
    const response = await fetch('/api/reader-evidence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, chapter: current + 1, paragraph, passages })
    });
    const data = await response.json();
    if (version !== requestVersion) return;
    if (!response.ok) throw new Error(data.error || '查询失败，请检查阅读进度和提问长度。');
    panel.textContent = data.label;
    for (const p of data.excerpts) {
      const quote = document.createElement('p');
      quote.textContent = '第 ' + p.chapter + ' 章第 ' + p.paragraph + ' 段 · ' + p.text;
      panel.append(quote);
    }
  } catch (error) {
    if (version === requestVersion) panel.textContent = error.message;
  }
}
$('#paragraphLimit').onchange = resetAnswer;
async function readBook(file){if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){if(!window.pdfjsLib)await loadPdfJs();const bytes=await file.arrayBuffer();const pdf=await pdfjsLib.getDocument({data:bytes}).promise;let out=[];for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i);const content=await page.getTextContent();out.push(content.items.map(x=>x.str).join(' '));}return out.join('\n\n');}return file.text();}
function loadPdfJs(){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=()=>{pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';resolve();};s.onerror=()=>reject(new Error('\u65e0\u6cd5\u52a0\u8f7d PDF \u89e3\u6790\u7ec4\u4ef6'));document.head.appendChild(s);});}
function splitChapters(text,name){const clean=text.replace(/\r/g,'').replace(/[ \t]+\n/g,'\n').trim();const matches=[...clean.matchAll(/(?:^|\n)\s*((?:\u7b2c\s*[0-9\u4e00-\u4e8c\u4e09\u56db\u4e94\u516d\u4e03\u516b\u4e5d\u5341\u767e\u5343]+\u7ae0|Chapter\s+\d+)[^\n]*)/gi)];if(!matches.length)return[{title:name.replace(/\.(txt|pdf)$/i,''),text:clean}];return matches.map((m,i)=>({title:m[1].trim(),text:clean.slice(m.index+m[0].length,i+1<matches.length?matches[i+1].index:clean.length).trim()})).filter(x=>x.text);}
document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>answer(b.dataset.q));$('#ask').onclick=()=>{const q=$('#question').value.trim();if(q)answer(q)};function saveProgress(){if(importedBook)return;localStorage.setItem('storyguard-progress',String(current))}$('#prev').onclick=()=>{if(current>0){current--;saveProgress();render();}};$('#next').onclick=()=>{if(current<chapters.length-1){current++;saveProgress();render();}};$('#importBtn').onclick=()=>$('#fileInput').click();$('#fileInput').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const parsed=splitChapters(await readBook(file),file.name);if(!parsed.length || !parsed[0].text)throw new Error('文件没有可阅读的正文');chapters=parsed;importedBook=true;current=0;rebuildNav();render();document.querySelector('.sidebar h1').textContent=file.name.replace(/\.(txt|pdf)$/i,'');document.querySelector('.author').textContent=`\u672c\u5730\u5bfc\u5165 \u00b7 ${file.type==='application/pdf'?'PDF':'TXT'}`;}catch(err){alert(`\u5bfc\u5165\u5931\u8d25\uff1a${err.message}`);}e.target.value='';};const saved=Number(localStorage.getItem('storyguard-progress'));if(Number.isInteger(saved)&&saved>=0&&saved<chapters.length)current=saved;const tools=document.querySelectorAll('.reader-tools .tool');if(tools[0])tools[0].onclick=()=>document.documentElement.style.setProperty('--reader-size','16px');if(tools[1])tools[1].onclick=()=>document.documentElement.style.setProperty('--reader-size','21px');if(tools[2])tools[2].onclick=()=>document.body.classList.toggle('night');rebuildNav();render();
