// Sama Dahira : envoi des notifications (Supabase Edge Function « notifier »)
//
// Appelée chaque minute par une tâche programmée (voir supabase/cron_notifications.sql).
// Elle n'accepte aucune instruction de l'appelant : elle prépare les rappels du jour,
// vide la file « notifications » remplie par la base, et envoie chaque message aux téléphones abonnés.
// L'appeler plusieurs fois ne crée pas de doublons. Réglage : « Verify JWT » désactivé.
//
// Secrets à définir (Edge Functions > Secrets) :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY : clés de notification (la clé publique est aussi dans src/config.ts)
//   VAPID_SUBJECT (facultatif) : adresse du site, ex. https://mon-dahira.vercel.app
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
/**
 * Clé lue dans les Secrets, nettoyée des erreurs de copie courantes : espaces, retours à la ligne,
 * guillemets, « = » final, ou le nom « VAPID_…_KEY » collé devant. Résultat en base64url sans « = ».
 */
const nettoyerCle = (v: string | undefined) => (v ?? '')
  .replace(/^\s*["']?\s*VAPID_[A-Z_]*KEY\s*["']?\s*[=:]?\s*/i, '')
  .replace(/[^A-Za-z0-9\-_+/]/g, '')
  .replace(/\+/g, '-').replace(/\//g, '_');
const VAPID_PUBLIC = nettoyerCle(Deno.env.get('VAPID_PUBLIC_KEY'));
const VAPID_PRIVATE = nettoyerCle(Deno.env.get('VAPID_PRIVATE_KEY'));
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || URL_SUPABASE;
const FUSEAU = 'Africa/Dakar';

// ============================================================================
// Web Push (RFC 8291 : chiffrement aes128gcm, RFC 8292 : identification VAPID)
// ============================================================================
// <webpush>
const texteEnOctets = (s: string) => new TextEncoder().encode(s);

function versBase64Url(o: Uint8Array): string {
  let b = '';
  for (const x of o) b += String.fromCharCode(x);
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function depuisBase64Url(brut: string): Uint8Array {
  const s = brut.replace(/[^A-Za-z0-9\-_+/]/g, '');
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const r = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { r.set(p, i); i += p.length; }
  return r;
}

async function hkdf(sel: Uint8Array, ikm: Uint8Array, info: Uint8Array, longueur: number): Promise<Uint8Array> {
  const cle = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: sel, info }, cle, longueur * 8));
}

/** Chiffre le message pour un téléphone (clés p256dh et auth de son abonnement) */
export async function chiffrer(message: Uint8Array, p256dh: string, auth: string): Promise<Uint8Array> {
  const clePubliqueTel = depuisBase64Url(p256dh);
  const secretTel = depuisBase64Url(auth);
  const paire = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const clePubliqueServeur = new Uint8Array(await crypto.subtle.exportKey('raw', paire.publicKey));
  const cleTel = await crypto.subtle.importKey('raw', clePubliqueTel, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const partage = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: cleTel }, paire.privateKey, 256));

  const ikm = await hkdf(secretTel, partage, concat(texteEnOctets('WebPush: info\0'), clePubliqueTel, clePubliqueServeur), 32);
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sel, ikm, texteEnOctets('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sel, ikm, texteEnOctets('Content-Encoding: nonce\0'), 12);

  const cleAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // Un seul enregistrement : le message suivi du délimiteur 0x02
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, cleAes, concat(message, new Uint8Array([2]))));

  const entete = new Uint8Array(16 + 4 + 1 + clePubliqueServeur.length);
  entete.set(sel, 0);
  new DataView(entete.buffer).setUint32(16, 4096);
  entete[20] = clePubliqueServeur.length;
  entete.set(clePubliqueServeur, 21);
  return concat(entete, chiffre);
}

let cleVapid: Promise<CryptoKey> | null = null;
const jetons = new Map<string, { jeton: string; expire: number }>();

/** Jeton VAPID signé (ES256) pour le service de notification du téléphone */
export async function jetonVapid(endpoint: string, publique: string, privee: string, sujet: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const maintenant = Math.floor(Date.now() / 1000);
  const enCache = jetons.get(aud);
  if (enCache && enCache.expire > maintenant + 600) return enCache.jeton;

  cleVapid ??= (() => {
    const pub = depuisBase64Url(publique);
    const jwk = { kty: 'EC', crv: 'P-256', x: versBase64Url(pub.slice(1, 33)), y: versBase64Url(pub.slice(33, 65)), d: privee, ext: true };
    return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  })();
  const expire = maintenant + 12 * 3600;
  const entete = versBase64Url(texteEnOctets(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corps = versBase64Url(texteEnOctets(JSON.stringify({ aud, exp: expire, sub: sujet })));
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await cleVapid, texteEnOctets(`${entete}.${corps}`)));
  const jeton = `${entete}.${corps}.${versBase64Url(signature)}`;
  jetons.set(aud, { jeton, expire });
  return jeton;
}
// </webpush>

// ============================================================================
// Messages
// ============================================================================
interface Message { titre: string; texte: string; url: string; image?: string | null; tag?: string }
interface Notif { id: number; type: string; ref: string | null; membre_id: string | null; donnees: Record<string, unknown> | null }
interface Abonnement { id: string; endpoint: string; p256dh: string; auth: string }

const fcfa = (n: unknown) => `${new Intl.NumberFormat('fr-FR').format(Number(n) || 0).replace(/\u202f|\u00a0/g, ' ')} F`;
const court = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const dateHeure = (iso: string) => {
  const d = new Date(iso);
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: FUSEAU });
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: FUSEAU }).replace(':', ' h ').replace(' h 00', ' h');
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)} à ${heure}`;
};
const urlAffiche = (chemin: string | null) => (chemin ? `${URL_SUPABASE}/storage/v1/object/public/affiches/${chemin}` : null);

async function nomLieu(admin: SupabaseClient, e: { lieu: string | null; lieu_id: string | null; organisateur_nom?: string | null }) {
  if (e.lieu) return e.lieu;
  if (e.organisateur_nom) return `chez ${e.organisateur_nom}`;
  if (!e.lieu_id) return null;
  const { data } = await admin.from('lieux').select('nom').eq('id', e.lieu_id).maybeSingle();
  return data?.nom ?? null;
}

/** Texte de la notification, lu dans la base au moment de l'envoi (null : plus rien à envoyer) */
async function composer(admin: SupabaseClient, n: Notif): Promise<Message | null> {
  switch (n.type) {
    case 'annonce': {
      const { data: a } = await admin.from('annonces').select('titre,texte,important,image').eq('id', n.ref).maybeSingle();
      if (!a) return null;
      return {
        titre: a.important ? `📢 ${a.titre}` : a.titre, texte: court(a.texte, 180),
        url: `/annonces/${n.ref}`, image: urlAffiche(a.image), tag: `annonce-${n.ref}`,
      };
    }
    case 'evenement':
    case 'veille': {
      const { data: e } = await admin.from('evenements').select('titre,debut,lieu,lieu_id,affiche,organisateur_nom').eq('id', n.ref).maybeSingle();
      if (!e) return null;
      if (n.type === 'evenement' && new Date(e.debut).getTime() < Date.now()) return null;
      const lieu = await nomLieu(admin, e);
      return {
        titre: n.type === 'veille' ? `Demain : ${e.titre}` : `Nouvel événement : ${e.titre}`,
        texte: `${dateHeure(e.debut)}${lieu ? ` · ${lieu}` : ''}`,
        url: '/calendrier', image: urlAffiche(e.affiche), tag: `evenement-${n.ref}`,
      };
    }
    case 'hebdo': {
      // Le Dahira du jour se tient peut-être chez un membre : on prend l'événement du jour s'il existe
      const aujourdhui = new Date().toLocaleDateString('sv-SE', { timeZone: FUSEAU });
      const { data: evts } = await admin.from('evenements').select('debut,lieu,lieu_id,organisateur_nom')
        .gte('debut', `${aujourdhui}T00:00:00Z`).lte('debut', `${aujourdhui}T23:59:59Z`).order('debut').limit(1);
      const e = evts?.[0];
      let ou = e ? await nomLieu(admin, e) : null;
      if (!ou) {
        const { data: siege } = await admin.from('lieux').select('nom').eq('principal', true).maybeSingle();
        ou = siege?.nom ? `à ${siege.nom}` : null;
      } else if (!ou.startsWith('chez ')) ou = `à ${ou}`;
      const heureReglee = typeof n.donnees?.heure === 'string' ? n.donnees.heure : null;
      const heure = e ? new Date(e.debut).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: FUSEAU }) : heureReglee;
      return {
        titre: 'Dahira aujourd\'hui',
        texte: `Rendez-vous ${heure ? `à ${heure.replace(':', ' h ').replace(' h 00', ' h')} ` : ''}${ou ?? 'au Dahira'}. Soyez les bienvenus.`,
        url: e ? '/calendrier' : '/', tag: 'hebdo',
      };
    }
    case 'organisateur': {
      const { data: e } = await admin.from('evenements').select('titre,debut,latitude').eq('id', n.ref).maybeSingle();
      if (!e || e.latitude != null || new Date(e.debut).getTime() < Date.now()) return null;
      return {
        titre: `Vous organisez : ${e.titre}`,
        texte: `${dateHeure(e.debut)}. Touchez ici, puis « Je suis sur place » pour envoyer la position exacte aux membres.`,
        url: '/', tag: `organisateur-${n.ref}`,
      };
    }
    case 'position': {
      const { data: e } = await admin.from('evenements').select('titre,debut,lieu,lieu_id,organisateur_nom').eq('id', n.ref).maybeSingle();
      if (!e || new Date(e.debut).getTime() < Date.now()) return null;
      const lieu = await nomLieu(admin, e);
      return {
        titre: `Lieu du ${e.titre}`,
        texte: `${lieu ? `${lieu.charAt(0).toUpperCase()}${lieu.slice(1)} · ` : ''}${dateHeure(e.debut)}. Touchez ici pour l'itinéraire.`,
        url: '/calendrier', tag: `evenement-${n.ref}`,
      };
    }
    case 'essai':
      return { titre: 'Notifications du Dahira', texte: 'Ça marche ! Ce téléphone reçoit bien les notifications.', url: '/plus', tag: 'essai' };
    case 'retard':
      return {
        titre: 'Rappel de cotisation',
        texte: `Il vous reste ${fcfa(n.donnees?.reste)} à régler. Touchez ici pour cotiser.`,
        url: '/cotiser', tag: 'retard',
      };
    case 'cotisation':
    case 'paiement': {
      const { data: c } = await admin.from('cotisations').select('montant,statut,note,numero_recu').eq('id', n.ref).maybeSingle();
      if (!c) return null;
      if (c.statut === 'rejete') {
        return { titre: 'Cotisation non confirmée', texte: `Votre paiement de ${fcfa(c.montant)} n'a pas été confirmé.${c.note ? ` Motif : ${court(c.note, 100)}` : ' Contactez le trésorier.'}`, url: '/cotiser', tag: `cotisation-${n.ref}` };
      }
      if (c.statut !== 'confirme') return null;
      return {
        titre: n.type === 'paiement' ? 'Paiement enregistré' : 'Cotisation confirmée',
        texte: `${n.type === 'paiement' ? 'Le trésorier a enregistré' : 'Le trésorier a confirmé'} votre paiement de ${fcfa(c.montant)}.${c.numero_recu ? ` Reçu ${c.numero_recu}.` : ''} Merci !`,
        url: '/cotiser', tag: `cotisation-${n.ref}`,
      };
    }
    case 'bon': {
      const { data: d } = await admin.from('decaissements').select('montant,motif,annule_le,recu_confirme_le').eq('id', n.ref).maybeSingle();
      if (!d || d.annule_le || d.recu_confirme_le) return null;
      return { titre: 'Argent remis par le trésorier', texte: `${fcfa(d.montant)} pour « ${court(d.motif, 80)} ». Confirmez la réception dans l'application.`, url: '/bons', tag: `bon-${n.ref}` };
    }
    default:
      return null;
  }
}

/** Téléphones à prévenir : ceux d'un membre, ou ceux de tous les membres actifs */
async function destinataires(admin: SupabaseClient, membreId: string | null): Promise<Abonnement[]> {
  const tous: Abonnement[] = [];
  for (let debut = 0; ; debut += 1000) {  // Supabase renvoie 1 000 lignes au plus par requête
    let q = admin.from('abonnements_push').select('id,endpoint,p256dh,auth,membre:membres!inner(actif)').eq('membre.actif', true);
    if (membreId) q = q.eq('membre_id', membreId);
    const { data, error } = await q.order('id').range(debut, debut + 999);
    if (error) throw error;
    tous.push(...((data ?? []) as unknown as Abonnement[]));
    if (!data || data.length < 1000) return tous;
  }
}

/** Envoie à un téléphone ; renvoie false si l'abonnement n'existe plus */
async function pousser(a: Abonnement, m: Message): Promise<boolean> {
  const corps = await chiffrer(texteEnOctets(JSON.stringify(m)), a.p256dh, a.auth);
  const jeton = await jetonVapid(a.endpoint, VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT);
  const r = await fetch(a.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jeton}, k=${VAPID_PUBLIC}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(3 * 24 * 3600),
      Urgency: 'normal',
    },
    body: corps,
  });
  await r.body?.cancel();
  if (r.status === 404 || r.status === 410) return false;
  if (!r.ok) {
    // 403 : la clé VAPID_PUBLIC_KEY du serveur n'est pas celle avec laquelle le téléphone s'est abonné
    const motif = r.status === 403 ? 'clé VAPID différente de celle de l\'application' : r.status === 413 ? 'message trop long' : '';
    throw new Error(`HTTP ${r.status}${motif ? ` : ${motif}` : ''}`);
  }
  return true;
}

/** Envoie à tous, par paquets de 25 */
async function envoyerA(admin: SupabaseClient, abonnements: Abonnement[], m: Message) {
  let ok = 0, echecs = 0;
  const perimes: string[] = [];
  const raisons = new Set<string>();
  for (let i = 0; i < abonnements.length; i += 25) {
    await Promise.all(abonnements.slice(i, i + 25).map(async (a) => {
      try {
        if (await pousser(a, m)) ok++; else perimes.push(a.id);
      } catch (e) {
        echecs++;
        raisons.add((e as Error).message);
        console.error('Envoi impossible', a.endpoint.slice(0, 60), (e as Error).message);
      }
    }));
  }
  if (perimes.length) await admin.from('abonnements_push').delete().in('id', perimes);
  const pourquoi = raisons.size ? ` (${[...raisons].slice(0, 2).join(' ; ')})` : '';
  return `${ok} envoyée(s), ${echecs} échec(s)${pourquoi}, ${perimes.length} téléphone(s) retiré(s)`;
}

// L'application peut demander l'envoi immédiat (notification d'essai) : la fonction n'accepte aucune instruction,
// elle vide seulement la file, donc l'ouvrir à tous les sites est sans risque.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

/** Vérifie les clés des Secrets : renvoie la raison du problème, ou null si tout va bien */
function problemeCles(): string | null {
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return 'Secrets VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY manquants';
  try {
    const pub = depuisBase64Url(VAPID_PUBLIC);
    if (pub.length !== 65 || pub[0] !== 4) return `VAPID_PUBLIC_KEY invalide (${VAPID_PUBLIC.length} caractères, il en faut 87)`;
  } catch {
    return 'VAPID_PUBLIC_KEY illisible : recopiez-la depuis cles-notifications.txt';
  }
  try {
    if (depuisBase64Url(VAPID_PRIVATE).length !== 32) return `VAPID_PRIVATE_KEY invalide (${VAPID_PRIVATE.length} caractères, il en faut 43)`;
  } catch {
    return 'VAPID_PRIVATE_KEY illisible : recopiez-la depuis cles-notifications.txt';
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST' && req.method !== 'GET') return new Response('Méthode non autorisée', { status: 405 });
  const probleme = problemeCles();
  if (probleme) {
    // Les notifications restent dans la file : elles partiront une fois les clés corrigées
    console.error(probleme);
    return new Response(JSON.stringify({ erreur: probleme }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }

  const admin = createClient(URL_SUPABASE, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { error: e1 } = await admin.rpc('preparer_rappels');
    if (e1) console.error('Rappels', e1.message);

    const { data: file, error } = await admin.rpc('prendre_notifications', { p_limite: 100 });
    if (error) throw error;
    const bilan: string[] = [];
    for (const n of (file ?? []) as Notif[]) {
      let resultat: string;
      try {
        const m = await composer(admin, n);
        resultat = m ? await envoyerA(admin, await destinataires(admin, n.membre_id), m) : 'Plus rien à envoyer';
      } catch (e) {
        resultat = `Erreur : ${(e as Error).message}`;
      }
      await admin.rpc('noter_notification', { p_id: n.id, p_resultat: resultat });
      bilan.push(`${n.type} : ${resultat}`);
    }
    return new Response(JSON.stringify({ traitees: bilan.length, bilan }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ erreur: (e as Error).message }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
});
