import { useState, type FormEvent } from 'react';
import { ChevronRight, MapPin, MapPinOff, Plus, Save, Trash2 } from 'lucide-react';
import { api, type SaisieLieu } from '../../lib/api';
import { useReferentiel } from '../../lib/referentiel';
import { useAction } from '../../lib/hooks';
import { aUnePosition } from '../../lib/carte';
import type { Lieu } from '../../lib/types';
import { Feuille, Vide } from '../../components/ui';
import { SaisiePosition } from '../../components/SaisiePosition';

const NOUVEAU: SaisieLieu = { nom: '', adresse: '', indications: '', latitude: null, longitude: null, principal: false, ordre: 0 };

/** Siège et lieux de rencontre, avec leur position exacte pour guider les membres */
export default function GestionLieux() {
  const ref = useReferentiel();
  const { executer, enCours } = useAction();
  const [edition, setEdition] = useState<SaisieLieu | null>(null);

  async function enregistrer(l: SaisieLieu) {
    if (await executer(() => api.enregistrerLieu(l), 'Lieu enregistré')) { setEdition(null); await ref.recharger(); }
  }
  async function supprimer(l: Lieu) {
    if (!confirm(`Supprimer le lieu « ${l.nom} » ? Les événements qui s'y tiennent garderont leur date, mais plus leur lieu.`)) return;
    if (await executer(() => api.supprimerLieu(l.id), 'Lieu supprimé')) { setEdition(null); await ref.recharger(); }
  }

  return (
    <>
      <div className="encadre">
        <MapPin size={18} />
        <span>Indiquez la position exacte du siège et des lieux de rencontre. Les membres auront un bouton « Itinéraire » qui les guide jusqu'à l'entrée avec Google Maps.</span>
      </div>

      {!!ref.lieux.length && <div className="menu-liste mt16">
        {ref.lieux.map((l) => (
          <button key={l.id} onClick={() => setEdition({ ...l, adresse: l.adresse ?? '', indications: l.indications ?? '' })}>
            <span className="raccourci-icone">{aUnePosition(l) ? <MapPin size={18} /> : <MapPinOff size={18} />}</span>
            <span className="flex1">
              {l.nom} {l.principal && <span className="badge badge-or">Siège</span>}
              <small>{aUnePosition(l) ? (l.adresse || 'Position enregistrée') : 'Position à indiquer'}</small>
            </span>
            <ChevronRight size={18} className="chevron" />
          </button>
        ))}
      </div>}
      {!ref.lieux.length && <div className="carte mt16"><Vide icone={MapPin} titre="Aucun lieu" texte="Commencez par le siège du Dahira." /></div>}

      <button className="btn btn-bloc mt16" onClick={() => setEdition({ ...NOUVEAU, principal: !ref.lieux.some((l) => l.principal), ordre: ref.lieux.length })}>
        <Plus size={17} /> Ajouter un lieu
      </button>

      <Feuille ouvert={!!edition} titre={edition?.id ? 'Modifier le lieu' : 'Nouveau lieu'} onFermer={() => setEdition(null)}>
        {edition && (
          <FormulaireLieu key={edition.id ?? 'nouveau'} initial={edition} enCours={enCours} onValider={enregistrer}
            onSupprimer={edition.id ? () => supprimer(edition as Lieu) : undefined} />
        )}
      </Feuille>
    </>
  );
}

function FormulaireLieu({ initial, enCours, onValider, onSupprimer }: {
  initial: SaisieLieu; enCours: boolean; onValider: (l: SaisieLieu) => void; onSupprimer?: () => void;
}) {
  const [l, setL] = useState(initial);
  const maj = (v: Partial<SaisieLieu>) => setL((x) => ({ ...x, ...v }));
  const position = aUnePosition(l) ? { latitude: l.latitude, longitude: l.longitude } : null;

  function valider(e: FormEvent) {
    e.preventDefault();
    onValider(l);
  }

  return (
    <form onSubmit={valider}>
      <label className="champ"><span>Nom du lieu</span><input className="input" value={l.nom} onChange={(e) => maj({ nom: e.target.value })} placeholder="Keur Serigne Bi" required /></label>
      <label className="champ"><span>Adresse ou quartier</span><input className="input" value={l.adresse ?? ''} onChange={(e) => maj({ adresse: e.target.value })} placeholder="Guédiawaye, Golf Sud" /></label>
      <label className="champ">
        <span>Repères pour trouver l'entrée</span>
        <textarea className="textarea" style={{ minHeight: 70 }} value={l.indications ?? ''} onChange={(e) => maj({ indications: e.target.value })} placeholder="Derrière la pharmacie, portail vert" />
      </label>
      <label className="case"><input type="checkbox" checked={l.principal} onChange={(e) => maj({ principal: e.target.checked })} /> C'est le siège du Dahira (affiché sur l'accueil)</label>

      <h4 className="gras mt16" style={{ marginBottom: 6 }}>Position exacte</h4>
      <SaisiePosition position={position} titre={l.nom || 'Nouveau lieu'} texteGps="Je suis devant l'entrée : prendre ma position"
        onPosition={(p) => maj({ latitude: p?.latitude ?? null, longitude: p?.longitude ?? null })} />
      {!position && <p className="tres-petit muted">Sans position, le lieu s'affiche sans bouton « Itinéraire ».</p>}

      <button className="btn btn-bloc mt16" disabled={enCours}><Save size={17} /> Enregistrer</button>
      {onSupprimer && <button type="button" className="btn btn-danger btn-bloc mt8" disabled={enCours} onClick={onSupprimer}><Trash2 size={16} /> Supprimer ce lieu</button>}
    </form>
  );
}
