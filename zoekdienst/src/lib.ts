// Pure helpers for brein-zoek: chunking, relation parsing, query building and ranking.
// No Cloudflare APIs here, so everything in this file is unit-testable in Node.

export interface Chunk {
  no: number;
  text: string;
}

export interface Relation {
  type: string;
  dstId: string | null;
  dstTitle: string;
  note: string;
}

export interface Link {
  dstId: string;
  dstTitle: string;
}

export const MAX_CHUNK_CHARS = 1200;

/** Split page text into chunks of roughly MAX_CHUNK_CHARS, preferring heading and paragraph boundaries. */
export function chunkText(title: string, map: string, text: string, max = MAX_CHUNK_CHARS): Chunk[] {
  const header = `${title}${map ? ` (${map})` : ""}`;
  const clean = (text || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [{ no: 0, text: header }];

  // Split into paragraphs; keep headings attached to what follows.
  const paras = clean.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const pieces: string[] = [];
  for (const p of paras) {
    if (p.length <= max) {
      pieces.push(p);
      continue;
    }
    // Very long paragraph: split on line breaks, then on sentences, then hard-cut.
    let buf = "";
    for (const part of p.split(/(?<=[.!?])\s+|\n/)) {
      if (part.length > max) {
        if (buf) { pieces.push(buf); buf = ""; }
        for (let i = 0; i < part.length; i += max) pieces.push(part.slice(i, i + max));
        continue;
      }
      if ((buf + " " + part).trim().length > max) {
        pieces.push(buf.trim());
        buf = part;
      } else {
        buf = (buf + " " + part).trim();
      }
    }
    if (buf) pieces.push(buf);
  }

  const chunks: Chunk[] = [];
  let cur = "";
  let lastHeading = "";
  for (const piece of pieces) {
    const isHeading = /^#{1,6}\s/.test(piece);
    if (isHeading) lastHeading = piece.replace(/^#{1,6}\s+/, "");
    if (cur && (cur + "\n\n" + piece).length > max) {
      chunks.push({ no: chunks.length, text: cur });
      // Carry the last heading into the next chunk for context.
      cur = !isHeading && lastHeading ? `## ${lastHeading}\n\n${piece}` : piece;
    } else {
      cur = cur ? `${cur}\n\n${piece}` : piece;
    }
  }
  if (cur) chunks.push({ no: chunks.length, text: cur });
  return chunks.map((c) => ({ no: c.no, text: `${header}\n\n${c.text}` }));
}

const LINK_RE = /\[([^\]]+)\]\(block:\/\/([0-9A-Za-z-]+)\)/g;
const WIKI_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;

/** Page id for a page in a Markdown vault (Obsidian and the like): "md:" + file name without folder or ".md", lower case. */
export function mdId(name: string): string {
  const base = String(name || "").trim().split("/").pop()!.replace(/\.md$/i, "").trim();
  return "md:" + base.toLowerCase();
}

/** All links in a text, de-duplicated by target id: Craft block:// links and [[wikilinks]] from a Markdown vault. */
export function parseLinks(text: string): Link[] {
  const seen = new Map<string, Link>();
  for (const m of (text || "").matchAll(LINK_RE)) {
    const id = m[2].toLowerCase();
    if (!seen.has(id)) seen.set(id, { dstId: id, dstTitle: m[1] });
  }
  for (const m of (text || "").matchAll(WIKI_RE)) {
    const id = mdId(m[1]);
    if (!seen.has(id)) seen.set(id, { dstId: id, dstTitle: (m[2] || m[1].split("/").pop()!).trim() });
  }
  return [...seen.values()];
}

/** Lines in the "## Relaties" section: "- <type> → [Naam](block://id) (note)" or "- <type> → Naam (note)". */
export function parseRelations(text: string): Relation[] {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const out: Relation[] = [];
  let inSection = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^#{1,6}\s/.test(line)) {
      inSection = /^#{1,6}\s+relaties\s*$/i.test(line);
      continue;
    }
    if (!inSection || !/^[-*]\s/.test(line)) continue;
    const body = line.replace(/^[-*]\s+/, "");
    const m = body.match(/^(.+?)\s*(?:→|->)\s*(.+)$/);
    if (!m) continue;
    const type = m[1].trim().toLowerCase();
    let rest = m[2].trim();
    let dstId: string | null = null;
    let dstTitle: string;
    const lm = rest.match(/^\[([^\]]+)\]\(block:\/\/([0-9A-Za-z-]+)\)\s*(.*)$/);
    const wm = rest.match(/^\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]\s*(.*)$/);
    if (lm) {
      dstTitle = lm[1];
      dstId = lm[2].toLowerCase();
      rest = lm[3];
    } else if (wm) {
      dstTitle = (wm[2] || wm[1].split("/").pop()!).trim();
      dstId = mdId(wm[1]);
      rest = wm[3];
    } else {
      const pm = rest.match(/^([^(]+?)\s*(\(.*\))?$/);
      dstTitle = (pm ? pm[1] : rest).trim();
      rest = pm && pm[2] ? pm[2] : "";
    }
    const note = rest.trim().replace(/^\((.*)\)$/, "$1").trim();
    out.push({ type, dstId, dstTitle, note });
  }
  return out;
}

// Words that say nothing about the subject. Without this list "er" and "is" match (as prefixes) nearly every page.
const STOPWORDS = new Set(
  ("aan al als bij dan dat de den der deze die dit doe door een en er ga gaat ging had heb hebben heeft het hij hoe hun ik in is je kan " +
    "me met mij mijn na naar niet nog nu of om ons ook op over te tot uit van voor waar was wat we wel welke werd wie wij wil word wordt " +
    "zal ze zich zij zijn zo zou the and are for from how of on that this to was what when where which who with").split(" "),
);
const MONTHS =
  /^(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december|january|february|march|may|june|july|august|october)$/;

/** Search words of a question. Falls back to all words when only stop words are left. */
export function queryWords(q: string): string[] {
  const all = (q || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2);
  const words = all.filter((w) => !STOPWORDS.has(w));
  return (words.length ? words : all).slice(0, 12);
}

/** Build a safe FTS5 MATCH expression: each word quoted, prefix match, OR-combined. */
export function ftsQuery(q: string): string | null {
  const words = queryWords(q);
  return words.length ? wordsExpr(words) : null;
}

const wordsExpr = (words: string[]) => words.map((w) => `"${w}"*`).join(" OR ");

// ---------- searching by period ----------

export interface Period {
  van: string; // YYYY-MM-DD, inclusive
  tot: string; // YYYY-MM-DD, inclusive
}

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);

function bound(value: string, end: boolean): string {
  const m = value.trim().match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
  const fout = new Error(`Ongeldige datum "${value}": gebruik JJJJ-MM-DD, JJJJ-MM of JJJJ`);
  if (!m) throw fout;
  const y = Number(m[1]);
  const mo = m[2] ? Number(m[2]) : end ? 12 : 1;
  if (y < 1900 || mo < 1 || mo > 12) throw fout;
  const last = Number(iso(y, mo + 1, 0).slice(8));
  const d = m[3] ? Number(m[3]) : end ? last : 1;
  if (d < 1 || d > last) throw fout;
  return iso(y, mo, d);
}

/** Period from "van" and "tot" (JJJJ-MM-DD, JJJJ-MM or JJJJ, both inclusive). Only "van" means until today. */
export function parsePeriod(van: unknown, tot: unknown, today: string): Period | null {
  const v = String(van ?? "").trim();
  const t = String(tot ?? "").trim();
  if (!v && !t) return null;
  const from = v ? bound(v, false) : "2000-01-01";
  let to = t ? bound(t, true) : today;
  if (!t && from > to) to = bound(v, true); // a start in the future without an end: that day, month or year
  if (from > to) throw new Error('"van" ligt na "tot"');
  return { van: from, tot: to };
}

/**
 * FTS5 expression for the dates in a period. The tokenizer splits "2026-12-28" into 2026, 12 and 28,
 * so the phrase "2026 12" finds a whole month. Rough first selection: inPeriod() checks precisely.
 */
export function periodQuery(p: Period): string {
  const out: string[] = [];
  let cur = p.van;
  while (cur <= p.tot) {
    const [y, m, d] = cur.split("-").map(Number);
    if (m === 1 && d === 1 && iso(y, 12, 31) <= p.tot) {
      out.push(`"${cur.slice(0, 4)}"`);
      cur = iso(y + 1, 1, 1);
    } else if (d === 1 && iso(y, m + 1, 0) <= p.tot) {
      out.push(`"${cur.slice(0, 4)} ${cur.slice(5, 7)}"`);
      cur = iso(y, m + 1, 1);
    } else {
      out.push(`"${cur.replace(/-/g, " ")}"`);
      cur = iso(y, m, d + 1);
    }
  }
  return out.join(" OR ");
}

/** Keyword expression within a period. Month names and years in the question are dropped: the period covers them. */
export function ftsPeriodQuery(q: string, p: Period): string {
  const words = queryWords(q).filter((w) => !MONTHS.test(w) && !/^(19|20)\d\d$/.test(w));
  return words.length ? `(${periodQuery(p)}) AND (${wordsExpr(words)})` : periodQuery(p);
}

/** Longer lines that start with a heading are a long section stored on one line: heading and text together. */
const MAX_HEADING = 80;

/** The list items and paragraphs of a chunk, without the "Title (Map)" header. Long lists are stored on one line. */
export function entries(chunk: string): string[] {
  const body = chunk.includes("\n\n") ? chunk.slice(chunk.indexOf("\n\n") + 2) : "";
  return body
    .split(/\n+|\s(?=- (?:\*\*|\[[ xX]\] ))|(?<=[\]).])\s(?=- )/)
    .map((e) => e.trim())
    .filter((e) => e && !(/^#{1,6}\s/.test(e) && e.length <= MAX_HEADING) && e.replace(/\[Bron:[^\]]*\](\([^)]*\))?/g, "").trim());
}

const inRange = (date: string, p: Period) =>
  date.length === 7 ? date >= p.van.slice(0, 7) && date <= p.tot.slice(0, 7) : date >= p.van && date <= p.tot;

/**
 * The entries of a chunk that belong to a period. A timeline line counts by its own date, not by the date of its source.
 * On a dated page (conversations, daily pages) the date in the title decides; elsewhere any date in the line counts.
 */
export function entriesInPeriod(title: string, chunk: string, p: Period): string[] {
  const titleDate = title.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  return entries(chunk).filter((e) => {
    const own = e.match(/^[-*]\s+\*\*(\d{4}-\d{2}(?:-\d{2})?)\b/)?.[1];
    if (own) return inRange(own, p);
    if (titleDate) return inRange(titleDate, p);
    return (e.match(/(?<![\w-])\d{4}-\d{2}-\d{2}(?![\w-])/g) ?? []).some((d) => inRange(d, p));
  });
}

// ---------- ranking ----------

/** Reports and reflections repeat what is on the pages themselves, so they count for less. */
export const REPORT_MAPS = new Set(["Bronnen", "Reflecties"]);
export const REPORT_WEIGHT = 0.7;
/** "Stand van zaken" holds what is true now, so it wins from older lines on the same page. */
export const CURRENT_WEIGHT = 1.25;
/** A page whose title contains every search word is the page about that subject ("wie is ..."). */
export const TITLE_WEIGHT = 1.3;

export function titleMatches(title: string, q: string): boolean {
  const inTitle = new Set(queryWords(title));
  const words = queryWords(q);
  return words.length > 0 && words.every((w) => inTitle.has(w));
}

export interface Ranked {
  id: string;
  pageId: string;
}

/** Reciprocal rank fusion over several ranked lists of chunks; returns best score per page. */
export function rrf(lists: Ranked[][], k = 60, weight: (chunkId: string) => number = () => 1): Map<string, { score: number; bestChunk: string }> {
  const chunkScores = new Map<string, { score: number; pageId: string }>();
  for (const list of lists) {
    list.forEach((item, idx) => {
      const prev = chunkScores.get(item.id) || { score: 0, pageId: item.pageId };
      prev.score += 1 / (k + idx + 1);
      chunkScores.set(item.id, prev);
    });
  }
  const pages = new Map<string, { score: number; bestChunk: string }>();
  for (const [chunkId, { score: raw, pageId }] of chunkScores) {
    const score = raw * weight(chunkId);
    const p = pages.get(pageId);
    if (!p) pages.set(pageId, { score, bestChunk: chunkId });
    else {
      // Page score: best chunk plus a small bonus for additional matching chunks.
      if (score > p.score) pages.set(pageId, { score: score + p.score * 0.1, bestChunk: chunkId });
      else p.score += score * 0.1;
    }
  }
  return pages;
}

/** Fragment for display: the entries that share the most words with the question, in page order, without link targets. */
export function snippet(items: string[], q: string, len = 400): string {
  const words = queryWords(q);
  const plain = items.map((e) => e.replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1").replace(/\s+/g, " ").trim());
  const ranked = plain
    .map((text, i) => {
      const low = text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
      return { i, text, hits: words.filter((w) => low.includes(w)).length };
    })
    .sort((a, b) => b.hits - a.hits || a.i - b.i);
  const picked: typeof ranked = [];
  let used = 0;
  for (const r of ranked) {
    if (picked.length && (used + r.text.length > len || (r.hits === 0 && ranked[0].hits > 0))) continue;
    picked.push(r);
    used += r.text.length;
  }
  return picked
    .sort((a, b) => a.i - b.i)
    .map((r) => shorten(r.text, words, len))
    .join("\n");
}

function shorten(text: string, words: string[], len: number): string {
  if (text.length <= len) return text;
  const low = text.toLowerCase();
  const hits = words.map((w) => low.indexOf(w)).filter((i) => i >= 0);
  const first = hits.length ? Math.min(...hits) : 0;
  const start = first < len - 80 ? 0 : first - 80;
  return (start > 0 ? "…" : "") + text.slice(start, start + len).trim() + (start + len < text.length ? "…" : "");
}

export function craftLink(spaceId: string, pageId: string, vault?: string): string {
  if (pageId.startsWith("gdrive:")) return `https://drive.google.com/open?id=${pageId.slice(7)}`;
  if (pageId.startsWith("md:")) {
    const file = pageId.slice(3);
    return vault ? `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(file)}` : file;
  }
  return `craftdocs://open?spaceId=${spaceId}&blockId=${pageId}`;
}

/** Craft ids are case-insensitive UUIDs; Google Drive ids (prefix "gdrive:") are case-sensitive. */
export function normId(id: string): string {
  const v = String(id || "").trim();
  return v.toLowerCase().startsWith("gdrive:") ? "gdrive:" + v.slice(7) : v.toLowerCase();
}

/** Extract an embedding matrix from a Workers AI response, tolerating shape differences between models. */
export function extractVectors(res: unknown): number[][] {
  const r = res as { data?: unknown; response?: unknown };
  const cand = Array.isArray(r?.data) ? r.data : Array.isArray(r?.response) ? r.response : null;
  if (!cand || !cand.length || !Array.isArray(cand[0])) {
    throw new Error("Onverwacht antwoord van het embeddingmodel");
  }
  return cand as number[][];
}
