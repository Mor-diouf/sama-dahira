import { useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { useToast } from '../lib/hooks';
import { Feuille } from './ui';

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

/** Affiche en grand, avec partage (WhatsApp…) et enregistrement dans le téléphone */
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

  return (
    <Feuille ouvert={ouvert} titre={titre} onFermer={onFermer}>
      <img className="affiche-entiere" src={url} alt={`Affiche : ${titre}`} />
      <div className="deux-colonnes mt12">
        <button type="button" className="btn" onClick={partager} disabled={enCours}><Share2 size={17} /> Partager</button>
        <button type="button" className="btn btn-clair" onClick={sauver} disabled={enCours}><Download size={17} /> Enregistrer</button>
      </div>
    </Feuille>
  );
}
