import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArchiveX, FileText, Images, Plus, Settings2, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useMoi } from '../lib/auth';
import { useAction, useDonnees } from '../lib/hooks';
import { estImage, estPdf, type FichierArchive } from '../lib/types';
import { BoutonOuvrir, ContenuFichier, ContenuLien, VisionneusePhotos } from '../components/Lecture';
import { BoutonFichier } from '../components/Affiche';
import { EnTete, Erreur, Feuille, Squelettes, Vide } from '../components/ui';

/** Une archive : résumé, photos, comptes rendus ; gestion des fichiers pour le bureau */
export default function LireArchive() {
  const { id } = useParams();
  const moi = useMoi();
  const naviguer = useNavigate();
  const { executer, enCours } = useAction();
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const a = (await api.archives()).find((x) => x.id === id) ?? null;
    const liens = a ? await api.liensFichiers(a.fichiers.map((f) => f.chemin)) : {};
    return { a, liens };
  });
  const [photo, setPhoto] = useState<number | null>(null);
  const [lecture, setLecture] = useState<{ titre: string; fichier?: FichierArchive; lien?: string } | null>(null);
  const [gestion, setGestion] = useState(false);

  const a = donnees?.a;
  const liens = donnees?.liens ?? {};
  const photos = (a?.fichiers ?? []).filter((f) => estImage(f.type_fichier));
  const pdfs = (a?.fichiers ?? []).filter((f) => estPdf(f.type_fichier));
  const peutGerer = moi.droits.publication;

  async function ajouter(fichiers: File[]) {
    if (!a) return;
    const ordre = Math.max(-1, ...a.fichiers.map((f) => f.ordre)) + 1;
    if (await executer(() => api.ajouterFichiersArchive(a.id, fichiers, ordre), fichiers.length > 1 ? `${fichiers.length} fichiers ajoutés` : 'Fichier ajouté')) recharger();
  }
  async function retirerFichier(f: FichierArchive) {
    if (confirm(`Supprimer ${estImage(f.type_fichier) ? 'cette photo' : `« ${f.nom ?? 'ce document'} »`} ?`) && await executer(() => api.supprimerFichierArchive(f), 'Supprimé')) recharger();
  }
  async function supprimerArchive() {
    if (!a || !confirm(`Supprimer l'archive « ${a.titre} » et tous ses fichiers ?`)) return;
    if (await executer(() => api.supprimerArchive(a), 'Archive supprimée')) naviguer('/archives', { replace: true });
  }

  return (
    <>
      <EnTete titre={a?.titre ?? 'Archive'} retour sousTitre={a ? String(a.annee) : undefined}
        droite={peutGerer && a ? (
          <button className={`btn btn-petit ${gestion ? 'btn-or' : 'btn-verre'}`} onClick={() => setGestion(!gestion)} aria-pressed={gestion}>
            {gestion ? <><X size={15} /> Terminer</> : <><Settings2 size={15} /> Gérer</>}
          </button>
        ) : undefined} />

      {chargement ? <Squelettes n={2} hauteur={160} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : !a ? <Vide icone={ArchiveX} titre="Archive introuvable" texte="Elle a peut-être été supprimée." />
        : (
          <>
            {a.resume && <div className="carte"><p className="petit" style={{ whiteSpace: 'pre-line' }}>{a.resume}</p></div>}

            {gestion && (
              <div className="carte mt16">
                <BoutonFichier className="btn btn-bloc" accept="image/*,application/pdf" onPlusieurs={ajouter} disabled={enCours}>
                  <Plus size={17} /> {enCours ? 'Envoi en cours…' : 'Ajouter des photos ou des PDF'}
                </BoutonFichier>
                <p className="tres-petit muted mt8">Vous pouvez choisir plusieurs photos d'un coup. Les photos sont réduites avant l'envoi.</p>
              </div>
            )}

            {!!photos.length && (
              <section className="section">
                <div className="section-titre"><h3>Photos</h3><span className="tres-petit muted">{photos.length}</span></div>
                <div className="galerie">
                  {photos.map((f, i) => (
                    <button key={f.id} type="button" onClick={() => (gestion ? retirerFichier(f) : setPhoto(i))} aria-label={gestion ? 'Supprimer cette photo' : `Voir la photo ${i + 1}`}>
                      {liens[f.chemin] && <img src={liens[f.chemin]} alt="" loading="lazy" />}
                      {gestion && <span className="pastille-suppr"><Trash2 size={14} /></span>}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {(!!pdfs.length || a.lien_photos || a.lien_compte_rendu) && (
              <section className="section">
                <div className="section-titre"><h3>Documents</h3></div>
                <div className="menu-liste">
                  {pdfs.map((f) => (
                    <button key={f.id} type="button" onClick={() => (gestion ? retirerFichier(f) : setLecture({ titre: f.nom ?? 'Document', fichier: f }))}>
                      <span className="raccourci-icone"><FileText size={18} /></span>
                      <span className="flex1">{f.nom ?? 'Document PDF'}<small>PDF{f.taille ? ` · ${(f.taille / 1048576).toFixed(1).replace('.', ',')} Mo` : ''}</small></span>
                      {gestion && <Trash2 size={16} className="chevron" style={{ color: 'var(--terre-500)' }} />}
                    </button>
                  ))}
                  {a.lien_photos && (
                    <button type="button" onClick={() => setLecture({ titre: 'Photos', lien: a.lien_photos! })}>
                      <span className="raccourci-icone"><Images size={18} /></span><span className="flex1">Photos<small>Google Drive</small></span>
                    </button>
                  )}
                  {a.lien_compte_rendu && (
                    <button type="button" onClick={() => setLecture({ titre: 'Compte rendu', lien: a.lien_compte_rendu! })}>
                      <span className="raccourci-icone"><FileText size={18} /></span><span className="flex1">Compte rendu<small>Google Drive</small></span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {!a.fichiers.length && !a.lien_photos && !a.lien_compte_rendu && !gestion && (
              <div className="carte mt16"><Vide icone={Images} titre="Pas encore de photos" texte={peutGerer ? 'Touchez « Gérer » pour en ajouter.' : undefined} /></div>
            )}

            {gestion && <button className="btn btn-danger btn-bloc mt16" onClick={supprimerArchive} disabled={enCours}><Trash2 size={16} /> Supprimer l'archive</button>}

            <VisionneusePhotos titre={a.titre} index={photo} onIndex={setPhoto} onFermer={() => setPhoto(null)}
              photos={photos.map((f) => ({ url: liens[f.chemin] ?? '', nom: f.nom }))} />

            <Feuille ouvert={!!lecture} titre={lecture?.titre ?? ''} onFermer={() => setLecture(null)}>
              {lecture?.fichier && liens[lecture.fichier.chemin] && (
                <>
                  <ContenuFichier url={liens[lecture.fichier.chemin]} type={lecture.fichier.type_fichier} titre={lecture.titre} />
                  <div className="mt12"><BoutonOuvrir url={liens[lecture.fichier.chemin]} libelle="Ouvrir / télécharger" /></div>
                </>
              )}
              {lecture?.lien && <ContenuLien lien={lecture.lien} titre={lecture.titre} />}
            </Feuille>
          </>
        )}
    </>
  );
}
