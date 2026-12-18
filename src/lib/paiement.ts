/**
 * Paiement par lien (Wave Business, etc.).
 *
 * Le lien marchand Wave (https://pay.wave.com/m/…) accepte le paramètre « amount » :
 * le montant est alors déjà rempli dans l'application Wave. Pour un autre opérateur,
 * le trésorier peut écrire {montant} dans le lien, à l'endroit où le montant doit aller.
 */
export function lienAvecMontant(lien: string, montant: number): string {
  if (!montant || montant <= 0) return lien.replace(/\{montant\}/gi, '');
  const m = String(Math.round(montant));
  if (/\{montant\}/i.test(lien)) return lien.replace(/\{montant\}/gi, m);
  try {
    const u = new URL(lien);
    if (u.hostname === 'pay.wave.com' && !u.searchParams.has('amount')) {
      u.searchParams.set('amount', m);
      return u.toString();
    }
  } catch { /* lien invalide : on le laisse tel quel */ }
  return lien;
}

/**
 * Brouillon de la déclaration, gardé pendant que le membre paie dans Wave :
 * si le téléphone ferme l'application entre-temps, le formulaire est rouvert au retour.
 */
export interface Brouillon { montant: string; objet: string; moyen: string; date: string; le: number }

const CLE = 'sama-dahira:paiement-en-cours';
const DUREE = 30 * 60 * 1000;

export function garderBrouillon(b: Omit<Brouillon, 'le'>) {
  try { localStorage.setItem(CLE, JSON.stringify({ ...b, le: Date.now() })); } catch { /* stockage indisponible */ }
}

export function lireBrouillon(): Brouillon | null {
  try {
    const b = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Brouillon | null;
    if (b && Date.now() - b.le < DUREE) return b;
  } catch { /* ignoré */ }
  oublierBrouillon();
  return null;
}

export function oublierBrouillon() {
  try { localStorage.removeItem(CLE); } catch { /* ignoré */ }
}
