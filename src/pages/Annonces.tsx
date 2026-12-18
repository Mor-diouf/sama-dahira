import { useState } from 'react';
import { Megaphone } from 'lucide-react';
import { api } from '../lib/api';
import { useDonnees } from '../lib/hooks';
import { CarteAnnonceVisuelle, LigneAnnonce } from '../components/Annonces';
import { EnTete, Erreur, Squelettes, Vide } from '../components/ui';

export default function Annonces() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.annonces());
  const [filtre, setFiltre] = useState<'toutes' | 'importantes'>('toutes');
  const liste = (donnees ?? []).filter((a) => filtre === 'toutes' || a.important);
  const [premiere, ...suivantes] = liste;

  return (
    <>
      <EnTete titre="Annonces" retour sousTitre="Informations et actualités du Dahira" />
      <div className="segments">
        <button className={filtre === 'toutes' ? 'actif' : ''} onClick={() => setFiltre('toutes')}>Toutes</button>
        <button className={filtre === 'importantes' ? 'actif' : ''} onClick={() => setFiltre('importantes')}>Importantes</button>
      </div>
      <div className="pile mt16">
        {chargement ? <Squelettes n={3} hauteur={130} />
          : erreur ? <Erreur message={erreur} onReessayer={recharger} />
          : premiere ? (
            <>
              {/* La plus récente en grand, les autres en liste */}
              <CarteAnnonceVisuelle a={premiere} />
              {suivantes.length > 0 && <div className="section-titre" style={{ marginTop: 10, marginBottom: 0 }}><h3>Précédentes</h3></div>}
              {suivantes.map((a) => <LigneAnnonce key={a.id} a={a} />)}
            </>
          )
          : <Vide icone={Megaphone} titre="Aucune annonce" texte="Les nouvelles du Dahira apparaîtront ici." />}
      </div>
    </>
  );
}
