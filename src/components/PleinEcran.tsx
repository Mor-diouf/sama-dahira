import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModale } from './ui';

/** Déplacement du doigt (en pixels) à partir duquel on change de photo */
const GLISSEMENT = 50;

/**
 * Image en plein écran, sur toute la largeur du téléphone.
 * Un appui l'agrandit deux fois (on la déplace alors du doigt), un second la remet à sa taille.
 */
export function PleinEcran({ url, titre, alt, onFermer, onChanger, children }: {
  url: string; titre: string; alt: string; onFermer: () => void;
  /** Photo suivante (1) ou précédente (-1), en glissant le doigt ou avec les flèches du clavier */
  onChanger?: (sens: 1 | -1) => void;
  /** Boutons du bas */
  children?: ReactNode;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const depart = useRef<number | null>(null);
  const [agrandie, setAgrandie] = useState(false);
  useModale(true, onFermer);
  useEffect(() => { setAgrandie(false); }, [url]);
  useEffect(() => {
    if (!onChanger) return;
    const fleches = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onChanger(1);
      if (e.key === 'ArrowLeft') onChanger(-1);
    };
    document.addEventListener('keydown', fleches);
    return () => document.removeEventListener('keydown', fleches);
  }, [onChanger]);

  function basculer(e: MouseEvent<HTMLImageElement>) {
    const b = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - b.left) / b.width;
    const y = (e.clientY - b.top) / b.height;
    setAgrandie(!agrandie);
    // L'endroit touché reste au centre de l'écran
    requestAnimationFrame(() => {
      const z = zone.current;
      if (z) z.scrollTo(z.scrollWidth * x - z.clientWidth / 2, z.scrollHeight * y - z.clientHeight / 2);
    });
  }

  const toucher = (e: TouchEvent) => { depart.current = !agrandie && e.touches.length === 1 ? e.touches[0].clientX : null; };
  function lacher(e: TouchEvent) {
    if (depart.current == null) return;
    const d = e.changedTouches[0].clientX - depart.current;
    depart.current = null;
    if (Math.abs(d) > GLISSEMENT) onChanger?.(d < 0 ? 1 : -1);
  }

  // Affiché à la racine de la page : une carte ou un carrousel ne peut pas le couper
  return createPortal(
    <div className="plein-ecran" role="dialog" aria-modal="true" aria-label={titre}>
      <div className="plein-ecran-barre">
        <span className="gras tronque flex1">{titre}</span>
        <button type="button" className="bouton-icone" onClick={onFermer} aria-label="Fermer"><X size={22} /></button>
      </div>
      <div ref={zone} className={`plein-ecran-zone${agrandie ? ' agrandie' : ''}`} onTouchStart={toucher} onTouchEnd={lacher}>
        <img src={url} alt={alt} onClick={basculer} />
      </div>
      {children && <div className="plein-ecran-actions">{children}</div>}
    </div>,
    document.body,
  );
}
