import React, { useEffect, useState } from 'react'
import Famille from './Famille.jsx'
import Admin from './Admin.jsx'
import { rpc } from './api.js'

function useHash() {
  const [h, setH] = useState(window.location.hash)
  useEffect(() => {
    const f = () => setH(window.location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}

const lire = (k) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
const ecrire = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch {} }

export default function App() {
  const h = useHash().replace(/^#\/?/, '')
  const [type, id] = h.split('/')
  if (type === 'admin' && id) return <Admin cle={id} />
  return <Commun />
}

function Commun() {
  const [familles, setFamilles] = useState(null)
  const [err, setErr] = useState('')
  const [token, setToken] = useState(() => lire('omq-famille'))
  const [votant, setVotant] = useState(() => Number(lire('omq-votant')) || 0)
  useEffect(() => { rpc('liste_familles').then(setFamilles).catch((e) => setErr(e.message)) }, [])

  const choisirFamille = (t) => { setToken(t); ecrire('omq-famille', t); setVotant(0); ecrire('omq-votant', '') }
  const choisirVotant = (v) => { setVotant(v); ecrire('omq-votant', String(v)) }
  const changer = () => { choisirFamille(''); window.scrollTo(0, 0) }

  if (err) return <div className="page"><div className="carte erreur">😬 Impossible de charger l'appli : {err}<br />Réessaie dans un moment.</div></div>
  if (!familles) return <div className="page"><div className="chargement">🍽️<br />Chargement…</div></div>
  const fam = familles.find((f) => f.token === token)

  if (!fam) return (
    <div className="page accueil">
      <div className="logo">🍽️</div>
      <h1>OMQ</h1>
      <p className="sous">On mange quoi&nbsp;?</p>
      <p className="intro">Vacances du 14 au 21 août ☀️<br />Votez pour les menus et dites-nous ce que vous prenez au petit-déj, au goûter et à l'apéro.</p>
      <div className="label centre">Choisis ta famille</div>
      <div className="grille">
        {familles.map((f) => <button key={f.token} className="tuile" onClick={() => choisirFamille(f.token)}>{f.nom}</button>)}
      </div>
    </div>
  )

  if (votant !== 1 && votant !== 2) return (
    <div className="page accueil">
      <div className="logo">👋</div>
      <h2>Famille {fam.nom}</h2>
      <div className="label centre">Qui es-tu&nbsp;?</div>
      <div className="grille deux">
        <button className="tuile grande" onClick={() => choisirVotant(1)}><span className="initiale">{(fam.votant1 || '?').charAt(0).toUpperCase()}</span>{fam.votant1}</button>
        <button className="tuile grande" onClick={() => choisirVotant(2)}><span className="initiale">{(fam.votant2 || '?').charAt(0).toUpperCase()}</span>{fam.votant2}</button>
      </div>
      <p className="aide centre">Chacun des deux parents vote de son côté.</p>
      <button className="lien" onClick={changer}>← Ce n'est pas ma famille</button>
    </div>
  )

  return <Famille key={token + votant} token={token} votant={votant} onChanger={changer} onAutreVotant={() => choisirVotant(votant === 1 ? 2 : 1)} />
}
