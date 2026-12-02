import { useMemo, useState } from 'react';
import { MessageCircle, Phone, Search, UserSearch } from 'lucide-react';
import { api } from '../lib/api';
import { useDonnees } from '../lib/hooks';
import { initiales, sansAccents, telephoneLisible } from '../lib/format';
import { LIBELLE_RESPONSABILITE, type Membre } from '../lib/types';
import { useReferentiel } from '../lib/referentiel';
import { EnTete, Erreur, Squelettes, Vide } from '../components/ui';

export default function Membres() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.annuaire());
  const ref = useReferentiel();
  const [q, setQ] = useState('');
  const [filtre, setFiltre] = useState<'tous' | 'bureau'>('tous');
  const [commission, setCommission] = useState('');

  const groupes = useMemo(() => {
    const t = sansAccents(q.trim());
    const liste = (donnees ?? []).filter((m) =>
      (filtre === 'tous' || !!m.poste_id) && (!commission || m.commission_id === commission) &&
      (!t || sansAccents(`${m.prenom} ${m.nom} ${m.quartier ?? ''} ${ref.nomCommission(m.commission_id) ?? ''}`).includes(t)));
    // Bureau : dans l'ordre des postes ; commission : dirigeant et adjoint en premier
    if (filtre === 'bureau') {
      const ordre = (m: Membre) => ref.poste(m.poste_id)?.ordre ?? 999;
      return { total: liste.length, groupes: liste.length ? [['Bureau', [...liste].sort((a, b) => ordre(a) - ordre(b))]] as [string, Membre[]][] : [] };
    }
    if (commission) {
      const rang = (m: Membre) => (m.responsabilite === 'dirigeant' ? 0 : m.responsabilite === 'adjoint' ? 1 : 2);
      return { total: liste.length, groupes: liste.length ? [[ref.nomCommission(commission) ?? '', [...liste].sort((a, b) => rang(a) - rang(b))]] as [string, Membre[]][] : [] };
    }
    const g = new Map<string, Membre[]>();
    for (const m of liste) {
      const l = sansAccents(m.prenom[0] ?? '#').toUpperCase();
      g.set(l, [...(g.get(l) ?? []), m]);
    }
    return { total: liste.length, groupes: [...g.entries()] };
  }, [donnees, q, filtre, commission, ref]);

  return (
    <>
      <EnTete titre="Membres" retour sousTitre={donnees ? `${donnees.length} membres dans le Dahira` : 'Annuaire du Dahira'} />
      <div className="recherche">
        <Search size={18} />
        <input className="input" type="search" placeholder="Rechercher un nom, un quartier…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un membre" />
      </div>
      <div className="segments mt12">
        <button className={filtre === 'tous' ? 'actif' : ''} onClick={() => setFiltre('tous')}>Tous</button>
        <button className={filtre === 'bureau' ? 'actif' : ''} onClick={() => setFiltre('bureau')}>Bureau</button>
      </div>
      {ref.commissions.length > 0 && (
        <select className="select mt8" value={commission} onChange={(e) => setCommission(e.target.value)} aria-label="Filtrer par commission">
          <option value="">Toutes les commissions</option>
          {ref.commissions.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
        </select>
      )}

      {chargement ? <div className="mt16"><Squelettes n={6} hauteur={64} /></div>
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : groupes.total === 0 ? <Vide icone={UserSearch} titre="Aucun membre trouvé" texte="Essayez un autre nom." />
        : groupes.groupes.map(([lettre, liste]) => (
          <section key={lettre}>
            <h4 className="lettre-groupe">{lettre}</h4>
            <div className="liste-membres">
              {liste.map((m) => (
                <div key={m.id} className="ligne">
                  <div className="avatar">{initiales(m.prenom, m.nom)}</div>
                  <div className="flex1">
                    <div className="gras tronque">{m.prenom} {m.nom}</div>
                    <div className="tres-petit muted tronque">
                      {[m.quartier, ref.nomCommission(m.commission_id)].filter(Boolean).join(' · ') || '—'}
                    </div>
                    {(m.poste_id || m.responsabilite || m.telephone) && (
                      <div className="badges" style={{ marginTop: 4 }}>
                        {m.poste_id && <span className="badge badge-or">{ref.nomPoste(m.poste_id)}</span>}
                        {m.responsabilite && <span className="badge badge-vert">{LIBELLE_RESPONSABILITE[m.responsabilite]}</span>}
                        {m.telephone && <span className="tres-petit muted">{telephoneLisible(m.telephone)}</span>}
                      </div>
                    )}
                  </div>
                  {m.telephone && (
                    <div className="membre-actions">
                      <a href={`tel:+${m.telephone}`} aria-label={`Appeler ${m.prenom}`}><Phone size={17} /></a>
                      <a href={`https://wa.me/${m.telephone}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${m.prenom}`}><MessageCircle size={17} /></a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      <p className="pied mt16">Seuls les numéros des membres qui ont donné leur accord sont affichés.</p>
    </>
  );
}
