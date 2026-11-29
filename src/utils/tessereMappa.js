// Sfondo di tutte le mappe del sito: CARTO "Positron" (light_all).
// Da fine 2026 CARTO richiede una chiave API gratuita (carto.com/basemaps/apikey,
// uso non commerciale fino a 5 milioni di tessere al mese). Senza chiave ogni
// tessera è un'immagine "API KEY REQUIRED": nessun errore in console.
//
// La chiave arriva da VITE_CARTO_KEY, letta da Vite al momento della build:
// - produzione/anteprime: variabile di tipo Text su Cloudflare Pages
//   (Workers & Pages → sito-viaggi → Settings → Variables and Secrets)
// - sviluppo locale: file .env.local con VITE_CARTO_KEY=... (ignorato da git)
// Finisce comunque nel JavaScript pubblico: per le chiavi delle tessere è normale.
const CHIAVE = import.meta.env.VITE_CARTO_KEY

export const URL_TESSERE =
  'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png' +
  (CHIAVE ? `?key=${encodeURIComponent(CHIAVE)}` : '')

// Obbligatoria per le condizioni d'uso di OpenStreetMap e CARTO
export const ATTRIBUZIONE_TESSERE =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions">CARTO</a>'
