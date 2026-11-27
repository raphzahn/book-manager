#!/usr/bin/env node
// Etappe 0 – Quellen-Spike: fragt jede ISBN bei DNB, Open Library und Google Books ab
// und schreibt einen Vergleich nach docs/spike-ergebnisse.md (+ Rohdaten als JSON).
//
// Aufruf:  node scripts/spike/lookup.mjs [isbns.txt]
// Optional: GOOGLE_BOOKS_API_KEY=... setzen (ohne Key ist das anonyme Kontingent oft erschöpft).
// Keine Abhängigkeiten, benötigt Node >= 18 (fetch).

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const listFile = process.argv[2] ?? resolve(here, 'isbns.txt');
// isbns.txt → spike-ergebnisse.md, isbns-xyz.txt → spike-ergebnisse-xyz.md
const suffix = basename(listFile, '.txt').replace(/^isbns-?/, '');
const outName = suffix ? `spike-ergebnisse-${suffix}` : 'spike-ergebnisse';
const GOOGLE_KEY = process.env.GOOGLE_BOOKS_API_KEY ?? '';
const UA = 'book-manager-spike/0.1 (private test script)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Hilfsfunktionen ----------
const decode = (s) =>
  s
    ?.replace(/&#152;|&#156;|\u0098|\u009c/g, '') // MARC-Nichtsortierzeichen
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();

function parseMarc(xml) {
  const fields = {};
  for (const m of xml.matchAll(/<datafield tag="(\d+)"[^>]*>([\s\S]*?)<\/datafield>/g)) {
    const subs = {};
    for (const s of m[2].matchAll(/<subfield code="(.)">([\s\S]*?)<\/subfield>/g)) {
      (subs[s[1]] ??= []).push(decode(s[2]));
    }
    (fields[m[1]] ??= []).push(subs);
  }
  return fields;
}

// ---------- DNB (SRU, MARC21-xml) ----------
async function dnb(isbn) {
  const url =
    'https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&maximumRecords=5' +
    '&recordSchema=MARC21-xml&query=' + encodeURIComponent(`num=${isbn}`);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  const xml = await res.text();
  const hits = Number(xml.match(/<numberOfRecords>(\d+)/)?.[1] ?? 0);
  const rec = xml.match(/<record xmlns="http:\/\/www\.loc\.gov\/MARC21\/slim"[\s\S]*?<\/record>/)?.[0];
  if (!rec) return { ok: true, found: false, hits };
  const f = parseMarc(rec);
  const t = f['245']?.[0] ?? {};
  const authors = [...(f['100'] ?? []), ...(f['700'] ?? [])]
    .filter((s) => !s.t && (s['4'] ?? []).includes('aut'))
    .map((s) => s.a?.[0]);
  // Jahr: bevorzugt aus Steuerfeld 008 (Pos. 7–10), da 264 $c auch Kurzformen wie «10/15» enthält
  const f008 = rec.match(/<controlfield tag="008">([^<]*)</)?.[1] ?? '';
  const year =
    f008.slice(7, 11).match(/^\d{4}$/)?.[0] ??
    (f['264']?.[0]?.c?.[0] ?? f['260']?.[0]?.c?.[0] ?? '').match(/\d{4}/)?.[0];
  const series = [
    ...(f['490'] ?? []).map((s) => ({ field: '490', name: s.a?.[0], vol: s.v?.[0] })),
    ...(f['830'] ?? []).map((s) => ({ field: '830', name: s.a?.[0], vol: s.v?.[0] })),
    ...(f['800'] ?? []).map((s) => ({ field: '800', name: s.t?.[0], vol: s.v?.[0] })),
  ];
  return {
    ok: true,
    found: true,
    hits,
    title: t.a?.[0],
    titlePart: [t.n?.[0], t.p?.[0]].filter(Boolean).join(' '),
    authors: authors.filter(Boolean),
    publisher: f['264']?.[0]?.b?.[0] ?? f['260']?.[0]?.b?.[0],
    year,
    series,
  };
}

// ---------- Open Library ----------
async function openLibrary(isbn) {
  const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=details`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
  const json = await res.json();
  const d = json[`ISBN:${isbn}`]?.details;
  if (!d) return { ok: true, found: false };
  return {
    ok: true,
    found: true,
    title: d.title,
    authors: (d.authors ?? []).map((a) => a.name),
    publisher: d.publishers?.[0],
    year: String(d.publish_date ?? '').match(/\d{4}/)?.[0],
    series: (d.series ?? []).map((s) => ({ field: 'series', name: s })),
    cover: Boolean(json[`ISBN:${isbn}`]?.thumbnail_url),
  };
}

// ---------- Google Books ----------
async function googleBooks(isbn) {
  const url =
    `https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}` + (GOOGLE_KEY ? `&key=${GOOGLE_KEY}` : '');
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    return { ok: false, error: `HTTP ${res.status}${body?.error?.message ? ' – ' + body.error.message.slice(0, 80) : ''}` };
  }
  const json = await res.json();
  const v = json.items?.[0]?.volumeInfo;
  if (!v) return { ok: true, found: false };
  return {
    ok: true,
    found: true,
    title: v.title,
    subtitle: v.subtitle,
    authors: v.authors ?? [],
    publisher: v.publisher,
    year: v.publishedDate?.match(/\d{4}/)?.[0],
    series: [], // Die API hat kein Serienfeld (laut Doku)
    cover: Boolean(v.imageLinks?.thumbnail),
  };
}

// ---------- Ablauf ----------
const lines = (await readFile(listFile, 'utf8')).split('\n');
const entries = lines
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => {
    const [isbn, ...rest] = l.split('#');
    return { isbn: isbn.trim().replace(/[^0-9X]/gi, ''), note: rest.join('#').trim() };
  });

const results = [];
for (const { isbn, note } of entries) {
  process.stdout.write(`${isbn} … `);
  const [d, o, g] = await Promise.all([
    dnb(isbn).catch((e) => ({ ok: false, error: e.message })),
    openLibrary(isbn).catch((e) => ({ ok: false, error: e.message })),
    googleBooks(isbn).catch((e) => ({ ok: false, error: e.message })),
  ]);
  results.push({ isbn, note, dnb: d, openLibrary: o, google: g });
  console.log([d, o, g].map((r) => (!r.ok ? 'ERR' : r.found ? 'ok' : '—')).join(' / '));
  await sleep(1100); // Open Library: max. 1 Anfrage/s ohne Identifikation
}

// ---------- Bericht ----------
const cell = (r) => {
  if (!r.ok) return `⚠️ ${r.error}`;
  if (!r.found) return '—';
  const parts = [
    `**${r.title ?? '?'}**${r.titlePart ? ' / ' + r.titlePart : ''}`,
    r.authors?.length ? r.authors.join('; ') : 'kein Autor',
    r.year ?? 'kein Jahr',
  ];
  if (r.series?.length) parts.push('Reihe: ' + r.series.map((s) => `${s.name}${s.vol ? ' (' + s.vol + ')' : ''}`).join(' · '));
  return parts.join('<br>').replace(/\|/g, '\\|');
};

const count = (src, pred) => results.filter((r) => pred(r[src])).length;
const n = results.length;
const stat = (src) => ({
  found: count(src, (r) => r.ok && r.found),
  errors: count(src, (r) => !r.ok),
  author: count(src, (r) => r.found && r.authors?.length),
  year: count(src, (r) => r.found && r.year),
  series: count(src, (r) => r.found && r.series?.length),
});
const S = { dnb: stat('dnb'), openLibrary: stat('openLibrary'), google: stat('google') };

let md = `# Spike-Ergebnisse: Buchdatenquellen\n\n`;
md += `Automatisch erzeugt von \`scripts/spike/lookup.mjs\` (Liste: \`${basename(listFile)}\`) am ${new Date().toISOString().slice(0, 10)}. `;
md += `${n} ISBNs${GOOGLE_KEY ? '' : ', Google Books **ohne** API-Key'}.\n\n`;
md += `## Übersicht\n\n| Quelle | gefunden | Fehler | mit Autor | mit Jahr | mit Reihenangabe |\n|---|---|---|---|---|---|\n`;
for (const [k, label] of [['dnb', 'DNB'], ['openLibrary', 'Open Library'], ['google', 'Google Books']]) {
  const s = S[k];
  md += `| ${label} | ${s.found}/${n} | ${s.errors} | ${s.author} | ${s.year} | ${s.series} |\n`;
}
md += `\n> «Reihenangabe» heisst nur, dass ein Feld vorhanden ist. Es kann auch eine Verlagsreihe sein (z. B. «Piper 8517»), siehe Details.\n`;
md += `\n## Details\n\n| ISBN | Erwartet | DNB | Open Library | Google Books |\n|---|---|---|---|---|\n`;
for (const r of results) {
  md += `| ${r.isbn} | ${r.note} | ${cell(r.dnb)} | ${cell(r.openLibrary)} | ${cell(r.google)} |\n`;
}

await mkdir(resolve(root, 'docs'), { recursive: true });
await writeFile(resolve(root, `docs/${outName}.md`), md);
await writeFile(resolve(here, `results${suffix ? '-' + suffix : ''}.json`), JSON.stringify(results, null, 2));
console.log('\n', JSON.stringify(S));
console.log(`→ docs/${outName}.md`);
