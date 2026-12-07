export const CATS = {
  petit_dej: { label: 'Petit-déjeuner', emoji: '🥐', champ: 'nb_petit_dej' },
  gouter: { label: 'Goûter', emoji: '🍪', champ: 'nb_gouter' },
  apero: { label: 'Apéro', emoji: '🥂', champ: 'nb_apero' },
  boissons: { label: 'Boissons & pain des repas', emoji: '💧', champ: 'nb_repas' },
}

export const CATS_PLATS = [
  ['viande', '🥩 Viandes'], ['plat', '🍲 Plats chauds complets'], ['accompagnement', '🥔 Accompagnements'],
  ['legume', '🥦 Légumes'], ['salade', '🥗 Salades & entrées'], ['dessert', '🍨 Desserts'],
]
export const labelCat = (c) => (CATS_PLATS.find(([k]) => k === c) || [c, c])[1]
export const ordreCat = (c) => { const i = CATS_PLATS.findIndex(([k]) => k === c); return i < 0 ? 99 : i }

export const NOTES = {
  adore: { emoji: '😍', label: "J'adore", pts: 3 },
  ok: { emoji: '🙂', label: 'Ok', pts: 1 },
  bof: { emoji: '😕', label: 'Bof', pts: -1 },
}

export const portionsFamille = (f, coef) =>
  Number(f.adultes || 0) + Number(f.ados || 0) + Number(f.enfants || 0) * Number(coef ?? 0.7)

export const personnesFamille = (f) => Number(f.adultes || 0) + Number(f.ados || 0) + Number(f.enfants || 0)

export const fmtNum = (n, d = 1) =>
  Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d })

export function fmtQte(q, unite) {
  if (unite === 'g' && q >= 1000) return `${fmtNum(q / 1000, 2)} kg`
  if (unite === 'ml' && q >= 1000) return `${fmtNum(q / 1000, 2)} L`
  if (unite === 'ml' && q >= 100) return `${fmtNum(q / 10, 0)} cl`
  if (unite === 'pièce') return `${fmtNum(q, 1)} pièce${q >= 2 ? 's' : ''}`
  return `${fmtNum(q, 0)} ${unite}`
}

export function fmtCond(c, unite) {
  if (unite === 'pièce') return c === 1 ? '' : `lot de ${fmtNum(c)}`
  return fmtQte(c, unite)
}

export const scorePlat = (p) =>
  (p.votes || []).reduce((s, v) => s + (NOTES[v.note]?.pts || 0), 0)

const norm = (s) =>
  String(s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Construit la liste de courses à partir de toutes les données admin. */
export function listeCourses(data) {
  const s = data.sejour
  const marge = 1 + Number(s.marge || 0)
  const P = data.familles.reduce((t, f) => t + portionsFamille(f, s.coef_enfant), 0)
  const items = new Map()
  const add = (nom, q, unite, rayon, cond, source) => {
    const cle = `${norm(nom)}|${unite}`
    const it = items.get(cle) || { cle, nom, unite, rayon, cond: null, total: 0, sources: [] }
    it.total += q
    if (!it.cond && cond) it.cond = Number(cond)
    it.sources.push(source)
    items.set(cle, it)
  }
  const plats = Object.fromEntries(data.plats.map((p) => [p.id, p]))
  for (const pl of data.planning) {
    const p = plats[pl.plat_id]
    if (!p) continue
    for (const i of p.ingredients || []) add(i.nom, Number(i.quantite) * P, i.unite, i.rayon, i.conditionnement, p.nom)
  }
  const nbParProduit = {}
  for (const c of data.choix) nbParProduit[c.produit_id] = (nbParProduit[c.produit_id] || 0) + Number(c.nb)
  for (const pr of data.produits) {
    const nb = nbParProduit[pr.id] || 0
    if (!nb) continue
    const occ = Number(s[CATS[pr.categorie].champ] || 0)
    const src = `${CATS[pr.categorie].label} (${nb} pers.)`
    const compo = Array.isArray(pr.composition) ? pr.composition : null
    if (compo && compo.length) {
      // cocktail : quantite = nb de verres par personne, composition = ingrédients par verre
      for (const c of compo) add(c.nom, nb * occ * Number(pr.quantite) * Number(c.quantite), c.unite, c.rayon, c.conditionnement, `${pr.nom} — ${src}`)
    } else {
      add(pr.nom.replace(/\s*\(ados !\)/, ''), nb * occ * Number(pr.quantite), pr.unite, pr.rayon, pr.conditionnement, src)
    }
  }
  const res = [...items.values()].map((it) => {
    const total = it.total * marge
    const paquets = it.cond ? Math.ceil(total / it.cond - 1e-9) : null
    return { ...it, total, paquets, sources: [...new Set(it.sources)] }
  })
  res.sort((a, b) => a.rayon.localeCompare(b.rayon) || a.nom.localeCompare(b.nom))
  return { P, items: res }
}

export function joursSejour(s) {
  const out = []
  const d = new Date(s.date_debut + 'T12:00:00')
  const fin = new Date(s.date_fin + 'T12:00:00')
  while (d <= fin) {
    out.push(d.toISOString().slice(0, 10))
    d.setDate(d.getDate() + 1)
  }
  return out
}

export const fmtJour = (iso) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
