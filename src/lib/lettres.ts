/** Écrit un montant en toutes lettres, en français (orthographe traditionnelle) : 75 000 → « soixante-quinze mille » */
const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix',
  'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

/** 0 à 99 */
function deuxChiffres(n: number): string {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10);
  const u = n % 10;
  if (d === 7 || d === 9) {
    // soixante-dix, soixante et onze, quatre-vingt-dix…
    const base = d === 7 ? 'soixante' : 'quatre-vingt';
    const reste = 10 + u;
    return d === 7 && u === 1 ? 'soixante et onze' : `${base}-${UNITES[reste]}`;
  }
  if (d === 8) return u === 0 ? 'quatre-vingts' : `quatre-vingt-${UNITES[u]}`;
  if (u === 0) return DIZAINES[d];
  if (u === 1) return `${DIZAINES[d]} et un`;
  return `${DIZAINES[d]}-${UNITES[u]}`;
}

/** 0 à 999 ; « finale » : le nombre termine l'expression (accord de « cents » et « vingts ») */
function troisChiffres(n: number, finale: boolean): string {
  const c = Math.floor(n / 100);
  const r = n % 100;
  let s = '';
  if (c > 0) s = c === 1 ? 'cent' : `${UNITES[c]} cent${r === 0 && finale ? 's' : ''}`;
  if (r > 0) {
    let dz = deuxChiffres(r);
    if (!finale && r === 80) dz = 'quatre-vingt';
    s = s ? `${s} ${dz}` : dz;
  }
  return s;
}

export function enLettres(montant: number): string {
  let n = Math.round(Math.abs(montant));
  if (n === 0) return 'zéro';
  const parties: string[] = [];
  const milliards = Math.floor(n / 1e9); n %= 1e9;
  const millions = Math.floor(n / 1e6); n %= 1e6;
  const milliers = Math.floor(n / 1e3);
  const reste = n % 1e3;
  if (milliards) parties.push(`${troisChiffres(milliards, true)} milliard${milliards > 1 ? 's' : ''}`);
  if (millions) parties.push(`${troisChiffres(millions, true)} million${millions > 1 ? 's' : ''}`);
  // « mille » est invariable, et « cent » / « quatre-vingt » ne prennent pas de s devant lui
  if (milliers) parties.push(milliers === 1 ? 'mille' : `${troisChiffres(milliers, false)} mille`);
  if (reste) parties.push(troisChiffres(reste, true));
  return parties.join(' ');
}

/** « soixante-quinze mille francs CFA » */
export const montantEnLettres = (montant: number) => {
  const l = enLettres(montant);
  // « un million de francs », « deux millions de francs »
  const de = /(million|milliard)s?$/.test(l) ? ' de' : '';
  return `${l}${de} franc${Math.round(montant) > 1 ? 's' : ''} CFA`;
};
