---
name: "plaud-naar-craft"
description: "Zet een Plaud-opname in Craft: nieuwe samenvatting uit transcript plus Plaud-summary, meetinggegevens, actiepunten en het ruwe transcript als subpagina. Bij \"zet opname X in Craft bij Y\"."
---

# Plaud-opname naar Craft

De eigenaar geeft aan **welke opname** en **waar in Craft** die moet komen. Jij zet de meeting daar netjes neer. Schrijf in het Nederlands, tenzij de meeting in een andere taal was.

## 0. Input vaststellen

- **Opname**: zoek met `plaud__list_files`, op datum (`date_from`/`date_to`) of op naam (`query`). Passen er meerdere opnames of is het niet eenduidig? Laat de eigenaar dan kiezen uit de kandidaten (titel, datum, duur). Gok nooit.
- **Plek in Craft**: dit is een map, een bestaand document of een Craft-link.
  - Bij een link: `documents resolve-link <url>` geeft het rootBlockId.
  - Bij een naam: `search <naam>` of `folders list --filter <naam>`.
  - Is het een **map**? Maak dan een nieuw document met `documents create --title <titel> --folder <folderId>`.
  - Is het een **document**? Voeg de meeting dan onderaan dat document toe, met de titel als h1-kop.
  - Is de plek onduidelijk of zijn er meerdere treffers? Vraag het na voordat je iets schrijft.
- Is Plaud niet ingelogd? Roep dan eerst `plaud__login` aan.

## 1. Analyseren: transcript naast Plaud-summary

- Haal de metadata op met `plaud__get_file <id>`.
- Haal de Plaud-notities op met `plaud__get_note <id>`: de AI-summary, eventuele template-tabs en de highlights.
- Haal het **volledige** transcript op met `plaud__get_transcript <id>` (block `transaction`, `limit` 500). Blijf pagineren met `next_cursor` tot er geen cursor meer terugkomt.
- Haal ook `mark_memo` op. Highlights zijn momenten die de eigenaar zelf belangrijk vond en verdienen daarom nadruk.
- Vergelijk de Plaud-summary met het transcript en noteer voor jezelf:
  - wat er in de summary **ontbreekt**, zoals besluiten, afspraken, bedragen, data, namen en actiepunten;
  - wat er **onjuist of te stellig** in staat;
  - welke namen van personen, organisaties of producten verkeerd gespeld zijn.

## 2. Nieuwe samenvatting maken

Schrijf één nieuwe samenvatting op basis van het transcript **én** de Plaud-summary. Bij verschillen is het transcript leidend. Gebruik deze opbouw:

- **Kern**: 2–4 zinnen over waar het gesprek over ging en wat de uitkomst was.
- **Besproken onderwerpen**: per onderwerp een korte alinea of een paar bullets.
- **Besluiten**
- **Open vragen / vervolg**: alleen als die er zijn.

Actiepunten komen in een eigen blok onder de samenvatting (stap 3). Verzin niets. Wat in het transcript onzeker is (onverstaanbaar, onduidelijk wie het zei), markeer je als onzeker.

## 3. Actiepunten

- Verzamel alle actiepunten uit het transcript en de Plaud-summary, zonder dubbelingen.
- Zet ze onder de kop `## Actiepunten` als Craft-taken: `- [ ] <wie>: <wat> (deadline: <datum>)`.
  - Laat de deadline weg als die niet genoemd is.
  - Is niet duidelijk wie het oppakt? Zet dan "onbekend".
- Zijn er geen actiepunten? Laat de kop dan weg.

## 4. In Craft zetten

Zet de onderdelen in deze volgorde op de pagina, van boven naar beneden:

1. **Titel**: de titel van de Plaud-summary, dus de opnamenaam in Plaud. Bij een nieuw document is dat de documenttitel, bij een bestaand document een h1-kop.
2. **Meetinggegevens** in een callout:
   ```
   <callout>**Datum:** dinsdag 24 november 2026
   **Starttijd:** 10:00
   **Duur:** 7 min
   **Deelnemers:** <jouw naam>, …</callout>
   ```
   - Plaud-tijden (`start_at`) zijn **UTC**. Reken ze om naar Europe/Amsterdam.
   - Haal de deelnemers uit de sprekernamen in het transcript, aangevuld met namen die in het gesprek genoemd worden. Gok geen namen. Staan er alleen generieke labels ("Speaker 1")? Zet dan wat je wel weet en meld de rest aan de eigenaar.
3. **De nieuwe samenvatting** (stap 2).
4. **Actiepunten** (stap 3).
5. **Subpagina "Transcript"** (stap 5), als laatste.

Schrijf zoveel mogelijk in één `blocks add --json` met een array, in plaats van in veel losse aanroepen.

## 5. Transcript als aparte subpagina, onbewerkt

- Maak onderaan de meeting een subpagina `Transcript – <opnamenaam>` aan met een tekstblok met `textStyle: "page"`. Lees het ID van die subpagina en voeg de transcriptblokken toe met `blocks add --id <subpageId>`. Werkt `page` niet? Probeer dan `card`, of bekijk met `blocks get` hoe bestaande subpagina's zijn opgebouwd.
- Gebruik het **ruwe** `transaction`-transcript, niet `transaction_polish`.
- **Geen bewerkingen**: niet corrigeren, niet inkorten, niet samenvatten, geen spelling verbeteren en geen namen aanpassen. Je voegt alleen vorm toe, met één blok per uitspraak:
  `**[hh:mm:ss] Spreker:** tekst precies zoals Plaud hem geeft`
- Voeg het transcript toe in batches van 50–100 uitspraken per JSON-array tot alles erin staat. Controleer daarna of het aantal blokken gelijk is aan het aantal uitspraken.

## Afronden

- Controleer met `blocks get <docId> --depth 1` dat titel, callout, samenvatting, actiepunten en transcript-subpagina in die volgorde staan.
- Meld de eigenaar kort:
  - waar de meeting staat, met link;
  - wat de belangrijkste verschillen met de Plaud-summary waren;
  - welke deelnemers je niet kon vaststellen.
- Schrijf niets naar andere plekken in Craft of naar het Brein, tenzij de eigenaar daarom vraagt. Wil hij de meeting in zijn Brein verwerken? Daar is de skill `brein-gesprek` voor.