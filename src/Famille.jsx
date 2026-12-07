import React, { useCallback, useEffect, useState } from 'react'
import { rpc } from './api.js'
import { CATS, CATS_PLATS, NOTES, personnesFamille } from './calc.js'

export default function Famille({ token }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [onglet, setOnglet] = useState('plats')
  const [votant, setVotant] = useState(() => {
    try { return Number(localStorage.getItem('omq-votant-' + token)) || 1 } catch { return 1 }
  })
  const [toast, setToast] = useState('')

  const charger = useCallback(async () => {
    try { setD(await rpc('famille_get', { p_token: token })); setErr('') }
    catch (e) { setErr(e.message) }
  }, [token])
  useEffect(() => { charger() }, [charger])

  const flash = (t) => { setToast(t); setTimeout(() => setToast(''), 1800) }
  const choisirVotant = (v) => {
    setVotant(v)
    try { localStorage.setItem('omq-votant-' + token, String(v)) } catch {}
  }

  if (err && !d) return <div className="page"><div className="carte erreur">😬 {err}</div></div>
  if (!d) return <div className="page"><div className="chargement">Chargement…</div></div>

  const f = d.famille
  const s = d.sejour
  const ferme = !s.votes_ouverts
  const nomVotant = votant === 1 ? f.votant1 : f.votant2

  const voter = async (plat, note) => {
    const champ = 'note' + votant
    const nouvelle = plat[champ] === note ? null : note
    setD((x) => ({ ...x, plats: x.plats.map((p) => p.id === plat.id ? { ...p, [champ]: nouvelle } : p) }))
    try { await rpc('famille_voter', { p_token: token, p_votant: votant, p_plat: plat.id, p_note: nouvelle }); charger() }
    catch (e) { alert(e.message); charger() }
  }

  const setNb = async (pr, nb) => {
    nb = Math.max(0, Math.min(nb, 30))
    setD((x) => ({ ...x, produits: x.produits.map((p) => p.id === pr.id ? { ...p, nb } : p) }))
    try { await rpc('famille_choix', { p_token: token, p_produit: pr.id, p_nb: nb }) }
    catch (e) { alert(e.message); charger() }
  }

  const plats = d.plats.filter((p) => p.statut === 'publie')
  const mesSuggestions = d.plats.filter((p) => p.statut === 'suggestion')
  const nbVotes = plats.filter((p) => p['note' + votant]).length

  return (
    <div className="page">
      <header className="entete">
        <div className="titre">🍽️ OMQ <span>On mange quoi ?</span></div>
        <div className="fam">Famille <b>{f.nom}</b> · {personnesFamille(f)} pers.</div>
      </header>
      {s.message && <div className="carte info">{s.message}</div>}
      {ferme && <div className="carte erreur">🔒 Les votes sont fermés. Merci pour ta participation !</div>}

      <nav className="onglets">
        <button className={onglet === 'plats' ? 'on' : ''} onClick={() => setOnglet('plats')}>🍝 Plats</button>
        {Object.entries(CATS).map(([k, c]) => (
          <button key={k} className={onglet === k ? 'on' : ''} onClick={() => setOnglet(k)}>{c.emoji} {c.label.split(' ')[0]}</button>
        ))}
        <button className={onglet === 'mot' ? 'on' : ''} onClick={() => setOnglet('mot')}>💬 Mot</button>
      </nav>

      {onglet === 'plats' && (
        <>
          <div className="carte">
            <div className="label">Qui vote ?</div>
            <div className="segment">
              <button className={votant === 1 ? 'on' : ''} onClick={() => choisirVotant(1)}>👨 {f.votant1}</button>
              <button className={votant === 2 ? 'on' : ''} onClick={() => choisirVotant(2)}>👩 {f.votant2}</button>
            </div>
            <Prenoms f={f} token={token} onOk={() => { charger(); flash('Prénoms enregistrés') }} />
            <div className="progres">{nomVotant} a voté pour <b>{nbVotes}</b> / {plats.length} plats</div>
          </div>

          {[...CATS_PLATS, ...[...new Set(plats.map((p) => p.categorie))].filter((c) => !CATS_PLATS.some(([k]) => k === c)).map((c) => [c, c])].map(([cat, titre]) => plats.some((p) => p.categorie === cat) && (
            <div key={cat}>
              <h3 className="cat-titre">{titre}</h3>
              {plats.filter((p) => p.categorie === cat).map((p) => (
                <div key={p.id} className="carte plat">
                  <div className="plat-nom">{p.nom}</div>
                  {p.description && <div className="plat-desc">{p.description}</div>}
                  {p.propose_par_nom && <div className="plat-desc">💡 Proposé par la famille {p.propose_par_nom}</div>}
                  <div className="notes">
                    {Object.entries(NOTES).map(([k, n]) => (
                      <button key={k} disabled={ferme} className={'note ' + k + (p['note' + votant] === k ? ' on' : '')} onClick={() => voter(p, k)}>
                        <span>{n.emoji}</span>{n.label}
                      </button>
                    ))}
                  </div>
                  <div className="compteurs">Tout le monde : 😍 {p.adore} · 🙂 {p.ok} · 😕 {p.bof}</div>
                </div>
              ))}
            </div>
          ))}

          <Suggestion token={token} votant={votant} nomVotant={nomVotant} ferme={ferme} onOk={() => { charger(); flash('Merci pour ta suggestion !') }} />
          {mesSuggestions.length > 0 && (
            <div className="carte">
              <div className="label">Vos suggestions en attente de validation</div>
              {mesSuggestions.map((p) => <div key={p.id} className="ligne">💡 {p.nom}</div>)}
            </div>
          )}
        </>
      )}

      {CATS[onglet] && (
        <Questionnaire cat={onglet} f={f} produits={d.produits.filter((p) => p.categorie === onglet)} setNb={setNb} ferme={ferme} />
      )}

      {onglet === 'mot' && <Mot f={f} token={token} onOk={() => { charger(); flash('Message enregistré') }} />}

      <div className="pied">{d.nb_repondu} famille(s) sur {d.nb_familles} ont commencé à répondre · Tout est enregistré automatiquement ✅</div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function Prenoms({ f, token, onOk }) {
  const [ouvert, setOuvert] = useState(false)
  const [v1, setV1] = useState(f.votant1)
  const [v2, setV2] = useState(f.votant2)
  if (!ouvert) return <button className="lien" onClick={() => setOuvert(true)}>✏️ Mettre vos prénoms</button>
  return (
    <div className="prenoms">
      <input value={v1} onChange={(e) => setV1(e.target.value)} placeholder="Monsieur" />
      <input value={v2} onChange={(e) => setV2(e.target.value)} placeholder="Madame" />
      <button className="btn" onClick={async () => { await rpc('famille_votants', { p_token: token, p_v1: v1, p_v2: v2 }); setOuvert(false); onOk() }}>OK</button>
    </div>
  )
}

function Suggestion({ token, votant, nomVotant, ferme, onOk }) {
  const [nom, setNom] = useState('')
  const [desc, setDesc] = useState('')
  if (ferme) return null
  return (
    <div className="carte">
      <div className="label">💡 Une idée de plat ? ({nomVotant})</div>
      <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Paëlla, tacos, gaspacho…" maxLength={80} />
      <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Précisions (facultatif)" maxLength={300} />
      <button className="btn" disabled={!nom.trim()} onClick={async () => {
        try { await rpc('famille_suggerer', { p_token: token, p_votant: votant, p_nom: nom, p_description: desc }); setNom(''); setDesc(''); onOk() }
        catch (e) { alert(e.message) }
      }}>Proposer ce plat</button>
    </div>
  )
}

function Questionnaire({ cat, f, produits, setNb, ferme }) {
  const max = personnesFamille(f)
  const groupes = [...new Set(produits.map((p) => p.groupe))]
  return (
    <>
      <div className="carte info">
        {CATS[cat].emoji} <b>{CATS[cat].label}</b> : pour chaque produit, indique <b>combien de personnes de ta famille</b> en prendront. Laisse à 0 si personne.
      </div>
      {groupes.map((g) => (
        <div key={g} className="carte">
          <div className="label">{g}</div>
          {produits.filter((p) => p.groupe === g).map((p) => (
            <div key={p.id} className="produit">
              <span className={p.nb ? 'actif' : ''}>{p.nom}</span>
              <div className="stepper">
                <button disabled={ferme || !p.nb} onClick={() => setNb(p, p.nb - 1)}>−</button>
                <b>{p.nb}</b>
                <button disabled={ferme || p.nb >= max} onClick={() => setNb(p, p.nb + 1)}>+</button>
                <button className="tous" disabled={ferme} onClick={() => setNb(p, p.nb === max ? 0 : max)}>{p.nb === max ? '0' : 'Tous'}</button>
              </div>
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

function Mot({ f, token, onOk }) {
  const [t, setT] = useState(f.commentaire || '')
  return (
    <div className="carte">
      <div className="label">💬 Un mot pour l'organisateur</div>
      <textarea rows={5} value={t} onChange={(e) => setT(e.target.value)} placeholder="Un plat que vous adorez, une envie, une remarque…" />
      <button className="btn" onClick={async () => { await rpc('famille_commentaire', { p_token: token, p_texte: t }); onOk() }}>Enregistrer</button>
    </div>
  )
}
