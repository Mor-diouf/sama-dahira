import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Megaphone, Pencil, Share2, Star, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useMoi } from '../lib/auth';
import { useAction, useDonnees, useToast } from '../lib/hooks';
import { dateLongue, heure, initiales } from '../lib/format';
import { TexteAnnonce } from '../components/Annonces';
import { FormulaireAnnonce } from '../components/FormulaireAnnonce';
import { VisionneuseAffiche } from '../components/Affiche';
import { EnTete, Erreur, Feuille, Squelettes, Vide } from '../components/ui';

/** Lecture d'une annonce : image, texte complet, partage */
export default function LireAnnonce() {
  const { id } = useParams();
  const moi = useMoi();
  const toast = useToast();
  const naviguer = useNavigate();
  const { executer, enCours } = useAction();
  const { donnees: a, chargement, erreur, recharger } = useDonnees(() => api.annonce(id!), [id]);
  const [imageOuverte, setImageOuverte] = useState(false);
  const [edition, setEdition] = useState(false);

  async function partager() {
    if (!a) return;
    const texte = `${a.important ? '📢 ' : ''}${a.titre}\n\n${a.texte}`;
    try {
      if (navigator.share) await navigator.share({ title: a.titre, text: texte });
      else { await navigator.clipboard.writeText(texte); toast('Annonce copiée : collez-la dans WhatsApp'); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Partage impossible.', true);
    }
  }

  async function supprimer() {
    if (!a || !confirm(`Supprimer l'annonce « ${a.titre} » ?`)) return;
    if (await executer(() => api.supprimerAnnonce(a), 'Annonce supprimée')) naviguer('/annonces', { replace: true });
  }

  const [prenom = '', ...reste] = (a?.auteur_nom ?? '').split(' ');

  return (
    <>
      <EnTete titre="Annonce" retour />
      {chargement ? <Squelettes n={1} hauteur={360} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : !a ? <Vide icone={Megaphone} titre="Annonce introuvable" texte="Elle a peut-être été supprimée." />
        : (
          <article>
            {a.image_url && (
              <>
                <button type="button" className="annonce-image" onClick={() => setImageOuverte(true)} aria-label="Agrandir l'image">
                  <img src={a.image_url} alt="" />
                </button>
                <VisionneuseAffiche url={a.image_url} titre={a.titre} ouvert={imageOuverte} onFermer={() => setImageOuverte(false)} />
              </>
            )}
            <div className="badges" style={{ marginTop: a.image_url ? 16 : 4 }}>
              {a.important ? <span className="badge badge-or"><Star size={12} /> Important</span> : <span className="badge"><Megaphone size={12} /> Annonce</span>}
            </div>
            <h2 className="annonce-titre">{a.titre}</h2>
            <div className="ligne" style={{ gap: 10, marginBottom: 16 }}>
              {a.auteur_nom && <div className="avatar" style={{ width: 38, height: 38, fontSize: '.85rem' }}>{initiales(prenom, reste.join(' '))}</div>}
              <div className="tres-petit muted">
                {a.auteur_nom && <div className="gras" style={{ color: 'var(--texte)' }}>{a.auteur_nom}</div>}
                {dateLongue(a.publie_le)} à {heure(a.publie_le)}{a.modifie_le ? ' · modifiée' : ''}
              </div>
            </div>
            <div className="carte"><TexteAnnonce texte={a.texte} /></div>

            <div className="ligne mt16" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-petit" onClick={partager}><Share2 size={15} /> Partager</button>
              {moi.droits.publication && (
                <>
                  <button className="btn btn-clair btn-petit" onClick={() => setEdition(true)}><Pencil size={15} /> Modifier</button>
                  <button className="btn btn-danger btn-petit" onClick={supprimer} disabled={enCours}><Trash2 size={15} /> Supprimer</button>
                </>
              )}
            </div>

            <Feuille ouvert={edition} titre="Modifier l'annonce" onFermer={() => setEdition(false)}>
              {edition && <FormulaireAnnonce annonce={a} onFait={() => { setEdition(false); recharger(); }} />}
            </Feuille>
          </article>
        )}
    </>
  );
}
