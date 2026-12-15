const INSUFFICIENT = 'The available passages do not support a verified answer. Please check the cited text.';

function extractQuote(raw, evidence) {
  if (typeof raw !== 'string' || raw.length > 4000) return null;
  const references = [...raw.matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]));
  if (references.length !== 1 || references[0] < 1 || references[0] > evidence.length) return null;
  const source = evidence[references[0] - 1].text;
  const quoted = [...raw.matchAll(/["\u201c\u201d\u300c\u300d]([^"\u201c\u201d\u300c\u300d]{12,400})["\u201c\u201d\u300c\u300d]/g)]
    .map(match => match[1]).find(text => source.includes(text));
  if (!quoted) return null;
  return { quote: quoted, citation: references[0] };
}

function guardedAnswer(raw, evidence) {
  const verified = extractQuote(raw, evidence);
  if (!verified) return { answer: INSUFFICIENT, verified: false };
  return { answer: `Source [${verified.citation}]: "${verified.quote}"`, verified: true };
}

module.exports = { extractQuote, guardedAnswer, INSUFFICIENT };
