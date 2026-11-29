import { useState, useEffect } from 'react'
import './Statistiche.css'
import MappaWandex from '../components/MappaWandex'
import { fetchViagggi, fetchWandexCatalogo, fetchWandex, toggleWandex, fetchAmicizie, fetchWandexAmico } from '../api/client'

const STORAGE_KEY = 'atlas_statistiche'

// Ricava capitali visitate automaticamente dai viaggi passati.
// isoACapitale è costruita a runtime dal catalogo (iso → nome capitale),
// così copre sia le capitali UE che quelle del mondo senza bisogno di
// una lista scritta a mano.
function capitaliDaiViaggi(viaggi, isoACapitale) {
  const visited = new Set()
  viaggi.forEach(v => {
    if (v.stato !== 'passato') return
    v.tappe.forEach(t => {
      if (t.paese_iso && isoACapitale[t.paese_iso]) {
        visited.add(isoACapitale[t.paese_iso])
      }
    })
  })
  return visited
}

function BarraProgresso({ valore, totale, colore }) {
  const pct = totale > 0 ? Math.round((valore / totale) * 100) : 0
  return (
    <div className="barra-wrap">
      <div className="barra-track">
        <div
          className="barra-fill"
          style={{ width: `${pct}%`, background: colore }}
        />
      </div>
      <span className="barra-pct">{pct}%</span>
    </div>
  )
}

const CONFIG_MAPPA = {
  province:      { centro: [42.5, 12.5], zoom: 5 },
  capitali_eu:   { centro: [54.0, 15.0], zoom: 3 },
  capitali_mondo: { centro: [20.0, 10.0], zoom: 2 },
}

function Tracker({ titolo, icona, colore, items, visitatiManuali, visitatiAuto, onToggle, raggruppaPer, configMappa, visitatiAmico = null, nomeAmico = '' }) {
  const [espanso, setEspanso] = useState(false)
  const [filtro, setFiltro] = useState('')
  const [vista, setVista] = useState('lista')
  const [filtroVisita, setFiltroVisita] = useState('tutti')

  const tuttiVisitati = new Set([...visitatiManuali, ...visitatiAuto])
  const count = tuttiVisitati.size
  const totale = items.length
  const inConfronto = !!visitatiAmico

  const gruppi = raggruppaPer
    ? [...new Set(items.map(i => i[raggruppaPer]))].sort()
    : null

  const itemsFiltrati = items
    .filter(i => filtro ? i.nome.toLowerCase().includes(filtro.toLowerCase()) : true)
    .filter(i => {
      if (filtroVisita === 'tutti') return true
      const key = i.cod || i.nome
      const visitato = tuttiVisitati.has(key)
      return filtroVisita === 'visitati' ? visitato : !visitato
    })

  // Colore/stile del bottone di un luogo, tenendo conto del confronto con
  // un amico se attivo (4 stati) o della semplice visita propria altrimenti.
  function stileLuogo(key) {
    const tu = tuttiVisitati.has(key)
    if (!inConfronto) {
      return tu ? { borderColor: colore, background: `${colore}15`, color: colore } : {}
    }
    const amico = visitatiAmico.has(key)
    if (tu && amico) return { borderColor: '#d4af37', background: '#d4af3720', color: '#d4af37' }
    if (tu) return { borderColor: colore, background: `${colore}15`, color: colore }
    if (amico) return { borderColor: '#a855f7', background: '#a855f720', color: '#a855f7' }
    return {}
  }

  return (
    <div className="tracker">
      <div className="tracker__head" onClick={() => setEspanso(e => !e)}>
        <div className="tracker__titolo-wrap">
          <span className="tracker__icona">{icona}</span>
          <div>
            <div className="tracker__titolo">{titolo}</div>
            <div className="tracker__sub">{count} di {totale} visitati</div>
          </div>
        </div>
        <div className="tracker__destra">
          <BarraProgresso valore={count} totale={totale} colore={colore} />
          <span className="tracker__freccia">{espanso ? '▲' : '▼'}</span>
        </div>
      </div>

      {espanso && (
        <div className="tracker__corpo">
          <div className="tracker__viste">
            <button
              className={`tracker__vista-btn${vista === 'lista' ? ' tracker__vista-btn--attiva' : ''}`}
              onClick={() => setVista('lista')}
            >≡ Lista</button>
            <button
              className={`tracker__vista-btn${vista === 'mappa' ? ' tracker__vista-btn--attiva' : ''}`}
              onClick={() => setVista('mappa')}
            >◎ Mappa</button>
          </div>

          <div className="tracker__filtri">
            {['tutti', 'visitati', 'da-visitare'].map(f => (
              <button
                key={f}
                className={`tracker__filtro-btn${filtroVisita === f ? ' tracker__filtro-btn--attivo' : ''}`}
                style={filtroVisita === f ? { borderColor: colore, background: `${colore}18`, color: colore } : {}}
                onClick={() => setFiltroVisita(f)}
              >
                {f === 'tutti' ? 'Tutti' : f === 'visitati' ? '✓ Visitati' : '○ Da visitare'}
              </button>
            ))}
          </div>

          {inConfronto && (
            <div className="tracker__legenda">
              <span><span className="tracker__pallino" style={{ background: colore }} /> Solo tu</span>
              <span><span className="tracker__pallino" style={{ background: '#a855f7' }} /> Solo {nomeAmico || 'amico'}</span>
              <span><span className="tracker__pallino" style={{ background: '#d4af37' }} /> Entrambi</span>
              <span><span className="tracker__pallino" style={{ background: '#c8c4bc' }} /> Nessuno</span>
            </div>
          )}

          {vista === 'mappa' ? (
            <MappaWandex
              items={items}
              visitati={tuttiVisitati}
              colore={colore}
              centro={configMappa.centro}
              zoom={configMappa.zoom}
              altezza={380}
              visitatiAmico={visitatiAmico}
              nomeAmico={nomeAmico}
            />
          ) : (
          <>
          <input
            className="tracker__search"
            placeholder="Cerca..."
            value={filtro}
            onChange={e => setFiltro(e.target.value)}
            onClick={e => e.stopPropagation()}
          />

          {gruppi ? (
            gruppi.map(gruppo => {
              const itemsGruppo = itemsFiltrati.filter(i => i[raggruppaPer] === gruppo)
              if (itemsGruppo.length === 0) return null
              const countGruppo = itemsGruppo.filter(i => tuttiVisitati.has(i.cod || i.nome)).length
              return (
                <div key={gruppo} className="tracker__gruppo">
                  <div className="tracker__gruppo-label">
                    {gruppo}
                    <span className="tracker__gruppo-count">{countGruppo}/{itemsGruppo.length}</span>
                  </div>
                  <div className="tracker__grid">
                    {itemsGruppo.map(item => {
                      const key = item.cod || item.nome
                      const isAuto = visitatiAuto.has(key)
                      const isManuale = visitatiManuali.includes(key)
                      const visitato = isAuto || isManuale
                      return (
                        <button
                          key={key}
                          className={`luogo-btn${visitato ? ' luogo-btn--visitato' : ''}${isAuto ? ' luogo-btn--auto' : ''}`}
                          style={stileLuogo(key)}
                          onClick={() => !isAuto && onToggle(key)}
                          title={isAuto ? 'Importato dai tuoi viaggi' : ''}
                        >
                          {item.nome}
                          {item.cod && <span className="luogo-btn__cod">{item.cod}</span>}
                          {isAuto && <span className="luogo-btn__auto">✈</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })
          ) : (
            <div className="tracker__grid">
              {itemsFiltrati.map(item => {
                const key = item.cod || item.nome
                const isAuto = visitatiAuto.has(key)
                const isManuale = visitatiManuali.includes(key)
                const visitato = isAuto || isManuale
                return (
                  <button
                    key={key}
                    className={`luogo-btn${visitato ? ' luogo-btn--visitato' : ''}${isAuto ? ' luogo-btn--auto' : ''}`}
                    style={stileLuogo(key)}
                    onClick={() => !isAuto && onToggle(key)}
                    title={isAuto ? 'Importato dai tuoi viaggi' : ''}
                  >
                    {item.nome}
                    {isAuto && <span className="luogo-btn__auto">✈</span>}
                  </button>
                )
              })}
            </div>
          )}
          </>
          )}
        </div>
      )}
    </div>
  )
}

function Statistiche({ amicoIniziale = null }) {
  const [catalogo, setCatalogo] = useState({ province: [], capitali_eu: [], capitali_mondo: [] })
  const [dati, setDati] = useState({ province: [], capitali_eu: [], capitali_mondo: [] })
  const [viaggi, setViaggi] = useState([])
  const [caricamento, setCaricamento] = useState(true)

  // Confronto con un amico: elenco amici per il selettore, chi è
  // selezionato ora, e i suoi dati Wandex. I dati scaricati sono salvati insieme
  // all'id dell'amico a cui appartengono: così dati e "caricamento" si ricavano
  // dal confronto con la selezione corrente, e una risposta arrivata in ritardo
  // per un amico non più selezionato non viene mai mostrata.
  const [amici, setAmici] = useState([])
  const [amicoSelezionato, setAmicoSelezionato] = useState(amicoIniziale)
  const [scaricatoAmico, setScaricatoAmico] = useState(null) // { id, dati } | null
  const aggiornato = amicoSelezionato !== null && scaricatoAmico?.id === amicoSelezionato
  const datiAmico = aggiornato ? scaricatoAmico.dati : null
  const caricandoAmico = amicoSelezionato !== null && !aggiornato

  // Mappa iso → nome capitale, ricavata dal catalogo (UE + mondo insieme),
  // usata per rilevare automaticamente le capitali visitate dai viaggi.
  const isoACapitale = Object.fromEntries(
    [...catalogo.capitali_eu, ...catalogo.capitali_mondo].map(c => [c.iso, c.nome])
  )
  const autoCapitali = capitaliDaiViaggi(viaggi, isoACapitale)

  useEffect(() => {
    async function inizializza() {
      // Migrazione da localStorage, se ci sono ancora dati vecchi da prima
      // che il Wandex fosse salvato sul database (compatibilità storica)
      const vecchiDati = localStorage.getItem(STORAGE_KEY)
      if (vecchiDati) {
        const parsed = JSON.parse(vecchiDati)
        const voci = []
        for (const [categoria, chiavi] of Object.entries(parsed)) {
          for (const chiave of chiavi) {
            voci.push({ categoria, chiave })
          }
        }
        await Promise.all(voci.map(v => toggleWandex(v.categoria, v.chiave)))
        localStorage.removeItem(STORAGE_KEY)
      }

      // Carica in parallelo: catalogo condiviso, le tue voci raccolte, i tuoi viaggi
      const [righeCatalogo, righeWandex, viaggiCaricati] = await Promise.all([
        fetchWandexCatalogo(),
        fetchWandex(),
        fetchViagggi(),
      ])
      setViaggi(viaggiCaricati)

      // Il catalogo arriva come righe piatte: le raggruppa per categoria e
      // adatta i nomi di campo a quelli attesi da Tracker/MappaWandex
      // (cod/regione per le province, continente per le capitali del mondo).
      const catalogoRaggruppato = { province: [], capitali_eu: [], capitali_mondo: [] }
      for (const riga of righeCatalogo) {
        if (riga.categoria === 'province') {
          catalogoRaggruppato.province.push({ cod: riga.chiave, nome: riga.nome, regione: riga.gruppo, lat: riga.lat, lng: riga.lng })
        } else if (riga.categoria === 'capitali_eu') {
          catalogoRaggruppato.capitali_eu.push({ nome: riga.nome, paese: riga.paese, iso: riga.iso, lat: riga.lat, lng: riga.lng })
        } else if (riga.categoria === 'capitali_mondo') {
          catalogoRaggruppato.capitali_mondo.push({ nome: riga.nome, paese: riga.paese, continente: riga.gruppo, iso: riga.iso, lat: riga.lat, lng: riga.lng })
        }
      }
      setCatalogo(catalogoRaggruppato)

      const risultato = { province: [], capitali_eu: [], capitali_mondo: [] }
      for (const { categoria, chiave } of righeWandex) {
        if (risultato[categoria]) risultato[categoria].push(chiave)
      }
      setDati(risultato)
      setCaricamento(false)
    }

    inizializza()
  }, [])

  // Elenco amici, per il selettore di confronto
  useEffect(() => {
    fetchAmicizie().then(dati => setAmici(dati.amici)).catch(() => {})
  }, [])

  // Dati Wandex dell'amico selezionato, raggruppati per categoria come i tuoi
  useEffect(() => {
    if (!amicoSelezionato) return
    let annullato = false
    fetchWandexAmico(amicoSelezionato)
      .then(righe => {
        const risultato = { province: new Set(), capitali_eu: new Set(), capitali_mondo: new Set() }
        for (const { categoria, chiave } of righe) {
          if (risultato[categoria]) risultato[categoria].add(chiave)
        }
        return risultato
      })
      .catch(() => null)
      .then(dati => {
        if (!annullato) setScaricatoAmico({ id: amicoSelezionato, dati })
      })
    // Se la selezione cambia prima che arrivi la risposta, quella risposta va ignorata
    return () => { annullato = true }
  }, [amicoSelezionato])

  async function toggle(categoria, key) {
    // Aggiornamento ottimistico: aggiorna subito la UI senza aspettare il server
    setDati(prev => {
      const lista = prev[categoria] || []
      const nuova = lista.includes(key)
        ? lista.filter(k => k !== key)
        : [...lista, key]
      return { ...prev, [categoria]: nuova }
    })

    await toggleWandex(categoria, key)
  }

  const totProvince = new Set([...dati.province]).size
  const totCapEu    = new Set([...dati.capitali_eu, ...autoCapitali].filter(c =>
    catalogo.capitali_eu.some(x => x.nome === c))).size
  const totCapMondo = new Set([...dati.capitali_mondo, ...autoCapitali]).size
  const nomeAmicoSelezionato = amici.find(a => a.altro_id === amicoSelezionato)?.altro_nome || ''

  if (caricamento) return (
    <div className="stats-wrap">
      <p style={{ padding: '2rem', color: 'var(--text-muted)' }}>Caricamento...</p>
    </div>
  )

  return (
    <div className="stats-wrap">
      <div className="stats-contenuto">

        <div className="stats-header">
          <h1 className="stats-titolo">Wandex</h1>
          <p className="stats-sub">Il tuo Pokédex dei viaggi — colleziona città, province e capitali del mondo</p>
          {amici.length > 0 && (
            <div className="stats-confronto">
              <label htmlFor="confronto-amico">Confronta con:</label>
              <select
                id="confronto-amico"
                value={amicoSelezionato || ''}
                onChange={e => setAmicoSelezionato(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Nessuno</option>
                {amici.map(a => (
                  <option key={a.altro_id} value={a.altro_id}>{a.altro_nome}</option>
                ))}
              </select>
              {caricandoAmico && <span className="stats-confronto__caricamento">Caricamento...</span>}
            </div>
          )}
        </div>

        <div className="stats-riepilogo">
          <div className="riepilogo-card">
            <div className="riepilogo-card__num" style={{ color: '#b5451b' }}>{totProvince}</div>
            <div className="riepilogo-card__label">Province italiane</div>
            <div className="riepilogo-card__tot">su {catalogo.province.length}</div>
          </div>
          <div className="riepilogo-card">
            <div className="riepilogo-card__num" style={{ color: '#1b6eb5' }}>{totCapEu}</div>
            <div className="riepilogo-card__label">Capitali europee</div>
            <div className="riepilogo-card__tot">su {catalogo.capitali_eu.length}</div>
          </div>
          <div className="riepilogo-card">
            <div className="riepilogo-card__num" style={{ color: '#2d6a4f' }}>{totCapMondo}</div>
            <div className="riepilogo-card__label">Capitali del mondo</div>
            <div className="riepilogo-card__tot">su {catalogo.capitali_mondo.length}</div>
          </div>
        </div>

        <div className="stats-trackers">
          <Tracker
            titolo="Province italiane"
            icona="🇮🇹"
            colore="#b5451b"
            items={catalogo.province}
            visitatiManuali={dati.province}
            visitatiAuto={new Set()}
            onToggle={key => toggle('province', key)}
            configMappa={CONFIG_MAPPA.province}
            raggruppaPer="regione"
            visitatiAmico={datiAmico?.province || null}
            nomeAmico={nomeAmicoSelezionato}
          />
          <Tracker
            titolo="Capitali europee"
            icona="🇪🇺"
            colore="#1b6eb5"
            items={catalogo.capitali_eu}
            visitatiManuali={dati.capitali_eu}
            visitatiAuto={new Set([...autoCapitali].filter(c => catalogo.capitali_eu.some(x => x.nome === c)))}
            onToggle={key => toggle('capitali_eu', key)}
            configMappa={CONFIG_MAPPA.capitali_eu}
            raggruppaPer={null}
            visitatiAmico={datiAmico?.capitali_eu || null}
            nomeAmico={nomeAmicoSelezionato}
          />
          <Tracker
            titolo="Capitali del mondo"
            icona="🌍"
            colore="#2d6a4f"
            items={catalogo.capitali_mondo}
            visitatiManuali={dati.capitali_mondo}
            visitatiAuto={autoCapitali}
            onToggle={key => toggle('capitali_mondo', key)}
            configMappa={CONFIG_MAPPA.capitali_mondo}
            raggruppaPer="continente"
            visitatiAmico={datiAmico?.capitali_mondo || null}
            nomeAmico={nomeAmicoSelezionato}
          />
        </div>

        <p className="stats-nota">
          ✈ indica i luoghi importati automaticamente dai tuoi viaggi · gli altri sono aggiunti manualmente
        </p>

      </div>
    </div>
  )
}

export default Statistiche