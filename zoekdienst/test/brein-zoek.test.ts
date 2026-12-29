import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { handleRpc } from "../src/index";
import { chunkText, entriesInPeriod, ftsQuery, parseLinks, parsePeriod, parseRelations, periodQuery, rrf, snippet } from "../src/lib";
import { mockEnv } from "./mock-env";

const NOVA = "8b469f4e-563e-5d75-9848-cc656fbe3997";
const NOORD = "bd415f34-5dad-521f-ad31-9a83fb6db8d2";
const VETLY = "2caa12bf-757b-596e-98b5-7d798633d543";
const ACME = "2b5a172a-f9c2-54c7-9a4e-60bd9271da8e";

const noordPage = `**In één zin:** GGD-regio Noord; prospect van [Nova Health](block://${NOVA}).

## Relaties

- prospect van → [Nova Health](block://${NOVA})

## Stand van zaken

- Financieel afhankelijk van de gemeenten; Nova Health staat niet bovenaan de digitaliseringslijst. [Bron: gesprek, 2026-11-02]
- ECD: Kidos.`;

const acmePage = `**In één zin:** investeerder in [Vetly](block://${VETLY}).

## Relaties

- investeerder in → [Vetly](block://${VETLY})
- oud-collega van → Sanne (Acme)

## Stand van zaken

- Investeerde via Ons Fonds in Vetly BV.`;

const novaPage = `**In één zin:** platform voor patiëntinformatie. Klanten: [Regio Noord](block://${NOORD}).

## Stand van zaken

- Prijsindicatie € 10.000–12.000 per jaar.`;

async function call(env: ReturnType<typeof mockEnv>, name: string, args: Record<string, unknown>) {
  const res = (await handleRpc(env, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })) as {
    result: { content: { text: string }[]; isError?: boolean };
  };
  assert.ok(!res.result.isError, res.result.content[0].text);
  return JSON.parse(res.result.content[0].text);
}

test("parseRelations reads typed lines, with and without links", () => {
  const r = parseRelations(acmePage);
  assert.deepEqual(r, [
    { type: "investeerder in", dstId: VETLY, dstTitle: "Vetly", note: "" },
    { type: "oud-collega van", dstId: null, dstTitle: "Sanne", note: "Acme" },
  ]);
  assert.equal(parseRelations("## Stand van zaken\n- a → b").length, 0);
});

test("parseLinks de-duplicates and lowercases ids", () => {
  const l = parseLinks(`[A](block://ABC-1) en [A opnieuw](block://abc-1) en [B](block://def)`);
  assert.deepEqual(l.map((x) => x.dstId), ["abc-1", "def"]);
});

test("chunkText keeps chunks under the limit and prefixes the title", () => {
  const long = Array.from({ length: 40 }, (_, i) => `## Kop ${i}\n\nAlinea nummer ${i} met wat tekst erin.`).join("\n\n");
  const chunks = chunkText("Titel", "Mensen", long, 300);
  assert.ok(chunks.length > 3);
  for (const c of chunks) {
    assert.ok(c.text.startsWith("Titel (Mensen)"));
    assert.ok(c.text.length < 300 + 40);
  }
  assert.equal(chunkText("Leeg", "", "").length, 1);
});

test("ftsQuery is injection-safe", () => {
  assert.equal(ftsQuery('budget" OR 1=1 --'), '"budget"* OR "or"*');
  assert.equal(ftsQuery("a"), null);
  assert.match(ftsQuery("Prijsmodel Nova")!, /^"prijsmodel"\* OR "nova"\*$/);
});

test("rrf merges lists and scores per page", () => {
  const m = rrf([
    [{ id: "p1#0", pageId: "p1" }, { id: "p2#0", pageId: "p2" }],
    [{ id: "p2#0", pageId: "p2" }, { id: "p1#1", pageId: "p1" }],
  ]);
  assert.ok(m.get("p2")!.score > 0 && m.get("p1")!.score > 0);
});

test("full flow: index, search hybrid, relations, similar, re-index, delete", async () => {
  const env = mockEnv();
  await call(env, "indexeer_pagina", { page_id: NOORD.toUpperCase(), titel: "Regio Noord / GGD Noord", map: "Organisaties", tekst: noordPage, gewijzigd: "2026-11-21" });
  await call(env, "indexeer_pagina", { page_id: ACME, titel: "Acme", map: "Organisaties", tekst: acmePage });
  await call(env, "indexeer_pagina", { page_id: NOVA, titel: "Nova Health", map: "Organisaties", tekst: novaPage });

  const status = await call(env, "index_status", {});
  assert.equal(status.aantal, 3);
  assert.equal(status.paginas.find((p: { title: string }) => p.title === "Acme").chunk_count, 1);

  // Keyword hit.
  const k = await call(env, "zoek", { vraag: "Kidos" });
  assert.equal(k.resultaten[0].titel, "Regio Noord / GGD Noord");
  assert.match(k.resultaten[0].link, /craftdocs:\/\/open\?spaceId=space-1&blockId=bd415f34/);

  // Meaning-ish hit via the toy synonym map (geld ~ budget ~ financieel): no shared keyword "geld" in the page.
  const s = await call(env, "zoek", { vraag: "geld" });
  assert.equal(s.resultaten[0].titel, "Regio Noord / GGD Noord");

  // Map filter.
  const f = await call(env, "zoek", { vraag: "Nova Health", map: "Mensen" });
  assert.equal(f.resultaten.length, 0);

  // Relations in both directions + mentions.
  const r = await call(env, "relaties", { naam: "nova health" });
  assert.equal(r.pagina.page_id, NOVA);
  assert.equal(r.relaties_inkomend[0].type, "prospect van");
  assert.equal(r.genoemd_in.length, 1);
  assert.equal(r.linkt_naar[0].page_id, NOORD);

  const v = await call(env, "vergelijkbaar", { page_id: NOORD });
  assert.ok(v.resultaten.length >= 1);
  assert.ok(v.resultaten.every((x: { page_id: string }) => x.page_id !== NOORD));

  // Re-index with shorter text removes stale vectors and old relations.
  await call(env, "indexeer_pagina", { page_id: ACME, titel: "Acme", map: "Organisaties", tekst: "Alleen nog een korte tekst." });
  const r2 = await call(env, "relaties", { page_id: ACME });
  assert.equal(r2.relaties_uitgaand.length, 0);

  const d = await call(env, "verwijder_pagina", { page_id: ACME });
  assert.equal(d.verwijderd, true);
  assert.equal((env.VECTORS as unknown as { store: Map<string, unknown> }).store.has(`${ACME}#0`), false);
  assert.equal((await call(env, "index_status", {})).aantal, 2);
});

test("long page is chunked and stale chunks are removed on re-index", async () => {
  const env = mockEnv();
  const long = Array.from({ length: 30 }, (_, i) => `Alinea ${i}: ${"tekst ".repeat(60)}`).join("\n\n");
  const a = await call(env, "indexeer_pagina", { page_id: "p-long", titel: "Lang", map: "Bronnen", tekst: long });
  assert.ok(a.fragmenten > 5);
  await call(env, "indexeer_pagina", { page_id: "p-long", titel: "Lang", map: "Bronnen", tekst: "kort" });
  const store = (env.VECTORS as unknown as { store: Map<string, unknown> }).store;
  assert.equal([...store.keys()].filter((k) => k.startsWith("p-long#")).length, 1);
});

test("HTTP layer: secret path, initialize, notifications, tools/list, errors", async () => {
  const env = mockEnv();
  const post = (path: string, body: unknown) =>
    worker.fetch(new Request(`https://x.dev${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env);

  assert.equal((await post("/mcp/verkeerd", { jsonrpc: "2.0", id: 1, method: "ping" })).status, 404);
  assert.equal((await post("/mcp", { jsonrpc: "2.0", id: 1, method: "ping" })).status, 404);

  const init = await (await post("/mcp/geheim-123", { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })).json() as { result: { protocolVersion: string; serverInfo: { name: string } } };
  assert.equal(init.result.protocolVersion, "2025-03-26");
  assert.equal(init.result.serverInfo.name, "brein-zoek");

  assert.equal((await post("/mcp/geheim-123", { jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);

  const list = await (await post("/mcp/geheim-123", { jsonrpc: "2.0", id: 2, method: "tools/list" })).json() as { result: { tools: { name: string }[] } };
  assert.deepEqual(list.result.tools.map((t) => t.name), ["zoek", "relaties", "vergelijkbaar", "index_status", "indexeer_pagina", "verwijder_pagina"]);

  const bad = await (await post("/mcp/geheim-123", { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "zoek", arguments: {} } })).json() as { result: { isError: boolean } };
  assert.equal(bad.result.isError, true);

  const get = await worker.fetch(new Request("https://x.dev/mcp/geheim-123"), env);
  assert.equal(get.status, 405);
  const parse = await worker.fetch(new Request("https://x.dev/mcp/geheim-123", { method: "POST", body: "{niet json" }), env);
  assert.equal(parse.status, 400);
});

import { craftLink as _cl, normId as _ni } from "../src/lib";
import { test as _t } from "node:test";
import _assert from "node:assert/strict";
_t("Google Drive-ids: hoofdletters blijven, link naar Drive", () => {
  _assert.equal(_ni("  gdrive:1wRE8Lf9dJCs6rtm "), "gdrive:1wRE8Lf9dJCs6rtm");
  _assert.equal(_ni("ABFC0D29-2333"), "abfc0d29-2333");
  _assert.equal(_cl("space", "gdrive:1wRE8"), "https://drive.google.com/open?id=1wRE8");
  _assert.equal(_cl("space", "abc"), "craftdocs://open?spaceId=space&blockId=abc");
});

test("Markdown-map (Obsidian): wikilinks, relaties en links naar de kluis", async () => {
  const { parseLinks, parseRelations, craftLink, mdId } = await import("../src/lib");
  const text = `**In één zin:** klant van [[Nova Health]].

## Relaties

- klant van → [[Organisaties/Nova Health|Nova]] (sinds 2025)
- werkt met → [[Sanne de Vries]]

Zie ook [[Sanne de Vries#Tijdlijn]].`;
  const links = parseLinks(text);
  assert.deepEqual(links.map((l) => l.dstId).sort(), ["md:nova health", "md:sanne de vries"]);
  const rels = parseRelations(text);
  assert.deepEqual(rels[0], { type: "klant van", dstId: "md:nova health", dstTitle: "Nova", note: "sinds 2025" });
  assert.equal(rels[1].dstId, "md:sanne de vries");
  assert.equal(mdId("Mensen/Jan Jansen.md"), "md:jan jansen");
  assert.equal(craftLink("s", "md:jan jansen", "Brein"), "obsidian://open?vault=Brein&file=jan%20jansen");
  assert.equal(craftLink("s", "md:jan jansen"), "jan jansen");
});

test("ftsQuery laat stopwoorden weg, tenzij er niets anders overblijft", () => {
  assert.equal(ftsQuery("wat is er afgesproken met Nova"), '"afgesproken"* OR "nova"*');
  assert.equal(ftsQuery("wie is wie"), '"wie"* OR "is"* OR "wie"*');
});

test("parsePeriod: dag, maand, jaar, open einde en fouten", () => {
  const today = "2026-12-29";
  assert.equal(parsePeriod(undefined, "", today), null);
  assert.deepEqual(parsePeriod("2026-02", "2026-02", today), { van: "2026-02-01", tot: "2026-02-28" });
  assert.deepEqual(parsePeriod("2024-02", "2024-02", today), { van: "2024-02-01", tot: "2024-02-29" });
  assert.deepEqual(parsePeriod("2026", "2026", today), { van: "2026-01-01", tot: "2026-12-31" });
  assert.deepEqual(parsePeriod("2026-11-05", undefined, today), { van: "2026-11-05", tot: today });
  assert.deepEqual(parsePeriod("2027-01", undefined, today), { van: "2027-01-01", tot: "2027-01-31" });
  for (const fout of ["december", "2026-13", "2026-02-30", "29-12-2026"]) assert.throws(() => parsePeriod(fout, undefined, today), /Ongeldige datum/);
  assert.throws(() => parsePeriod("2026-12", "2026-11", today), /ligt na/);
});

test("periodQuery gebruikt hele jaren, hele maanden en losse dagen", () => {
  assert.equal(periodQuery({ van: "2025-01-01", tot: "2026-02-02" }), '"2025" OR "2026 01" OR "2026 02 01" OR "2026 02 02"');
});

test("entriesInPeriod: de datum van de tijdlijnregel telt, niet die van de bron", () => {
  const dec = { van: "2026-12-01", tot: "2026-12-31" };
  // Zo staat een lange lijst in de index: alle regels achter elkaar.
  const chunk = "Nova Health (Organisaties)\n\n## Tijdlijn\n\n- **2026-11-03** | Kennismaking [Bron: verslag, 2026-12-01] - **2026-12-10** | Offerte verstuurd - **2026-12** | Proef gestart";
  assert.deepEqual(entriesInPeriod("Nova Health", chunk, dec), ["- **2026-12-10** | Offerte verstuurd", "- **2026-12** | Proef gestart"]);
  // Een gesprek telt mee op de datum in de titel.
  const gesprek = "2026-12-04 – Overleg – met Sanne (Gesprekken)\n\n## Besluiten\n\n- Nova start in maart";
  assert.deepEqual(entriesInPeriod("2026-12-04 – Overleg – met Sanne", gesprek, dec), ["- Nova start in maart"]);
  assert.deepEqual(entriesInPeriod("2026-11-04 – Overleg – met Sanne", gesprek, dec), []);
  // Ook als een ouder gesprek een datum uit de periode noemt.
  const ouder = "2026-11-04 – Overleg (Gesprekken)\n\n## Besluiten\n\n- Offerte wordt op 2026-12-10 getekend";
  assert.deepEqual(entriesInPeriod("2026-11-04 – Overleg", ouder, dec), []);
});

test("tekst direct onder een kop blijft vindbaar als de sectie te lang is voor één fragment", async () => {
  const env = mockEnv();
  const tekst = "## Stand van zaken\nDe planner is op 2026-12-10 opgeleverd bij Acme. " + "Verdere toelichting op de planner. ".repeat(60);
  await call(env, "indexeer_pagina", { page_id: ACME, titel: "Acme", map: "Organisaties", tekst });
  const r = await call(env, "zoek", { vraag: "opgeleverd", van: "2026-12", tot: "2026-12" });
  assert.match(r.resultaten[0].fragment, /opgeleverd bij Acme/);
});

test("snippet kiest de regel die bij de vraag past", () => {
  const regels = ["- Kantoor in Utrecht", "- Offerte van [Sanne](block://x) is getekend"];
  assert.equal(snippet(regels, "is de offerte getekend"), "- Offerte van Sanne is getekend");
  const lang = snippet(["begin ".repeat(100) + "offerte getekend"], "offerte");
  assert.ok(lang.includes("offerte getekend") && lang.length <= 402);
});

test("zoek met periode geeft alleen regels uit die periode", async () => {
  const env = mockEnv();
  const tekst = "## Tijdlijn\n- **2026-10-05** | Offerte besproken\n- **2026-12-10** | Offerte getekend door Sanne";
  await call(env, "indexeer_pagina", { page_id: NOVA, titel: "Nova Health", map: "Organisaties", tekst });
  await call(env, "indexeer_pagina", { page_id: ACME, titel: "Acme", map: "Organisaties", tekst: "## Tijdlijn\n- **2026-10-07** | Offerte afgewezen" });

  const dec = await call(env, "zoek", { vraag: "wat gebeurde er met de offerte in december 2026", van: "2026-12", tot: "2026-12" });
  assert.deepEqual(dec.periode, { van: "2026-12-01", tot: "2026-12-31" });
  assert.deepEqual(dec.resultaten.map((r: { titel: string }) => r.titel), ["Nova Health"]);
  assert.equal(dec.resultaten[0].fragment, "- **2026-12-10** | Offerte getekend door Sanne");

  const okt = await call(env, "zoek", { vraag: "offerte", van: "2026-10", tot: "2026-10" });
  assert.equal(okt.resultaten.length, 2);
  assert.equal((await call(env, "zoek", { vraag: "offerte", van: "2025", tot: "2025" })).resultaten.length, 0);
});

test("verslagen wegen lager dan de pagina zelf, behalve binnen hun eigen map", async () => {
  const env = mockEnv();
  const tekst = "De proef met de planner loopt door.";
  await call(env, "indexeer_pagina", { page_id: "p-verslag", titel: "Weekverslag", map: "Reflecties", tekst });
  await call(env, "indexeer_pagina", { page_id: "p-pagina", titel: "Planner bij Acme", map: "Organisaties", tekst: tekst + " Acme betaalt de helft en Nova Health de rest." });
  const alles = await call(env, "zoek", { vraag: "proef loopt door" });
  assert.deepEqual(alles.resultaten.map((r: { page_id: string }) => r.page_id), ["p-pagina", "p-verslag"]);
  const map = await call(env, "zoek", { vraag: "proef loopt door", map: "Reflecties" });
  assert.equal(map.resultaten[0].page_id, "p-verslag");
  assert.ok(map.resultaten[0].score > alles.resultaten[1].score);
});

test("Stand van zaken wint van een ouder open punt op dezelfde pagina", async () => {
  const env = mockEnv();
  const vulling = "Achtergrond over de samenwerking. ".repeat(34);
  const tekst = `## Open punten\n- [ ] Overeenkomst met Acme nakijken\n\n${vulling}\n\n## Stand van zaken\n- Overeenkomst met Acme is getekend\n\n${vulling}`;
  await call(env, "indexeer_pagina", { page_id: ACME, titel: "Acme", map: "Organisaties", tekst });
  const r = await call(env, "zoek", { vraag: "wat is de stand van de overeenkomst met Acme" });
  assert.match(r.resultaten[0].fragment, /is getekend/);
});
