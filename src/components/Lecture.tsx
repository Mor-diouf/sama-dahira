import { lazy, Suspense } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { apercuGoogle } from '../lib/drive';
import { estImage, estPdf } from '../lib/types';
import { PleinEcran } from './PleinEcran';

// Le lecteur PDF (PDF.js, environ 1 Mo) n'est chargé que lorsqu'on ouvre un PDF
const LecteurPdf = lazy(() => import('./LecteurPdf'));

/** Bouton « Ouvrir » : lit le fichier ou le lien avec le téléphone (solution de secours) */
export function BoutonOuvrir({ url, libelle = 'Ouvrir', classe = 'btn btn-clair btn-petit' }: { url: string; libelle?: string; classe?: string }) {
  return <a className={classe} href={url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> {libelle}</a>;
}

/** Fichier de l'application : PDF lu page par page, ou photo */
export function ContenuFichier({ url, type, titre }: { url: string; type: string | null; titre: string }) {
  if (estPdf(type)) {
    return (
      <Suspense fallback={<div className="squelette" style={{ height: 420 }} aria-label="Chargement du lecteur" />}>
        <LecteurPdf url={url} />
      </Suspense>
    );
  }
  if (estImage(type)) return <img className="image-document" src={url} alt={titre} />;
  return <BoutonOuvrir url={url} libelle="Ouvrir le fichier" classe="btn btn-bloc" />;
}

/** Lien : Google Drive et Google Docs s'affichent dans l'application, les autres s'ouvrent à part */
export function ContenuLien({ lien, titre }: { lien: string; titre: string }) {
  const g = apercuGoogle(lien);
  if (!g) return <BoutonOuvrir url={lien} libelle="Ouvrir le lien" classe="btn btn-bloc" />;
  return (
    <>
      <iframe className="cadre-google" src={g.url} title={titre} allow="autoplay" referrerPolicy="no-referrer" />
      <p className="tres-petit muted mt8">
        Rien ne s'affiche ? Le {g.dossier ? 'dossier' : 'fichier'} doit être partagé « Tous les utilisateurs qui ont le lien » dans Google Drive.
      </p>
    </>
  );
}

/** Photos en plein écran : on glisse le doigt pour passer à la suivante */
export function VisionneusePhotos({ photos, index, onIndex, onFermer, titre }: {
  photos: { url: string; nom?: string | null }[]; index: number | null; onIndex: (i: number) => void; onFermer: () => void; titre: string;
}) {
  const p = index != null ? photos[index] : null;
  if (!p) return null;
  const changer = (sens: 1 | -1) => onIndex((index! + sens + photos.length) % photos.length);
  const plusieurs = photos.length > 1;
  return (
    <PleinEcran url={p.url} titre={plusieurs ? `${index! + 1} / ${photos.length} · ${titre}` : titre} alt={p.nom ?? `Photo ${index! + 1}`}
      onFermer={onFermer} onChanger={plusieurs ? changer : undefined}>
      {plusieurs && (
        <>
          <button type="button" className="btn btn-verre" onClick={() => changer(-1)}><ChevronLeft size={17} /> Précédente</button>
          <button type="button" className="btn btn-verre" onClick={() => changer(1)}>Suivante <ChevronRight size={17} /></button>
        </>
      )}
    </PleinEcran>
  );
}
