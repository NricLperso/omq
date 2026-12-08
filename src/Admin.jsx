import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { rpc } from './api.js'
import { CATS, CATS_PLATS, NOTES, labelCat, ordreCat, fmtCond, fmtJour, fmtNum, fmtQte, joursSejour, listeCourses, personnesFamille, portionsFamille, scorePlat } from './calc.js'

const ONGLETS = [
  ['suivi', '📊 Suivi'], ['familles', '👪 Familles'], ['plats', '🍝 Plats'], ['classement', '🏆 Votes'],
  ['planning', '📅 Planning'], ['courses', '🛒 Courses'], ['produits', '🥐 Questionnaires'], ['reglages', '⚙️ Réglages'],
]
const UNITES = ['g', 'ml', 'pièce']
const RAYONS = ['Fruits & légumes', 'Boucherie', 'Poissonnerie', 'Charcuterie', 'Crèmerie', 'Frais', 'Épicerie', 'Boulangerie', 'Surgelés', 'Boissons', 'Bazar']

export default function Admin({ cle }) {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [onglet, setOnglet] = useState(() => { try { return localStorage.getItem('omq-admin-onglet') || 'suivi' } catch { return 'suivi' } })
  const charger = useCallback(async () => {
    try { setD(await rpc('admin_get', { p_key: cle })); setErr('') } catch (e) { setErr(e.message) }
  }, [cle])
  useEffect(() => { charger() }, [charger])
  const go = (o) => { setOnglet(o); try { localStorage.setItem('omq-admin-onglet', o) } catch {} }
  const call = async (fn, args) => {
    try { await rpc(fn, { p_key: cle, ...args }); await charger() } catch (e) { alert(e.message) }
  }

  if (err && !d) return <div className="page"><div className="carte erreur">🔒 {err}</div></div>
  if (!d) return <div className="page"><div className="chargement">Chargement…</div></div>

  const props = { d, call, charger }
  return (
    <div className="page large">
      <header className="entete">
        <div className="titre">🍽️ OMQ <span>Espace organisateur</span></div>
        <div className="fam">{fmtJour(d.sejour.date_debut)} → {fmtJour(d.sejour.date_fin)}</div>
      </header>
      <nav className="onglets">
        {ONGLETS.map(([k, l]) => <button key={k} className={onglet === k ? 'on' : ''} onClick={() => go(k)}>{l}</button>)}
      </nav>
      {onglet === 'suivi' && <Suivi {...props} />}
      {onglet === 'familles' && <Familles {...props} />}
      {onglet === 'plats' && <Plats {...props} />}
      {onglet === 'classement' && <Classement {...props} />}
      {onglet === 'planning' && <Planning {...props} />}
      {onglet === 'courses' && <Courses {...props} />}
      {onglet === 'produits' && <Produits {...props} />}
      {onglet === 'reglages' && <Reglages {...props} />}
    </div>
  )
}

const lienCommun = () => `${window.location.origin}${window.location.pathname}`

function copier(t) {
  navigator.clipboard?.writeText(t).then(() => alert('Copié !'), () => prompt('Copie ce texte :', t))
}

/* ---------------- SUIVI ---------------- */
function Suivi({ d }) {
  const s = d.sejour
  const plats = d.plats.filter((p) => p.statut === 'publie')
  const P = d.familles.reduce((t, f) => t + portionsFamille(f, s.coef_enfant), 0)
  const N = d.familles.reduce((t, f) => t + personnesFamille(f), 0)
  const sugg = d.plats.filter((p) => p.statut === 'suggestion').length
  return (
    <>
      <div className="stats">
        <div><b>{d.familles.length}</b>familles</div>
        <div><b>{N}</b>personnes</div>
        <div><b>{fmtNum(P)}</b>portions</div>
        <div><b>{plats.length}</b>plats au vote</div>
      </div>
      <div className="carte">
        <div className="label">🔗 Lien à partager dans le groupe WhatsApp</div>
        <div className="aide">{lienCommun()}</div>
        <div className="actions">
          <button className="btn petit" onClick={() => copier(lienCommun())}>📋 Copier le lien</button>
          <a className="btn petit vert" href={`https://wa.me/?text=${encodeURIComponent(`🍽️ OMQ — On mange quoi ? Pour les vacances du 14 au 21 août, cliquez sur l'onglet de votre famille, votez pour les menus (Monsieur et Madame chacun) et dites-nous ce que vous prenez au petit-déj, au goûter et à l'apéro : ${lienCommun()}`)}`} target="_blank" rel="noreferrer">💬 Envoyer sur WhatsApp</a>
          <a className="btn petit gris" href={lienCommun()} target="_blank" rel="noreferrer">👁️ Voir</a>
        </div>
      </div>
      {sugg > 0 && <div className="carte info">💡 {sugg} suggestion(s) de plat à valider dans l'onglet « Plats ».</div>}
      <div className="carte info">{s.votes_ouverts ? '🟢 Les votes sont ouverts.' : '🔒 Les votes sont fermés.'} (modifiable dans Réglages)</div>
      {(() => {
        const statut = (f, v) => {
          const nb = plats.filter((p) => p.votes.some((x) => x.famille_id === f.id && x.votant === v)).length
          const val = v === 1 ? f.valide1 : f.valide2
          const mod = v === 1 ? f.modif1 : f.modif2
          const nom = v === 1 ? f.votant1 : f.votant2
          if (val) return { nom, ok: true, txt: `✅ validé le ${new Date(val).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}${mod && mod > val ? ' (modifié depuis)' : ''}` }
          if (nb) return { nom, ok: false, txt: `⏳ en cours (${nb}/${plats.length})` }
          return { nom, ok: false, txt: '⬜ pas commencé' }
        }
        const retard = []
        const cartes = d.familles.map((f) => {
          const st = [statut(f, 1), statut(f, 2)]
          st.forEach((x) => { if (!x.ok) retard.push(`${x.nom} ${f.nom}`) })
          const qf = f.quest_faits || {}
          const qManque = Object.keys(CATS).filter((k) => !qf[k])
          if (qManque.length) retard.push(`questionnaires famille ${f.nom}`)
          return (
            <div key={f.id} className="carte">
              <div className="ligne-titre"><b>Famille {f.nom}</b><span>{personnesFamille(f)} pers. · {fmtNum(portionsFamille(f, s.coef_enfant))} portions</span></div>
              {st.map((x, i) => <div key={i} className="progres">{i === 0 ? '👨' : '👩'} <b>{x.nom}</b> : {x.txt}</div>)}
              <div className="progres">👪 Questionnaires : {Object.keys(CATS).map((k) => `${CATS[k].emoji}${qf[k] ? '✅' : '⬜'}`).join('  ')}</div>
              {f.commentaire && <div className="citation">💬 {f.commentaire}</div>}
            </div>
          )
        })
        const relance = `Petit rappel 🍽️ OMQ : il manque encore les réponses de ${retard.join(', ')}. C'est par ici, ça prend 5 minutes : ${lienCommun()}`
        return (
          <>
            {retard.length > 0 && (
              <div className="carte">
                <div className="label">⏰ {retard.length} réponse(s) manquante(s)</div>
                <a className="btn petit vert" href={`https://wa.me/?text=${encodeURIComponent(relance)}`} target="_blank" rel="noreferrer">💬 Relancer sur WhatsApp</a>
              </div>
            )}
            {retard.length === 0 && d.familles.length > 0 && <div className="carte succes">🎉 Tout le monde a validé ! Tu peux fermer les votes et faire le planning.</div>}
            {cartes}
          </>
        )
      })()}
    </>
  )
}

/* ---------------- FAMILLES ---------------- */
function Familles({ d, call }) {
  const [nouv, setNouv] = useState(false)
  return (
    <>
      <div className="carte info">Coefficient de portion : adulte et ado = 1, enfant = {fmtNum(d.sejour.coef_enfant, 2)}. Monsieur et Madame votent chacun, les enfants ne votent pas.</div>
      {d.familles.map((f) => <FamilleEdit key={f.id} f={f} call={call} />)}
      {nouv ? <FamilleEdit f={{ nom: '', adultes: 2, ados: 0, enfants: 0, enfants_info: '' }} call={call} onDone={() => setNouv(false)} />
        : <button className="btn" onClick={() => setNouv(true)}>➕ Ajouter une famille</button>}
    </>
  )
}

function FamilleEdit({ f, call, onDone }) {
  const [x, setX] = useState(f)
  const modif = JSON.stringify(x) !== JSON.stringify(f)
  const num = (k) => (
    <label className="mini">{({ adultes: 'Adultes', ados: 'Ados', enfants: 'Enfants' })[k]}
      <input type="number" min="0" max="20" value={x[k]} onChange={(e) => setX({ ...x, [k]: Number(e.target.value) })} />
    </label>
  )
  return (
    <div className="carte">
      <input className="gros" value={x.nom} onChange={(e) => setX({ ...x, nom: e.target.value })} placeholder="Nom de la famille" />
      <div className="rangee">{num('adultes')}{num('ados')}{num('enfants')}</div>
      <input value={x.enfants_info || ''} onChange={(e) => setX({ ...x, enfants_info: e.target.value })} placeholder="Âge des enfants (info)" />
      <div className="actions">
        {(modif || !f.id) && <button className="btn petit" disabled={!x.nom.trim()} onClick={async () => { await call('admin_famille', { p: x }); onDone?.() }}>💾 Enregistrer</button>}
        {f.id && <button className="btn petit rouge" onClick={() => confirm(`Supprimer la famille ${f.nom} et tous ses votes ?`) && call('admin_famille_suppr', { p_id: f.id })}>🗑️ Supprimer</button>}
        {!f.id && <button className="btn petit gris" onClick={onDone}>Annuler</button>}
      </div>
    </div>
  )
}

/* ---------------- PLATS ---------------- */
function Plats({ d, call }) {
  const [edit, setEdit] = useState(null)
  const fam = Object.fromEntries(d.familles.map((f) => [f.id, f]))
  const groupes = [['suggestion', '💡 Suggestions des amis à valider'], ['publie', '✅ Plats au vote'], ['masque', '🙈 Plats masqués']]
  if (edit) return <PlatEdit p={edit} call={call} onDone={() => setEdit(null)} />
  return (
    <>
      <button className="btn" onClick={() => setEdit({ nom: '', description: '', categorie: 'viande', statut: 'publie', ingredients: [] })}>➕ Ajouter un plat</button>
      {groupes.map(([st, titre]) => {
        const ps = d.plats.filter((p) => p.statut === st).sort((a, b) => ordreCat(a.categorie) - ordreCat(b.categorie))
        if (!ps.length) return null
        return (
          <div key={st}>
            <h3>{titre}</h3>
            {ps.map((p) => {
              const f = fam[p.propose_par]
              return (
                <div key={p.id} className="carte plat-admin" onClick={() => setEdit(p)}>
                  <div>
                    <div className="plat-desc">{labelCat(p.categorie)}</div>
                    <div className="plat-nom">{p.emoji} {p.nom}</div>
                    {p.description && <div className="plat-desc">{p.description}</div>}
                    {f && <div className="plat-desc">💡 {p.propose_votant === 2 ? f.votant2 : f.votant1} ({f.nom})</div>}
                  </div>
                  <span className={'badge' + (p.ingredients.length ? '' : ' alerte')}>{p.ingredients.length ? `${p.ingredients.length} ingr.` : '⚠️ pas d\'ingr.'}</span>
                </div>
              )
            })}
          </div>
        )
      })}
    </>
  )
}

function PlatEdit({ p, call, onDone }) {
  const [x, setX] = useState({ ...p, ingredients: (p.ingredients || []).map((i) => ({ ...i })) })
  const setI = (idx, k, v) => setX({ ...x, ingredients: x.ingredients.map((i, j) => j === idx ? { ...i, [k]: v } : i) })
  const sauver = async (statut) => {
    const payload = { id: p.id, emoji: x.emoji || '', nom: x.nom, description: x.description, categorie: x.categorie, statut: statut || x.statut,
      ingredients: x.ingredients.map((i) => ({ nom: i.nom, quantite: Number(String(i.quantite).replace(',', '.')) || 0, unite: i.unite, rayon: i.rayon, conditionnement: i.conditionnement === '' || i.conditionnement == null ? '' : String(i.conditionnement).replace(',', '.') })) }
    await call('admin_plat', { p: payload })
    onDone()
  }
  return (
    <div className="carte">
      <button className="lien" onClick={onDone}>← Retour</button>
      <div className="ingr">
        <input className="ingr-q" value={x.emoji || ''} onChange={(e) => setX({ ...x, emoji: e.target.value })} placeholder="🍽️" aria-label="Émoji" />
        <input className="gros ingr-nom" value={x.nom} onChange={(e) => setX({ ...x, nom: e.target.value })} placeholder="Nom du plat" />
      </div>
      <input value={x.description || ''} onChange={(e) => setX({ ...x, description: e.target.value })} placeholder="Description (facultatif)" />
      <select value={x.categorie} onChange={(e) => setX({ ...x, categorie: e.target.value })}>
        {CATS_PLATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <div className="label">Ingrédients pour <b>1 portion adulte</b></div>
      <div className="aide">Conditionnement = taille du paquet vendu (ex. 500 pour un paquet de pâtes de 500 g). Laisse vide pour un produit au poids.</div>
      {x.ingredients.map((i, idx) => (
        <div key={idx} className="ingr">
          <input className="ingr-nom" value={i.nom} onChange={(e) => setI(idx, 'nom', e.target.value)} placeholder="Ingrédient" />
          <input className="ingr-q" inputMode="decimal" value={i.quantite} onChange={(e) => setI(idx, 'quantite', e.target.value)} placeholder="Qté" />
          <select value={i.unite} onChange={(e) => setI(idx, 'unite', e.target.value)}>{UNITES.map((u) => <option key={u}>{u}</option>)}</select>
          <select value={i.rayon} onChange={(e) => setI(idx, 'rayon', e.target.value)}>{RAYONS.map((r) => <option key={r}>{r}</option>)}</select>
          <input className="ingr-q" inputMode="decimal" value={i.conditionnement ?? ''} onChange={(e) => setI(idx, 'conditionnement', e.target.value)} placeholder="Paquet" />
          <button className="x" onClick={() => setX({ ...x, ingredients: x.ingredients.filter((_, j) => j !== idx) })}>✕</button>
        </div>
      ))}
      <button className="btn petit gris" onClick={() => setX({ ...x, ingredients: [...x.ingredients, { nom: '', quantite: '', unite: 'g', rayon: 'Épicerie', conditionnement: '' }] })}>➕ Ingrédient</button>
      <div className="actions">
        <button className="btn" disabled={!x.nom.trim()} onClick={() => sauver()}>💾 Enregistrer</button>
        {p.statut === 'suggestion' && <button className="btn vert" onClick={() => sauver('publie')}>✅ Valider et mettre au vote</button>}
        {p.id && p.statut === 'publie' && <button className="btn gris" onClick={() => sauver('masque')}>🙈 Masquer</button>}
        {p.id && p.statut === 'masque' && <button className="btn gris" onClick={() => sauver('publie')}>👁️ Remettre au vote</button>}
        {p.id && <button className="btn rouge" onClick={async () => { if (confirm('Supprimer ce plat ?')) { await call('admin_plat_suppr', { p_id: p.id }); onDone() } }}>🗑️ Supprimer</button>}
      </div>
    </div>
  )
}

/* ---------------- CLASSEMENT ---------------- */
function Classement({ d }) {
  const fam = Object.fromEntries(d.familles.map((f) => [f.id, f]))
  const ps = d.plats.filter((p) => p.statut === 'publie').map((p) => ({ ...p, score: scorePlat(p) })).sort((a, b) => b.score - a.score)
  const nbPlanif = (id) => d.planning.filter((x) => x.plat_id === id).length
  return (
    <>
      <div className="carte info">Score : 😍 = +3, 🙂 = +1, 😕 = −1. Touche un plat pour voir qui a voté quoi.</div>
      {CATS_PLATS.map(([cat, titre]) => {
        const pc = ps.filter((p) => (CATS_PLATS.some(([k]) => k === p.categorie) ? p.categorie : 'plat') === cat)
        if (!pc.length) return null
        return (
          <div key={cat}>
            <h3>{titre}</h3>
            {pc.map((p, i) => <LigneClassement key={p.id} p={p} rang={i + 1} fam={fam} planif={nbPlanif(p.id)} />)}
          </div>
        )
      })}
    </>
  )
}

function LigneClassement({ p, rang, fam, planif }) {
  const [ouvert, setOuvert] = useState(false)
  const c = (n) => p.votes.filter((v) => v.note === n).length
  return (
    <div className="carte" onClick={() => setOuvert(!ouvert)}>
      <div className="ligne-titre">
        <b>{rang}. {p.nom}</b>
        <span className="score">{p.score > 0 ? '+' : ''}{p.score}</span>
      </div>
      <div className="progres">😍 {c('adore')} · 🙂 {c('ok')} · 😕 {c('bof')}{planif ? ` · 📅 planifié ${planif}×` : ''}</div>
      {ouvert && <div className="detail">{p.votes.map((v, i) => {
        const f = fam[v.famille_id]
        return <div key={i}>{NOTES[v.note].emoji} {f ? `${v.votant === 1 ? f.votant1 : f.votant2} ${f.nom}` : '?'}</div>
      })}</div>}
    </div>
  )
}

/* ---------------- PLANNING ---------------- */
function Planning({ d, call }) {
  const jours = joursSejour(d.sejour)
  const plats = d.plats.filter((p) => p.statut === 'publie').map((p) => ({ ...p, score: scorePlat(p) })).sort((a, b) => b.score - a.score)
  const byId = Object.fromEntries(d.plats.map((p) => [p.id, p]))
  const creneaux = []
  jours.forEach((j, i) => {
    if (i === jours.length - 1) return
    if (i > 0) creneaux.push([j, 'dejeuner'])
    creneaux.push([j, 'diner'])
  })
  const remplis = creneaux.filter(([j, r]) => d.planning.some((x) => x.jour === j && x.repas === r)).length
  return (
    <>
      <div className="carte info">{remplis} / {creneaux.length} repas remplis. Les plats sont classés par score de vote. Compose chaque repas en ajoutant plusieurs plats : par ex. melon + côte de bœuf + grenailles + haricots verts + glaces.</div>
      {jours.slice(0, -1).map((j) => (
        <div key={j} className="carte">
          <div className="jour">{fmtJour(j)}</div>
          {creneaux.filter(([jj]) => jj === j).map(([jj, r]) => {
            const items = d.planning.filter((x) => x.jour === jj && x.repas === r).sort((a, b) => ordreCat(byId[a.plat_id]?.categorie) - ordreCat(byId[b.plat_id]?.categorie))
            return (
              <div key={r} className="creneau">
                <div className="creneau-nom">{r === 'dejeuner' ? '☀️ Déjeuner' : '🌙 Dîner'}</div>
                {items.map((x) => (
                  <div key={x.id} className="chip">{byId[x.plat_id]?.nom}<button onClick={() => call('admin_planning_suppr', { p_id: x.id })}>✕</button></div>
                ))}
                <select value="" onChange={(e) => e.target.value && call('admin_planning_ajout', { p_jour: jj, p_repas: r, p_plat: e.target.value })}>
                  <option value="">➕ Ajouter un plat…</option>
                  {CATS_PLATS.map(([cat, titre]) => (
                    <optgroup key={cat} label={titre}>
                      {plats.filter((p) => (CATS_PLATS.some(([k]) => k === p.categorie) ? p.categorie : 'plat') === cat).map((p) => {
                        const n = d.planning.filter((x) => x.plat_id === p.id).length
                        return <option key={p.id} value={p.id}>{p.nom} ({p.score > 0 ? '+' : ''}{p.score}){n ? ` · déjà ${n}×` : ''}</option>
                      })}
                    </optgroup>
                  ))}
                </select>
              </div>
            )
          })}
        </div>
      ))}
      <div className="carte info">🌅 {fmtJour(jours[jours.length - 1])} : petit-déjeuner du départ uniquement.</div>
    </>
  )
}

/* ---------------- COURSES ---------------- */
function Courses({ d, call }) {
  const { P, items } = useMemo(() => listeCourses(d), [d])
  const [cacherAchetes, setCacher] = useState(false)
  const etat = d.courses_etat || {}
  const rayons = [...new Set(items.map((i) => i.rayon))]
  const sansIngr = [...new Set(d.planning.map((x) => d.plats.find((p) => p.id === x.plat_id)).filter((p) => p && !p.ingredients.length).map((p) => p.nom))]
  const ligne = (i) => `${i.nom} : ${i.paquets ? `${i.paquets} × ${fmtCond(i.cond, i.unite) || 'pièce'}`.replace(' × ', i.unite === 'pièce' && i.cond === 1 ? ' ' : ' × ') : fmtQte(i.total, i.unite)}`
  const texte = `🛒 OMQ — Liste de courses\n` + rayons.map((r) => `\n== ${r} ==\n` + items.filter((i) => i.rayon === r).map((i) => '☐ ' + ligne(i)).join('\n')).join('\n')
  const nbAchetes = items.filter((i) => etat[i.cle]?.achete).length
  return (
    <>
      <div className="carte info">
        Calcul : {fmtNum(P)} portions × ingrédients des plats du planning + réponses aux questionnaires × nombre d'occasions, avec une marge de {fmtNum(d.sejour.marge * 100, 0)} %. Arrondi au paquet supérieur.
      </div>
      {sansIngr.length > 0 && <div className="carte erreur">⚠️ Plats du planning sans ingrédients : {sansIngr.join(', ')}</div>}
      {!items.length && <div className="carte">La liste est vide : remplis le planning et attends les réponses aux questionnaires.</div>}
      {items.length > 0 && (
        <div className="actions">
          <button className="btn petit" onClick={() => copier(texte)}>📋 Copier la liste</button>
          <a className="btn petit vert" href={`https://wa.me/?text=${encodeURIComponent(texte)}`} target="_blank" rel="noreferrer">💬 WhatsApp</a>
          <button className="btn petit gris" onClick={() => setCacher(!cacherAchetes)}>{cacherAchetes ? '👁️ Tout afficher' : `🙈 Cacher les achetés (${nbAchetes})`}</button>
        </div>
      )}
      {rayons.map((r) => (
        <div key={r} className="carte">
          <div className="label">{r}</div>
          {items.filter((i) => i.rayon === r && !(cacherAchetes && etat[i.cle]?.achete)).map((i) => {
            const ok = etat[i.cle]?.achete
            return (
              <label key={i.cle} className={'course' + (ok ? ' fait' : '')}>
                <input type="checkbox" checked={!!ok} onChange={(e) => call('admin_course', { p_cle: i.cle, p_achete: e.target.checked, p_par: '' })} />
                <div>
                  <div><b>{i.nom}</b> — {i.paquets ? (i.unite === 'pièce' && i.cond === 1 ? `${i.paquets}` : `${i.paquets} × ${fmtCond(i.cond, i.unite)}`) : fmtQte(i.total, i.unite)}</div>
                  <div className="plat-desc">{i.paquets ? `besoin ≈ ${fmtQte(i.total, i.unite)} · ` : ''}{i.sources.slice(0, 4).join(', ')}{i.sources.length > 4 ? '…' : ''}</div>
                </div>
              </label>
            )
          })}
        </div>
      ))}
    </>
  )
}

/* ---------------- PRODUITS (questionnaires) ---------------- */
function Produits({ d, call }) {
  const [cat, setCat] = useState('petit_dej')
  const nb = (id) => d.choix.filter((c) => c.produit_id === id).reduce((t, c) => t + c.nb, 0)
  const occ = d.sejour[CATS[cat].champ]
  return (
    <>
      <div className="segment">
        {Object.entries(CATS).map(([k, c]) => <button key={k} className={cat === k ? 'on' : ''} onClick={() => setCat(k)}>{c.emoji}</button>)}
      </div>
      <div className="carte info">{CATS[cat].emoji} <b>{CATS[cat].label}</b> : {occ} occasions sur le séjour. Quantité = par personne et par occasion. Le chiffre entre crochets = nombre total de personnes qui en prennent.</div>
      {d.produits.filter((p) => p.categorie === cat).map((p) => <ProduitEdit key={p.id} p={p} call={call} nb={nb(p.id)} />)}
      <ProduitEdit key={'new' + cat} p={{ categorie: cat, groupe: '', nom: '', quantite: '', unite: 'g', rayon: 'Épicerie', conditionnement: '' }} call={call} nouveau />
    </>
  )
}

function ProduitEdit({ p, call, nb, nouveau }) {
  const [x, setX] = useState(p)
  const modif = JSON.stringify(x) !== JSON.stringify(p)
  return (
    <div className="carte compact">
      {nouveau && <div className="label">➕ Nouveau produit</div>}
      {Array.isArray(p.composition) && p.composition.length > 0 && (
        <div className="aide">🍹 Cocktail — par verre : {p.composition.map((c) => `${c.nom} ${fmtNum(c.quantite, 2)} ${c.unite}`).join(' · ')}. Quantité ci-dessous = verres par personne.</div>
      )}
      <div className="ingr">
        <input className="ingr-nom" value={x.nom} onChange={(e) => setX({ ...x, nom: e.target.value })} placeholder="Produit" />
        {!nouveau && <span className="badge">[{nb}]</span>}
      </div>
      <div className="ingr">
        <input className="ingr-nom" value={x.groupe} onChange={(e) => setX({ ...x, groupe: e.target.value })} placeholder="Groupe" />
        <input className="ingr-q" inputMode="decimal" value={x.quantite} onChange={(e) => setX({ ...x, quantite: e.target.value })} placeholder="Qté" />
        <select value={x.unite} onChange={(e) => setX({ ...x, unite: e.target.value })}>{UNITES.map((u) => <option key={u}>{u}</option>)}</select>
        <select value={x.rayon} onChange={(e) => setX({ ...x, rayon: e.target.value })}>{RAYONS.map((r) => <option key={r}>{r}</option>)}</select>
        <input className="ingr-q" inputMode="decimal" value={x.conditionnement ?? ''} onChange={(e) => setX({ ...x, conditionnement: e.target.value })} placeholder="Paquet" />
      </div>
      <div className="actions">
        {modif && <button className="btn petit" disabled={!String(x.nom).trim()} onClick={async () => {
          await call('admin_produit', { p: { ...x, quantite: String(x.quantite).replace(',', '.'), conditionnement: x.conditionnement == null ? '' : String(x.conditionnement).replace(',', '.') } })
          if (nouveau) setX(p)
        }}>💾 {nouveau ? 'Ajouter' : 'Enregistrer'}</button>}
        {!nouveau && <button className="btn petit rouge" onClick={() => confirm(`Supprimer « ${p.nom} » ?`) && call('admin_produit_suppr', { p_id: p.id })}>🗑️</button>}
      </div>
    </div>
  )
}

/* ---------------- REGLAGES ---------------- */
function Reglages({ d, call }) {
  const [x, setX] = useState(d.sejour)
  const n = (k, label, step = 1) => (
    <label className="mini">{label}<input type="number" step={step} value={x[k]} onChange={(e) => setX({ ...x, [k]: e.target.value })} /></label>
  )
  return (
    <div className="carte">
      <label className="switch"><input type="checkbox" checked={x.votes_ouverts} onChange={(e) => setX({ ...x, votes_ouverts: e.target.checked })} /> Votes ouverts</label>
      <div className="label">Message affiché aux familles</div>
      <textarea rows={3} value={x.message || ''} onChange={(e) => setX({ ...x, message: e.target.value })} placeholder="Ex : Votez avant le 1er juillet ! 😘" />
      <div className="rangee">
        <label className="mini">Arrivée<input type="date" value={x.date_debut} onChange={(e) => setX({ ...x, date_debut: e.target.value })} /></label>
        <label className="mini">Départ<input type="date" value={x.date_fin} onChange={(e) => setX({ ...x, date_fin: e.target.value })} /></label>
      </div>
      <div className="label">Nombre d'occasions sur le séjour</div>
      <div className="rangee">{n('nb_petit_dej', 'Petits-déj')}{n('nb_gouter', 'Goûters')}{n('nb_apero', 'Apéros')}{n('nb_repas', 'Repas')}</div>
      <div className="rangee">{n('coef_enfant', 'Coef. enfant', 0.05)}{n('marge', 'Marge (0,1 = 10 %)', 0.05)}</div>
      <button className="btn" onClick={() => call('admin_sejour', { p: x })}>💾 Enregistrer</button>
      <div className="aide" style={{ marginTop: 16 }}>🔐 Garde bien le lien de cette page pour toi : c'est ta clé d'organisateur.</div>
    </div>
  )
}
