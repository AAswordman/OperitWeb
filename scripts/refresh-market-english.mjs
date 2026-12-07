import { readFile, rename, writeFile } from 'node:fs/promises';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import { visit } from 'unist-util-visit';

const fields = ['title', 'description', 'detail'];
const catalog = 'https://static.operit.app/market/v2/lists/all/updated/';
const output = new URL('../public/market-translations/en.json', import.meta.url);
const staging = new URL('../public/market-translations/en.json.tmp', import.meta.url);
const prior = JSON.parse(await readFile(output, 'utf8'));
const parser = unified().use(remarkParse).use(remarkGfm);
const jobs = new Map();

async function getPage(page) {
  const response = await fetch(`${catalog}page-${page}.json`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Market page ${page} returned ${response.status}`);
  return response.json();
}

function getTask(text) {
  if (!jobs.has(text)) jobs.set(text, { text });
  return jobs.get(text);
}

function prepareTranslation(source, field, existing) {
  if (!source || !/\p{Script=Han}/u.test(source)) return;
  if (existing?.[0] === source) return () => existing[1];
  if (field === 'title') {
    const task = getTask(source);
    return () => task.translation;
  }
  const edits = [];
  visit(parser.parse(source), 'text', node => {
    if (!node.position) return;
    const { start, end } = node.position;
    for (const match of source.slice(start.offset, end.offset).matchAll(/[^\r\n]+/g)) {
      const text = match[0].trim();
      if (!/\p{Script=Han}/u.test(text)) continue;
      edits.push({ offset: start.offset + match.index + match[0].indexOf(text), task: getTask(text) });
    }
  });
  return () => {
    let result = source;
    for (const { offset, task } of edits.toReversed()) {
      const text = task.translation.replace(/[\\`*\[\]<>|~_]/g, '\\$&')
        .replace(/^([#>+!-])(?=\s)/, '\\$1').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');
      result = result.slice(0, offset) + text + result.slice(offset + task.text.length);
    }
    return result;
  };
}

async function translate(batch, key) {
  const response = await fetch('https://translation.googleapis.com/language/translate/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
    body: JSON.stringify({ q: batch.map(task => task.text), source: 'zh-CN', target: 'en', format: 'text' }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Cloud Translation returned ${response.status}`);
  const { data } = await response.json();
  if (data?.translations?.length !== batch.length || data.translations.some(result => !result.translatedText)) {
    throw new Error('Cloud Translation returned an incomplete batch');
  }
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
  batch.forEach((task, index) => {
    task.translation = data.translations[index].translatedText.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, entity) => entities[entity]);
  });
}

const first = await getPage(1);
if (first.marketVersion !== 2 || !Number.isInteger(first.pageSize) || first.pageSize < 1 || !Number.isInteger(first.total) || first.total < 1) {
  throw new Error('Expected a non-empty Market v2 catalog');
}
const pages = await Promise.all(Array.from({ length: Math.ceil(first.total / first.pageSize) - 1 }, (_, index) => getPage(index + 2)));
if (pages.some(page => page.marketVersion !== 2 || page.total !== first.total || !Array.isArray(page.items))) {
  throw new Error('The catalog changed during refresh. Run the command again.');
}
const catalogEntries = [first, ...pages].flatMap(page => page.items);
const entries = new Map(catalogEntries.map(entry => [entry.id, entry]));
if (entries.size !== first.total) throw new Error('Incomplete catalog. Run the command again.');
const pending = [...entries].sort(([left], [right]) => left.localeCompare(right)).map(([id, entry]) => [id, fields.flatMap(field => {
  const source = entry[field];
  const complete = prepareTranslation(source, field, prior[id]?.[field]);
  return complete ? [{ field, source, complete }] : [];
})]);

const key = process.env.GOOGLE_TRANSLATE_API_KEY;
if (jobs.size && !key) throw new Error(`${jobs.size} new text segments require GOOGLE_TRANSLATE_API_KEY`);
let batch = [];
let length = 0;
for (const task of jobs.values()) {
  if (batch.length && (length + task.text.length > 4000 || batch.length >= 75)) {
    await translate(batch, key);
    batch = [];
    length = 0;
  }
  batch.push(task);
  length += task.text.length;
}
if (batch.length) await translate(batch, key);

const lines = pending.flatMap(([id, values]) => {
  const translations = Object.fromEntries(values.flatMap(({ field, source, complete }) => {
    const english = complete();
    return english && english !== source ? [[field, [source, english]]] : [];
  }));
  return Object.keys(translations).length ? [`  ${JSON.stringify(id)}: ${JSON.stringify(translations)}`] : [];
});
await writeFile(staging, `{\n${lines.join(',\n')}\n}\n`);
await rename(staging, output);
console.log(`English catalog updated for ${lines.length} entries (${jobs.size} translated text segments)`);
