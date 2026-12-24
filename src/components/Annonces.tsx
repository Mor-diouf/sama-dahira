import { Fragment, useRef, useState, type UIEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Megaphone, Star } from 'lucide-react';
import { relatif } from '../lib/format';
import type { Annonce } from '../lib/types';

/** Visuel d'une annonce : son image, sinon un bandeau aux couleurs du Dahira */
export function VisuelAnnonce({ a, classe = '' }: { a: Annonce; classe?: string }) {
  if (a.image_url) return <img className={`annonce-visuel ${classe}`} src={a.image_url} alt="" loading="lazy" />;
  return (
    <div className={`annonce-visuel annonce-visuel-vide${a.important ? ' importante' : ''} ${classe}`} aria-hidden="true">
      {a.important ? <Star size={26} /> : <Megaphone size={26} />}
    </div>
  );
}

function Badge({ a }: { a: Annonce }) {
  return a.important
    ? <span className="badge badge-or"><Star size={12} /> Important</span>
    : <span className="badge"><Megaphone size={12} /> Annonce</span>;
}

/**
 * Carte compacte : une annonce du carrousel, ou l'annonce à la une de la page Annonces.
 * Avec une image : la photo en bandeau et le titre. Sans image : le titre et le début du texte.
 */
export function CarteAnnonceVisuelle({ a, classe = '' }: { a: Annonce; classe?: string }) {
  return (
    <Link to={`/annonces/${a.id}`} className={`annonce-carte ${classe}`}>
      {a.image_url && (
        <div className="annonce-carte-image">
          <VisuelAnnonce a={a} />
          <div className="annonce-carte-badge"><Badge a={a} /></div>
        </div>
      )}
      <div className="annonce-carte-corps">
        {!a.image_url && <div className="badges"><Badge a={a} /></div>}
        <h4>{a.titre}</h4>
        {!a.image_url && <p>{a.texte}</p>}
        <div className="annonce-carte-pied">
          <span className="annonce-auteur">{relatif(a.publie_le)}{a.auteur_nom ? ` · ${a.auteur_nom}` : ''}</span>
          <span className="annonce-lire">Lire <ChevronRight size={15} /></span>
        </div>
      </div>
    </Link>
  );
}

/** Ligne de la liste des annonces : texte à gauche, vignette à droite */
export function LigneAnnonce({ a }: { a: Annonce }) {
  return (
    <Link to={`/annonces/${a.id}`} className={`annonce-ligne${a.important ? ' importante' : ''}`}>
      <div className="flex1" style={{ minWidth: 0 }}>
        <div className="annonce-ligne-meta">
          {a.important && <Star size={13} className="annonce-etoile" aria-label="Importante" />}
          <span>{relatif(a.publie_le)}</span>
          {a.auteur_nom && <><span aria-hidden="true">·</span><span className="tronque">{a.auteur_nom}</span></>}
        </div>
        <h4>{a.titre}</h4>
        <p>{a.texte}</p>
      </div>
      <VisuelAnnonce a={a} classe="annonce-vignette" />
    </Link>
  );
}

/** Dernières annonces côte à côte : on fait défiler du doigt, les points montrent où l'on est */
export function CarrouselAnnonces({ annonces }: { annonces: Annonce[] }) {
  const piste = useRef<HTMLDivElement>(null);
  const [actuelle, setActuelle] = useState(0);
  const nb = annonces.length + 1; // + la carte « Toutes les annonces »

  function suivre(e: UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const largeur = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth;
    setActuelle(Math.min(nb - 1, Math.round(el.scrollLeft / (largeur + 12))));
  }

  function aller(i: number) {
    const el = piste.current;
    const cible = el?.children[i] as HTMLElement | undefined;
    // Position mesurée depuis la première carte : elle ne dépend pas de la marge de l'écran
    if (el && cible) el.scrollTo({ left: cible.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: 'smooth' });
  }

  return (
    <>
      <div className="carrousel" ref={piste} onScroll={suivre}>
        {annonces.map((a) => <CarteAnnonceVisuelle key={a.id} a={a} classe="carrousel-element" />)}
        <Link to="/annonces" className="carrousel-element carrousel-fin">
          <span className="raccourci-icone"><Megaphone size={22} /></span>
          <b>Toutes les annonces</b>
          <span className="tres-petit muted">Les plus anciennes et les importantes</span>
        </Link>
      </div>
      {nb > 1 && (
        <div className="carrousel-points" role="tablist" aria-label="Annonces">
          {Array.from({ length: nb }, (_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === actuelle} aria-label={i < annonces.length ? annonces[i].titre : 'Toutes les annonces'}
              className={i === actuelle ? 'actif' : ''} onClick={() => aller(i)} />
          ))}
        </div>
      )}
    </>
  );
}

/** Texte d'une annonce avec ses liens (https://…) cliquables */
export function TexteAnnonce({ texte }: { texte: string }) {
  const morceaux = texte.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]])/g);
  return (
    <p className="annonce-texte">
      {morceaux.map((m, i) => (i % 2 === 1
        ? <a key={i} className="lien" href={m} target="_blank" rel="noopener noreferrer">{m.replace(/^https?:\/\/(www\.)?/, '')}</a>
        : <Fragment key={i}>{m}</Fragment>))}
    </p>
  );
}
