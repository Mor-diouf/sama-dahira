import { useNavigate, useParams } from 'react-router-dom';
import { FileX2, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useMoi } from '../lib/auth';
import { useAction, useDonnees } from '../lib/hooks';
import { dateCourte } from '../lib/format';
import { LIBELLE_TYPE_DOC } from '../lib/types';
import { apercuGoogle } from '../lib/drive';
import { BoutonOuvrir, ContenuFichier, ContenuLien } from '../components/Lecture';
import { EnTete, Erreur, Squelettes, Vide } from '../components/ui';

/** Lecture d'un document dans l'application */
export default function LireDocument() {
  const { id } = useParams();
  const moi = useMoi();
  const naviguer = useNavigate();
  const { executer, enCours } = useAction();
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const d = (await api.documents()).find((x) => x.id === id) ?? null;
    const url = d?.chemin ? (await api.liensFichiers([d.chemin]))[d.chemin] ?? null : null;
    return { d, url };
  });
  const d = donnees?.d;

  async function supprimer() {
    if (!d || !confirm(`Supprimer le document « ${d.titre} » ? Le fichier sera effacé.`)) return;
    if (await executer(() => api.supprimerDocument(d), 'Document supprimé')) naviguer('/documents', { replace: true });
  }

  return (
    <>
      <EnTete titre={d?.titre ?? 'Document'} retour sousTitre={d ? `${LIBELLE_TYPE_DOC[d.type]}${d.date_doc ? ` · ${dateCourte(d.date_doc)}` : ''}` : undefined} />
      {chargement ? <Squelettes n={1} hauteur={420} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : !d ? <Vide icone={FileX2} titre="Document introuvable" texte="Il a peut-être été supprimé." />
        : (
          <>
            {d.chemin
              ? (donnees!.url ? <ContenuFichier url={donnees!.url} type={d.type_fichier} titre={d.titre} /> : <Erreur message="Fichier introuvable." onReessayer={recharger} />)
              : d.lien ? <ContenuLien lien={d.lien} titre={d.titre} /> : null}
            <div className="ligne mt12" style={{ gap: 8, flexWrap: 'wrap' }}>
              {donnees!.url && <BoutonOuvrir url={donnees!.url} libelle="Ouvrir / télécharger" />}
              {!d.chemin && d.lien && apercuGoogle(d.lien) && <BoutonOuvrir url={d.lien} libelle="Ouvrir dans Google Drive" />}
              {moi.droits.publication && (
                <button className="btn btn-danger btn-petit" onClick={supprimer} disabled={enCours}><Trash2 size={15} /> Supprimer</button>
              )}
            </div>
          </>
        )}
    </>
  );
}
