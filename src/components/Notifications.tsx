import { useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, Share, X } from 'lucide-react';
import { activerNotifications, desactiverNotifications, estIOS, etatNotifications, type EtatNotifications } from '../lib/notifications';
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
  async function activer() {
    setEnCours(true);
    try { await activerNotifications(); toast('Notifications activées sur ce téléphone'); }
    catch (e) { toast((e as Error).message, true); }
    finally { setEnCours(false); await relire(); }
  }
  return { activer, enCours };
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

/** Carte de la page « Plus » : état et réglage des notifications de ce téléphone */
export function CarteNotifications() {
  const toast = useToast();
  const { etat, relire } = useEtat();
  const { activer, enCours } = useActivation(relire);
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
      {etat === 'actif' && <button className="btn btn-clair btn-bloc mt12" onClick={desactiver} disabled={arret}><BellOff size={17} /> Désactiver sur ce téléphone</button>}
      {etat === 'installer' && <AideIPhone />}
      {etat === 'refuse' && (
        <p className="tres-petit muted mt8">
          {estIOS()
            ? 'Ouvrez Réglages › Notifications, choisissez l\'application du Dahira et autorisez les notifications.'
            : 'Touchez le cadenas à gauche de l\'adresse du site (ou ⋮ › Paramètres › Notifications), autorisez ce site, puis rechargez la page.'}
        </p>
      )}
      {etat === 'indisponible' && <p className="tres-petit muted mt8">Ouvrez l'application dans Chrome (Android) ou mettez à jour le téléphone.</p>}
    </div>
  );
}

/** Invitation sur l'accueil, tant que les notifications ne sont pas activées (peut être fermée) */
export function InvitationNotifications() {
  const { etat, relire } = useEtat();
  const { activer, enCours } = useActivation(relire);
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
      </div>
      <button onClick={fermer} aria-label="Fermer" style={{ position: 'absolute', top: 8, right: 8, background: 'none', border: 0, color: 'inherit' }}><X size={16} /></button>
    </div>
  );
}
