import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import photoMosquee from '../assets/grande-mosquee.jpg';
import { Logo } from '../components/Mosquee';
import { Archive, CalendarX2, FileText, Map as IconeCarte, MapPin, MapPinned, Megaphone, Users, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useMoi } from '../lib/auth';
import { useDonnees } from '../lib/hooks';
import { fcfa } from '../lib/format';
import { statutBon } from '../lib/types';
import { DAHIRA } from '../config';
import { CarrouselEvenements, CarrouselProjets } from '../components/cartes';
import { CarrouselAnnonces } from '../components/Annonces';
import { Feuille, Squelettes, Vide } from '../components/ui';
import { BoutonItineraire, FicheLieu } from '../components/Lieu';
import { InvitationNotifications } from '../components/Notifications';
import { FeuillePosition } from '../components/PartagePosition';
import { dateLongue, heure } from '../lib/format';
import { useReferentiel } from '../lib/referentiel';
import { aUnePosition } from '../lib/carte';
import type { Evenement, Lieu } from '../lib/types';

function salutation() {
  const h = new Date().getHours();
  if (h < 12) return 'Bonne matinée';
  if (h < 18) return 'Bon après-midi';
  return 'Bonne soirée';
}

export default function Accueil() {
  const moi = useMoi();
  const siege = useReferentiel().lieux.find((l) => l.principal);
  const [aPositionner, setAPositionner] = useState<Evenement | null>(null);
  const { donnees, chargement, recharger } = useDonnees(async () => {
    const [evenements, annonces, projets, bons] = await Promise.all([
      api.evenements(), api.annonces(6), api.projets(), api.decaissements(true).catch(() => []),
    ]);
    return {
      // Dahira que j'organise, dont la position n'est pas encore partagée
      jOrganise: evenements.filter((e) => e.organisateur_id === moi.id && e.latitude == null && new Date(e.debut).getTime() > Date.now()),
      aConfirmer: bons.filter((b) => statutBon(b) === 'a_confirmer'),
      prochains: evenements.filter((e) => new Date(e.debut).getTime() > Date.now() - 3 * 3600 * 1000).slice(0, 6),
      annonces,
      // À la une d'abord, puis les projets en cours, puis les idées
      projets: projets.filter((p) => p.a_la_une || p.statut !== 'termine')
        .sort((a, b) => Number(b.a_la_une) - Number(a.a_la_une) || Number(b.statut === 'en_cours') - Number(a.statut === 'en_cours')).slice(0, 6),
    };
  });

  return (
    <>
      <header className="entete heros photo-mosquee" style={{ '--photo': `url(${photoMosquee})` } as CSSProperties}>
        <p className="bismillah" lang="ar">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
        <div className="heros-salut">
          <div>
            <small>Assalamou alaykoum · {salutation()}</small>
            <h2>{moi.prenom} {moi.nom}</h2>
            <p className="entete-sous" style={{ marginTop: 2 }}>{DAHIRA.nom} · {DAHIRA.ville}</p>
          </div>
          <Logo taille={58} />
        </div>
        <div className="heros-espace" role="img" aria-label="Grande Mosquée de Touba" />
      </header>

      <nav className="raccourcis" aria-label="Raccourcis">
        <Link to="/membres" className="raccourci"><span className="raccourci-icone"><Users size={20} /></span>Membres</Link>
        <Link to="/annonces" className="raccourci"><span className="raccourci-icone"><Megaphone size={20} /></span>Annonces</Link>
        <Link to="/archives" className="raccourci"><span className="raccourci-icone"><Archive size={20} /></span>Archives</Link>
        <Link to="/documents" className="raccourci"><span className="raccourci-icone"><FileText size={20} /></span>Documents</Link>
      </nav>

      <InvitationNotifications />

      {donnees?.jOrganise.map((e) => (
        <button key={e.id} type="button" className="encadre" style={{ marginTop: 16, width: '100%', textAlign: 'left', border: 0 }} onClick={() => setAPositionner(e)}>
          <MapPinned size={18} />
          <span>
            Vous organisez <b>« {e.titre} »</b> {dateLongue(e.debut)} à {heure(e.debut)}.
            Touchez ici, puis « Je suis sur place », pour envoyer la position exacte aux membres.
          </span>
        </button>
      ))}
      <FeuillePosition evt={aPositionner} onFermer={() => setAPositionner(null)} onFait={() => { setAPositionner(null); recharger(); }} />

      {!!donnees?.aConfirmer.length && (
        <Link to="/bons" className="encadre" style={{ marginTop: 16, textDecoration: 'none', color: 'inherit' }}>
          <Wallet size={18} />
          <span>
            Le trésorier vous a remis <b>{fcfa(donnees.aConfirmer.reduce((s, b) => s + b.montant, 0))}</b>
            {donnees.aConfirmer.length > 1 ? ` (${donnees.aConfirmer.length} bons)` : ` pour « ${donnees.aConfirmer[0].motif} »`}.
            Touchez ici pour confirmer la réception.
          </span>
        </Link>
      )}

      <section className="section">
        <div className="section-titre"><h3>Annonces</h3><Link to="/annonces">Tout voir</Link></div>
        {chargement ? <Squelettes n={1} hauteur={170} /> : donnees?.annonces.length ? (
          <CarrouselAnnonces annonces={donnees.annonces} />
        ) : <div className="carte"><Vide icone={Megaphone} titre="Aucune annonce" /></div>}
      </section>

      <section className="section">
        <div className="section-titre"><h3>Prochaines dates</h3><Link to="/calendrier">Calendrier</Link></div>
        {chargement ? <Squelettes n={1} hauteur={200} /> : donnees?.prochains.length ? (
          <CarrouselEvenements evenements={donnees.prochains} />
        ) : <div className="carte"><Vide icone={CalendarX2} titre="Aucun événement prévu" /></div>}
      </section>

      {siege && <CarteSiege lieu={siege} />}

      {!!donnees?.projets.length && (
        <section className="section">
          <div className="section-titre"><h3>Projets</h3><Link to="/projets">Tout voir</Link></div>
          <CarrouselProjets projets={donnees.projets} />
        </section>
      )}

      <div className="ornement" aria-hidden="true">✦</div>
      <p className="pied">Que la paix soit sur le Dahira</p>
    </>
  );
}

/** Le siège du Dahira, avec l'itinéraire depuis la position du membre */
function CarteSiege({ lieu }: { lieu: Lieu }) {
  const [carte, setCarte] = useState(false);
  return (
    <section className="section">
      <div className="section-titre"><h3>Notre siège</h3></div>
      <div className="carte">
        <div className="ligne">
          <span className="siege-icone"><MapPin size={20} /></span>
          <div className="flex1">
            <div className="gras">{lieu.nom}</div>
            {(lieu.adresse || lieu.indications) && <div className="tres-petit muted">{lieu.adresse || lieu.indications}</div>}
          </div>
        </div>
        {aUnePosition(lieu) && (
          <div className="deux-colonnes mt12">
            <BoutonItineraire p={lieu} petit />
            <button className="btn btn-clair btn-petit" onClick={() => setCarte(true)}><IconeCarte size={15} /> Voir la carte</button>
          </div>
        )}
      </div>
      <Feuille ouvert={carte} titre={lieu.nom} onFermer={() => setCarte(false)}>
        <FicheLieu lieu={lieu} />
      </Feuille>
    </section>
  );
}
