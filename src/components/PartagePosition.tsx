import { useState } from 'react';
import { Send } from 'lucide-react';
import { api } from '../lib/api';
import { useAction } from '../lib/hooks';
import { dateLongue, heure } from '../lib/format';
import { aUnePosition, type Position } from '../lib/carte';
import type { Evenement } from '../lib/types';
import { Feuille } from './ui';
import { SaisiePosition } from './SaisiePosition';

/** L'organisateur (ou le bureau) envoie la position exacte du lieu de l'événement */
export function FeuillePosition({ evt, onFermer, onFait }: { evt: Evenement | null; onFermer: () => void; onFait: () => void }) {
  return (
    <Feuille ouvert={!!evt} titre="Position du lieu" onFermer={onFermer}>
      {evt && <Contenu key={evt.id} evt={evt} onFait={onFait} />}
    </Feuille>
  );
}

function Contenu({ evt, onFait }: { evt: Evenement; onFait: () => void }) {
  const { executer, enCours } = useAction();
  const [p, setP] = useState<Position | null>(aUnePosition(evt) ? { latitude: evt.latitude, longitude: evt.longitude } : null);

  async function envoyer() {
    if (p && await executer(() => api.partagerPositionEvenement(evt.id, p), 'Position envoyée aux membres')) onFait();
  }

  return (
    <>
      <p className="petit" style={{ marginBottom: 4 }}><b>{evt.titre}</b></p>
      <p className="tres-petit muted" style={{ marginBottom: 12 }}>
        {dateLongue(evt.debut)} à {heure(evt.debut)}. Placez-vous devant l'entrée du lieu et touchez le bouton :
        les membres recevront une notification et un bouton « Itinéraire » qui les guide avec Google Maps.
      </p>
      <SaisiePosition position={p} onPosition={setP} titre={evt.titre} texteGps="Je suis sur place : prendre ma position" />
      <button type="button" className="btn btn-or btn-bloc mt16" onClick={envoyer} disabled={!p || enCours}>
        <Send size={17} /> {enCours ? 'Envoi…' : 'Envoyer la position aux membres'}
      </button>
    </>
  );
}
