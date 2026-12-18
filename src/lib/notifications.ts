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

/** Navigateur intégré d'une autre application (WhatsApp, Facebook, Instagram…) : pas de notifications */
export const estNavigateurIntegre = () => /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|; wv\)/i.test(navigator.userAgent);

/** Service worker de l'application (absent en développement : `npm run dev`) */
async function enregistrement(): Promise<ServiceWorkerRegistration> {
  // S'il n'a jamais été installé (page ouverte trop vite, cache vidé…), on l'installe maintenant
  if (!(await navigator.serviceWorker.getRegistration())) {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  }
  const r = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((ok) => setTimeout(() => ok(null), 15000)),
  ]);
  if (!r) throw new Error("L'application n'est pas encore prête sur ce téléphone. Fermez-la complètement, rouvrez-la avec une bonne connexion et réessayez.");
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

const memeCle = (s: PushSubscription, cle: Uint8Array) => {
  const k = s.options?.applicationServerKey;
  if (!k) return true;
  const a = new Uint8Array(k);
  return a.length === cle.length && a.every((x, i) => x === cle[i]);
};

/** Message compréhensible pour un échec d'abonnement auprès du service de notifications du téléphone */
function messageAbonnement(e: unknown) {
  const err = e as Error;
  const detail = `${err?.name ?? ''} ${err?.message ?? ''}`.trim();
  if (/push service|registration failed|AbortError/i.test(detail)) {
    return 'Le service de notifications du téléphone ne répond pas. Utilisez Google Chrome à jour, vérifiez la connexion internet, '
      + 'et que les « Services Google Play » sont actifs (les téléphones Huawei récents n\'en ont pas). Détail : ' + detail;
  }
  if (/NotAllowed|permission/i.test(detail)) return 'Le navigateur a refusé l\'abonnement. Autorisez les notifications pour ce site, puis réessayez. Détail : ' + detail;
  return `Abonnement impossible sur ce téléphone. Détail : ${detail || 'inconnu'}`;
}

/** Demande l'autorisation (à appeler depuis un bouton) et relie ce téléphone au membre connecté */
export async function activerNotifications() {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') throw new Error('Notifications bloquées. Autorisez-les dans les réglages du navigateur pour ce site, puis rechargez la page.');
  if (permission !== 'granted') {
    throw new Error(estIOS()
      ? 'Vous n\'avez pas autorisé les notifications. Réessayez et touchez « Autoriser ».'
      : 'La demande d\'autorisation n\'a pas abouti. Chrome la cache parfois : touchez la cloche barrée dans la barre d\'adresse, ou ⋮ › Paramètres › Paramètres des sites › Notifications, autorisez ce site et réessayez.');
  }
  if (MODE_DEMO) return;
  const r = await enregistrement();
  const cle = cleVersOctets(CLE_PUBLIQUE_NOTIFICATIONS);
  let s = await r.pushManager.getSubscription();
  // Abonnement fait avec une ancienne clé : on le refait
  if (s && !memeCle(s, cle)) { await s.unsubscribe().catch(() => undefined); s = null; }
  if (!s) {
    try {
      s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
    } catch (e) {
      // Deuxième essai après avoir effacé un éventuel abonnement bloqué
      try {
        await (await r.pushManager.getSubscription())?.unsubscribe();
        s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle });
      } catch {
        throw new Error(messageAbonnement(e));
      }
    }
  }
  try {
    await api.enregistrerAbonnement(versServeur(s));
  } catch (e) {
    throw new Error(`Le téléphone est prêt, mais le serveur n'a pas enregistré l'abonnement : ${(e as Error).message}`);
  }
}

/** Affiche tout de suite une notification sur ce téléphone, sans passer par le serveur */
export async function notificationLocale() {
  const r = await enregistrement();
  await r.showNotification('Notifications du Dahira', { body: 'Ce téléphone affiche bien les notifications.', icon: '/pwa-192.png', badge: '/badge-notification.png', tag: 'essai-local', lang: 'fr' });
}

/**
 * Essai complet : le serveur envoie une notification à ce membre, puis on lit le résultat.
 * Renvoie le compte rendu du serveur (ex. « 1 envoyée(s), 0 échec(s)… »).
 */
export async function notificationEssai(): Promise<string> {
  if (MODE_DEMO) { await notificationLocale(); return '1 envoyée(s)'; }
  // On relie de nouveau ce téléphone au membre : si l'enregistrement avait échoué, l'erreur s'affiche ici
  const s = await abonnementActuel();
  if (!s) throw new Error('Ce téléphone n\'est plus abonné : désactivez puis réactivez les notifications.');
  try {
    await api.enregistrerAbonnement(versServeur(s));
  } catch (e) {
    throw new Error(`Le serveur n'enregistre pas ce téléphone : ${(e as Error).message}`);
  }
  const id = await api.notificationEssai();
  for (let i = 0; i < 28; i++) {
    await new Promise((ok) => setTimeout(ok, i < 3 ? 1500 : 4000));
    const r = await api.resultatEssai(id);
    if (r) return r;
  }
  return 'Le serveur n\'a pas encore répondu. Si rien n\'arrive dans les 2 minutes, la tâche programmée (cron) ne tourne pas.';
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
