import { useState, type FormEvent } from 'react';
import { Save, Send } from 'lucide-react';
import { api, type ChangementAffiche } from '../lib/api';
import { useAction } from '../lib/hooks';
import type { Annonce } from '../lib/types';
import { ChoixAffiche } from './Affiche';

/** Publier une annonce (sans « annonce ») ou la modifier */
export function FormulaireAnnonce({ annonce, onFait }: { annonce?: Annonce; onFait: () => void }) {
  const { executer, enCours } = useAction();
  const [titre, setTitre] = useState(annonce?.titre ?? '');
  const [texte, setTexte] = useState(annonce?.texte ?? '');
  const [important, setImportant] = useState(annonce?.important ?? false);
  // undefined : image inchangée ; fichier : nouvelle image ; null : image retirée
  const [image, setImage] = useState<ChangementAffiche>(undefined);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    const ok = await executer(
      () => api.enregistrerAnnonce({ id: annonce?.id, image: annonce?.image ?? null, titre: titre.trim(), texte: texte.trim(), important }, image),
      annonce ? 'Annonce modifiée' : 'Annonce publiée : les membres sont prévenus',
    );
    if (!ok) return;
    if (!annonce) { setTitre(''); setTexte(''); setImportant(false); setImage(undefined); }
    onFait();
  }

  return (
    <form onSubmit={envoyer}>
      <label className="champ"><span>Titre</span><input className="input" value={titre} onChange={(e) => setTitre(e.target.value)} required maxLength={120} placeholder="Ex. : Préparatifs du Grand Magal" /></label>
      <label className="champ">
        <span>Texte</span>
        <textarea className="textarea" rows={6} value={texte} onChange={(e) => setTexte(e.target.value)} required
          placeholder="Écrivez l'annonce. Les liens (https://…) seront cliquables." />
      </label>
      <div className="champ">
        <span>Image (facultatif)</span>
        <ChoixAffiche fichier={image ?? null} urlActuelle={image === null ? null : annonce?.image_url ?? null} onChoisir={setImage} />
        <p className="tres-petit muted mt8">Une affiche, une photo… Elle apparaît en haut de l'annonce et dans la notification.</p>
      </div>
      <label className="case"><input type="checkbox" checked={important} onChange={(e) => setImportant(e.target.checked)} /> Marquer comme importante</label>
      <button className="btn btn-bloc" disabled={enCours}>
        {annonce ? <><Save size={17} /> Enregistrer</> : <><Send size={17} /> Publier</>}
      </button>
    </form>
  );
}
