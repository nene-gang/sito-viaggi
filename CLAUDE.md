# sito-viaggi — contesto di progetto

> File di passaggio di consegne. Claude Code legge automaticamente `CLAUDE.md` dalla radice del repo.
> Stato verificato sul commit `68d951a` (9 agosto 2026). Documento scritto il 29 novembre 2026:
> se nel frattempo ci sono stati commit, **rileggi il codice prima di fidarti di questo file**.

---

## 1. L'idea

App web personale di Nene per registrare e visualizzare i propri viaggi: mappa interattiva,
itinerari giorno per giorno, statistiche di copertura geografica ("Wandex"), e una parte social
con gli amici. Progetto di apprendimento oltre che di uso reale: Nene è functional analyst,
impara costruendo.

**Come lavorare con lei** (da istruzioni di progetto, da rispettare):
- step incrementali, un pezzo alla volta, con check-in espliciti
- spiegare *cosa* e *perché*, non solo consegnare codice
- se ci sono più opzioni: trade-off prima, poi una raccomandazione
- produrre prima, segnalare dubbi e gap alla fine (eccezione: le scelte architetturali si
  discutono prima)
- risposte concise e tecniche, percorsi di interfaccia espliciti, output copia-incollabili

---

## 2. Stack e infrastruttura

| Pezzo | Scelta |
|---|---|
| Frontend | React 19 + Vite, React Router |
| Hosting | Cloudflare Pages, deploy automatico da GitHub |
| Backend | Cloudflare **Pages Functions** (`functions/api/[[path]].js`, ~1100 righe, rotta catch-all) |
| Database | Cloudflare **D1** (SQLite) — nome `sito-viaggi-db`, binding `sito_viaggi_db` |
| AI | Cloudflare **Workers AI**, modello `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, binding `AI` |
| Mappa | Leaflet + react-leaflet; tessere CARTO Positron (chiave `VITE_CARTO_KEY`); Nominatim per il geocoding; Overpass API per i POI |
| Auth | Google SSO + email/password PBKDF2, entrambi su Pages Functions |
| PDF | `pdfjs-dist`, import dinamico, estrazione testo lato client |

- Repo: `https://github.com/nene-gang/sito-viaggi.git` · Account Cloudflare: `elena-gallarate`
- Ambiente: **Windows, Prompt dei comandi** (non PowerShell: execution policy). Più PC sincronizzati via git.
- Wrangler non è installato globalmente: si usa con `npx`.
- Piano Cloudflare **gratuito, senza carta di credito registrata** — vincolo che ha già condizionato
  scelte di architettura (vedi §7).

### Comandi che servono davvero

```
npm run dev                 # sviluppo locale
npm run build               # build di verifica
npm run lint                # eslint
npx wrangler d1 execute sito-viaggi-db --remote --file=database/migrazione_xxx.sql
npx wrangler pages deployment tail --project-name sito-viaggi   # log live delle Pages Functions
```

**Il deploy si fa solo con `git push`.** Mai `npx wrangler deploy`: è il comando dei Worker, non
di Pages. Il Worker legacy e il suo `wrangler.jsonc` sono stati rimossi dal repo (novembre 2026);
senza file di configurazione `d1 execute --remote` trova il database per nome tramite l'API.
**Non aggiungere un `wrangler.jsonc` per Pages** senza decidere: se presente, Cloudflare lo usa al
posto dei binding impostati dalla dashboard, e se non dichiara anche `AI` il binding sparisce.

---

## 3. Modello dati (D1)

`viaggi` → `tappe` → `giorni` → `attivita`, più `checklist_voci`, `utenti`, `amicizie`,
`wandex_catalogo`, `wandex_voci`.

- Un viaggio ha tre stati: **`bozza` → `futuro` → `passato`**.
- `tappe` tiene `lat`/`lng` (nullable), `paese_iso`, `ordine`, `notti`, `data_arrivo`,
  `data_partenza`, e **tre colonne TEXT che contengono JSON**: `hotel`, `trasporto_arrivo`,
  `trasporto_partenza`. Vanno sempre serializzate in scrittura e `JSON.parse`-ate in lettura.
- Le migrazioni sono file numerati in `database/`, applicati a mano con wrangler. `schema.sql`
  è lo schema di partenza, non è rigenerato.

---

## 4. Com'è fatto il frontend

`src/pages/Home.jsx` (~600 righe) è il contenitore: tiene la sidebar, lo stato dei viaggi e
decide quale sezione mostrare con una catena di ternari su `sezioneAttiva`. Le sezioni sono
`mappa`, `i-miei-viaggi`, `statistiche` ("Collect 'em all"), `amici`, `sfide`.

Componenti principali in `src/components/`: `FormViaggio` (il form classico di creazione e
modifica), `ChatNuovoViaggio`, `PannelloFonte`, `Mappa`, `MappaWandex`, `PannelloTappa`,
`AlloggioTappa`, `TrasportoTappa`, `RicercaLuogo`.

**Variabili CSS** (in `src/index.css`) — usare queste, non inventarne:
`--bg`, `--text`, `--text-light`, `--text-muted`, `--surface`, `--border`, `--border-light`,
`--accent`, `--accent-soft`, `--radius-md`, `--font-serif`.

---

## 5. La funzionalità AI (il lavoro più recente, agosto 2026)

Obiettivo: creare un viaggio senza compilare a mano decine di campi. Si incolla una mail di
conferma (o si carica un PDF) e l'app propone una bozza da correggere.

### Principi architetturali — non romperli

1. **L'agente propone, non scrive.** La rotta AI non tocca il database. Produce un JSON che il
   frontend mostra in anteprima; il salvataggio passa dal normale `POST /api/viaggi`.
2. **Le coordinate non le fa il modello.** Gli LLM allucinano lat/lng in modo plausibile. Il
   modello estrae solo i *nomi*; le coordinate arrivano da Nominatim, con i candidati in una
   tendina per i casi ambigui. Le chiamate a Nominatim sono distanziate di 1,1 s (limite: 1/s).
3. **Verifica deterministica dopo il modello.** `verificaProposta()` in `[[path]].js` ricontrola
   in JavaScript tutto ciò che è ricontrollabile: codici di prenotazione cercati nel testo
   originale (se non ci sono, campo svuotato), date in ISO, notti ricalcolate dalle date, periodo
   del viaggio derivato dai dati. Gli scarti finiscono in un array `avvisi` mostrato all'utente.
   Nato da un caso reale: il modello aveva storpiato una cifra di un codice di 16 cifre.
4. **La chat non è generata da un LLM.** Le domande iniziali sono bottoni scritti a mano:
   istantanei, gratis, prevedibili. Il modello interviene solo dove serve leggere del testo.

### I pezzi

- **`POST /api/viaggi/proponi`** — richiede sessione, accetta `{ testo, modello? }`, risponde con
  `{ proposta, avvisi, uso, durata_ms }`. Schema JSON con `tipo_fonte` (enum), `titolo`, date,
  `tappe[]` (con campi `alloggio_*` piatti e un flag `incerta`) e `tratte[]` (da/a/scali/data/
  mezzo/riferimento). **Tappe e tratte sono separate di proposito**: senza questa distinzione il
  modello trasformava ogni scalo aeroportuale in una tappa.
- **`ChatNuovoViaggio.jsx`** — si apre al posto del form su "Nuovo viaggio". Tre rami: prenotazioni
  (completo), "ho un'idea" (segnaposto, non costruito), form classico. Anteprima correggibile,
  geocoding automatico, salvataggio in stato `bozza`. Non si chiude cliccando fuori, e la ✕ chiede
  conferma se c'è lavoro in corso.
- **`PannelloFonte.jsx`** — il riquadro incolla-testo + carica-PDF, condiviso tra chat e form.
  Sotto i 120 caratteri estratti presume che il PDF sia una scansione e invita a incollare a mano.
  `pdfjs-dist` pesa ~1,7 MB: è in import dinamico apposta, il bundle principale non è cresciuto.
- **`src/utils/fusioneFonti.js`** — accumulo di più fonti su una bozza sola. Regola centrale:
  **vince sempre il dato già presente**; la fonte nuova riempie solo i campi vuoti e le
  discordanze vanno negli `avvisi` senza sovrascrivere. Abbinamento tappe per nome normalizzato
  (senza accenti/maiuscole), notti sempre ricalcolate, riordino cronologico. Usato sia in
  creazione sia in modifica.

### Costi

~100 neuron per chiamata su una mail tipica (~2.000 token). Quota gratuita: 10.000 neuron/giorno
**per account, non per utente** → circa 85-100 analisi al giorno in tutto. Finché l'utente è una
sola persona va bene; con gli amici dentro serve un limite per utente, non ancora implementato.

---

## 6. Trappole già pagate care

- **Binding sul progetto sbagliato.** Il binding AI (e qualunque altro) va aggiunto al progetto
  **Pages** `sito-viaggi` (Workers & Pages → `sito-viaggi` → Settings → Bindings), non al Worker
  legacy `sito-viaggi-worker`. Ha causato più cicli di debug.
- **"Non si salva" → guarda prima il payload.** Nella scheda Network del browser, la richiesta
  `PUT`, scheda Payload. Ha risolto in un minuto un problema su cui si girava da un'ora.
  Il bug vero era che `GET /api/viaggi` (lista) selezionava solo alcune colonne delle tappe:
  il form veniva aperto con un oggetto amputato e il salvataggio scriveva i vuoti sul database,
  **cancellando davvero i dati**. Risolto con `SELECT *` + parse dei campi JSON. Se si riduce
  di nuovo quella query per efficienza, va rifatto lo stesso danno.
- **`null` vs `''`.** Le tappe arrivano dal DB con `null` nei campi vuoti, ma gli input controllati
  di React vogliono stringhe. `normalizzaTappa()` e `haNotti()` in `FormViaggio.jsx` esistono per
  questo: un confronto `notti !== ''` passava con `null` e azzerava la data di partenza.
- **Vite e le dipendenze nuove:** `package.json` e `package-lock.json` vanno committati, altrimenti
  la build su Cloudflare fallisce con "failed to resolve import".
- **ESM:** `"type": "module"` in `package.json`, quindi gli script di utilità usano `import`, non `require`.
- **git su Windows** è case-insensitive: rinominare un file cambiando solo le maiuscole richiede
  due passaggi con un nome temporaneo.
- **Dopo mutazioni annidate** (giorni/attività) conviene un refetch completo del viaggio invece
  del patching ottimistico dello stato.
- **Tessere CARTO con la scritta "API KEY REQUIRED".** Da fine 2026 CARTO vuole una chiave
  gratuita (carto.com/basemaps/apikey). L'indirizzo delle tessere sta **solo** in
  `src/utils/tessereMappa.js` (usato da tutte e 5 le mappe); la chiave arriva da `VITE_CARTO_KEY`,
  variabile di tipo **Text** su Cloudflare Pages (Settings → Variables and Secrets, Production e
  Preview) e in `.env.local` per lo sviluppo. Vite la legge **alla build**: dopo averla aggiunta o
  cambiata serve un nuovo deploy.
- **Effect che dipendono da un oggetto tappa/viaggio:** `Home.jsx` ricrea quegli oggetti a ogni
  modifica o refetch. Un `useEffect` con l'oggetto intero tra le dipendenze riparte ogni volta
  (era il motivo per cui la mappa tornava da sola sulla tappa). Dipendere da `id` e dai campi che
  servono davvero.

---

## 7. Cosa resta da fare

### Deciso ma non costruito
- **Ramo "ho un'idea"** della chat: il generativo vero (proporre un itinerario da zero). Oggi è
  solo una bolla segnaposto. È l'unico punto dove una conversazione multi-turno col modello ha senso.
- **Geocoding automatico anche nel form di modifica.** Una tappa aggiunta lì da una fonte arriva
  senza coordinate e non compare sulla mappa finché non la si sistema a mano. Nella chat invece c'è.
- **Limite di chiamate AI per utente** (vedi §5, costi).
- **Sezione Sfide**: esiste solo `Sfide.jsx` come pagina "lavori in corso". Funzionalità mai progettata.
- **Import CSV** dei viaggi: nato come richiesta iniziale, poi accantonato perché l'assistente AI
  risolveva il problema più a fondo. Con l'incolla-testo è in buona parte già coperto.

### In attesa di una decisione di Nene
- **Archiviare i PDF allegati alla tappa** (consultabili dopo). Richiede R2, che ha un piano
  gratuito ampio (10 GB) ma **esige una carta di credito per l'attivazione** — Nene finora ha
  scelto di restare senza. Se si procede servono una tabella `allegati` e una rotta che serva il
  file solo al proprietario dopo il controllo di sessione: un bucket pubblico esporrebbe i codici
  di prenotazione.
- **OCR per le immagini** (JPG delle conferme): rimandato. Tesseract.js pesa molto e rende male su
  foto storte; un modello di visione costa parecchi più neuron.

### Pulizia tecnica
- **Fatto (novembre 2026):** `.gitignore` corretto e `.wrangler/` tolta dal tracking; rimossi il
  file `(`, `src/data/statistiche.js` e il Worker legacy (`worker/`, `wrangler.jsonc`). Sulla
  dashboard Cloudflare il Worker `sito-viaggi-worker` può esistere ancora: va eliminato da lì.
- `backup_prima_login_nativo.sql` andrebbe valutato (è un dump del database).
- Lint (novembre 2026): rimossi import/variabili inutilizzati; costanti `HOTEL_VUOTO` e
  `ATTIVITA_VUOTA` spostate in `src/utils/vuoti.js`; `useUtente` spostato in
  `src/contesto/useUtente.js` (il Provider resta in `UtenteContesto.jsx`). Regola: un file `.jsx`
  esporta solo componenti. **Lint a zero**: tenerlo così (`npm run lint` prima di ogni commit).
- **Fatto (novembre 2026): confini leggeri.** La vista globale usa `public/confini.geojson`
  (557 kB, ~190 kB compresso) invece dei 14,6 MB scaricati da raw.githubusercontent.com.
  Unica proprietà: `iso`. Rigenerazione (da `datasets/geo-countries`, contorni al 5%; le due
  correzioni servono perché l'originale ha Taiwan = `CN-TW` e Kosovo = `-99`, mentre Nominatim
  dà `TW` e `XK`):
  ```
  npx mapshaper countries.geojson -each "iso = this.properties['ISO3166-1-Alpha-2']; if (iso === 'CN-TW') iso = 'TW'; if (name === 'Kosovo') iso = 'XK'" -filter-fields iso -simplify 5% weighted keep-shapes -o public/confini.geojson precision=0.001 format=geojson
  ```
- Rifinitura estetica della modale checklist; integrazione della barra login nell'header; pulizia di `Amici.css`.

---

## 8. Nota sul flusso di lavoro

Nelle sessioni su claude.ai le modifiche venivano consegnate come script Node
(`applica-modifiche.js`, ignorato da git) perché Claude non aveva accesso al filesystem locale.
**In Claude Code questo non serve più**: si modificano i file direttamente. Se trovi quello script
in giro, è un residuo di quel metodo.
