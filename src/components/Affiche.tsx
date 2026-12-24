import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, ImagePlus, Maximize2, Share2 } from 'lucide-react';
import { useToast } from '../lib/hooks';
import { PleinEcran } from './PleinEcran';

/** Nom de fichier lisible à partir du titre : « affiche-grand-magal.jpg » */
function nomFichier(titre: string, type: string) {
  const base = titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  return `affiche-${base || 'dahira'}.${ext}`;
}

async function telechargerFichier(url: string, titre: string): Promise<File> {
  const r = await fetch(url);
  if (!r.ok) throw new Error();
  const b = await r.blob();
  return new File([b], nomFichier(titre, b.type), { type: b.type || 'image/jpeg' });
}

function enregistrer(f: File) {
  const lien = URL.createObjectURL(f);
  const a = document.createElement('a');
  a.href = lien;
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(lien), 10000);
}

/** Affiche en plein écran, avec partage (WhatsApp…) et enregistrement dans le téléphone */
export function VisionneuseAffiche({ url, titre, ouvert, onFermer }: { url: string; titre: string; ouvert: boolean; onFermer: () => void }) {
  const toast = useToast();
  const [enCours, setEnCours] = useState(false);

  async function partager() {
    setEnCours(true);
    try {
      const f = await telechargerFichier(url, titre);
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: titre });
      else if (navigator.share) await navigator.share({ title: titre, url });
      else { enregistrer(f); toast('Affiche enregistrée : vous pouvez l\'envoyer depuis vos photos'); }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Partage impossible. Vérifiez la connexion et réessayez.', true);
    } finally {
      setEnCours(false);
    }
  }

  async function sauver() {
    setEnCours(true);
    try { enregistrer(await telechargerFichier(url, titre)); }
    catch { toast('Téléchargement impossible. Vérifiez la connexion et réessayez.', true); }
    finally { setEnCours(false); }
  }

  if (!ouvert) return null;
  return (
    <PleinEcran url={url} titre={titre} alt={`Affiche : ${titre}`} onFermer={onFermer}>
      <button type="button" className="btn btn-or" onClick={partager} disabled={enCours}><Share2 size={17} /> Partager</button>
      <button type="button" className="btn btn-verre" onClick={sauver} disabled={enCours}><Download size={17} /> Enregistrer</button>
    </PleinEcran>
  );
}

/**
 * Affiche que l'on touche pour l'ouvrir en plein écran.
 * Par défaut un bandeau (toute la largeur, petite hauteur) ; `entiere` la montre sans la couper.
 */
export function AfficheOuvrable({ url, titre, entiere }: { url: string; titre: string; entiere?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button type="button" className={`affiche-bandeau${entiere ? ' entiere' : ''}`} onClick={() => setOuvert(true)} aria-label={`Voir l'image en plein écran : ${titre}`}>
        <img src={url} alt="" loading={entiere ? 'eager' : 'lazy'} />
        <span className="affiche-voir"><Maximize2 size={13} /></span>
      </button>
      <VisionneuseAffiche url={url} titre={titre} ouvert={ouvert} onFermer={() => setOuvert(false)} />
    </>
  );
}

/**
 * Bouton qui ouvre la galerie (ou les fichiers) du téléphone.
 * Par défaut une image ; `accept` et `plusieurs` permettent des PDF et un choix multiple.
 */
export function BoutonFichier({ onChoisir, onPlusieurs, accept = 'image/*', className, disabled, children }: {
  onChoisir?: (f: File) => void; onPlusieurs?: (f: File[]) => void; accept?: string; className: string; disabled?: boolean; children: ReactNode;
}) {
  const toast = useToast();
  const champ = useRef<HTMLInputElement>(null);
  const pdf = accept.includes('pdf');
  const accepte = (f: File) => f.type.startsWith('image/') || (pdf && (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')));
  return (
    <>
      <input ref={champ} type="file" accept={accept} multiple={!!onPlusieurs} hidden onChange={(e) => {
        const tous = [...(e.target.files ?? [])];
        e.target.value = '';
        if (!tous.length) return;
        const bons = tous.filter(accepte);
        if (bons.length < tous.length) toast(pdf ? 'Seuls les PDF et les photos sont acceptés.' : 'Choisissez une image (photo ou capture de l\'affiche).', true);
        if (!bons.length) return;
        if (onPlusieurs) onPlusieurs(bons); else onChoisir?.(bons[0]);
      }} />
      <button type="button" className={className} disabled={disabled} onClick={() => champ.current?.click()}>{children}</button>
    </>
  );
}

/**
 * Choix d'une affiche dans un formulaire, avec aperçu :
 * montre l'image choisie, sinon l'affiche actuelle ; « Retirer » renvoie null.
 */
export function ChoixAffiche({ fichier, urlActuelle, onChoisir }: { fichier: File | null; urlActuelle: string | null; onChoisir: (f: File | null) => void }) {
  const [apercu, setApercu] = useState<string | null>(null);
  useEffect(() => {
    if (!fichier) return setApercu(null);
    const u = URL.createObjectURL(fichier);
    setApercu(u);
    return () => URL.revokeObjectURL(u);
  }, [fichier]);
  const image = apercu ?? urlActuelle;
  return (
    <div className="choix-affiche">
      {image && <img src={image} alt="Aperçu de l'affiche" />}
      <div className="flex1">
        <BoutonFichier className="btn btn-clair btn-petit" onChoisir={onChoisir}><ImagePlus size={15} /> {image ? 'Changer' : 'Choisir une image'}</BoutonFichier>
        {image && <button type="button" className="btn btn-clair btn-petit" style={{ marginLeft: 8 }} onClick={() => onChoisir(null)}>Retirer</button>}
      </div>
    </div>
  );
}
