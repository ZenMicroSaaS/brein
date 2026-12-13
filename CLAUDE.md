# CLAUDE.md — Brein-kit

Lees dit voordat je iets in deze repository verandert. Schrijf in het Nederlands, in gewone taal: de eigenaar is niet technisch.

## Wat dit is

Een **openbare, geanonimiseerde kit** van een persoonlijk kennissysteem ("het Brein") dat in Craft staat en door Claude wordt bijgehouden. De repo is een gedeelde kopie voor anderen, **niet** de plek waar het echte Brein draait:

- De **echte skills** staan in het Claude-account van de eigenaar. Deze repo bevat geanonimiseerde kopieën.
- De **echte zoekdienst** wordt uitgerold vanuit een lokale map op de Mac van de eigenaar (`~/brein-zoek`), met de echte database-ID en de geheime sleutel. Die map is geen git-repo.
- De **geplande taken** draaien als geplande taken in Claude. Hier staan alleen hun prompts.

Een wijziging hier verandert dus niets aan het werkende Brein. Andersom loopt de repo soms achter op het account: dat is normaal, en bijwerken gebeurt bewust via een pull request.

## Openbaar: privacy gaat voor alles

De repository is **publiek**. Voor elke commit:

- **Geen persoonsgegevens.** Geen namen van de eigenaar, klanten, contacten, bedrijven of plaatsen uit het echte Brein; geen e-mailadressen, telefoonnummers of inhoud van gesprekken. Schrijf "de eigenaar" en gebruik verzonnen voorbeelden (zoals "Sanne (Acme)" of "Nova Health").
- **Geen echte ID's.** Craft-space- en map-ID's blijven plaatshouders: `<SPACE_ID>`, `<ID_BREIN>`, `<ID_MENSEN>`, `<ID_ORGANISATIES>`, `<ID_GESPREKKEN>`, `<ID_IDEEEN>`, `<ID_BRONNEN>`, `<ID_REFLECTIES>`, `<ID_WERKWIJZE>`, `<ID_FEITEN_DOC>`, `<ID_FEITEN_COLLECTIE>`. In `zoekdienst/wrangler.jsonc` blijft `database_id` op `VUL-IN-NA-AANMAKEN` en `CRAFT_SPACE_ID` op `<SPACE_ID>`.
- **Geen geheimen.** Nooit `.mcp-secret`, de connector-URL (`…workers.dev/mcp/<sleutel>`), API-sleutels of tokens. `.gitignore` sluit `.mcp-secret` en `.wrangler/` al uit; houd dat zo.
- **Overnemen uit het account = anonimiseren.** Haal je een skill of taakprompt uit het Claude-account of uit Craft, vervang dan eerst alle echte namen en ID's. Controleer de diff daarna met een zoekactie op ID-achtige reeksen (UUID's, lange hexcodes) en op namen.

Twijfel je of iets persoonlijk is: laat het weg en vraag het de eigenaar.

## Indeling

| Pad | Inhoud |
|---|---|
| `README.md` | Handleiding voor wie de kit wil gebruiken: wat, hoe, installeren, spelregels. |
| `skills/<naam>/SKILL.md` | De Claude-skills. `brein-basis` bevat de spelregels die alle andere volgen (mappen, paginasjabloon, bronvermelding, relaties, Feiten). |
| `geplande-taken/N-naam.md` | Per geplande taak: schema (`CRON_TZ=Europe/Amsterdam …`), wat hij mag schrijven, en de prompt in een `text`-blok. |
| `docs/` | `schema.md` (architectuur en dagritme in Mermaid), `obsidian.md` (Markdown-map in plaats van Craft), `chatgpt.md` (ChatGPT als alternatief). |
| `zoekdienst/` | Cloudflare-worker `brein-zoek` (TypeScript): MCP-server met hybride zoeken (Vectorize + D1/FTS5), relatiegraaf en indexbeheer. |

Houd bij een wijziging de onderdelen met elkaar in lijn:

- Nieuwe of hernoemde skill → ook de lijst "Andere brein-skills" in `skills/brein-basis/SKILL.md`, de tabel en het aantal skills in `README.md`.
- Nieuwe geplande taak → ook het aantal en de lijst in `README.md` en het dagritme in `docs/schema.md`.
- Nieuwe of gewijzigde tool in de zoekdienst → ook de tooltabellen in `zoekdienst/README.md` en `skills/brein-basis/SKILL.md`.
- Werkt iets anders in Obsidian/Markdown → ook `docs/obsidian.md`.

## Zoekdienst (`zoekdienst/`)

- `src/index.ts`: MCP-server (JSON-RPC over HTTP) op `/mcp/<MCP_SECRET>`; elk ander pad geeft "Not found". Tools: `zoek`, `relaties`, `vergelijkbaar`, `index_status`, `indexeer_pagina`, `verwijder_pagina`.
- `src/lib.ts`: opknippen in stukken, links en `## Relaties`-regels lezen, reciprocal rank fusion, Craft-/Markdown-links.
- `migrations/`: D1-schema. Een schemawijziging is altijd een **nieuw** migratiebestand (`0002_…sql`); pas `0001_init.sql` niet aan.
- Bindings (`wrangler.jsonc`): `AI` (Workers AI, model `bge-m3`, 1024 dimensies), `VECTORS` (Vectorize-index `brein-zoek`, metadata-index op `map`), `DB` (D1 `brein-zoek`). Vars: `CRAFT_SPACE_ID`, `MD_VAULT`. Secret: `MCP_SECRET`.
- Pagina's met `page_id` `gdrive:<fileId>` (map "Documenten") staan bewust alleen in de index, niet in Craft. Code die opruimt mag die nooit weghalen.

Testen (in `zoekdienst/`, zonder Cloudflare-account):

```bash
npm install
npm test               # tests met nagebootste D1, Vectorize en AI
npm run typecheck
npx wrangler deploy --dry-run
```

Draai tests en typecheck na elke codewijziging; ze moeten slagen voordat je een pull request opent.

### Uitrollen

Uitrollen gebeurt **niet vanuit deze repo of vanuit een cloudsessie**, maar door de eigenaar op de Mac, in `~/brein-zoek`:

1. Wijziging hier laten samenvoegen (merge) via een pull request.
2. Alleen `src/`, `test/` en eventuele nieuwe `migrations/` naar `~/brein-zoek` kopiëren. **Niet** `wrangler.jsonc`, `.mcp-secret` of `.wrangler/` overschrijven: daar staan de echte ID's en de sleutel.
3. In `~/brein-zoek`: `npm install`, `npm test`, bij een nieuwe migratie `npx wrangler d1 migrations apply brein-zoek --remote`, dan `npx wrangler deploy`.
4. Controleren in Claude met `index_status` van de connector "Brein zoeken".

De connector-URL blijft gelijk zolang `.mcp-secret` niet verandert. Een nieuwe sleutel (`rm .mcp-secret && ./setup.sh`) betekent ook de URL in Claude aanpassen. `setup.sh` is voor een eerste installatie; gebruik het niet voor een gewone update.

Vraag de eigenaar altijd voordat er iets live gaat of de echte index of database verandert: dat raakt het werkende Brein.

## Werkwijze in deze repo

- Werk op een branch en lever op als pull request; niet rechtstreeks op `main`.
- Behoud bestaande werking en opbouw. Geen ongevraagde grote herschrijvingen van skills, taken of zoekdienst.
- Commitberichten en teksten in het Nederlands.
- Houd de stijl van de skills aan: korte zinnen, tabellen voor ID's en tools, concrete Craft-opdrachten in backticks.
- Licentie MIT. Merknamen (Craft, Claude, Cloudflare, enz.) blijven van hun eigenaars; zie "Verantwoording" in `README.md`.
