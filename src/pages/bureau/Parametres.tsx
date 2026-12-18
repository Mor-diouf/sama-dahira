import { useMemo, useState, type FormEvent } from 'react';
import { Briefcase, History, Pencil, Plus, Save, Settings2, Trash2, UserMinus, UserPlus, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth, useMoi } from '../../lib/auth';
import { useReferentiel } from '../../lib/referentiel';
import { useAction, useDonnees } from '../../lib/hooks';
import { aujourdhuiISO, dateCourte, fcfa } from '../../lib/format';
import {
  LIBELLE_DROIT, LIBELLE_FREQUENCE, LIBELLE_RESPONSABILITE, droitsDuPoste,
  type Categorie, type Commission, type Droit, type Frequence, type MembreGestion, type Poste, type TypeCotisation,
} from '../../lib/types';
import { Erreur, Feuille, Squelettes, Vide } from '../../components/ui';
import { ChoixMembre } from '../../components/ChoixMembre';
import ReglagesRappels from './ReglagesRappels';

type Section = 'bureau' | 'commissions' | 'cotisations' | 'rappels' | 'historique';
const DROITS: Droit[] = ['membres', 'publication', 'finances', 'tresorerie', 'parametres'];
const COLONNE: Record<Droit, keyof Poste> = {
  membres: 'droit_membres', publication: 'droit_publication', finances: 'droit_finances', tresorerie: 'droit_tresorerie', parametres: 'droit_parametres',
};

/** Réglages de l'organisation : réservé au droit « Paramètres » */
export default function Parametres() {
  const ref = useReferentiel();
  const { donnees, chargement, erreur, recharger, setDonnees } = useDonnees(async () => {
    const [membres, numeros] = await Promise.all([api.membresGestion(), api.infosCotisation()]);
    return { membres, numeros };
  });
  const [section, setSection] = useState<Section>('bureau');

  if (chargement || !ref.pret) return <Squelettes n={4} hauteur={90} />;
  if (erreur || ref.erreur) return <Erreur message={(erreur ?? ref.erreur)!} onReessayer={() => { recharger(); ref.recharger(); }} />;

  const membres = donnees!.membres.filter((m) => m.actif);
  const remplacer = (m: MembreGestion) => setDonnees((d) => d && { ...d, membres: d.membres.map((x) => (x.id === m.id ? m : x)) });

  return (
    <>
      <Demarrage membres={membres} numeros={donnees!.numeros.length} />
      <div className="segments segments-grille mt16">
        <button className={section === 'bureau' ? 'actif' : ''} onClick={() => setSection('bureau')}>Bureau</button>
        <button className={section === 'commissions' ? 'actif' : ''} onClick={() => setSection('commissions')}>Commissions</button>
        <button className={section === 'cotisations' ? 'actif' : ''} onClick={() => setSection('cotisations')}>Cotisations</button>
        <button className={section === 'rappels' ? 'actif' : ''} onClick={() => setSection('rappels')}>Rappels</button>
        <button className={section === 'historique' ? 'actif' : ''} onClick={() => setSection('historique')}>Historique</button>
      </div>
      <div className="mt16">
        {section === 'bureau' && <SectionBureau membres={membres} onMembre={remplacer} />}
        {section === 'commissions' && <SectionCommissions membres={membres} onChange={recharger} />}
        {section === 'cotisations' && <SectionCotisations />}
        {section === 'rappels' && <ReglagesRappels />}
        {section === 'historique' && <SectionHistorique />}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Guide de démarrage                                                  */
/* ------------------------------------------------------------------ */
function Demarrage({ membres, numeros }: { membres: MembreGestion[]; numeros: number }) {
  const ref = useReferentiel();
  const etapes = [
    { fait: ref.postes.length > 0, titre: 'Créer les postes du bureau', texte: 'Président, Secrétaire général, Trésorier… et les droits de chacun (section Bureau).' },
    { fait: membres.filter((m) => m.poste_id).length >= 2, titre: 'Nommer les membres du bureau', texte: 'Ajoutez-les d\'abord dans l\'onglet Membres, puis nommez-les ici.' },
    { fait: ref.commissions.length > 0, titre: 'Créer les commissions', texte: 'Puis choisissez un dirigeant 🎩 et un adjoint sur la fiche des membres.' },
    { fait: ref.types.some((t) => t.actif), titre: 'Régler et activer les cotisations', texte: 'Montant, fréquence, date de départ (section Cotisations).' },
    { fait: numeros > 0, titre: 'Indiquer les numéros de paiement', texte: 'Onglet Cotisations > Numéros (réservé au trésorier).' },
    { fait: ref.lieux.some((l) => l.principal && l.latitude != null), titre: 'Indiquer la position du siège', texte: 'Onglet Lieux : les membres pourront s\'y rendre avec Google Maps.' },
    { fait: membres.some((m) => !m.poste_id), titre: 'Ajouter les membres', texte: 'Onglet Membres. Les dirigeants de commission peuvent ajouter les leurs.' },
  ];
  const restant = etapes.filter((e) => !e.fait).length;
  if (!restant) return null;
  return (
    <div className="carte">
      <h3 className="gras" style={{ marginBottom: 4 }}><Settings2 size={17} style={{ verticalAlign: -3 }} /> Mise en route</h3>
      <p className="tres-petit muted" style={{ marginBottom: 8 }}>Encore {restant} étape{restant > 1 ? 's' : ''} pour que le Dahira utilise pleinement l'application.</p>
      {etapes.map((e, i) => (
        <div key={i} className={`etape-demarrage${e.fait ? ' fait' : ''}`}>
          <span className="pastille">{e.fait ? '✓' : i + 1}</span>
          <div><div className="gras petit">{e.titre}</div>{!e.fait && <div className="tres-petit muted">{e.texte}</div>}</div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bureau : postes, droits et nominations                              */
/* ------------------------------------------------------------------ */
function SectionBureau({ membres, onMembre }: { membres: MembreGestion[]; onMembre: (m: MembreGestion) => void }) {
  const moi = useMoi();
  const { rafraichir } = useAuth();
  const ref = useReferentiel();
  const { executer, enCours } = useAction();
  const [edition, setEdition] = useState<Partial<Poste> | null>(null);
  const [nomination, setNomination] = useState<Poste | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);

  async function enregistrer(p: Omit<Poste, 'id'> & { id?: string }) {
    const ok = await executer(() => api.enregistrerPoste(p), p.id ? 'Poste modifié' : 'Poste créé');
    if (ok) {
      setEdition(null);
      await ref.recharger();
      if (p.id === moi.poste_id) await rafraichir();
    }
  }
  async function supprimer(p: Poste) {
    if (!confirm(`Supprimer le poste « ${p.nom} » ?`)) return;
    if (await executer(() => api.supprimerPoste(p.id), 'Poste supprimé')) { setEdition(null); ref.recharger(); }
  }
  async function nommer(m: MembreGestion, poste: Poste | null) {
    const ancien = ref.nomPoste(m.poste_id);
    if (poste && ancien && !confirm(`${m.prenom} ${m.nom} est actuellement ${ancien}. Le nommer ${poste.nom} lui retire ce poste. Continuer ?`)) return;
    if (!poste && !confirm(`Retirer le poste « ${ancien} » à ${m.prenom} ${m.nom} ? Il ou elle redevient membre simple.`)) return;
    const ok = await executer(async () => onMembre(await api.nommer(m.id, poste?.id ?? null)), poste ? `${m.prenom} ${m.nom} : ${poste.nom}` : 'Poste retiré');
    if (ok) { setNomination(null); setChoisi(null); }
  }

  return (
    <>
      <div className="encadre"><Briefcase size={18} /><span>Chaque poste donne des droits dans l'application. Pour <b>changer de bureau</b>, nommez les nouveaux responsables : l'historique garde la trace des anciens.</span></div>
      <button className="btn btn-or btn-bloc mt12" onClick={() => setEdition({ nom: '', description: '', ordre: (ref.postes[ref.postes.length - 1]?.ordre ?? 0) + 1 })}><Plus size={18} /> Nouveau poste</button>
      <div className="pile mt12">
        {ref.postes.map((p) => {
          const titulaires = membres.filter((m) => m.poste_id === p.id);
          const d = droitsDuPoste(p);
          return (
            <article key={p.id} className="carte">
              <div className="ligne-entre">
                <h3 className="gras flex1">{p.nom}</h3>
                <button className="bouton-icone" onClick={() => setEdition(p)} aria-label={`Modifier le poste ${p.nom}`}><Pencil size={17} /></button>
              </div>
              {p.description && <p className="tres-petit muted">{p.description}</p>}
              <div className="droits">
                {DROITS.filter((x) => d[x]).map((x) => <span key={x} className="badge badge-vert">{LIBELLE_DROIT[x].titre}</span>)}
                {!DROITS.some((x) => d[x]) && <span className="badge badge-terre">Aucun droit</span>}
              </div>
              <div className="mt12">
                {titulaires.map((m) => (
                  <div key={m.id} className="titulaire">
                    <span className="flex1 petit gras tronque">{m.prenom} {m.nom}{m.id === moi.id && <span className="muted"> (vous)</span>}</span>
                    {m.id !== moi.id && <button className="btn btn-clair btn-petit" disabled={enCours} onClick={() => nommer(m, null)} aria-label={`Retirer le poste à ${m.prenom} ${m.nom}`}><UserMinus size={15} /></button>}
                  </div>
                ))}
                {!titulaires.length && <p className="tres-petit muted">Personne n'occupe ce poste.</p>}
              </div>
              <button className="btn btn-clair btn-petit mt8" onClick={() => { setChoisi(null); setNomination(p); }}><UserPlus size={15} /> Nommer quelqu'un</button>
            </article>
          );
        })}
        {!ref.postes.length && <Vide icone={Briefcase} titre="Aucun poste" texte="Créez le premier poste avec le bouton ci-dessus." />}
      </div>

      <Feuille ouvert={!!edition} titre={edition?.id ? 'Modifier le poste' : 'Nouveau poste'} onFermer={() => setEdition(null)}>
        {edition && <FormulairePoste key={edition.id ?? 'nouveau'} initial={edition} enCours={enCours} onValider={enregistrer} onSupprimer={edition.id ? () => supprimer(edition as Poste) : undefined} />}
      </Feuille>

      <Feuille ouvert={!!nomination} titre={`Nommer : ${nomination?.nom ?? ''}`} onFermer={() => setNomination(null)}>
        {nomination && (
          <>
            <p className="petit muted" style={{ marginBottom: 12 }}>Choisissez le membre. S'il n'est pas dans la liste, ajoutez-le d'abord dans l'onglet Membres.</p>
            <ChoixMembre
              membres={membres.filter((m) => m.id !== moi.id && m.poste_id !== nomination.id)}
              choisi={choisi}
              onChoisir={(m) => setChoisi(m.id)}
              detail={(m) => ref.nomPoste(m.poste_id) ?? ref.nomCommission(m.commission_id)}
            />
            <button className="btn btn-or btn-bloc" disabled={!choisi || enCours} onClick={() => nommer(membres.find((m) => m.id === choisi)!, nomination)}>
              <UserPlus size={18} /> Nommer {nomination.nom}
            </button>
            <p className="tres-petit muted mt8">Vous ne pouvez pas changer votre propre poste : un autre responsable doit le faire.</p>
          </>
        )}
      </Feuille>
    </>
  );
}

function FormulairePoste({ initial, enCours, onValider, onSupprimer }: {
  initial: Partial<Poste>;
  enCours: boolean;
  onValider: (p: Omit<Poste, 'id'> & { id?: string }) => void;
  onSupprimer?: () => void;
}) {
  const [f, setF] = useState({
    id: initial.id, nom: initial.nom ?? '', description: initial.description ?? '', ordre: initial.ordre ?? 0,
    droit_membres: !!initial.droit_membres, droit_publication: !!initial.droit_publication, droit_finances: !!initial.droit_finances,
    droit_tresorerie: !!initial.droit_tresorerie, droit_parametres: !!initial.droit_parametres,
  });
  const valider = (e: FormEvent) => { e.preventDefault(); onValider({ ...f, nom: f.nom.trim() }); };
  return (
    <form onSubmit={valider}>
      <label className="champ"><span>Nom du poste</span><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder="Ex. : Secrétaire général" required /></label>
      <label className="champ"><span>Rôle (facultatif)</span><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Ce que fait cette personne" /></label>
      <label className="champ"><span>Ordre d'affichage</span><input className="input" type="number" value={f.ordre} onChange={(e) => setF({ ...f, ordre: Number(e.target.value) })} /></label>
      <p className="petit gras" style={{ marginBottom: 8 }}>Ce que ce poste peut faire dans l'application</p>
      {DROITS.map((d) => (
        <label key={d} className="case" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" checked={f[COLONNE[d]] as boolean} onChange={(e) => setF({ ...f, [COLONNE[d]]: e.target.checked })} />
          <span><span className="petit">{LIBELLE_DROIT[d].titre}</span><br /><span className="tres-petit muted" style={{ fontWeight: 400 }}>{LIBELLE_DROIT[d].texte}</span></span>
        </label>
      ))}
      <button className="btn btn-or btn-bloc" disabled={enCours}><Save size={17} /> Enregistrer</button>
      {onSupprimer && <button type="button" className="btn btn-danger btn-bloc mt8" disabled={enCours} onClick={onSupprimer}><Trash2 size={16} /> Supprimer ce poste</button>}
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Commissions                                                         */
/* ------------------------------------------------------------------ */
function SectionCommissions({ membres, onChange }: { membres: MembreGestion[]; onChange: () => void }) {
  const ref = useReferentiel();
  const { executer, enCours } = useAction();
  const [edition, setEdition] = useState<Partial<Commission> | null>(null);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!edition) return;
    const c = { id: edition.id, nom: (edition.nom ?? '').trim(), description: edition.description ?? null, ordre: edition.ordre ?? 0 };
    if (await executer(() => api.enregistrerCommission(c), c.id ? 'Commission modifiée' : 'Commission créée')) { setEdition(null); ref.recharger(); }
  }
  async function supprimer(c: Commission) {
    const n = membres.filter((m) => m.commission_id === c.id).length;
    if (!confirm(`Supprimer la commission « ${c.nom} » ?${n ? ` Ses ${n} membres n'auront plus de commission.` : ''}`)) return;
    if (await executer(() => api.supprimerCommission(c.id), 'Commission supprimée')) { setEdition(null); ref.recharger(); onChange(); }
  }

  return (
    <>
      <p className="petit muted">Le dirigeant 🎩 et l'adjoint se choisissent sur la fiche du membre (onglet Membres). Ils peuvent ensuite ajouter et gérer les membres de leur commission.</p>
      <button className="btn btn-or btn-bloc mt12" onClick={() => setEdition({ nom: '', description: '', ordre: (ref.commissions[ref.commissions.length - 1]?.ordre ?? 0) + 1 })}><Plus size={18} /> Nouvelle commission</button>
      <div className="pile mt12">
        {ref.commissions.map((c) => {
          const siens = membres.filter((m) => m.commission_id === c.id);
          const responsables = siens.filter((m) => m.responsabilite);
          return (
            <article key={c.id} className="carte">
              <div className="ligne-entre">
                <div className="flex1">
                  <h3 className="gras">{c.nom}</h3>
                  <p className="tres-petit muted"><Users size={12} style={{ verticalAlign: -1 }} /> {siens.length} membre{siens.length > 1 ? 's' : ''}{c.description ? ` · ${c.description}` : ''}</p>
                </div>
                <button className="bouton-icone" onClick={() => setEdition(c)} aria-label={`Modifier la commission ${c.nom}`}><Pencil size={17} /></button>
              </div>
              <div className="badges mt8">
                {responsables.map((m) => <span key={m.id} className="badge badge-vert">{LIBELLE_RESPONSABILITE[m.responsabilite!]} : {m.prenom} {m.nom}</span>)}
                {!responsables.length && <span className="tres-petit muted">Pas encore de dirigeant.</span>}
              </div>
            </article>
          );
        })}
        {!ref.commissions.length && <Vide icone={Users} titre="Aucune commission" texte="Créez la première avec le bouton ci-dessus." />}
      </div>

      <Feuille ouvert={!!edition} titre={edition?.id ? 'Modifier la commission' : 'Nouvelle commission'} onFermer={() => setEdition(null)}>
        {edition && (
          <form onSubmit={enregistrer}>
            <label className="champ"><span>Nom</span><input className="input" value={edition.nom ?? ''} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} required /></label>
            <label className="champ"><span>Rôle de la commission (facultatif)</span><input className="input" value={edition.description ?? ''} onChange={(e) => setEdition({ ...edition, description: e.target.value })} placeholder="Ex. : son et qualité sonore" /></label>
            <label className="champ"><span>Ordre d'affichage</span><input className="input" type="number" value={edition.ordre ?? 0} onChange={(e) => setEdition({ ...edition, ordre: Number(e.target.value) })} /></label>
            <button className="btn btn-or btn-bloc" disabled={enCours}><Save size={17} /> Enregistrer</button>
            {edition.id && <button type="button" className="btn btn-danger btn-bloc mt8" disabled={enCours} onClick={() => supprimer(edition as Commission)}><Trash2 size={16} /> Supprimer cette commission</button>}
          </form>
        )}
      </Feuille>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Cotisations : règles et catégories                                  */
/* ------------------------------------------------------------------ */
const AIDE_DEBUT: Record<Frequence, string> = {
  hebdomadaire: 'Date de la première échéance : son jour de la semaine (vendredi, par exemple) sera celui de chaque échéance.',
  mensuelle: 'Date de la première échéance : le même jour revient chaque mois.',
  annuelle: 'Date de la première échéance : la même date revient chaque année.',
  adhesion: "Seuls les membres inscrits à partir de cette date la doivent (une seule fois).",
};

function SectionCotisations() {
  const ref = useReferentiel();
  const { executer, enCours } = useAction();
  const [edition, setEdition] = useState<Partial<TypeCotisation> | null>(null);

  async function enregistrer(t: Omit<TypeCotisation, 'id'> & { id?: string }) {
    if (await executer(() => api.enregistrerTypeCotisation(t), t.id ? 'Règle modifiée' : 'Règle créée')) { setEdition(null); ref.recharger(); }
  }
  async function supprimer(t: TypeCotisation) {
    if (!confirm(`Supprimer la règle « ${t.nom} » ?`)) return;
    if (await executer(() => api.supprimerTypeCotisation(t.id), 'Règle supprimée')) { setEdition(null); ref.recharger(); }
  }

  return (
    <>
      <p className="petit muted">L'application calcule pour chaque membre ce qu'il doit depuis son adhésion, le compare à ce qu'il a payé, et indique qui est à jour ou en retard.</p>
      <button className="btn btn-or btn-bloc mt12" onClick={() => setEdition({ nom: '', montant: 0, frequence: 'mensuelle', debut: aujourdhuiISO(), actif: true, montants_categorie: {}, ordre: (ref.types[ref.types.length - 1]?.ordre ?? 0) + 1 })}>
        <Plus size={18} /> Nouvelle cotisation
      </button>
      <div className="pile mt12">
        {ref.types.map((t) => (
          <article key={t.id} className="carte">
            <div className="ligne-entre">
              <div className="flex1">
                <h3 className="gras">{t.nom}</h3>
                <p className="petit">{fcfa(t.montant)} · {LIBELLE_FREQUENCE[t.frequence].toLowerCase()}</p>
                <p className="tres-petit muted">Depuis le {dateCourte(t.debut)}{t.fin ? ` jusqu'au ${dateCourte(t.fin)}` : ''}</p>
              </div>
              <button className="bouton-icone" onClick={() => setEdition(t)} aria-label={`Modifier ${t.nom}`}><Pencil size={17} /></button>
            </div>
            <div className="badges mt8">
              <span className={`badge ${t.actif ? 'badge-vert' : 'badge-terre'}`}>{t.actif ? 'Active' : 'Désactivée'}</span>
              {Object.entries(t.montants_categorie).map(([id, m]) => ref.nomCategorie(id) && <span key={id} className="badge badge-or">{ref.nomCategorie(id)} : {fcfa(m)}</span>)}
            </div>
          </article>
        ))}
        {!ref.types.length && <Vide icone={Settings2} titre="Aucune règle de cotisation" />}
      </div>

      <Categories />

      <Feuille ouvert={!!edition} titre={edition?.id ? 'Modifier la cotisation' : 'Nouvelle cotisation'} onFermer={() => setEdition(null)}>
        {edition && <FormulaireType key={edition.id ?? 'nouveau'} initial={edition} categories={ref.categories} enCours={enCours} onValider={enregistrer} onSupprimer={edition.id ? () => supprimer(edition as TypeCotisation) : undefined} />}
      </Feuille>
    </>
  );
}

function FormulaireType({ initial, categories, enCours, onValider, onSupprimer }: {
  initial: Partial<TypeCotisation>;
  categories: Categorie[];
  enCours: boolean;
  onValider: (t: Omit<TypeCotisation, 'id'> & { id?: string }) => void;
  onSupprimer?: () => void;
}) {
  const [f, setF] = useState({
    nom: initial.nom ?? '', description: initial.description ?? '', montant: String(initial.montant ?? ''), frequence: initial.frequence ?? 'mensuelle' as Frequence,
    debut: initial.debut ?? aujourdhuiISO(), fin: initial.fin ?? '', actif: initial.actif ?? true, ordre: initial.ordre ?? 0,
  });
  const [parCategorie, setParCategorie] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(initial.montants_categorie ?? {}).map(([k, v]) => [k, String(v)])));

  function valider(e: FormEvent) {
    e.preventDefault();
    const montants_categorie: Record<string, number> = {};
    for (const c of categories) {
      const v = (parCategorie[c.id] ?? '').replace(/\s/g, '');
      if (v !== '') montants_categorie[c.id] = Number(v);
    }
    onValider({
      id: initial.id, nom: f.nom.trim(), description: f.description || null, montant: Number(f.montant.replace(/\s/g, '')) || 0,
      frequence: f.frequence, debut: f.debut, fin: f.fin || null, actif: f.actif, ordre: f.ordre, montants_categorie,
    });
  }

  return (
    <form onSubmit={valider}>
      <label className="champ"><span>Nom</span><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder="Ex. : Cotisation du vendredi" required /></label>
      <div className="deux-colonnes">
        <label className="champ"><span>Montant (FCFA)</span><input className="input" inputMode="numeric" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value.replace(/[^\d\s]/g, '') })} required /></label>
        <label className="champ">
          <span>Fréquence</span>
          <select className="select" value={f.frequence} onChange={(e) => setF({ ...f, frequence: e.target.value as Frequence })}>
            {(Object.keys(LIBELLE_FREQUENCE) as Frequence[]).map((x) => <option key={x} value={x}>{LIBELLE_FREQUENCE[x]}</option>)}
          </select>
        </label>
      </div>
      <div className="deux-colonnes">
        <label className="champ"><span>{f.frequence === 'adhesion' ? 'À partir du' : 'Première échéance'}</span><input className="input" type="date" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} required /></label>
        {f.frequence !== 'adhesion' && <label className="champ"><span>Fin (facultatif)</span><input className="input" type="date" value={f.fin} onChange={(e) => setF({ ...f, fin: e.target.value })} /></label>}
      </div>
      <p className="tres-petit muted" style={{ marginTop: -8, marginBottom: 14 }}>{AIDE_DEBUT[f.frequence]}</p>

      {categories.length > 0 && (
        <>
          <p className="petit gras" style={{ marginBottom: 4 }}>Montant selon la catégorie (facultatif)</p>
          <p className="tres-petit muted" style={{ marginBottom: 8 }}>Laissez vide pour appliquer le montant ci-dessus. Mettez 0 pour dispenser une catégorie.</p>
          <div className="deux-colonnes">
            {categories.map((c) => (
              <label key={c.id} className="champ"><span>{c.nom}</span>
                <input className="input" inputMode="numeric" placeholder={f.montant || '0'} value={parCategorie[c.id] ?? ''} onChange={(e) => setParCategorie({ ...parCategorie, [c.id]: e.target.value.replace(/[^\d\s]/g, '') })} />
              </label>
            ))}
          </div>
        </>
      )}
      <label className="champ"><span>Précision (facultatif)</span><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <label className="case">
        <input type="checkbox" checked={f.actif} onChange={(e) => setF({ ...f, actif: e.target.checked })} />
        <span className="petit">Active : compte dans le calcul « à jour / en retard » et apparaît dans « Cotiser »</span>
      </label>
      <button className="btn btn-or btn-bloc" disabled={enCours}><Save size={17} /> Enregistrer</button>
      {onSupprimer && <button type="button" className="btn btn-danger btn-bloc mt8" disabled={enCours} onClick={onSupprimer}><Trash2 size={16} /> Supprimer cette règle</button>}
    </form>
  );
}

function Categories() {
  const ref = useReferentiel();
  const { executer, enCours } = useAction();
  const [nouvelle, setNouvelle] = useState('');

  async function ajouter(e: FormEvent) {
    e.preventDefault();
    const nom = nouvelle.trim();
    if (nom && await executer(() => api.enregistrerCategorie({ nom, ordre: (ref.categories[ref.categories.length - 1]?.ordre ?? 0) + 1 }), 'Catégorie ajoutée')) { setNouvelle(''); ref.recharger(); }
  }
  async function renommer(c: Categorie) {
    const nom = prompt('Nouveau nom de la catégorie :', c.nom)?.trim();
    if (nom && nom !== c.nom && await executer(() => api.enregistrerCategorie({ ...c, nom }), 'Catégorie renommée')) ref.recharger();
  }
  async function supprimer(c: Categorie) {
    if (confirm(`Supprimer la catégorie « ${c.nom} » ? Les membres concernés n'auront plus de catégorie.`) && await executer(() => api.supprimerCategorie(c.id), 'Catégorie supprimée')) ref.recharger();
  }

  return (
    <section className="section carte">
      <h3 className="gras" style={{ marginBottom: 4 }}>Catégories de membres</h3>
      <p className="tres-petit muted" style={{ marginBottom: 10 }}>Pour un montant différent selon le membre (homme, femme, enfant, étudiant…). La catégorie se choisit sur la fiche du membre.</p>
      {ref.categories.map((c) => (
        <div key={c.id} className="titulaire">
          <span className="flex1 petit gras">{c.nom}</span>
          <button className="btn btn-clair btn-petit" onClick={() => renommer(c)} aria-label={`Renommer ${c.nom}`}><Pencil size={14} /></button>
          <button className="btn btn-danger btn-petit" onClick={() => supprimer(c)} aria-label={`Supprimer ${c.nom}`}><Trash2 size={14} /></button>
        </div>
      ))}
      <form className="ligne mt8" style={{ gap: 8 }} onSubmit={ajouter}>
        <input className="input flex1" placeholder="Nouvelle catégorie" value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} />
        <button className="btn btn-petit" disabled={enCours || !nouvelle.trim()}><Plus size={16} /> Ajouter</button>
      </form>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Historique des postes                                               */
/* ------------------------------------------------------------------ */
function SectionHistorique() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.historiquePostes());
  const [actuels, anciens] = useMemo(() => {
    const l = donnees ?? [];
    return [l.filter((h) => !h.fin), l.filter((h) => h.fin)];
  }, [donnees]);

  if (chargement) return <Squelettes n={3} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;
  if (!donnees!.length) return <Vide icone={History} titre="Aucun historique" texte="Chaque nomination sera enregistrée ici." />;

  const ligne = (h: (typeof actuels)[number]) => (
    <div key={h.id} className="titulaire">
      <div className="flex1">
        <div className="petit gras">{h.membre_nom}</div>
        <div className="tres-petit muted">{h.poste_nom} · {h.fin ? `du ${dateCourte(h.debut)} au ${dateCourte(h.fin)}` : `depuis le ${dateCourte(h.debut)}`}</div>
      </div>
    </div>
  );
  return (
    <>
      <section className="carte"><h3 className="gras" style={{ marginBottom: 6 }}>Bureau actuel</h3>{actuels.length ? actuels.map(ligne) : <p className="tres-petit muted">Aucun poste occupé.</p>}</section>
      {anciens.length > 0 && <section className="carte"><h3 className="gras" style={{ marginBottom: 6 }}>Anciens responsables</h3>{anciens.map(ligne)}</section>}
    </>
  );
}
