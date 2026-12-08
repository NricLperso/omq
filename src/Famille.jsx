import React, { useCallback, useEffect, useRef, useState } from 'react'
import { rpc } from './api.js'
import { CATS, CATS_PLATS, NOTES, personnesFamille } from './calc.js'

const QUESTS = ['petit_dej', 'gouter', 'apero', 'boissons']
const QUEST_PHRASE = {
  petit_dej: 'Au petit-déjeuner, combien de personnes de ta famille prennent…',
  gouter: 'Au goûter, combien de personnes de ta famille prennent…',
  apero: "À l'apéro, combien de personnes de ta famille prennent…",
  boissons: 'Pendant les repas, combien de personnes de ta famille boivent ou mangent…',
}
const fmtDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

export default function Famille({ token, votant, onChanger, onAutreVotant }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [etape, setEtape] = useState('tableau')
  const [toast, setToast] = useState('')
  const timer = useRef(null)

  const charger = useCallback(async () => {
    try { setD(await rpc('famille_get', { p_token: token })); setErr('') }
    catch (e) { setErr(e.message) }
  }, [token])
  useEffect(() => { charger() }, [charger])
  useEffect(() => { window.scrollTo(0, 0) }, [etape])

  const ok = (t = 'Enregistré ✓') => {
    setToast(t); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 1300)
  }
  const erreur = (e) => { alert('Oups : ' + e.message); charger() }

  if (err && !d) return <div className="page"><div className="carte erreur">😬 {err}</div><button className="lien" onClick={onChanger}>← Retour</button></div>
  if (!d) return <div className="page"><div className="chargement">🍽️<br />Chargement…</div></div>

  const f = d.famille
  const s = d.sejour
  const ferme = !s.votes_ouverts
  const moi = votant === 1 ? f.votant1 : f.votant2
  const autre = votant === 1 ? f.votant2 : f.votant1
  const champ = 'note' + votant
  const plats = d.plats.filter((p) => p.statut === 'publie')
  const catsVote = [
    ...CATS_PLATS.filter(([k]) => plats.some((p) => p.categorie === k)),
    ...[...new Set(plats.map((p) => p.categorie))].filter((c) => !CATS_PLATS.some(([k]) => k === c)).map((c) => [c, '🍽️ Autres plats']),
  ]
  const restants = (cat) => plats.filter((p) => p.categorie === cat && !p[champ]).length
  const quests = f.quest_faits || {}
  const etapes = [...catsVote.map(([k]) => 'vote:' + k), ...QUESTS.map((k) => 'quest:' + k), 'mot', 'recap']
  const fait = (e) => {
    const [t, k] = e.split(':')
    if (t === 'vote') return restants(k) === 0
    if (t === 'quest') return !!quests[k]
    return true
  }
  const taches = etapes.filter((e) => e.includes(':'))
  const nbFaits = taches.filter(fait).length
  const pct = Math.round((nbFaits / taches.length) * 100)
  const prochaine = taches.find((e) => !fait(e)) || 'recap'
  const valide = votant === 1 ? f.valide1 : f.valide2
  const modif = votant === 1 ? f.modif1 : f.modif2
  const idx = etapes.indexOf(etape)
  const suivante = idx >= 0 && idx < etapes.length - 1 ? etapes[idx + 1] : 'recap'
  const aller = (e) => setEtape(e)

  /* ---- actions ---- */
  const voter = async (plat, note) => {
    const nouvelle = plat[champ] === note ? null : note
    setD((x) => ({ ...x, plats: x.plats.map((p) => p.id === plat.id ? { ...p, [champ]: nouvelle, [note]: p[note] + (nouvelle ? 1 : -1) } : p) }))
    try { await rpc('famille_voter', { p_token: token, p_votant: votant, p_plat: plat.id, p_note: nouvelle }); ok() }
    catch (e) { erreur(e) }
  }
  const resteOk = async (cat) => {
    try { await rpc('famille_voter_reste', { p_token: token, p_votant: votant, p_categorie: cat, p_note: 'ok' }); await charger(); ok('🙂 Mis à Ok') }
    catch (e) { erreur(e) }
  }
  const setNb = async (pr, nb) => {
    nb = Math.max(0, Math.min(nb, 30))
    setD((x) => ({ ...x, produits: x.produits.map((p) => p.id === pr.id ? { ...p, nb } : p) }))
    try { await rpc('famille_choix', { p_token: token, p_produit: pr.id, p_nb: nb }); ok() }
    catch (e) { erreur(e) }
  }
  const questFini = async (cat, ensuite) => {
    try { await rpc('famille_quest_fait', { p_token: token, p_cat: cat, p_votant: votant }); await charger(); aller(ensuite) }
    catch (e) { erreur(e) }
  }

  /* ---- en-tête ---- */
  const entete = (
    <header className="hdr">
      <div className="hdr-ligne">
        <button className="hdr-titre" onClick={() => aller('tableau')}>🍽️ <b>OMQ</b></button>
        <div className="hdr-qui">{moi} · {f.nom} <button className="lien petit" onClick={onChanger}>changer</button></div>
      </div>
      <div className="barre"><div style={{ width: pct + '%' }} /></div>
    </header>
  )
  const toastEl = toast && <div className="toast">{toast}</div>
  const fermeEl = ferme && <div className="carte erreur">🔒 Les votes sont fermés. Tu peux consulter tes réponses, mais plus les modifier.</div>

  const barreBas = (label, onClick, retour = 'tableau') => (
    <div className="bas">
      <button className="btn-retour" onClick={() => aller(retour)}>{retour === 'tableau' ? '☰' : '←'}</button>
      <button className="btn-suivant" onClick={onClick}>{label}</button>
    </div>
  )

  /* ---- TABLEAU DE BORD ---- */
  if (etape === 'tableau') {
    const ligne = (e, label, detail) => {
      const okE = fait(e)
      return (
        <button key={e} className={'tache' + (okE ? ' faite' : '')} onClick={() => aller(e)}>
          <span className="tache-ico">{okE ? '✅' : '⬜'}</span>
          <span className="tache-txt">{label}{detail && <small>{detail}</small>}</span>
          <span className="tache-go">›</span>
        </button>
      )
    }
    return (
      <div className="page avec-bas">
        {entete}
        <h2 className="bonjour">Bonjour {moi} 👋</h2>
        <div className="progres-txt">{pct === 100 ? 'Tout est rempli, bravo ! 🎉' : `C'est rempli à ${pct} %`}</div>
        {s.message && <div className="carte info">📣 {s.message}</div>}
        {fermeEl}
        {valide && <div className="carte succes">✅ Tu as validé tes réponses le {fmtDate(valide)}.{modif && modif > valide ? ' Tu les as modifiées depuis, pense à revalider.' : ''}</div>}

        <div className="label">🍽️ Mes votes</div>
        <div className="carte liste">
          {catsVote.map(([k, l]) => ligne('vote:' + k, l, restants(k) ? `${restants(k)} plat(s) à noter` : 'Tout est noté'))}
        </div>

        <div className="label">👪 Pour toute la famille <small className="gris">(à remplir une seule fois, par {f.votant1} ou {f.votant2})</small></div>
        <div className="carte liste">
          {QUESTS.map((k) => ligne('quest:' + k, `${CATS[k].emoji} ${CATS[k].label}`,
            quests[k] ? `Rempli par ${quests[k].par === 1 ? f.votant1 : f.votant2}` : 'À remplir'))}
        </div>

        <div className="carte liste">
          <button className="tache" onClick={() => aller('mot')}>
            <span className="tache-ico">💡</span><span className="tache-txt">Une idée de plat, un mot<small>Facultatif</small></span><span className="tache-go">›</span>
          </button>
          <button className="tache" onClick={() => aller('recap')}>
            <span className="tache-ico">📋</span><span className="tache-txt">Récapitulatif et validation</span><span className="tache-go">›</span>
          </button>
        </div>

        <p className="aide centre">
          Tout est enregistré automatiquement.<br />
          <button className="lien petit" onClick={onAutreVotant}>C'est {autre} qui veut voter ? Passer à {autre}</button>
        </p>
        <div className="bas">
          <button className="btn-suivant plein" onClick={() => aller(prochaine)}>
            {nbFaits === 0 ? "C'est parti ! →" : prochaine === 'recap' ? 'Voir le récap et valider →' : 'Continuer là où j\'en étais →'}
          </button>
        </div>
        {toastEl}
      </div>
    )
  }

  /* ---- VOTE PAR CATÉGORIE ---- */
  if (etape.startsWith('vote:')) {
    const cat = etape.slice(5)
    const [, titre] = catsVote.find(([k]) => k === cat) || [cat, cat]
    const ps = plats.filter((p) => p.categorie === cat)
    const reste = restants(cat)
    const numero = catsVote.findIndex(([k]) => k === cat) + 1
    return (
      <div className="page avec-bas">
        {entete}
        <div className="etape-num">Étape {numero}/{catsVote.length} des votes</div>
        <h2 className="etape-titre">{titre}</h2>
        <div className="legende">😍 J'adore · 🙂 Ok · 😕 Bof</div>
        {fermeEl}
        <div className="carte liste">
          {ps.map((p) => {
            const n = p[champ]
            return (
              <div key={p.id} className={'vote-ligne' + (n ? ' vote-fait' : '')}>
                <div className="vote-nom">
                  <span className="vote-emoji">{p.emoji || '🍽️'}</span>
                  <span>
                    {p.nom}
                    {p.description && <small>{p.description}</small>}
                    {p.propose_par_nom && <small>💡 idée de la famille {p.propose_par_nom}</small>}
                    {n && <small className="tous">Tout le monde : 😍{p.adore} 🙂{p.ok} 😕{p.bof}</small>}
                  </span>
                </div>
                <div className="vote-btns">
                  {Object.entries(NOTES).map(([k, nt]) => (
                    <button key={k} aria-label={nt.label} disabled={ferme} className={'vb ' + k + (n === k ? ' on' : '')} onClick={() => voter(p, k)}>{nt.emoji}</button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        {reste > 0 && !ferme && <button className="btn-secondaire" onClick={() => resteOk(cat)}>🙂 Le reste me va ({reste} plat{reste > 1 ? 's' : ''})</button>}
        {barreBas(reste > 0 ? `${reste} non noté${reste > 1 ? 's' : ''} · Suivant →` : 'Suivant →', () => aller(suivante))}
        {toastEl}
      </div>
    )
  }

  /* ---- QUESTIONNAIRES FAMILLE ---- */
  if (etape.startsWith('quest:')) {
    const cat = etape.slice(6)
    const max = personnesFamille(f)
    const produits = d.produits.filter((p) => p.categorie === cat)
    const groupes = [...new Set(produits.map((p) => p.groupe))]
    const total = produits.reduce((t, p) => t + p.nb, 0)
    const q = quests[cat]
    const numero = QUESTS.indexOf(cat) + 1
    const continuer = () => {
      if (ferme) return aller(suivante)
      if (!total && !window.confirm(`Personne de ta famille ne prend rien (${CATS[cat].label.toLowerCase()}) ?`)) return
      questFini(cat, suivante)
    }
    return (
      <div className="page avec-bas">
        {entete}
        <div className="etape-num">Questions famille {numero}/{QUESTS.length}</div>
        <h2 className="etape-titre">{CATS[cat].emoji} {CATS[cat].label}</h2>
        {q && <div className="carte succes petit">✅ Déjà rempli par {q.par === 1 ? f.votant1 : f.votant2} le {fmtDate(q.le)}. Tu peux modifier si besoin.</div>}
        <p className="consigne">{QUEST_PHRASE[cat]} <small>(ta famille : {max} personnes)</small></p>
        {fermeEl}
        {groupes.map((g) => (
          <div key={g} className="carte liste">
            <div className="label">{g}</div>
            {produits.filter((p) => p.groupe === g).map((p) => (
              <div key={p.id} className={'produit' + (p.nb ? ' actif' : '')}>
                <span className="produit-nom">{p.nom}</span>
                <div className="stepper">
                  <button aria-label="moins" disabled={ferme || !p.nb} onClick={() => setNb(p, p.nb - 1)}>−</button>
                  <b>{p.nb}</b>
                  <button aria-label="plus" disabled={ferme || p.nb >= max} onClick={() => setNb(p, p.nb + 1)}>+</button>
                </div>
                <button className="tous" disabled={ferme} onClick={() => setNb(p, p.nb === max ? 0 : max)}>{p.nb === max ? 'Aucun' : 'Tous'}</button>
              </div>
            ))}
          </div>
        ))}
        {!total && !ferme && <button className="btn-secondaire" onClick={() => questFini(cat, suivante)}>🙅 Personne n'en prend, on passe</button>}
        {barreBas('Suivant →', continuer)}
        {toastEl}
      </div>
    )
  }

  /* ---- IDÉE DE PLAT / MOT ---- */
  if (etape === 'mot') return (
    <div className="page avec-bas">
      {entete}
      <h2 className="etape-titre">💡 Une idée, un mot</h2>
      <p className="consigne">Facultatif : propose un plat qui n'est pas dans la liste, ou laisse un mot à l'organisateur.</p>
      <Suggestion token={token} votant={votant} ferme={ferme} onOk={() => { charger(); ok('Merci pour ton idée ! 💡') }} />
      {d.plats.filter((p) => p.statut === 'suggestion').length > 0 && (
        <div className="carte">
          <div className="label">Vos idées en attente de validation</div>
          {d.plats.filter((p) => p.statut === 'suggestion').map((p) => <div key={p.id} className="ligne">💡 {p.nom}</div>)}
        </div>
      )}
      <Mot f={f} token={token} onOk={() => { charger(); ok('Message enregistré ✓') }} />
      <Prenoms f={f} token={token} onOk={() => { charger(); ok('Prénoms enregistrés ✓') }} />
      {barreBas('Voir le récap →', () => aller('recap'))}
      {toastEl}
    </div>
  )

  /* ---- RÉCAP + VALIDATION ---- */
  if (etape === 'recap') {
    const manque = taches.filter((e) => !fait(e))
    const labelE = (e) => {
      const [t, k] = e.split(':')
      if (t === 'vote') { const c = catsVote.find(([x]) => x === k); return `${c ? c[1] : k} : ${restants(k)} plat(s) non noté(s)` }
      return `${CATS[k].emoji} ${CATS[k].label} (pour la famille)`
    }
    const valider = async () => {
      try { await rpc('famille_valider', { p_token: token, p_votant: votant }); await charger(); aller('merci') }
      catch (e) { erreur(e) }
    }
    return (
      <div className="page avec-bas">
        {entete}
        <h2 className="etape-titre">📋 Récapitulatif</h2>
        {manque.length > 0 && (
          <div className="carte attention">
            <div className="label">Il reste à faire :</div>
            {manque.map((e) => <button key={e} className="tache" onClick={() => aller(e)}><span className="tache-ico">⬜</span><span className="tache-txt">{labelE(e)}</span><span className="tache-go">›</span></button>)}
          </div>
        )}
        {catsVote.map(([k, l]) => {
          const adores = plats.filter((p) => p.categorie === k && p[champ] === 'adore')
          const bofs = plats.filter((p) => p.categorie === k && p[champ] === 'bof')
          if (!adores.length && !bofs.length) return null
          return (
            <div key={k} className="carte recap">
              <div className="label">{l}</div>
              {adores.length > 0 && <div>😍 {adores.map((p) => p.nom).join(', ')}</div>}
              {bofs.length > 0 && <div className="gris">😕 {bofs.map((p) => p.nom).join(', ')}</div>}
            </div>
          )
        })}
        {valide && <div className="carte succes">✅ Déjà validé le {fmtDate(valide)}{modif && modif > valide ? ', modifié depuis' : ''}.</div>}
        <div className="bas">
          <button className="btn-retour" onClick={() => aller('tableau')}>☰</button>
          <button className="btn-suivant valider" disabled={ferme} onClick={() => {
            if (manque.length && !window.confirm('Il reste des choses à remplir. Valider quand même ?')) return
            valider()
          }}>{valide ? '✅ Revalider mes réponses' : '✅ Valider mes réponses'}</button>
        </div>
        {toastEl}
      </div>
    )
  }

  /* ---- MERCI ---- */
  return (
    <div className="page accueil">
      <div className="logo">🎉</div>
      <h2>Merci {moi} !</h2>
      <p className="intro">Tes réponses sont validées.<br />Tu peux revenir les modifier tant que les votes sont ouverts.</p>
      {!(votant === 1 ? f.valide2 : f.valide1) && (
        <div className="carte info">👉 {autre} n'a pas encore validé ses votes. Passe-lui ton téléphone ou envoie-lui le lien !</div>
      )}
      <button className="btn" onClick={() => aller('tableau')}>Retour à mon tableau de bord</button>
      {!(votant === 1 ? f.valide2 : f.valide1) && <button className="lien" onClick={onAutreVotant}>Passer à {autre}</button>}
    </div>
  )
}

function Prenoms({ f, token, onOk }) {
  const [v1, setV1] = useState(f.votant1)
  const [v2, setV2] = useState(f.votant2)
  const modif = v1 !== f.votant1 || v2 !== f.votant2
  return (
    <div className="carte">
      <div className="label">✏️ Vos prénoms</div>
      <div className="prenoms">
        <input value={v1} onChange={(e) => setV1(e.target.value)} placeholder="Monsieur" aria-label="Prénom de Monsieur" />
        <input value={v2} onChange={(e) => setV2(e.target.value)} placeholder="Madame" aria-label="Prénom de Madame" />
      </div>
      {modif && <button className="btn petit" onClick={async () => { await rpc('famille_votants', { p_token: token, p_v1: v1, p_v2: v2 }); onOk() }}>Enregistrer les prénoms</button>}
    </div>
  )
}

function Suggestion({ token, votant, ferme, onOk }) {
  const [nom, setNom] = useState('')
  const [desc, setDesc] = useState('')
  if (ferme) return null
  return (
    <div className="carte">
      <div className="label">💡 Proposer un plat</div>
      <input value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Paëlla, gaspacho, tiramisu…" maxLength={80} />
      <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Précisions (facultatif)" maxLength={300} />
      <button className="btn petit" disabled={!nom.trim()} onClick={async () => {
        try { await rpc('famille_suggerer', { p_token: token, p_votant: votant, p_nom: nom, p_description: desc }); setNom(''); setDesc(''); onOk() }
        catch (e) { alert(e.message) }
      }}>Proposer ce plat</button>
    </div>
  )
}

function Mot({ f, token, onOk }) {
  const [t, setT] = useState(f.commentaire || '')
  return (
    <div className="carte">
      <div className="label">💬 Un mot pour l'organisateur</div>
      <textarea rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder="Une envie, une remarque…" />
      {t !== (f.commentaire || '') && <button className="btn petit" onClick={async () => { await rpc('famille_commentaire', { p_token: token, p_texte: t }); onOk() }}>Enregistrer le mot</button>}
    </div>
  )
}
