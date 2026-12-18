import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Megaphone, Pencil, Star, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAction, useDonnees } from '../../lib/hooks';
import { relatif } from '../../lib/format';
import type { Annonce } from '../../lib/types';
import { FormulaireAnnonce } from '../../components/FormulaireAnnonce';
import { VisuelAnnonce } from '../../components/Annonces';
import { Erreur, Feuille, Squelettes, Vide } from '../../components/ui';

export default function GestionAnnonces() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.annonces());
  const { executer, enCours } = useAction();
  const [aModifier, setAModifier] = useState<Annonce | null>(null);

  async function supprimer(a: Annonce) {
    if (confirm(`Supprimer l'annonce « ${a.titre} » ?`) && await executer(() => api.supprimerAnnonce(a), 'Annonce supprimée')) recharger();
  }

  return (
    <>
      <section className="carte">
        <h3 className="gras" style={{ marginBottom: 12 }}>Nouvelle annonce</h3>
        <FormulaireAnnonce onFait={recharger} />
      </section>

      <div className="section-titre" style={{ marginTop: 22 }}><h3>Annonces publiées</h3></div>
      {chargement ? <Squelettes n={2} /> : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : donnees?.length ? (
          <div className="menu-liste">
            {donnees.map((a) => (
              <div key={a.id} className="ligne" style={{ padding: '10px 12px', gap: 10, borderBottom: '1px solid var(--bordure)' }}>
                <VisuelAnnonce a={a} classe="affiche-mini" />
                <Link to={`/annonces/${a.id}`} className="flex1" style={{ minWidth: 0, color: 'inherit', textDecoration: 'none' }}>
                  <div className="gras tronque">{a.important && <Star size={13} className="annonce-etoile" style={{ verticalAlign: -1, marginRight: 4 }} />}{a.titre}</div>
                  <div className="tres-petit muted">{relatif(a.publie_le)}{a.auteur_nom ? ` · ${a.auteur_nom}` : ''}{a.modifie_le ? ' · modifiée' : ''}</div>
                </Link>
                <button className="btn btn-clair btn-petit" onClick={() => setAModifier(a)} aria-label="Modifier"><Pencil size={15} /></button>
                <button className="btn btn-danger btn-petit" onClick={() => supprimer(a)} disabled={enCours} aria-label="Supprimer"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : <Vide icone={Megaphone} titre="Aucune annonce" />}

      <Feuille ouvert={!!aModifier} titre="Modifier l'annonce" onFermer={() => setAModifier(null)}>
        {aModifier && <FormulaireAnnonce key={aModifier.id} annonce={aModifier} onFait={() => { setAModifier(null); recharger(); }} />}
      </Feuille>
    </>
  );
}
