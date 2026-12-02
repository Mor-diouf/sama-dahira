import { useState } from 'react';
import { Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useDonnees } from '../lib/hooks';
import type { Decaissement } from '../lib/types';
import { EnTete, Erreur, Feuille, Squelettes, Vide } from '../components/ui';
import { CarteBon, FicheBon } from '../components/Bon';

/** Argent reçu du trésorier : confirmer la réception, puis ajouter les factures */
export default function MesBons() {
  const { donnees, chargement, erreur, recharger, setDonnees } = useDonnees(async () => {
    const [bons, projets] = await Promise.all([api.decaissements(true), api.projets()]);
    return { bons, projets };
  });
  const [ouvert, setOuvert] = useState<Decaissement | null>(null);
  const nomProjet = (id: string | null) => donnees?.projets.find((p) => p.id === id)?.nom ?? null;

  function maj(d: Decaissement) {
    setOuvert(d);
    setDonnees((x) => x && { ...x, bons: x.bons.map((b) => (b.id === d.id ? d : b)) });
  }

  return (
    <>
      <EnTete titre="Mes bons" retour sousTitre="Argent reçu du trésorier" />
      <p className="petit muted" style={{ marginBottom: 12 }}>
        Quand le trésorier vous remet de l'argent, confirmez ici que vous l'avez reçu. Après les achats, ajoutez les photos des factures.
      </p>
      {chargement ? <Squelettes n={2} hauteur={100} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : donnees!.bons.length ? <div className="pile">{donnees!.bons.map((d) => <CarteBon key={d.id} d={d} onOuvrir={() => setOuvert(d)} />)}</div>
        : <Vide icone={Wallet} titre="Aucun bon" texte="Vous n'avez reçu aucun décaissement." />}
      <Feuille ouvert={!!ouvert} titre="Bon de décaissement" onFermer={() => setOuvert(null)}>
        {ouvert && <FicheBon d={ouvert} onChange={maj} nomProjet={nomProjet} />}
      </Feuille>
    </>
  );
}
