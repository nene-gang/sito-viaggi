// Oggetti "vuoti" di partenza per i form: si copiano con lo spread ({ ...HOTEL_VUOTO })
// così ogni campo esiste già come stringa e gli input controllati di React non
// ricevono mai undefined. Stanno qui e non nei componenti perché un file .jsx
// che esporta anche costanti rompe il fast refresh di Vite in sviluppo.

export const HOTEL_VUOTO = { nome: '', lat: '', lng: '', indirizzo: '', link: '', link_prenotazione: '', costo: '', prenotazione: '', note: '' }

export const ATTIVITA_VUOTA = { ora: '', nome: '', tipo: '', note: '', link: '', lat: '', lng: '', aggiungi_checklist: false }
