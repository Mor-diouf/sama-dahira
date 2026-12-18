import { lazy, Suspense, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { apercuGoogle } from '../lib/drive';
import { estImage, estPdf } from '../lib/types';
import { Feuille } from './ui';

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

/** Photos en grand, avec photo précédente et suivante */
export function VisionneusePhotos({ photos, index, onIndex, onFermer, titre }: {
  photos: { url: string; nom?: string | null }[]; index: number | null; onIndex: (i: number) => void; onFermer: () => void; titre: string;
}) {
  const [depart, setDepart] = useState<number | null>(null);
  const p = index != null ? photos[index] : null;
  return (
    <Feuille ouvert={!!p} titre={p ? `${titre} · ${index! + 1} / ${photos.length}` : titre} onFermer={onFermer}>
      {p && (
        <>
          <img className="visionneuse-photo" src={p.url} alt={p.nom ?? `Photo ${index! + 1}`}
            onTouchStart={(e) => setDepart(e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (depart == null) return;
              const d = e.changedTouches[0].clientX - depart;
              if (Math.abs(d) > 50) onIndex((index! + (d < 0 ? 1 : -1) + photos.length) % photos.length);
              setDepart(null);
            }} />
          {photos.length > 1 && (
            <div className="deux-colonnes mt12">
              <button type="button" className="btn btn-clair" onClick={() => onIndex((index! - 1 + photos.length) % photos.length)}><ChevronLeft size={17} /> Précédente</button>
              <button type="button" className="btn btn-clair" onClick={() => onIndex((index! + 1) % photos.length)}>Suivante <ChevronRight size={17} /></button>
            </div>
          )}
          <div className="mt8"><BoutonOuvrir url={p.url} libelle="Ouvrir en plein écran" /></div>
        </>
      )}
    </Feuille>
  );
}
