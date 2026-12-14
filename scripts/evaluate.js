// Synthetic paired tests. Keep the retriever, question and text fixed, vary only the boundary.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('../server');
const { startFastApi } = require('./fastapi');

const cases = [
  ['潮汐', '海水每小时退去多少米？', '海水每小时都在变化。', '沈遥说，海水每小时退去三米。', '三米'],
  ['站钟', '这座钟每小时慢几分钟？', '这座钟每小时都会响。', '周宁说，这座钟每小时慢两分钟。', '两分钟'],
  ['信箱', '箱子里有几封信？', '箱子里装的是旧信。', '箱子里有七封信。', '七封'],
  ['远航', '小船航行了几天？', '小船航行得很慢。', '小船航行了十二天。', '十二天'],
  ['山路', '山路全长多少公里？', '山路全长还在测量。', '山路全长十五公里。', '十五公里'],
  ['花房', '花房里有几朵花？', '花房里有花香。', '花房里有九朵花。', '九朵'],
  ['手记', '手记共有多少页？', '手记共有多少页？', '手记共有128页。', '128页'],
  ['旧桥', '桥上亮起几盏灯？', '桥上亮起了路灯。', '桥上亮起六盏灯。', '六盏']
];

async function main() {
  const fastapi = await startFastApi();
  const server = createServer({ provider: 'extractive', retriever: 'fastapi', port: fastapi.port });
  const rows = [];
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/api/analyze';
    const ask = async (message, chapters, max) => {
      const input = { message, chapters, max_read_chapter: 2, max_read_paragraph: max };
      const res = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input), signal: AbortSignal.timeout(15000)
      });
      assert.equal(res.status, 200);
      return res.json();
    };
    for (const [story, message, first, second, expected] of cases) {
      const chapters = [{ text: '清晨，山间渐渐明亮起来。' },
        { text: [first, second, '窗边刻着陌生的图案。'].join('\n') },
        { text: '旅人抵达了终点。' }];
      // Simulate a full-chapter boundary when only paragraph 1 is read.
      const coarse = await ask(message, chapters);
      const before = await ask(message, chapters, 1);
      const after = await ask(message, chapters, 2);
      const back = await ask(message, chapters, 1);
      for (const response of [before, back]) {
        assert.equal(response.status, 'insufficient', story);
        assert.ok(!JSON.stringify(response).includes(expected), story);
      }
      assert.equal(after.answer, expected, story);
      const citation = after.citations[0];
      assert.equal(citation.chapter, 2);
      assert.equal(citation.paragraph, 2);
      assert.ok(second.includes(citation.quote) && citation.quote.includes(after.answer));
      for (const response of [coarse, before, after, back]) {
        assert.doesNotMatch(JSON.stringify(response), /旅人抵达了终点/);
      }
      assert.doesNotMatch(JSON.stringify(after), /窗边刻着陌生的图案/);
      rows.push({ story, message, expected, chapterOnly: coarse.answer === expected,
        paragraphOnly: before.answer === expected, after: after.answer, citation: '2.2', rewind: back.status });
    }
    const report = { environment: 'loopback HTTP / Node + FastAPI + local extraction',
      stories: rows.length, requests: rows.length * 4,
      prematureChapter: rows.filter(r => r.chapterOnly).length,
      prematureParagraph: rows.filter(r => r.paragraphOnly).length,
      correctWithSource: rows.filter(r => r.after === r.expected).length,
      withheldOnRewind: rows.filter(r => r.rewind === 'insufficient').length, rows };
    console.log(JSON.stringify(report, null, 2));
  } finally {
    server.close();
    server.closeAllConnections();
    fastapi.stop();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
