import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Banknote, Check, PiggyBank, Plus, Wallet, X } from 'lucide-react';
import { api, PAR_PAGE, type NouveauDecaissement } from '../../lib/api';
import { useMoi } from '../../lib/auth';
import { useReferentiel } from '../../lib/referentiel';
import { useAction, useDonnees } from '../../lib/hooks';
import { aujourdhuiISO, dateCourte, fcfa } from '../../lib/format';
import { statutBon, type Decaissement, type LigneJournal } from '../../lib/types';
import { Erreur, Feuille, Squelettes, Vide } from '../../components/ui';
import { ChoixMembre } from '../../components/ChoixMembre';
import { CarteBon, FicheBon } from '../../components/Bon';

type Vue = 'bons' | 'journal';
type FiltreBons = 'en_cours' | 'justifies' | 'annules';

export default function Caisse() {
  const moi = useMoi();
  const tresorerie = moi.droits.tresorerie;
  const { donnees, chargement, erreur, recharger, setDonnees } = useDonnees(async () => {
    const [solde, bons, projets] = await Promise.all([api.soldeCaisse(), api.decaissements(), api.projets()]);
    return { solde, bons, projets };
  });
  const [vue, setVue] = useState<Vue>('bons');
  const [filtre, setFiltre] = useState<FiltreBons>('en_cours');
  const [ouvert, setOuvert] = useState<Decaissement | null>(null);
  const [nouveau, setNouveau] = useState(false);
  const [entree, setEntree] = useState(false);
  const [versionJournal, setVersionJournal] = useState(0);

  const bons = useMemo(() => (donnees?.bons ?? []).filter((d) => {
    const s = statutBon(d);
    return filtre === 'en_cours' ? s === 'a_confirmer' || s === 'a_justifier' : filtre === 'justifies' ? s === 'justifie' : s === 'annule';
  }), [donnees, filtre]);
  const nomProjet = (id: string | null) => donnees?.projets.find((p) => p.id === id)?.nom ?? null;

  async function actualiser() {
    await recharger();
    setVersionJournal((v) => v + 1);
  }
  function majBon(d: Decaissement) {
    setOuvert(d);
    setDonnees((x) => x && { ...x, bons: x.bons.map((b) => (b.id === d.id ? d : b)) });
    api.soldeCaisse().then((solde) => setDonnees((x) => x && { ...x, solde })).catch(() => {});
  }

  if (chargement) return <Squelettes n={3} hauteur={110} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;
  const s = donnees!.solde;

  return (
    <>
      <div className="carte carte-solde">
        <span className="tres-petit">Solde de la caisse</span>
        <b>{fcfa(s.solde)}</b>
        <span className="tres-petit">Ce qui doit se trouver chez le trésorier : espèces, Wave et Orange Money.</span>
      </div>
      <div className="stats mt12">
        <div className="stat"><span>Entrées</span><b>{fcfa(s.total_cotisations + s.total_autres + s.total_reliquats)}</b></div>
        <div className="stat"><span>Sorties</span><b>{fcfa(s.total_decaisse)}</b></div>
      </div>
      {s.bons_a_justifier > 0 && (
        <div className="encadre mt12"><Banknote size={18} /><span><b>{s.bons_a_justifier} bon{s.bons_a_justifier > 1 ? 's' : ''}</b> en attente de factures, pour {fcfa(s.montant_a_justifier)}.</span></div>
      )}

      {tresorerie && (
        <div className="deux-colonnes mt12">
          <button className="btn btn-or" onClick={() => setNouveau(true)}><ArrowUpRight size={18} /> Décaisser</button>
          <button className="btn btn-clair" onClick={() => setEntree(true)}><ArrowDownLeft size={18} /> Autre entrée</button>
        </div>
      )}

      <div className="segments mt16">
        <button className={vue === 'bons' ? 'actif' : ''} onClick={() => setVue('bons')}>Bons de décaissement</button>
        <button className={vue === 'journal' ? 'actif' : ''} onClick={() => setVue('journal')}>Journal de caisse</button>
      </div>

      {vue === 'bons' && (
        <>
          <div className="segments mt8">
            <button className={filtre === 'en_cours' ? 'actif' : ''} onClick={() => setFiltre('en_cours')}>En cours</button>
            <button className={filtre === 'justifies' ? 'actif' : ''} onClick={() => setFiltre('justifies')}>Justifiés</button>
            <button className={filtre === 'annules' ? 'actif' : ''} onClick={() => setFiltre('annules')}>Annulés</button>
          </div>
          <div className="pile mt12">
            {bons.length ? bons.map((d) => <CarteBon key={d.id} d={d} onOuvrir={() => setOuvert(d)} />)
              : <Vide icone={Wallet} titre={filtre === 'en_cours' ? 'Aucun bon en cours' : 'Aucun bon'} texte={filtre === 'en_cours' ? 'Tous les décaissements sont justifiés.' : undefined} />}
          </div>
        </>
      )}
      {vue === 'journal' && <Journal key={versionJournal} onChange={actualiser} />}

      <Feuille ouvert={!!ouvert} titre="Bon de décaissement" onFermer={() => setOuvert(null)}>
        {ouvert && <FicheBon d={ouvert} onChange={majBon} nomProjet={nomProjet} />}
      </Feuille>
      <Feuille ouvert={nouveau} titre="Nouveau décaissement" onFermer={() => setNouveau(false)}>
        {nouveau && (
          <FormulaireDecaissement
            projets={donnees!.projets.filter((p) => p.statut !== 'termine').map((p) => ({ id: p.id, nom: p.nom }))}
            onCree={async (id) => {
              setNouveau(false);
              await actualiser();
              setOuvert(await api.decaissement(id));
            }}
          />
        )}
      </Feuille>
      <Feuille ouvert={entree} titre="Autre entrée d'argent" onFermer={() => setEntree(false)}>
        {entree && <FormulaireEntree onFini={async () => { setEntree(false); await actualiser(); }} />}
      </Feuille>
    </>
  );
}

/* ------------------------------------------------------------------ */
function Journal({ onChange }: { onChange: () => void }) {
  const moi = useMoi();
  const [pages, setPages] = useState<LigneJournal[][]>([]);
  const [encore, setEncore] = useState(false);
  const { chargement, erreur, recharger } = useDonnees(async () => {
    const r = await api.journalCaisse(0);
    setPages([r.lignes]);
    setEncore(r.encore);
    return r;
  });
  const { executer, enCours } = useAction();
  const lignes = pages.flat();

  async function plus() {
    await executer(async () => {
      const r = await api.journalCaisse(lignes.length);
      setPages((p) => [...p, r.lignes]);
      setEncore(r.encore);
    });
  }
  async function annuler(l: LigneJournal) {
    if (l.reference_id && confirm(`Annuler l'entrée « ${l.libelle} » de ${fcfa(l.montant)} ?`)) {
      if (await executer(() => api.annulerEntree(l.reference_id!), 'Entrée annulée')) onChange();
    }
  }

  if (chargement) return <div className="mt12"><Squelettes n={4} hauteur={50} /></div>;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;
  if (!lignes.length) return <Vide icone={PiggyBank} titre="Aucun mouvement" />;

  return (
    <div className="liste-membres mt12">
      {lignes.map((l, i) => {
        const sortie = l.nature === 'decaissement';
        return (
          <div key={`${l.reference_id ?? l.jour}-${l.nature}-${i}`} className="situation-ligne">
            <span className={`pastille-sens ${sortie ? 'sortie' : ''}`}>{sortie ? <ArrowUpRight size={15} /> : <ArrowDownLeft size={15} />}</span>
            <div className="flex1" style={{ minWidth: 0 }}>
              <div className="petit gras tronque">{l.libelle}</div>
              <div className="tres-petit muted">{dateCourte(l.jour)}</div>
            </div>
            <span className={sortie ? 'montant-retard' : 'montant-ok'}>{sortie ? '−' : '+'} {fcfa(l.montant)}</span>
            {l.nature === 'entree' && moi.droits.tresorerie && (
              <button className="bouton-icone" disabled={enCours} onClick={() => annuler(l)} aria-label="Annuler cette entrée"><X size={15} /></button>
            )}
          </div>
        );
      })}
      {encore && <button className="btn btn-clair btn-bloc" disabled={enCours} onClick={plus}>Afficher les {PAR_PAGE} suivants</button>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
function FormulaireDecaissement({ projets, onCree }: { projets: { id: string; nom: string }[]; onCree: (id: string) => void }) {
  const ref = useReferentiel();
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const [membres, numeros] = await Promise.all([api.annuaire(), api.infosCotisation()]);
    return { membres, moyens: [...new Set(numeros.map((n) => n.operateur))] };
  });
  const { executer, enCours } = useAction();
  const [exterieur, setExterieur] = useState(false);
  const [f, setF] = useState<NouveauDecaissement>({
    montant: 0, date: aujourdhuiISO(), motif: '', beneficiaire_id: null, beneficiaire_nom: '', commission_id: null, projet_id: null, moyen: 'Espèces', autorise_par: '',
  });
  const [montant, setMontant] = useState('');

  // Personnes qui peuvent autoriser une dépense : bureau, dirigeants et adjoints (réponse 24 du questionnaire)
  const responsables = useMemo(() => (donnees?.membres ?? []).filter((m) => m.poste_id || m.responsabilite)
    .map((m) => `${m.prenom} ${m.nom}${m.poste_id ? `, ${ref.nomPoste(m.poste_id)}` : `, ${m.responsabilite === 'adjoint' ? 'adjoint' : 'dirigeant'} ${ref.nomCommission(m.commission_id) ?? ''}`}`), [donnees, ref]);

  async function valider(e: FormEvent) {
    e.preventDefault();
    const m = Number(montant.replace(/\s/g, ''));
    if (!m) return;
    if (!exterieur && !f.beneficiaire_id) return;
    let id = '';
    const ok = await executer(async () => {
      id = await api.creerDecaissement({ ...f, montant: m, beneficiaire_id: exterieur ? null : f.beneficiaire_id, beneficiaire_nom: exterieur ? f.beneficiaire_nom : '', autorise_par: f.autorise_par || null });
    }, 'Bon de décaissement créé');
    if (ok) onCree(id);
  }

  if (chargement) return <Squelettes n={3} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;

  return (
    <form onSubmit={valider}>
      <div className="segments" style={{ marginBottom: 12 }}>
        <button type="button" className={!exterieur ? 'actif' : ''} onClick={() => setExterieur(false)}>Un membre</button>
        <button type="button" className={exterieur ? 'actif' : ''} onClick={() => setExterieur(true)}>Hors du Dahira</button>
      </div>
      {exterieur ? (
        <label className="champ"><span>Remis à</span><input className="input" value={f.beneficiaire_nom} onChange={(e) => setF({ ...f, beneficiaire_nom: e.target.value })} placeholder="Ex. : Comité de construction de la mosquée" required /></label>
      ) : (
        <ChoixMembre
          membres={donnees!.membres}
          choisi={f.beneficiaire_id}
          onChoisir={(m) => setF({ ...f, beneficiaire_id: m.id, commission_id: m.commission_id ?? f.commission_id })}
          detail={(m) => [m.responsabilite ? (m.responsabilite === 'adjoint' ? 'Adjoint' : '🎩 Dirigeant') : null, ref.nomCommission(m.commission_id)].filter(Boolean).join(' · ') || null}
        />
      )}
      <label className="champ"><span>Motif</span><input className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder="Ex. : Café et berndé du Grand Magal" required /></label>
      <div className="deux-colonnes">
        <label className="champ"><span>Montant (FCFA)</span><input className="input" inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d\s]/g, ''))} required /></label>
        <label className="champ"><span>Date</span><input className="input" type="date" value={f.date} max={aujourdhuiISO()} onChange={(e) => setF({ ...f, date: e.target.value })} required /></label>
      </div>
      <div className="deux-colonnes">
        <label className="champ">
          <span>Commission</span>
          <select className="select" value={f.commission_id ?? ''} onChange={(e) => setF({ ...f, commission_id: e.target.value || null })}>
            <option value="">Aucune</option>
            {ref.commissions.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
        </label>
        <label className="champ">
          <span>Moyen</span>
          <select className="select" value={f.moyen ?? ''} onChange={(e) => setF({ ...f, moyen: e.target.value })}>
            <option>Espèces</option>
            {donnees!.moyens.filter((x) => x !== 'Espèces').map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      {projets.length > 0 && (
        <label className="champ">
          <span>Projet ou événement (facultatif)</span>
          <select className="select" value={f.projet_id ?? ''} onChange={(e) => setF({ ...f, projet_id: e.target.value || null })}>
            <option value="">Aucun : dépense de la caisse générale</option>
            {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
          </select>
        </label>
      )}
      <label className="champ">
        <span>Autorisé par</span>
        <input className="input" list="liste-responsables" value={f.autorise_par ?? ''} onChange={(e) => setF({ ...f, autorise_par: e.target.value })} placeholder="Secrétaire général ou dirigeant de la commission" />
      </label>
      <datalist id="liste-responsables">{responsables.map((r) => <option key={r} value={r} />)}</datalist>
      <p className="tres-petit muted" style={{ marginBottom: 12 }}>
        Un bon numéroté est créé. {exterieur ? "Joignez ensuite le reçu remis par le bénéficiaire." : "Le bénéficiaire confirme la réception depuis son téléphone, puis ajoute les photos des factures."}
      </p>
      <button className="btn btn-or btn-bloc" disabled={enCours || (!exterieur && !f.beneficiaire_id)}><Check size={18} /> Créer le bon de décaissement</button>
    </form>
  );
}

function FormulaireEntree({ onFini }: { onFini: () => void }) {
  const { executer, enCours } = useAction();
  const [montant, setMontant] = useState('');
  const [date, setDate] = useState(aujourdhuiISO());
  const [motif, setMotif] = useState('');
  const MOTIFS = ['Solde de départ de la caisse', 'Don extérieur', 'Vente', 'Remboursement'];

  async function valider(e: FormEvent) {
    e.preventDefault();
    const m = Number(montant.replace(/\s/g, ''));
    if (m && await executer(() => api.ajouterEntree({ montant: m, date, motif }), 'Entrée enregistrée')) onFini();
  }
  return (
    <form onSubmit={valider}>
      <p className="petit muted" style={{ marginBottom: 12 }}>Pour l'argent qui n'est pas une cotisation de membre. Les cotisations confirmées et les reliquats rendus sont comptés automatiquement.</p>
      <label className="champ"><span>Motif</span><input className="input" list="motifs-entree" value={motif} onChange={(e) => setMotif(e.target.value)} required /></label>
      <datalist id="motifs-entree">{MOTIFS.map((x) => <option key={x} value={x} />)}</datalist>
      <div className="deux-colonnes">
        <label className="champ"><span>Montant (FCFA)</span><input className="input" inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d\s]/g, ''))} required /></label>
        <label className="champ"><span>Date</span><input className="input" type="date" value={date} max={aujourdhuiISO()} onChange={(e) => setDate(e.target.value)} required /></label>
      </div>
      <p className="tres-petit muted" style={{ marginBottom: 12 }}>Astuce : à la mise en route, enregistrez ici le « Solde de départ de la caisse », c'est-à-dire l'argent que le trésorier détient déjà.</p>
      <button className="btn btn-or btn-bloc" disabled={enCours}><Plus size={18} /> Enregistrer l'entrée</button>
    </form>
  );
}
