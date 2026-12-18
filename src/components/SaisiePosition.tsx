import { useState } from 'react';
import { Crosshair, TriangleAlert } from 'lucide-react';
import { estLienCourt, horsSenegal, lirePosition, positionDuTelephone, type Position } from '../lib/carte';
import { ApercuCarte } from './Lieu';

/**
 * Saisie d'une position exacte : GPS du téléphone (sur place) ou lien Google Maps / coordonnées collés.
 * Montre le repère sur une petite carte pour vérifier.
 */
export function SaisiePosition({ position, onPosition, titre, texteGps = "Je suis sur place : prendre ma position" }: {
  position: Position | null; onPosition: (p: Position | null) => void; titre: string; texteGps?: string;
}) {
  const [colle, setColle] = useState('');
  const [message, setMessage] = useState<{ texte: string; alerte?: boolean } | null>(null);
  const [recherche, setRecherche] = useState(false);

  async function surPlace() {
    setRecherche(true); setMessage(null);
    try {
      const p = await positionDuTelephone();
      onPosition({ latitude: p.latitude, longitude: p.longitude });
      setMessage(p.precision > 40
        ? { texte: `Précision faible (environ ${p.precision} m). Sortez à découvert près de l'entrée, attendez quelques secondes et réessayez.`, alerte: true }
        : { texte: `Position prise, précise à environ ${p.precision} m. Vérifiez le repère sur la carte.` });
    } catch (e) {
      setMessage({ texte: (e as Error).message, alerte: true });
    } finally {
      setRecherche(false);
    }
  }

  function coller(texte: string) {
    setColle(texte);
    if (!texte.trim()) return setMessage(null);
    const p = lirePosition(texte);
    if (p) { onPosition(p); setMessage({ texte: 'Position trouvée. Vérifiez le repère sur la carte.' }); return; }
    setMessage({
      alerte: true,
      texte: estLienCourt(texte)
        ? "Ce lien court ne contient pas la position. Dans Google Maps, appuyez longuement sur l'endroit : un repère rouge apparaît avec des chiffres comme « 14.7766, -17.3962 ». Copiez ces chiffres et collez-les ici."
        : 'Position non reconnue. Collez des coordonnées comme « 14.7766, -17.3962 » ou un lien Google Maps complet.',
    });
  }

  return (
    <>
      <button type="button" className="btn btn-clair btn-bloc" onClick={surPlace} disabled={recherche}>
        <Crosshair size={17} /> {recherche ? 'Recherche de la position…' : texteGps}
      </button>
      <label className="champ mt12">
        <span>Ou collez un lien Google Maps ou des coordonnées</span>
        <input className="input" value={colle} onChange={(e) => coller(e.target.value)} placeholder="14.7766, -17.3962" inputMode="url" />
      </label>
      {message && (
        <p className="tres-petit" style={{ marginTop: -6, marginBottom: 10, color: message.alerte ? 'var(--terre-500)' : 'var(--texte-2)' }}>{message.texte}</p>
      )}
      {position && (
        <>
          <ApercuCarte p={position} titre={titre} />
          <div className="ligne-entre mt8">
            <span className="tres-petit muted">{position.latitude}, {position.longitude}</span>
            <button type="button" className="btn btn-clair btn-petit" onClick={() => { onPosition(null); setColle(''); setMessage(null); }}>Effacer</button>
          </div>
          {horsSenegal(position) && (
            <p className="tres-petit mt8" style={{ color: 'var(--terre-500)' }}>
              <TriangleAlert size={13} style={{ verticalAlign: -2 }} /> Cette position est hors du Sénégal. Au Sénégal, le second nombre est négatif (ex. -17.39) : vérifiez le signe « - ».
            </p>
          )}
        </>
      )}
    </>
  );
}
