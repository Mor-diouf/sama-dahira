import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarPlus, CalendarX2, ImagePlus, Trash2, Users } from 'lucide-react';
import { api, AVEC_REPONSE } from '../../lib/api';
import { useAction, useDonnees, useToast } from '../../lib/hooks';
import { dateCourte, heure } from '../../lib/format';
import { LIBELLE_TYPE_EVT, type Evenement, type TypeEvenement } from '../../lib/types';
import { Erreur, Feuille, Squelettes, Vide } from '../../components/ui';
import { useReferentiel } from '../../lib/referentiel';

/** Valeur du choix « autre lieu » dans la liste */
const AUTRE = 'autre';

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
  const [presences, setPresences] = useState<{ evt: Evenement; liste: { nom: string; reponse: boolean }[] } | null>(null);

  async function creer(e: FormEvent) {
    e.preventDefault();
    const ok = await executer(() => api.creerEvenement({
      titre: titre.trim(), type, debut: new Date(debut).toISOString(), description: description.trim(),
      lieu_id: lieuId === AUTRE ? null : lieuId, lieu: lieuId === AUTRE ? lieu.trim() : '',
    }, affiche), 'Événement ajouté au calendrier');
    if (ok) { setTitre(''); setDebut(''); setLieu(''); setLieuId(siege?.id ?? AUTRE); setDescription(''); setAffiche(null); recharger(); }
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
        <h3 className="gras" style={{ marginBottom: 12 }}>Nouvel événement</h3>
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
            <option value={AUTRE}>Autre lieu (à écrire)</option>
          </select>
        </label>
        {lieuId === AUTRE && (
          <label className="champ"><span>Nom du lieu</span><input className="input" value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Ex. : Guédiawaye, chez la famille Ndao" /></label>
        )}
        {lieuId !== AUTRE && <p className="tres-petit muted" style={{ marginTop: -6, marginBottom: 12 }}>Les membres auront un bouton « Itinéraire » vers ce lieu.</p>}
        {lieuId === AUTRE && <p className="tres-petit muted" style={{ marginTop: -6, marginBottom: 12 }}>Pour guider les membres jusqu'à un nouveau lieu, ajoutez-le d'abord dans l'onglet « Lieux ».</p>}
        <div className="champ">
          <span>Affiche (facultatif)</span>
          <ChoixAffiche fichier={affiche} onChoisir={setAffiche} />
        </div>
        <label className="champ"><span>Description</span><textarea className="textarea" style={{ minHeight: 80 }} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        {AVEC_REPONSE.includes(type) && <p className="tres-petit muted" style={{ marginBottom: 12 }}>Les membres pourront répondre « Je viens / Je ne viens pas ».</p>}
        <button className="btn btn-bloc" disabled={enCours}><CalendarPlus size={17} /> Ajouter au calendrier</button>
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
                  <div className="tres-petit muted">{LIBELLE_TYPE_EVT[e.type]} · {dateCourte(e.debut)} à {heure(e.debut)}</div>
                </div>
                {AVEC_REPONSE.includes(e.type) && (
                  <button className="btn btn-clair btn-petit" onClick={() => voirPresences(e)} aria-label="Voir les présences"><Users size={15} /> {e.nb_oui}</button>
                )}
                <button className="btn btn-clair btn-petit" onClick={() => setAfficheDe(e)} aria-label={e.affiche ? 'Changer l\'affiche' : 'Ajouter une affiche'}><ImagePlus size={15} /></button>
                <button className="btn btn-danger btn-petit" onClick={() => supprimer(e)} aria-label="Supprimer"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        ) : <Vide icone={CalendarX2} titre="Aucun événement à venir" />}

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

/** Bouton qui ouvre la galerie du téléphone et renvoie l'image choisie */
function BoutonFichier({ onChoisir, className, disabled, children }: { onChoisir: (f: File) => void; className: string; disabled?: boolean; children: ReactNode }) {
  const toast = useToast();
  const champ = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={champ} type="file" accept="image/*" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        if (!f.type.startsWith('image/')) return toast('Choisissez une image (photo ou capture de l\'affiche).', true);
        onChoisir(f);
      }} />
      <button type="button" className={className} disabled={disabled} onClick={() => champ.current?.click()}>{children}</button>
    </>
  );
}

/** Choix de l'affiche dans le formulaire de création, avec aperçu */
function ChoixAffiche({ fichier, onChoisir }: { fichier: File | null; onChoisir: (f: File | null) => void }) {
  const [apercu, setApercu] = useState<string | null>(null);
  useEffect(() => {
    if (!fichier) return setApercu(null);
    const u = URL.createObjectURL(fichier);
    setApercu(u);
    return () => URL.revokeObjectURL(u);
  }, [fichier]);
  return (
    <div className="choix-affiche">
      {apercu && <img src={apercu} alt="Aperçu de l'affiche" />}
      <div className="flex1">
        <BoutonFichier className="btn btn-clair btn-petit" onChoisir={onChoisir}><ImagePlus size={15} /> {fichier ? 'Changer' : 'Choisir une image'}</BoutonFichier>
        {fichier && <button type="button" className="btn btn-clair btn-petit" style={{ marginLeft: 8 }} onClick={() => onChoisir(null)}>Retirer</button>}
      </div>
    </div>
  );
}
