import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, CircleAlert, CircleCheck, Download, Music, Play, Send, Share, X } from 'lucide-react';
import {
  activerNotifications, desactiverNotifications, estIOS, estNavigateurIntegre, etatNotifications, notificationEssai, notificationLocale,
  type EtatNotifications,
} from '../lib/notifications';
import { useToast } from '../lib/hooks';

const CLE_INVITATION = 'invitation-notifications-fermee';

function useEtat() {
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  const relire = () => etatNotifications().then(setEtat).catch(() => setEtat('indisponible'));
  useEffect(() => { relire(); }, []);
  return { etat, relire };
}

function useActivation(relire: () => Promise<void>) {
  const toast = useToast();
  const [enCours, setEnCours] = useState(false);
  // L'erreur reste affichée (un toast disparaît trop vite pour être lu ou envoyé en capture)
  const [erreur, setErreur] = useState<string | null>(null);
  async function activer() {
    setEnCours(true); setErreur(null);
    try { await activerNotifications(); toast('Notifications activées sur ce téléphone'); }
    catch (e) { setErreur((e as Error).message || String(e)); }
    finally { setEnCours(false); await relire(); }
  }
  return { activer, enCours, erreur };
}

/** Message d'erreur qui reste à l'écran */
function MessageErreur({ texte }: { texte: string }) {
  return (
    <div className="ligne mt12" style={{ gap: 8, alignItems: 'flex-start', color: 'var(--terre-500)' }} role="alert">
      <CircleAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
      <span className="tres-petit" style={{ overflowWrap: 'anywhere' }}>{texte}</span>
    </div>
  );
}

/** Deux essais : afficher une notification sur ce téléphone, puis en recevoir une du serveur */
function Essais() {
  const [enCours, setEnCours] = useState<'local' | 'serveur' | null>(null);
  const [resultat, setResultat] = useState<{ ok: boolean; texte: string } | null>(null);

  async function essayer(type: 'local' | 'serveur') {
    setEnCours(type); setResultat(null);
    try {
      if (type === 'local') {
        await notificationLocale();
        setResultat({ ok: true, texte: 'Une notification vient de s\'afficher. Pas vue ? Vérifiez que les notifications de Chrome (ou de l\'application) sont autorisées dans les réglages du téléphone, et que le mode « Ne pas déranger » est coupé.' });
      } else {
        const r = await notificationEssai();
        const envoyee = /^[1-9]\d* envoyée/.test(r);
        setResultat({
          ok: envoyee,
          texte: envoyee
            ? `Serveur : ${r}. La notification arrive dans quelques secondes. Si Chrome la marque « spam potentiel », touchez-la et autorisez ce site (pas « Se désabonner »).`
            : `Serveur : ${r}`,
        });
      }
    } catch (e) {
      setResultat({ ok: false, texte: (e as Error).message || String(e) });
    } finally {
      setEnCours(null);
    }
  }

  return (
    <>
      <div className="ligne mt8" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn btn-clair btn-petit" onClick={() => essayer('local')} disabled={!!enCours}><Bell size={15} /> Essai sur ce téléphone</button>
        <button className="btn btn-clair btn-petit" onClick={() => essayer('serveur')} disabled={!!enCours}>
          <Send size={15} /> {enCours === 'serveur' ? 'Envoi…' : 'Essai depuis le serveur'}
        </button>
      </div>
      {resultat && (resultat.ok
        ? <div className="ligne mt8" style={{ gap: 8, alignItems: 'flex-start' }}><CircleCheck size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--accent)' }} /><span className="tres-petit">{resultat.texte}</span></div>
        : <MessageErreur texte={resultat.texte} />)}
    </>
  );
}

/** Étapes pour ajouter l'application à l'écran d'accueil de l'iPhone */
function AideIPhone() {
  return (
    <ol className="etapes mt8">
      <li>Dans Safari, touchez <Share size={14} style={{ verticalAlign: -2 }} /> <b>Partager</b>.</li>
      <li>Choisissez <b>« Sur l'écran d'accueil »</b>, puis <b>Ajouter</b>.</li>
      <li>Ouvrez l'application depuis sa nouvelle icône, revenez ici et activez les notifications.</li>
    </ol>
  );
}

/**
 * Son des notifications. Le site ne peut pas l'imposer : c'est Android qui le choisit, application par application.
 * On propose donc le son du Dahira à télécharger, avec les étapes pour le choisir dans les réglages du téléphone.
 */
function SonNotifications() {
  const [ouvert, setOuvert] = useState(false);
  const ecouter = () => { new Audio('/son-dahira.wav').play().catch(() => undefined); };
  return (
    <div className="mt12" style={{ borderTop: '1px solid var(--bordure)', paddingTop: 12 }}>
      <div className="ligne" style={{ gap: 8 }}>
        <Music size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
        <span className="petit gras flex1">Son du Dahira</span>
        <button className="btn btn-clair btn-petit" onClick={ecouter} aria-label="Écouter le son"><Play size={15} /> Écouter</button>
        <a className="btn btn-clair btn-petit" href="/son-dahira.wav" download="Son du Dahira.wav" aria-label="Télécharger le son"><Download size={15} /></a>
      </div>
      <button className="lien mt8" onClick={() => setOuvert(!ouvert)}>{ouvert ? 'Masquer les étapes' : 'Mettre ce son pour les notifications du Dahira'}</button>
      {ouvert && (
        <ol className="etapes mt8">
          <li>Touchez <Download size={13} style={{ verticalAlign: -2 }} /> pour télécharger le son.</li>
          <li>
            Ouvrez <b>Paramètres du téléphone › Applications</b>, puis <b>Tazawoudou</b> si l'application est installée
            sur l'écran d'accueil, sinon <b>Chrome</b>.
          </li>
          <li>Touchez <b>Notifications</b>, puis la catégorie des notifications du Dahira (avec Chrome : <b>Sites</b> ou le nom du site).</li>
          <li>Touchez <b>Son</b>, puis choisissez <b>« Son du Dahira »</b> (sur certains téléphones : <b>+</b> ou <b>« Depuis le stockage »</b>, dossier <b>Téléchargements</b>).</li>
        </ol>
      )}
    </div>
  );
}

/** Carte de la page « Plus » : état et réglage des notifications de ce téléphone */
export function CarteNotifications() {
  const toast = useToast();
  const { etat, relire } = useEtat();
  const { activer, enCours, erreur } = useActivation(relire);
  const [arret, setArret] = useState(false);

  async function desactiver() {
    setArret(true);
    try { await desactiverNotifications(); toast('Notifications désactivées sur ce téléphone'); }
    catch (e) { toast((e as Error).message, true); }
    finally { setArret(false); await relire(); }
  }

  if (!etat) return null;
  return (
    <div className="carte">
      <div className="ligne">
        <span className="siege-icone">{etat === 'actif' ? <BellRing size={20} /> : etat === 'refuse' || etat === 'indisponible' ? <BellOff size={20} /> : <Bell size={20} />}</span>
        <div className="flex1">
          <div className="gras">Notifications</div>
          <div className="tres-petit muted">
            {etat === 'actif' && 'Activées sur ce téléphone'}
            {etat === 'inactif' && 'Annonces, événements, rappels du Dahira et confirmations de paiement'}
            {etat === 'refuse' && 'Bloquées dans les réglages du navigateur'}
            {etat === 'installer' && "Sur iPhone, ajoutez d'abord l'application à l'écran d'accueil"}
            {etat === 'indisponible' && 'Ce navigateur ne reçoit pas les notifications'}
          </div>
        </div>
      </div>
      {etat === 'inactif' && <button className="btn btn-bloc mt12" onClick={activer} disabled={enCours}><Bell size={17} /> Activer les notifications</button>}
      {erreur && <MessageErreur texte={erreur} />}
      {etat === 'actif' && (
        <>
          <Essais />
          {!estIOS() && <SonNotifications />}
          <button className="btn btn-clair btn-bloc mt12" onClick={desactiver} disabled={arret}><BellOff size={17} /> Désactiver sur ce téléphone</button>
        </>
      )}
      {etat === 'installer' && <AideIPhone />}
      {etat === 'refuse' && (
        <p className="tres-petit muted mt8">
          {estIOS()
            ? 'Ouvrez Réglages › Notifications, choisissez l\'application du Dahira et autorisez les notifications.'
            : 'Touchez le cadenas à gauche de l\'adresse du site (ou ⋮ › Paramètres › Notifications), autorisez ce site, puis rechargez la page.'}
        </p>
      )}
      {etat === 'indisponible' && (
        <p className="tres-petit muted mt8">
          {estNavigateurIntegre()
            ? 'Vous avez ouvert le lien depuis WhatsApp, Facebook ou une autre application : touchez ⋮ › « Ouvrir dans Chrome », puis activez les notifications.'
            : 'Ouvrez l\'application dans Google Chrome (Android) ou Safari (iPhone, application ajoutée à l\'écran d\'accueil), ou mettez à jour le téléphone.'}
        </p>
      )}
    </div>
  );
}

/** Invitation sur l'accueil, tant que les notifications ne sont pas activées (peut être fermée) */
export function InvitationNotifications() {
  const { etat, relire } = useEtat();
  const { activer, enCours, erreur } = useActivation(relire);
  const [fermee, setFermee] = useState(() => { try { return localStorage.getItem(CLE_INVITATION) === '1'; } catch { return false; } });

  if (fermee || (etat !== 'inactif' && etat !== 'installer')) return null;
  const fermer = () => { try { localStorage.setItem(CLE_INVITATION, '1'); } catch { /* ignoré */ } setFermee(true); };

  return (
    <div className="encadre" style={{ marginTop: 16, position: 'relative' }}>
      <Bell size={18} />
      <div className="flex1" style={{ paddingRight: 22 }}>
        <b>Ne manquez rien du Dahira</b>
        <div className="tres-petit">Annonces, rappels du Dahira et confirmations de vos cotisations, directement sur votre téléphone.</div>
        {etat === 'inactif'
          ? <button className="btn btn-petit mt8" onClick={activer} disabled={enCours}>Activer les notifications</button>
          : <AideIPhone />}
        {erreur && <MessageErreur texte={erreur} />}
      </div>
      <button onClick={fermer} aria-label="Fermer" style={{ position: 'absolute', top: 8, right: 8, background: 'none', border: 0, color: 'inherit' }}><X size={16} /></button>
    </div>
  );
}
