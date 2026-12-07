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

export default function App() {
  const h = useHash().replace(/^#\/?/, '')
  const [type, id] = h.split('/')
  if (type === 'admin' && id) return <Admin cle={id} />
  return <Commun />
}

function Commun() {
  const [familles, setFamilles] = useState(null)
  const [err, setErr] = useState('')
  const [choix, setChoix] = useState(() => { try { return localStorage.getItem('omq-famille') || '' } catch { return '' } })
  useEffect(() => { rpc('liste_familles').then(setFamilles).catch((e) => setErr(e.message)) }, [])
  const choisir = (t) => { setChoix(t); try { localStorage.setItem('omq-famille', t) } catch {} }

  if (err) return <div className="page"><div className="carte erreur">😬 {err}</div></div>
  if (!familles) return <div className="page"><div className="chargement">Chargement…</div></div>
  const actif = familles.find((f) => f.token === choix)

  return (
    <>
      <div className="familles-bar">
        <div className="familles-titre">🍽️ <b>OMQ</b> · Choisis ta famille</div>
        <nav className="onglets familles">
          {familles.map((f) => (
            <button key={f.token} className={actif?.token === f.token ? 'on' : ''} onClick={() => choisir(f.token)}>{f.nom}</button>
          ))}
        </nav>
      </div>
      {actif ? <Famille key={actif.token} token={actif.token} /> : (
        <div className="page accueil">
          <div className="logo">🍽️</div>
          <h1>OMQ</h1>
          <p className="sous">On mange quoi ?</p>
          <div className="carte">
            <p>Bienvenue ! 👆 Clique sur <b>l'onglet de ta famille</b> en haut pour voter sur les menus des vacances et répondre aux questions (petit-déj, goûter, apéro…).</p>
          </div>
        </div>
      )}
    </>
  )
}
