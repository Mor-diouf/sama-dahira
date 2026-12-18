/**
 * Positions sur la carte : lecture d'un lien Google Maps ou de coordonnées, position du téléphone,
 * liens d'itinéraire et petite carte intégrée (OpenStreetMap, sans clé ni compte).
 */
export interface Position { latitude: number; longitude: number }

const arrondi = (n: number) => Math.round(n * 1e6) / 1e6;
const valide = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const position = (lat: number, lng: number): Position | null => (valide(lat, lng) ? { latitude: arrondi(lat), longitude: arrondi(lng) } : null);

/** Liens courts (maps.app.goo.gl) : le navigateur ne peut pas les ouvrir pour lire la position */
export const estLienCourt = (texte: string) => /(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(texte);

/**
 * Lit une position dans un texte collé :
 * lien Google Maps (…/@14.77,-17.39…, …!3d14.77!4d-17.39, ?q=14.77,-17.39), « 14.7766, -17.3962 »
 * ou degrés-minutes-secondes « 14°46'35.8"N 17°23'46.3"W ».
 */
export function lirePosition(texte: string): Position | null {
  let t = texte.trim().replace(/\s+/g, ' ');
  try { t = decodeURIComponent(t); } catch { /* texte avec un « % » isolé : on le lit tel quel */ }
  const nb = String.raw`(-?\d{1,3}(?:\.\d+)?)`;

  // Le repère exact d'un lieu dans Google Maps (plus précis que le centre de l'écran « @ »)
  let m = t.match(new RegExp(String.raw`!3d${nb}!4d${nb}`));
  if (m) return position(+m[1], +m[2]);
  m = t.match(new RegExp(String.raw`[?&](?:q|query|ll|destination|daddr|center)=(?:loc:)?${nb},\s?${nb}`));
  if (m) return position(+m[1], +m[2]);
  m = t.match(new RegExp(String.raw`@${nb},${nb}`));
  if (m) return position(+m[1], +m[2]);

  // Degrés, minutes, secondes
  const dms = String.raw`(\d{1,3})°\s?(\d{1,2})['′]\s?(\d{1,2}(?:[.,]\d+)?)["″]?\s?([NSEOW])`;
  m = t.match(new RegExp(`${dms}[ ,]*${dms}`, 'i'));
  if (m) {
    const conv = (d: string, mi: string, s: string, h: string) => (+d + +mi / 60 + +s.replace(',', '.') / 3600) * (/[SOW]/i.test(h) ? -1 : 1);
    return position(conv(m[1], m[2], m[3], m[4]), conv(m[5], m[6], m[7], m[8]));
  }

  // Deux nombres décimaux seuls
  m = t.match(new RegExp(String.raw`^${nb}\s?[,;\s]\s?${nb}$`));
  if (m && m[1].includes('.') && m[2].includes('.')) return position(+m[1], +m[2]);
  return null;
}

/** Position du téléphone (le membre du bureau se tient devant l'entrée) */
export function positionDuTelephone(): Promise<Position & { precision: number }> {
  return new Promise((resoudre, refuser) => {
    if (!('geolocation' in navigator)) return refuser(new Error('Ce téléphone ne donne pas sa position.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resoudre({ latitude: arrondi(p.coords.latitude), longitude: arrondi(p.coords.longitude), precision: Math.round(p.coords.accuracy) }),
      (e) => refuser(new Error(e.code === e.PERMISSION_DENIED
        ? "Autorisez l'accès à la position pour ce site dans les réglages du téléphone, puis réessayez."
        : 'Position introuvable. Activez la localisation (GPS), sortez à découvert et réessayez.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

/** La position semble hors du Sénégal (souvent un signe « - » oublié ou latitude et longitude inversées) */
export const horsSenegal = (p: Position) => p.latitude < 12 || p.latitude > 17 || p.longitude < -18 || p.longitude > -11;

const coord = (p: Position) => `${p.latitude},${p.longitude}`;

/** Ouvre Google Maps (l'application sur le téléphone) avec l'itinéraire depuis la position du membre */
export const lienItineraire = (p: Position) => `https://www.google.com/maps/dir/?api=1&destination=${coord(p)}`;

/** Lien à partager (WhatsApp…) : ouvre le lieu dans Google Maps */
export const lienLieu = (p: Position) => `https://www.google.com/maps/search/?api=1&query=${coord(p)}`;

/** Petite carte intégrée, centrée sur le lieu, avec un repère */
export function lienCarteIntegree(p: Position, zoom: 'proche' | 'quartier' = 'proche') {
  const d = zoom === 'proche' ? 0.0025 : 0.008;
  const bbox = [p.longitude - d, p.latitude - d * 0.7, p.longitude + d, p.latitude + d * 0.7].join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coord(p)}`;
}

export const aUnePosition = (l: { latitude: number | null; longitude: number | null } | null | undefined): l is Position =>
  !!l && l.latitude != null && l.longitude != null;

/** Position d'un événement : la sienne (Dahira chez un membre), sinon celle du lieu enregistré */
export function positionEvenement(
  e: { latitude: number | null; longitude: number | null },
  lieu: { latitude: number | null; longitude: number | null } | null | undefined,
): Position | null {
  if (aUnePosition(e)) return { latitude: e.latitude, longitude: e.longitude };
  if (aUnePosition(lieu)) return { latitude: lieu.latitude, longitude: lieu.longitude };
  return null;
}
