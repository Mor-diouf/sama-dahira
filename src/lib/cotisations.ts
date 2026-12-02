import type { Frequence, Membre, Situation, TypeCotisation } from './types';

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Montant d'une règle pour un membre, selon sa catégorie */
export const montantPour = (t: TypeCotisation, m: Pick<Membre, 'categorie_id'>) =>
  m.categorie_id && t.montants_categorie[m.categorie_id] !== undefined ? t.montants_categorie[m.categorie_id] : t.montant;

/** Nombre d'échéances écoulées (même calcul que la fonction SQL nb_echeances, utilisé par la démo) */
export function nbEcheances(f: Frequence, debut: string, fin: string | null, depuis: string | null, aujourdhui = isoLocal(new Date())) {
  if (debut > aujourdhui) return 0;
  const depart = depuis ?? debut;
  if (f === 'adhesion') return depart >= debut ? 1 : 0;
  const limite = fin && fin < aujourdhui ? fin : aujourdhui;
  const [a, mo, j] = debut.split('-').map(Number);
  let n = 0;
  for (let k = 0; k < 5000; k++) {
    const d = f === 'hebdomadaire' ? new Date(a, mo - 1, j + 7 * k) : f === 'mensuelle' ? new Date(a, mo - 1 + k, j) : new Date(a + k, mo - 1, j);
    const iso = isoLocal(d);
    if (iso > limite) break;
    if (iso >= depart) n++;
  }
  return n;
}

export interface SituationMembre {
  membre_id: string;
  nom: string;
  commission_id: string | null;
  du: number;
  paye: number;
  en_attente: number;
  /** Ce qui manque (0 si à jour) */
  reste: number;
  /** Payé en avance */
  avance: number;
  lignes: Situation[];
}

/** Regroupe les lignes de situation par membre */
export function parMembre(lignes: Situation[]): SituationMembre[] {
  const m = new Map<string, SituationMembre>();
  for (const l of lignes) {
    let s = m.get(l.membre_id);
    if (!s) {
      s = { membre_id: l.membre_id, nom: `${l.prenom} ${l.nom}`, commission_id: l.commission_id, du: 0, paye: 0, en_attente: 0, reste: 0, avance: 0, lignes: [] };
      m.set(l.membre_id, s);
    }
    s.du += l.du;
    s.paye += l.paye;
    s.en_attente += l.en_attente;
    s.reste += Math.max(0, l.du - l.paye);
    s.avance += Math.max(0, l.paye - l.du);
    s.lignes.push(l);
  }
  return [...m.values()];
}

/** « 3 vendredis », « 2 mois »… : retard exprimé en échéances */
export function retardEnEcheances(l: Situation, f: Frequence) {
  if (l.montant_unitaire <= 0) return '';
  const n = Math.ceil((l.du - l.paye) / l.montant_unitaire);
  if (n <= 0) return '';
  const unite = { hebdomadaire: ['semaine', 'semaines'], mensuelle: ['mois', 'mois'], annuelle: ['année', 'années'], adhesion: ['', ''] }[f];
  return f === 'adhesion' ? '' : `${n} ${n > 1 ? unite[1] : unite[0]}`;
}
