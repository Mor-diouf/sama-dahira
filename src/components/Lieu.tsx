import { Navigation, Share2 } from 'lucide-react';
import type { Lieu } from '../lib/types';
import { aUnePosition, lienCarteIntegree, lienItineraire, lienLieu, type Position } from '../lib/carte';
import { useToast } from '../lib/hooks';

/** Petite carte OpenStreetMap avec un repère sur le lieu */
export function ApercuCarte({ p, hauteur = 200, titre }: { p: Position; hauteur?: number; titre: string }) {
  return (
    <iframe
      className="apercu-carte"
      title={`Carte : ${titre}`}
      src={lienCarteIntegree(p)}
      style={{ height: hauteur }}
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  );
}

/** Ouvre Google Maps avec l'itinéraire depuis la position du membre */
export function BoutonItineraire({ p, petit, classe = 'btn' }: { p: Position; petit?: boolean; classe?: string }) {
  return (
    <a className={`${classe}${petit ? ' btn-petit' : ''}`} href={lienItineraire(p)} target="_blank" rel="noopener noreferrer">
      <Navigation size={petit ? 15 : 17} /> Itinéraire
    </a>
  );
}

/** Fiche complète : nom, adresse, repères, carte, itinéraire et partage */
export function FicheLieu({ lieu }: { lieu: Lieu }) {
  const toast = useToast();
  const p = aUnePosition(lieu) ? lieu : null;

  async function partager() {
    if (!p) return;
    const texte = `${lieu.nom}${lieu.adresse ? ` · ${lieu.adresse}` : ''}${lieu.indications ? `\n${lieu.indications}` : ''}`;
    const url = lienLieu(p);
    try {
      if (navigator.share) await navigator.share({ title: lieu.nom, text: texte, url });
      else { await navigator.clipboard.writeText(`${texte}\n${url}`); toast('Lien copié : collez-le dans WhatsApp'); }
    } catch { /* partage annulé */ }
  }

  return (
    <>
      {lieu.adresse && <p className="petit">{lieu.adresse}</p>}
      {lieu.indications && <p className="petit muted mt8">{lieu.indications}</p>}
      {p ? (
        <>
          <ApercuCarte p={p} titre={lieu.nom} hauteur={240} />
          <div className="deux-colonnes mt12">
            <BoutonItineraire p={p} />
            <button type="button" className="btn btn-clair" onClick={partager}><Share2 size={17} /> Partager</button>
          </div>
          <p className="tres-petit muted mt8">« Itinéraire » ouvre Google Maps, qui vous guide depuis l'endroit où vous êtes.</p>
        </>
      ) : <p className="tres-petit muted mt12">La position exacte n'a pas encore été indiquée par le bureau.</p>}
    </>
  );
}
