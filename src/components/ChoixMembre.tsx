import { useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { initiales, sansAccents, telephoneLisible } from '../lib/format';
import type { Membre } from '../lib/types';

const MAX = 30;

/** Recherche d'un membre par nom ou numéro, pensée pour plusieurs centaines de membres */
export function ChoixMembre({ membres, choisi, onChoisir, detail }: {
  membres: Membre[];
  choisi: string | null;
  onChoisir: (m: Membre) => void;
  detail?: (m: Membre) => string | null;
}) {
  const [q, setQ] = useState('');
  const resultats = useMemo(() => {
    const t = sansAccents(q.trim());
    const chiffres = q.replace(/\D/g, '');
    return membres.filter((m) => !t
      || sansAccents(`${m.prenom} ${m.nom}`).includes(t)
      || (chiffres.length >= 3 && (m.telephone ?? '').includes(chiffres)));
  }, [membres, q]);
  const selection = membres.find((m) => m.id === choisi);

  return (
    <div className="choix-membre">
      {selection && (
        <div className="ligne choix-actuel">
          <div className="avatar">{initiales(selection.prenom, selection.nom)}</div>
          <div className="flex1">
            <div className="gras tronque">{selection.prenom} {selection.nom}</div>
            <div className="tres-petit muted">{telephoneLisible(selection.telephone)}</div>
          </div>
          <Check size={18} />
        </div>
      )}
      <div className="recherche">
        <Search size={18} />
        <input className="input" type="search" placeholder="Tapez un nom ou un numéro…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un membre" />
      </div>
      <div className="choix-liste">
        {resultats.slice(0, MAX).map((m) => (
          <button type="button" key={m.id} className={m.id === choisi ? 'actif' : ''} onClick={() => { onChoisir(m); setQ(''); }}>
            <span className="gras tronque">{m.prenom} {m.nom}</span>
            <span className="tres-petit muted tronque">{detail?.(m) ?? telephoneLisible(m.telephone)}</span>
          </button>
        ))}
        {resultats.length > MAX && <p className="tres-petit muted" style={{ padding: '8px 12px' }}>{resultats.length - MAX} autres : précisez la recherche.</p>}
        {!resultats.length && <p className="tres-petit muted" style={{ padding: '8px 12px' }}>Aucun membre trouvé.</p>}
      </div>
    </div>
  );
}
