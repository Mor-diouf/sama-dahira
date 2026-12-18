/**
 * Notifications sur le téléphone (Web Push) : activation, désactivation, état.
 * Android : fonctionne dans Chrome, installée ou non. iPhone (iOS 16.4 et plus) : seulement
 * quand l'application a été ajoutée à l'écran d'accueil et ouverte depuis son icône.
 */
import { api } from './api';
import { MODE_DEMO } from './supabase';
import { CLE_PUBLIQUE_NOTIFICATIONS } from '../config';

export type EtatNotifications =
  | 'actif'          // ce téléphone reçoit les notifications
  | 'inactif'        // possible, pas encore activé
  | 'refuse'         // bloqué dans les réglages du navigateur
  | 'installer'      // iPhone : ajouter d'abord l'application à l'écran d'accueil
  | 'indisponible';  // navigateur trop ancien ou sans notifications

export const estIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const estInstallee = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const pris = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function cleVersOctets(cle: string) {
  const b = atob(cle.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((cle.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

/** Service worker de l'application (absent en développement : `npm run dev`) */
async function enregistrement(): Promise<ServiceWorkerRegistration> {
  const r = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((ok) => setTimeout(() => ok(null), 8000)),
  ]);
  if (!r) throw new Error("L'application n'est pas encore prête. Rechargez la page et réessayez.");
  return r;
}

async function abonnementActuel() {
  const r = await navigator.serviceWorker.getRegistration();
  return (await r?.pushManager.getSubscription()) ?? null;
}

export async function etatNotifications(): Promise<EtatNotifications> {
  if (!pris()) return estIOS() && !estInstallee() ? 'installer' : 'indisponible';
  if (Notification.permission === 'denied') return 'refuse';
  if (Notification.permission === 'granted' && (MODE_DEMO || await abonnementActuel())) return 'actif';
  return 'inactif';
}

const versServeur = (s: PushSubscription) => {
  const j = s.toJSON();
  return { endpoint: s.endpoint, p256dh: j.keys?.p256dh ?? '', auth: j.keys?.auth ?? '' };
};

/** Demande l'autorisation (à appeler depuis un bouton) et relie ce téléphone au membre connecté */
export async function activerNotifications() {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') throw new Error('Notifications bloquées. Autorisez-les dans les réglages du navigateur pour ce site.');
  if (permission !== 'granted') throw new Error('Notifications non autorisées.');
  if (MODE_DEMO) return;
  const r = await enregistrement();
  const cle = cleVersOctets(CLE_PUBLIQUE_NOTIFICATIONS);
  let s = await r.pushManager.getSubscription();
  // Abonnement fait avec une ancienne clé : on le refait
  if (s && s.options.applicationServerKey) {
    const ancienne = new Uint8Array(s.options.applicationServerKey);
    if (ancienne.length !== cle.length || ancienne.some((x, i) => x !== cle[i])) { await s.unsubscribe(); s = null; }
  }
  s ??= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
  await api.enregistrerAbonnement(versServeur(s));
}

export async function desactiverNotifications() {
  const s = await abonnementActuel();
  if (!s) return;
  await api.retirerAbonnement(s.endpoint).catch(() => undefined);
  await s.unsubscribe();
}

/** À l'ouverture : relie de nouveau ce téléphone au membre connecté (changement de compte, abonnement renouvelé) */
export async function synchroniserNotifications() {
  if (MODE_DEMO || !pris() || Notification.permission !== 'granted') return;
  const s = await abonnementActuel();
  if (s) await api.enregistrerAbonnement(versServeur(s)).catch(() => undefined);
}

/** À la déconnexion : ce téléphone ne reçoit plus les notifications de ce membre */
export async function oublierCeTelephone() {
  if (MODE_DEMO || !pris()) return;
  const s = await abonnementActuel().catch(() => null);
  if (s) await api.retirerAbonnement(s.endpoint).catch(() => undefined);
}
