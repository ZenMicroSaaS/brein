---
name: "brein-vraag"
description: "Beantwoord vragen uit je Brein in Craft, met links naar de pagina's. Bij \"wat weet ik over…\", \"wie is…\", \"wat spraken we af met…\", \"zoek in mijn Brein\"."
---

# Brein-vraag — antwoorden uit het Brein

Lees eerst de skill **brein-basis** voor de mappen, folderId's en spelregels.

Deze skill **leest alleen**. Er wordt niets opgeslagen, tenzij de eigenaar daar daarna expliciet om vraagt.

## Stappen

1. **Begrijp de vraag.** Welke personen, organisaties, projecten of onderwerpen komen erin voor? Welke tijdsperiode?
2. **Zoek in het Brein.**
   - Begin met `zoek` van de zoekdienst Brein zoeken (vindt ook andere bewoordingen). Elk resultaat heeft een titel, een link, een fragment en de datum `gewijzigd`.
   - Daarna zo nodig Craft `search "<naam of trefwoord>" --limit 5` voor elke entiteit; probeer ook naamvarianten en synoniemen (Nederlands én Engels).
   - Controleer welke treffers in een Brein-map staan. Gebruik zo nodig `documents list --folder <folderId>` voor Mensen, Organisaties, Gesprekken of Ideeën & Concepten om titels te vergelijken.
   - Batch onafhankelijke zoekopdrachten met puntkomma's in één `craft_read`-aanroep.
3. **Lees de relevante pagina's.** `blocks get <rootBlockId> --format markdown`. Volg links:
   - `internal-links get --to-document <id>` toont welke pagina's ernaar verwijzen (backlinks), bijvoorbeeld alle gesprekken met een persoon.
   - `internal-links get --from-document <id>` toont waar een pagina naar linkt.
   Lees zo weinig pagina's als nodig; begin bij de entiteitspagina en de meest recente gesprekken.
4. **Kijk zo nodig buiten het Brein.** Staat het antwoord niet (volledig) in het Brein, zoek dan in de rest van Craft (bijvoorbeeld projectdocumenten onder Werk). Zeg er duidelijk bij dat die informatie van buiten het Brein komt. Pas daarna, en alleen als de vraag erom vraagt, het web.
5. **Antwoord.**
   - Begin met het antwoord zelf, kort en direct.
   - Zet bij elke bewering waar het vandaan komt, als Craft-link: `[paginatitel](craftdocs://open?spaceId=<SPACE_ID>&blockId=<rootBlockId>)`.
   - **Citaat, bron en datum.** Onderbouw elke belangrijke bewering met een letterlijk citaat uit de pagina, zodat de eigenaar het zelf kan controleren. Gebruik dit vaste format:
     > "letterlijke zin uit de pagina"
     > — [paginatitel](craftdocs://…), JJJJ-MM-DD
     - Neem het citaat woord voor woord over uit de gelezen pagina (of uit het fragment van `zoek`). Vat het niet samen en verbeter het niet. Laat `block://`-links en opmaak weg, en kort af met … als de zin lang is.
     - De datum is de datum van het moment zelf: de gespreksdatum, de datum van de tijdlijnregel, of de `datum` van een feit. Is die er niet, gebruik dan `gewijzigd` uit de zoekdienst en schrijf erbij "(laatst gewijzigd)".
     - Zijn er meerdere citaten over hetzelfde, zet dan de nieuwste bovenaan. Spreken ze elkaar tegen, toon ze allebei met hun datum.
     - Bij een kort antwoord met één bron is één citaat genoeg.
   - Neem de oorspronkelijke bronvermelding over als die ertoe doet ("volgens de eigenaar zelf", "uit het gesprek van 12 november").
   - Benoem tegenstrijdigheden tussen pagina's in plaats van er één te kiezen.
   - Benoem wat ontbreekt of verouderd lijkt (bijvoorbeeld: laatste tijdlijnregel is meer dan een half jaar oud).

## Als er niets gevonden wordt

Zeg niet alleen "niets gevonden". Meld welke zoektermen zijn geprobeerd, geef wat wél bekend is (ook van buiten het Brein), en bied in één zin aan om er een pagina voor te maken als het onderwerp dat waard is.

## Nieuwe informatie tijdens het gesprek

Vertelt de eigenaar iets nieuws terwijl hij een vraag stelt ("Jan zit trouwens nu bij Acme"), sla het niet automatisch op. Bied aan het bij te werken; doe het pas na een ja, volgens brein-basis.