import { Link } from 'react-router-dom';
import { Archive as IconeArchive, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import { useDonnees } from '../lib/hooks';
import { estImage, estPdf, type Archive } from '../lib/types';
import { EnTete, Erreur, Squelettes, Vide } from '../components/ui';

const NB_APERCUS = 3;

/** Résumé des fichiers d'une archive : « 12 photos · 1 compte rendu » */
export function resumeFichiers(a: Archive) {
  const photos = a.fichiers.filter((f) => estImage(f.type_fichier)).length;
  const pdf = a.fichiers.filter((f) => estPdf(f.type_fichier)).length;
  return [
    photos && `${photos} photo${photos > 1 ? 's' : ''}`,
    pdf && `${pdf} document${pdf > 1 ? 's' : ''}`,
    (a.lien_photos || a.lien_compte_rendu) && 'liens Google Drive',
  ].filter(Boolean).join(' · ');
}

export default function Archives() {
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const archives = await api.archives();
    // Aperçu : les premières photos de chaque archive, en une seule demande
    const chemins = archives.flatMap((a) => a.fichiers.filter((f) => estImage(f.type_fichier)).slice(0, NB_APERCUS).map((f) => f.chemin));
    const liens = await api.liensFichiers(chemins).catch(() => ({} as Record<string, string>));
    return { archives, liens };
  });
  const parAnnee = new Map<number, Archive[]>();
  for (const a of donnees?.archives ?? []) parAnnee.set(a.annee, [...(parAnnee.get(a.annee) ?? []), a]);

  return (
    <>
      <EnTete titre="Archives" retour sousTitre="La mémoire du Dahira : événements, photos, comptes rendus" />
      {chargement ? <Squelettes n={3} hauteur={120} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : !donnees?.archives.length ? <Vide icone={IconeArchive} titre="Aucune archive" />
        : [...parAnnee.entries()].map(([annee, liste]) => (
          <section key={annee} className="section">
            <div className="section-titre"><h3>{annee}</h3><span className="tres-petit muted">{liste.length} événement{liste.length > 1 ? 's' : ''}</span></div>
            <div className="pile">
              {liste.map((a) => {
                const apercus = a.fichiers.filter((f) => estImage(f.type_fichier)).slice(0, NB_APERCUS).map((f) => donnees.liens[f.chemin]).filter(Boolean);
                const resume = resumeFichiers(a);
                return (
                  <Link key={a.id} to={`/archives/${a.id}`} className="carte carte-cliquable" style={{ display: 'block' }}>
                    {!!apercus.length && (
                      <div className="galerie" style={{ marginBottom: 12, pointerEvents: 'none' }}>
                        {apercus.map((u) => <button key={u} type="button" tabIndex={-1}><img src={u} alt="" loading="lazy" /></button>)}
                      </div>
                    )}
                    <div className="ligne-entre">
                      <div className="flex1">
                        <h4 className="gras">{a.titre}</h4>
                        {a.resume && <p className="muted petit mt8" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.resume}</p>}
                        {resume && <p className="tres-petit muted mt8">{resume}</p>}
                      </div>
                      <ChevronRight size={18} className="muted" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
    </>
  );
}
