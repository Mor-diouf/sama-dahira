import { useState } from 'react';
import { Check, Clock, MapPin, MapPinned, Megaphone, Star, User, X } from 'lucide-react';
import type { Annonce, Evenement, Projet } from '../lib/types';
import { LIBELLE_STATUT_PROJET, LIBELLE_TYPE_EVT } from '../lib/types';
import { AVEC_REPONSE } from '../lib/api';
import { dateLongue, fcfa, heure, pourcentage, relatif } from '../lib/format';
import { Barre, DatePastille } from './ui';
import { Mosquee } from './Mosquee';
import { BoutonItineraire } from './Lieu';
import { VisionneuseAffiche } from './Affiche';
import { useReferentiel } from '../lib/referentiel';
import { positionEvenement } from '../lib/carte';
import { useMoi } from '../lib/auth';

const CLASSE_TYPE = { reunion: 'badge-vert', religieux: 'badge-or', collecte: 'badge-terre', sortie: 'badge-bleu' } as const;

export function CarteEvenement({ e, onRepondre, detail, onPartagerPosition }: {
  e: Evenement; onRepondre?: (oui: boolean) => void; detail?: boolean;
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
  const [afficheOuverte, setAfficheOuverte] = useState(false);
  return (
    <article className="carte">
      {e.affiche_url && (detail ? (
        <>
          <button type="button" className="affiche-carte" onClick={() => setAfficheOuverte(true)} aria-label={`Voir l'affiche : ${e.titre}`}>
            <img src={e.affiche_url} alt="" loading="lazy" />
          </button>
          <VisionneuseAffiche url={e.affiche_url} titre={e.titre} ouvert={afficheOuverte} onFermer={() => setAfficheOuverte(false)} />
        </>
      ) : <img className="affiche-bandeau" src={e.affiche_url} alt="" loading="lazy" />)}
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
    </article>
  );
}

export function CarteAnnonce({ a, apercu }: { a: Annonce; apercu?: boolean }) {
  const [ouverte, setOuverte] = useState(!apercu);
  const longue = a.texte.length > 160;
  return (
    <article className={`carte annonce${a.important ? ' annonce-importante' : ''}${!ouverte && longue ? ' repliee' : ''}`}>
      <div className="ligne-entre">
        <div className="badges">
          {a.important ? <span className="badge badge-or"><Star size={12} /> Important</span> : <span className="badge"><Megaphone size={12} /> Annonce</span>}
        </div>
        <span className="tres-petit muted">{relatif(a.publie_le)}</span>
      </div>
      <h4>{a.titre}</h4>
      <p className="petit">{a.texte}</p>
      <div className="ligne-entre mt8">
        {a.auteur_nom ? <span className="tres-petit muted"><User size={12} style={{ verticalAlign: -2 }} /> {a.auteur_nom}</span> : <span />}
        {longue && <button className="lien" onClick={() => setOuverte(!ouverte)}>{ouverte ? 'Réduire' : 'Lire la suite'}</button>}
      </div>
    </article>
  );
}

export function CarteProjet({ p, une }: { p: Projet; une?: boolean }) {
  const reste = p.montant_collecte - p.montant_depense;
  const classeStatut = p.statut === 'en_cours' ? 'badge-vert' : p.statut === 'termine' ? 'badge-bleu' : 'badge-or';
  const [afficheOuverte, setAfficheOuverte] = useState(false);
  return (
    <article className={`carte projet${une ? ' projet-une' : ''}`}>
      {une && <Mosquee className="projet-une-deco" />}
      {p.affiche_url && (une ? <img className="affiche-bandeau" src={p.affiche_url} alt="" loading="lazy" /> : (
        <>
          <button type="button" className="affiche-carte" onClick={() => setAfficheOuverte(true)} aria-label={`Voir l'affiche : ${p.nom}`}>
            <img src={p.affiche_url} alt="" loading="lazy" />
          </button>
          <VisionneuseAffiche url={p.affiche_url} titre={p.nom} ouvert={afficheOuverte} onFermer={() => setAfficheOuverte(false)} />
        </>
      ))}
      <div className="badges">
        {une ? <span className="badge"><Star size={12} /> Projet à la une</span> : <span className={`badge ${classeStatut}`}>{LIBELLE_STATUT_PROJET[p.statut]}</span>}
      </div>
      <h4 style={{ marginTop: 8 }}>{p.nom}</h4>
      {p.description && <p className="muted petit" style={{ marginTop: 4 }}>{p.description}</p>}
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
    </article>
  );
}
