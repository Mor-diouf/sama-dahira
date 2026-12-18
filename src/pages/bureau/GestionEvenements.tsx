import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, CalendarX2, ImagePlus, MapPinned, Sparkles, Trash2, Users } from 'lucide-react';
import { api, AVEC_REPONSE } from '../../lib/api';
import { useAction, useDonnees } from '../../lib/hooks';
import { dateCourte, heure } from '../../lib/format';
import { LIBELLE_TYPE_EVT, type Evenement, type TypeEvenement } from '../../lib/types';
import { Erreur, Feuille, Squelettes, Vide } from '../../components/ui';
import { useReferentiel } from '../../lib/referentiel';
import { BoutonFichier, ChoixAffiche } from '../../components/Affiche';
import { ChoixMembre } from '../../components/ChoixMembre';
import { SaisiePosition } from '../../components/SaisiePosition';
import { FeuillePosition } from '../../components/PartagePosition';
import type { Membre } from '../../lib/types';
import type { Position } from '../../lib/carte';

/** Valeurs spéciales du choix du lieu */
const AUTRE = 'autre';
const CHEZ_MEMBRE = 'membre';

/** Prochaine date au format du champ « Date et heure » : jour de la semaine (1 = lundi) et heure « 21:00 » */
function prochaineDate(jourIso: number, h: string | null) {
  const d = new Date();
  const [hh, mm] = (h ?? '21:00').split(':').map(Number);
  d.setDate(d.getDate() + ((jourIso - (((d.getDay() + 6) % 7) + 1) + 7) % 7));
  d.setHours(hh, mm, 0, 0);
  if (d.getTime() < Date.now()) d.setDate(d.getDate() + 7);
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

export default function GestionEvenements() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.evenements());
  const { executer, enCours } = useAction();
  const [titre, setTitre] = useState('');
  const [type, setType] = useState<TypeEvenement>('reunion');
  const [debut, setDebut] = useState('');
  const { lieux } = useReferentiel();
  const siege = lieux.find((l) => l.principal) ?? lieux[0];
  const [lieuId, setLieuId] = useState<string>(siege?.id ?? AUTRE);
  const [lieu, setLieu] = useState('');
  // Lieux chargés ou ajoutés après l'ouverture : proposer le siège par défaut
  useEffect(() => { if (siege && lieuId === AUTRE && !lieu) setLieuId(siege.id); }, [siege?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [description, setDescription] = useState('');
  const [affiche, setAffiche] = useState<File | null>(null);
  const [afficheDe, setAfficheDe] = useState<Evenement | null>(null);
  const [organisateur, setOrganisateur] = useState<Membre | null>(null);
  const [membres, setMembres] = useState<Membre[] | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [aPositionner, setAPositionner] = useState<Evenement | null>(null);
  // La liste des membres n'est chargée que si l'on choisit « Chez un membre »
  useEffect(() => { if (lieuId === CHEZ_MEMBRE && !membres) api.annuaire().then(setMembres).catch(() => setMembres([])); }, [lieuId, membres]);
  const [presences, setPresences] = useState<{ evt: Evenement; liste: { nom: string; reponse: boolean }[] } | null>(null);

  async function creer(e: FormEvent) {
    e.preventDefault();
    if (lieuId === CHEZ_MEMBRE && !organisateur) return;
    const chezMembre = lieuId === CHEZ_MEMBRE;
    const ok = await executer(() => api.creerEvenement({
      titre: titre.trim(), type, debut: new Date(debut).toISOString(), description: description.trim(),
      lieu_id: lieuId === AUTRE || chezMembre ? null : lieuId, lieu: lieuId === AUTRE ? lieu.trim() : '',
      organisateur_id: chezMembre ? organisateur!.id : null, organisateur_nom: chezMembre ? `${organisateur!.prenom} ${organisateur!.nom}` : null,
      latitude: lieuId === AUTRE || chezMembre ? position?.latitude ?? null : null,
      longitude: lieuId === AUTRE || chezMembre ? position?.longitude ?? null : null,
    }, affiche), chezMembre && !position ? `Événement ajouté : ${organisateur!.prenom} est invité à partager la position` : 'Événement ajouté au calendrier');
    if (ok) {
      setTitre(''); setDebut(''); setLieu(''); setLieuId(siege?.id ?? AUTRE); setDescription(''); setAffiche(null);
      setOrganisateur(null); setPosition(null); recharger();
    }
  }

  /** Remplit le formulaire pour le Dahira de la semaine (jour et heure réglés dans Paramètres > Rappels) */
  async function preparerDahira() {
    const r = await api.reglagesNotifications().catch(() => null);
    setTitre('Dahira hebdomadaire');
    setType('religieux');
    setDebut(prochaineDate(r?.hebdo_jour ?? 5, r?.hebdo_heure ?? null));
    setLieuId(CHEZ_MEMBRE);
  }

  async function supprimer(evt: Evenement) {
    if (confirm('Supprimer cet événement ?') && await executer(() => api.supprimerEvenement(evt), 'Événement supprimé')) recharger();
  }

  async function changerAffiche(evt: Evenement, f: File | null) {
    if (!f && !confirm('Retirer l\'affiche de cet événement ?')) return;
    if (await executer(() => api.changerAfficheEvenement(evt, f), f ? 'Affiche enregistrée' : 'Affiche retirée')) { setAfficheDe(null); recharger(); }
  }

  async function voirPresences(evt: Evenement) {
    await executer(async () => setPresences({ evt, liste: await api.presencesEvenement(evt.id) }));
  }

  const aVenir = (donnees ?? []).filter((e) => new Date(e.debut).getTime() > Date.now() - 86400000);

  return (
    <>
      <form className="carte" onSubmit={creer}>
        <div className="ligne-entre" style={{ marginBottom: 12 }}>
          <h3 className="gras">Nouvel événement</h3>
          <button type="button" className="btn btn-clair btn-petit" onClick={preparerDahira}><Sparkles size={15} /> Dahira de la semaine</button>
        </div>
        <label className="champ"><span>Titre</span><input className="input" value={titre} onChange={(e) => setTitre(e.target.value)} required /></label>
        <div className="deux-colonnes">
          <label className="champ">
            <span>Type</span>
            <select className="select" value={type} onChange={(e) => setType(e.target.value as TypeEvenement)}>
              {(Object.keys(LIBELLE_TYPE_EVT) as TypeEvenement[]).map((t) => <option key={t} value={t}>{LIBELLE_TYPE_EVT[t]}</option>)}
            </select>
          </label>
          <label className="champ"><span>Date et heure</span><input className="input" type="datetime-local" value={debut} onChange={(e) => setDebut(e.target.value)} required /></label>
        </div>
        <label className="champ">
          <span>Lieu</span>
          <select className="select" value={lieuId} onChange={(e) => setLieuId(e.target.value)}>
            {lieux.map((l) => <option key={l.id} value={l.id}>{l.nom}{l.latitude == null ? ' (sans position)' : ''}</option>)}
            <option value={CHEZ_MEMBRE}>Chez un membre (il partagera sa position)</option>
            <option value={AUTRE}>Autre lieu (à écrire)</option>
          </select>
        </label>
        {lieuId === CHEZ_MEMBRE && (
          <div className="champ">
            <span>Membre qui organise</span>
            {membres ? <ChoixMembre membres={membres} choisi={organisateur?.id ?? null} onChoisir={setOrganisateur} /> : <Squelettes n={1} hauteur={46} />}
            <p className="tres-petit muted mt8">
              Il recevra une notification : sur place, il touchera « Je suis sur place » et les membres recevront l'itinéraire.
              Vous pouvez aussi indiquer la position vous-même ci-dessous.
            </p>
          </div>
        )}
        {lieuId === AUTRE && (
          <label className="champ"><span>Nom du lieu</span><input className="input" value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Ex. : Guédiawaye, chez la famille Ndao" /></label>
        )}
        {(lieuId === AUTRE || lieuId === CHEZ_MEMBRE) && (
          <details style={{ marginBottom: 12 }} open={!!position}>
            <summary className="tres-petit muted">Position exacte (facultatif)</summary>
            <div className="mt8"><SaisiePosition position={position} onPosition={setPosition} titre={titre || 'Événement'} /></div>
          </details>
        )}
        {lieuId !== AUTRE && lieuId !== CHEZ_MEMBRE && <p className="tres-petit muted" style={{ marginTop: -6, marginBottom: 12 }}>Les membres auront un bouton « Itinéraire » vers ce lieu.</p>}
        <div className="champ">
          <span>Affiche (facultatif)</span>
          <ChoixAffiche fichier={affiche} urlActuelle={null} onChoisir={setAffiche} />
        </div>
        <label className="champ"><span>Description</span><textarea className="textarea" style={{ minHeight: 80 }} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        {AVEC_REPONSE.includes(type) && <p className="tres-petit muted" style={{ marginBottom: 12 }}>Les membres pourront répondre « Je viens / Je ne viens pas ».</p>}
        <button className="btn btn-bloc" disabled={enCours || (lieuId === CHEZ_MEMBRE && !organisateur)}><CalendarPlus size={17} /> Ajouter au calendrier</button>
      </form>

      <div className="section-titre" style={{ marginTop: 22 }}><h3>À venir</h3></div>
      {chargement ? <Squelettes n={2} /> : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : aVenir.length ? (
          <div className="menu-liste">
            {aVenir.map((e) => (
              <div key={e.id} className="ligne" style={{ padding: '12px 14px', borderBottom: '1px solid var(--bordure)' }}>
                {e.affiche_url && <img className="affiche-mini" src={e.affiche_url} alt="" loading="lazy" />}
                <div className="flex1">
                  <div className="gras tronque">{e.titre}</div>
                  <div className="tres-petit muted">
                    {LIBELLE_TYPE_EVT[e.type]} · {dateCourte(e.debut)} à {heure(e.debut)}
                    {e.organisateur_nom && ` · chez ${e.organisateur_nom}${e.latitude == null ? ' (position attendue)' : ''}`}
                  </div>
                </div>
                {AVEC_REPONSE.includes(e.type) && (
                  <button className="btn btn-clair btn-petit" onClick={() => voirPresences(e)} aria-label="Voir les présences"><Users size={15} /> {e.nb_oui}</button>
                )}
                {(e.organisateur_id || e.lieu_id == null) && (
                  <button className={`btn btn-petit ${e.latitude == null ? 'btn-or' : 'btn-clair'}`} onClick={() => setAPositionner(e)} aria-label="Position exacte"><MapPinned size={15} /></button>
                )}
                <button className="btn btn-clair btn-petit" onClick={() => setAfficheDe(e)} aria-label={e.affiche ? 'Changer l\'affiche' : 'Ajouter une affiche'}><ImagePlus size={15} /></button>
                <button className="btn btn-danger btn-petit" onClick={() => supprimer(e)} aria-label="Supprimer"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : <Vide icone={CalendarX2} titre="Aucun événement à venir" />}

      <FeuillePosition evt={aPositionner} onFermer={() => setAPositionner(null)} onFait={() => { setAPositionner(null); recharger(); }} />

      <Feuille ouvert={!!afficheDe} titre="Affiche de l'événement" onFermer={() => setAfficheDe(null)}>
        {afficheDe && (
          <>
            <p className="muted petit" style={{ marginBottom: 12 }}>{afficheDe.titre} · {dateCourte(afficheDe.debut)}</p>
            {afficheDe.affiche_url
              ? <img className="affiche-entiere" src={afficheDe.affiche_url} alt={`Affiche : ${afficheDe.titre}`} />
              : <p className="petit muted">Pas encore d'affiche. Les membres la verront sur l'accueil et dans le calendrier, et pourront la partager sur WhatsApp.</p>}
            <BoutonFichier className="btn btn-bloc mt12" disabled={enCours} onChoisir={(f) => changerAffiche(afficheDe, f)}>
              <ImagePlus size={17} /> {enCours ? 'Envoi en cours…' : afficheDe.affiche ? 'Choisir une autre affiche' : 'Choisir une affiche'}
            </BoutonFichier>
            {afficheDe.affiche && <button type="button" className="btn btn-danger btn-bloc mt8" disabled={enCours} onClick={() => changerAffiche(afficheDe, null)}><Trash2 size={16} /> Retirer l'affiche</button>}
          </>
        )}
      </Feuille>

      <Feuille ouvert={!!presences} titre="Réponses" onFermer={() => setPresences(null)}>
        {presences && (
          <>
            <p className="muted petit" style={{ marginBottom: 12 }}>{presences.evt.titre} · {dateCourte(presences.evt.debut)}</p>
            {(['oui', 'non'] as const).map((r) => {
              const l = presences.liste.filter((p) => p.reponse === (r === 'oui'));
              return (
                <div key={r} style={{ marginBottom: 16 }}>
                  <h4 className="gras" style={{ marginBottom: 6 }}>{r === 'oui' ? `Viennent (${l.length})` : `Ne viennent pas (${l.length})`}</h4>
                  <p className="petit muted">{l.length ? l.map((p) => p.nom).join(', ') : '—'}</p>
                </div>
              );
            })}
          </>
        )}
      </Feuille>
    </>
  );
}

