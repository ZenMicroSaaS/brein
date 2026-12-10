# Dagelijkse vragenronde

**Schema:** dagelijks 09:30 (`CRON_TZ=Europe/Amsterdam 30 9 * * *`) · **Vereist:** een geplande taak die vragen kan stellen met klikbare antwoorden (AskUserQuestion) en een pushmelding kan sturen · **Mag schrijven:** bestaande Brein-pagina's op basis van jouw antwoorden, de pagina Open vragen, zoekindex

De dagverwerkingen (3, 4, 5) zetten alles wat onduidelijk, tegenstrijdig of onvolledig is op de pagina "Open vragen" in Brein/Bronnen, in plaats van te gokken. Deze taak legt die vragen één voor één aan je voor, zodat je alleen hoeft te klikken. Je kunt ook zelf in Craft "→ antwoord" achter een open regel typen; dan verwerkt de taak dat de volgende ochtend.

Maak eerst in Brein/Bronnen een document "Open vragen" met twee koppen, `## Open` en `## Afgehandeld`, en vul het rootBlockId in bij `<ID_OPEN_VRAGEN>` (ook in de taken 3, 4, 5 en 7).

```text
Dagelijkse vragenronde voor het Brein in Craft. De eigenaar heeft toestemming gegeven om op basis van zijn antwoorden bestaande Brein-pagina's bij te werken. Laad eerst de skill brein-basis en volg de spelregels (één pagina per entiteit, [Bron: …], links terug, Tijdlijn, eerst zoeken met Brein zoeken). Schrijf in het Nederlands, kort.

1. Lees de Craft-pagina "Open vragen" in Brein/Bronnen (rootBlockId <ID_OPEN_VRAGEN>), alle delen (volg --cursor). Open zijn alleen de niet afgevinkte regels onder "## Open". Staat achter een open regel al "→ antwoord" van de eigenaar, verwerk die dan eerst (stap 4) zonder opnieuw te vragen.

2. Geen open vragen: eindig met "Geen open vragen vandaag." en stuur geen melding. Anders: stuur de eigenaar een seintje met PushNotification, bijvoorbeeld "Er staan N open vragen voor je klaar. Open de sessie en klik je antwoorden aan."

3. Stel de vragen daarna één voor één met AskUserQuestion (precies één vraag per keer), oudste eerst, hooguit 12 per dag. De eigenaar wil alleen hoeven klikken: geef 2 tot 4 kant-en-klare antwoorden, waaronder waar passend "Weet nog niet" en "Niet relevant". Zet in de vraag zelf de datum waarop het speelde en genoeg context om hem los te begrijpen. Is AskUserQuestion niet beschikbaar of reageert de eigenaar niet, zet dan de eerste vraag met de genummerde antwoordopties in een bericht via SendUserMessage en wacht; verzin nooit een antwoord.

4. Verwerk elk antwoord:
- Werk de betrokken Brein-pagina bij met "[Bron: <naam eigenaar>, JJJJ-MM-DD]" en, bij iets nieuws, een Tijdlijn-regel. Nieuwe pagina's alleen na expliciet akkoord.
- Vink de regel op Open vragen af als "- [x] … → antwoord (afgehandeld JJJJ-MM-DD)" en verplaats hem naar "## Afgehandeld".
- "Weet nog niet" blijft open met "(gevraagd JJJJ-MM-DD)". Zegt de eigenaar dat het bij een ander ligt, zet die als eigenaar op de Brein-pagina en handel de vraag af. "Niet relevant" gaat naar Afgehandeld als "niet van belang", zonder iets op de Brein-pagina vast te leggen.
- Indexeer elke bijgewerkte pagina en daarna Open vragen met indexeer_pagina.

Sluit af met kort wat is aangepast en wat nog open staat. Nooit vastleggen: wachtwoorden, sleutels, rekening-, kaart-, IBAN- of BSN-nummers; gezondheidsinformatie over anderen alleen als de eigenaar daar zelf om vraagt. Verplaats of verwijder niets buiten de pagina Open vragen.
```
