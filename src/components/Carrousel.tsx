import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/** Après un geste, le défilement automatique attend : la personne a le temps de lire */
const ATTENTE_APRES_GESTE = 12000;

const animationsReduites = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Carte la plus proche du bord gauche */
function position(el: HTMLElement) {
  const [a, b] = el.children as unknown as HTMLElement[];
  return b ? Math.round(el.scrollLeft / (b.offsetLeft - a.offsetLeft)) : 0;
}

/**
 * Cartes côte à côte, une par écran : on les fait défiler du doigt, et elles défilent aussi toutes seules.
 * Le défilement automatique s'arrête quand on touche le carrousel, qu'il n'est pas à l'écran,
 * qu'une fenêtre est ouverte, ou que le téléphone demande moins d'animations.
 */
export function Carrousel({ nom, libelles, rythme = 5000, fin, children }: {
  nom: string;
  /** Titre de chaque carte, lu par les lecteurs d'écran sur les points */
  libelles: string[];
  /** Temps d'affichage de chaque carte, en millisecondes */
  rythme?: number;
  /** Dernière carte (« Tout voir »), que le défilement automatique ne montre pas */
  fin?: ReactNode;
  children: ReactNode;
}) {
  const piste = useRef<HTMLDivElement>(null);
  const dernierGeste = useRef(0);
  const [actuelle, setActuelle] = useState(0);
  const cartes = Children.toArray(children);
  const nbCartes = cartes.length;
  const seule = nbCartes < 2;
  const elements = seule || !fin ? cartes : [...cartes, fin];

  const aller = useCallback((i: number) => {
    const el = piste.current;
    const cible = el?.children[i] as HTMLElement | undefined;
    if (el && cible) el.scrollTo({ left: cible.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: animationsReduites() ? 'auto' : 'smooth' });
  }, []);

  useEffect(() => {
    const el = piste.current;
    if (!el || seule || animationsReduites()) return;
    let visible = false;
    const vue = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; }, { threshold: 0.6 });
    vue.observe(el);
    const minuterie = setInterval(() => {
      const occupe = Date.now() - dernierGeste.current < ATTENTE_APRES_GESTE
        || (window.matchMedia('(hover: hover)').matches && el.matches(':hover'))
        || !!el.querySelector(':focus-visible')
        || !!document.querySelector('[aria-modal="true"]');
      if (!visible || document.hidden || occupe) return;
      const suivante = position(el) + 1;
      aller(suivante < nbCartes ? suivante : 0);
    }, rythme);
    return () => { clearInterval(minuterie); vue.disconnect(); };
  }, [seule, nbCartes, rythme, aller]);

  const geste = () => { dernierGeste.current = Date.now(); };

  return (
    <div onPointerDown={geste} onTouchEnd={geste} onWheel={geste}>
      <div className="carrousel" ref={piste} onScroll={(e) => setActuelle(Math.min(elements.length - 1, position(e.currentTarget)))}>
        {elements.map((c, i) => <div key={i} className="carrousel-element">{c}</div>)}
      </div>
      {!seule && (
        <div className="carrousel-points" role="tablist" aria-label={nom}>
          {elements.map((_, i) => (
            <button key={i} type="button" role="tab" aria-selected={i === actuelle} aria-label={libelles[i] ?? 'Tout voir'}
              className={i === actuelle ? 'actif' : ''} onClick={() => aller(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
