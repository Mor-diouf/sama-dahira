import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Check, Clock, MapPin, MapPinned, Sprout, Star, User, X, type LucideIcon } from 'lucide-react';
import type { Evenement, Projet } from '../lib/types';
import { LIBELLE_STATUT_PROJET, LIBELLE_TYPE_EVT } from '../lib/types';
import { AVEC_REPONSE } from '../lib/api';
import { dateLongue, fcfa, heure, pourcentage, relatif } from '../lib/format';
import { Barre, DatePastille } from './ui';
import { Mosquee } from './Mosquee';
import { BoutonItineraire } from './Lieu';
import { AfficheOuvrable } from './Affiche';
import { Carrousel } from './Carrousel';
import { useReferentiel } from '../lib/referentiel';
import { positionEvenement } from '../lib/carte';
import { useMoi } from '../lib/auth';

const CLASSE_TYPE = { reunion: 'badge-vert', religieux: 'badge-or', collecte: 'badge-terre', sortie: 'badge-bleu' } as const;

/** Haut d'une carte : son affiche, ou un motif quand les cartes voisines du carrousel ont une affiche */
function HautDeCarte({ url, titre, motif }: { url: string | null; titre: string; motif?: boolean }) {
  if (url) return <AfficheOuvrable url={url} titre={titre} />;
  return motif ? <div className="affiche-bandeau motif-vide" aria-hidden="true"><Mosquee /></div> : null;
}

/** Texte d'une carte : un lien vers la page complète si `lien` est donné (l'affiche, elle, s'ouvre en plein écran) */
const Corps = ({ lien, children }: { lien?: string; children: ReactNode }) => (lien ? <Link to={lien} className="carte-lien">{children}</Link> : <>{children}</>);

/** Dernière carte d'un carrousel */
export function CarteToutVoir({ vers, icone: Icone, titre, texte }: { vers: string; icone: LucideIcon; titre: string; texte: string }) {
  return (
    <Link to={vers} className="carrousel-fin">
      <span className="raccourci-icone"><Icone size={22} /></span>
      <b>{titre}</b>
      <span className="tres-petit muted">{texte}</span>
    </Link>
  );
}

/** Prochaines dates de l'accueil : une par écran */
export function CarrouselEvenements({ evenements }: { evenements: Evenement[] }) {
  const motif = evenements.some((e) => e.affiche_url);
  return (
    <Carrousel nom="Prochaines dates" libelles={evenements.map((e) => e.titre)} rythme={6000}
      fin={<CarteToutVoir vers="/calendrier" icone={CalendarDays} titre="Tout le calendrier" texte="Toutes les dates du Dahira" />}>
      {evenements.map((e) => <CarteEvenement key={e.id} e={e} lien="/calendrier" motif={motif} />)}
    </Carrousel>
  );
}

/** Projets de l'accueil : un par écran */
export function CarrouselProjets({ projets }: { projets: Projet[] }) {
  const motif = projets.some((p) => p.affiche_url);
  return (
    <Carrousel nom="Projets" libelles={projets.map((p) => p.nom)} rythme={7000}
      fin={<CarteToutVoir vers="/projets" icone={Sprout} titre="Tous les projets" texte="Avancement et comptes" />}>
      {projets.map((p) => <CarteProjet key={p.id} p={p} une lien="/projets" motif={motif} />)}
    </Carrousel>
  );
}

export function CarteEvenement({ e, onRepondre, detail, lien, motif, onPartagerPosition }: {
  e: Evenement; onRepondre?: (oui: boolean) => void; detail?: boolean; lien?: string; motif?: boolean;
  /** Affiche « Partager la position » à l'organisateur et au bureau */
  onPartagerPosition?: () => void;
}) {
  const passe = new Date(e.debut).getTime() < Date.now() - 3 * 3600 * 1000;
  const avecReponse = AVEC_REPONSE.includes(e.type);
  const moi = useMoi();
  const lieu = useReferentiel().lieux.find((l) => l.id === e.lieu_id) ?? null;
  const nomLieu = e.lieu || lieu?.nom || (e.organisateur_nom ? `Chez ${e.organisateur_nom}` : null);
  const position = positionEvenement(e, lieu);
  const jeLOrganise = !!e.organisateur_id && e.organisateur_id === moi.id;
  // Le bureau peut indiquer ou corriger une position propre à l'événement (pas celle d'un lieu enregistré)
  const peutPartager = !!onPartagerPosition && (jeLOrganise || (moi.droits.publication && (!position || e.latitude != null)));
  return (
    <article className="carte">
      <HautDeCarte url={e.affiche_url} titre={e.titre} motif={motif} />
      <Corps lien={lien}>
        <div className="ligne ligne-haut">
          <DatePastille iso={e.debut} passee={passe} />
          <div className="flex1">
            <div className="badges">
              <span className={`badge ${CLASSE_TYPE[e.type]}`}>{LIBELLE_TYPE_EVT[e.type]}</span>
              {!passe && <span className="badge">{relatif(e.debut)}</span>}
            </div>
            <h4 className="gras" style={{ marginTop: 6, fontSize: '1.02rem' }}>{e.titre}</h4>
            <p className="muted petit" style={{ marginTop: 2 }}>
              <Clock size={13} style={{ verticalAlign: -2 }} /> {detail ? `${dateLongue(e.debut)} à ` : ''}{heure(e.debut)}
              {nomLieu && <> · <MapPin size={13} style={{ verticalAlign: -2 }} /> {nomLieu}</>}
            </p>
          </div>
        </div>
        {detail && e.description && <p className="muted petit mt12">{e.description}</p>}
        {detail && !passe && position && (
          <div className="ligne mt12">
            {!e.latitude && lieu?.indications && <p className="tres-petit muted flex1">{lieu.indications}</p>}
            <BoutonItineraire p={position} petit classe={`btn btn-clair${!e.latitude && lieu?.indications ? '' : ' btn-bloc'}`} />
          </div>
        )}
        {detail && !passe && !position && e.organisateur_nom && !jeLOrganise && (
          <p className="tres-petit muted mt12"><MapPinned size={13} style={{ verticalAlign: -2 }} /> {e.organisateur_nom} partagera bientôt la position exacte.</p>
        )}
        {!passe && peutPartager && (detail || (jeLOrganise && !position)) && (
          <button type="button" className={`btn btn-petit btn-bloc mt8 ${position ? 'btn-clair' : 'btn-or'}`} onClick={(ev) => { ev.preventDefault(); onPartagerPosition!(); }}>
            <MapPinned size={15} /> {position ? 'Corriger la position' : jeLOrganise ? 'Vous organisez : partager la position' : 'Indiquer la position exacte'}
          </button>
        )}
        {avecReponse && (
          <>
            {onRepondre && !passe && (
              <div className="rsvp">
                <button className={`oui${e.ma_reponse === true ? ' actif' : ''}`} onClick={() => onRepondre(true)} aria-pressed={e.ma_reponse === true}>
                  <Check size={16} /> Je viens
                </button>
                <button className={`non${e.ma_reponse === false ? ' actif' : ''}`} onClick={() => onRepondre(false)} aria-pressed={e.ma_reponse === false}>
                  <X size={16} /> Je ne viens pas
                </button>
              </div>
            )}
            <p className="tres-petit muted" style={{ marginTop: 8 }}>
              {e.nb_oui} {e.nb_oui > 1 ? 'personnes viennent' : 'personne vient'} · {e.nb_non} {e.nb_non > 1 ? 'absents' : 'absent'}
            </p>
          </>
        )}
      </Corps>
    </article>
  );
}

/** `une` : présentation de l'accueil (fond vert, sans le détail des comptes) */
export function CarteProjet({ p, une, lien, motif }: { p: Projet; une?: boolean; lien?: string; motif?: boolean }) {
  const reste = p.montant_collecte - p.montant_depense;
  const classeStatut = p.statut === 'en_cours' ? 'badge-vert' : p.statut === 'termine' ? 'badge-bleu' : 'badge-or';
  return (
    <article className={`carte projet${une ? ' projet-une' : ''}`}>
      {une && <Mosquee className="projet-une-deco" />}
      <HautDeCarte url={p.affiche_url} titre={p.nom} motif={motif} />
      <Corps lien={lien}>
        <div className="badges">
          {une && p.a_la_une ? <span className="badge"><Star size={12} /> Projet à la une</span> : <span className={`badge ${classeStatut}`}>{LIBELLE_STATUT_PROJET[p.statut]}</span>}
        </div>
        <h4 style={{ marginTop: 8 }}>{p.nom}</h4>
        {p.description && <p className={`muted petit${une ? ' deux-lignes' : ''}`} style={{ marginTop: 4 }}>{p.description}</p>}
        {p.objectif > 0 && (
          <>
            <Barre part={p.montant_collecte} total={p.objectif} />
            <div className="ligne-entre petit">
              <span><b>{fcfa(p.montant_collecte)}</b> <span className="muted">sur {fcfa(p.objectif)}</span></span>
              <b>{pourcentage(p.montant_collecte, p.objectif)} %</b>
            </div>
          </>
        )}
        {!une && (
          <div className="chiffres">
            <div className="chiffre"><span>Collecté</span><b>{fcfa(p.montant_collecte)}</b></div>
            <div className="chiffre"><span>Dépensé</span><b>{fcfa(p.montant_depense)}</b></div>
            <div className="chiffre"><span>En caisse</span><b>{fcfa(reste)}</b></div>
          </div>
        )}
        {!une && p.responsable && <p className="tres-petit muted mt12"><User size={12} style={{ verticalAlign: -2 }} /> Responsable : {p.responsable}</p>}
      </Corps>
    </article>
  );
}
