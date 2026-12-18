import { useState } from 'react';
import { useMoi } from '../lib/auth';
import { useReferentiel } from '../lib/referentiel';
import { estResponsableCommission } from '../lib/types';
import { EnTete } from '../components/ui';
import Tresorerie from './bureau/Tresorerie';
import GestionAnnonces from './bureau/GestionAnnonces';
import GestionEvenements from './bureau/GestionEvenements';
import GestionProjets from './bureau/GestionProjets';
import GestionContenus from './bureau/GestionContenus';
import GestionMembres from './bureau/GestionMembres';
import Parametres from './bureau/Parametres';
import Caisse from './bureau/Caisse';
import GestionLieux from './bureau/GestionLieux';

type Onglet = 'cotisations' | 'caisse' | 'annonces' | 'evenements' | 'lieux' | 'projets' | 'contenus' | 'membres' | 'parametres';

export default function Bureau() {
  const moi = useMoi();
  const { nomPoste, nomCommission } = useReferentiel();
  const d = moi.droits;
  const gereMembres = d.membres || estResponsableCommission(moi);
  const onglets: { id: Onglet; libelle: string }[] = [
    ...(d.finances ? [{ id: 'cotisations' as const, libelle: 'Cotisations' }, { id: 'caisse' as const, libelle: 'Caisse' }] : []),
    ...(gereMembres ? [{ id: 'membres' as const, libelle: 'Membres' }] : []),
    ...(d.publication ? [
      { id: 'annonces' as const, libelle: 'Annonces' },
      { id: 'evenements' as const, libelle: 'Événements' },
      { id: 'projets' as const, libelle: 'Projets' },
      { id: 'contenus' as const, libelle: 'Documents' },
    ] : []),
    ...(d.publication || d.parametres ? [{ id: 'lieux' as const, libelle: 'Lieux' }] : []),
    ...(d.parametres ? [{ id: 'parametres' as const, libelle: 'Paramètres' }] : []),
  ];
  const [onglet, setOnglet] = useState<Onglet>(onglets[0]?.id ?? 'membres');
  const titre = nomPoste(moi.poste_id)
    ?? (moi.responsabilite === 'adjoint' ? `Adjoint · ${nomCommission(moi.commission_id) ?? ''}` : `Dirigeant · ${nomCommission(moi.commission_id) ?? ''}`);

  return (
    <>
      <EnTete titre="Espace bureau" retour sousTitre={titre} />
      {onglets.length > 1 && (
        <div className="segments segments-grille">
          {onglets.map((o) => <button key={o.id} className={onglet === o.id ? 'actif' : ''} onClick={() => setOnglet(o.id)}>{o.libelle}</button>)}
        </div>
      )}
      <div className="mt16">
        {onglet === 'cotisations' && <Tresorerie />}
        {onglet === 'caisse' && <Caisse />}
        {onglet === 'annonces' && <GestionAnnonces />}
        {onglet === 'evenements' && <GestionEvenements />}
        {onglet === 'lieux' && <GestionLieux />}
        {onglet === 'projets' && <GestionProjets />}
        {onglet === 'contenus' && <GestionContenus />}
        {onglet === 'membres' && <GestionMembres />}
        {onglet === 'parametres' && <Parametres />}
      </div>
    </>
  );
}
