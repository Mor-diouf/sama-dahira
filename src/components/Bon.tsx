import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, Camera, CircleCheck, CircleX, FileText, Hourglass, Lock, Paperclip, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { useMoi } from '../lib/auth';
import { useReferentiel } from '../lib/referentiel';
import { useAction, useToast } from '../lib/hooks';
import { dateCourte, dateLongue, fcfa, heure } from '../lib/format';
import { montantEnLettres } from '../lib/lettres';
import { LIBELLE_STATUT_BON, statutBon, type Decaissement, type StatutBon } from '../lib/types';

export function BadgeBon({ d }: { d: Decaissement }) {
  const s = statutBon(d);
  const map: Record<StatutBon, { c: string; I: typeof Hourglass }> = {
    a_confirmer: { c: 'badge-or', I: Hourglass },
    a_justifier: { c: 'badge-or', I: Paperclip },
    justifie: { c: 'badge-vert', I: CircleCheck },
    annule: { c: 'badge-terre', I: CircleX },
  };
  const { c, I } = map[s];
  return <span className={`badge ${c}`}><I size={12} /> {LIBELLE_STATUT_BON[s]}</span>;
}

/** Carte résumée d'un bon dans une liste */
export function CarteBon({ d, onOuvrir }: { d: Decaissement; onOuvrir: () => void }) {
  const ref = useReferentiel();
  return (
    <button className="carte carte-cliquable" style={{ width: '100%', textAlign: 'left', display: 'block' }} onClick={onOuvrir}>
      <div className="ligne-entre">
        <div className="flex1" style={{ minWidth: 0 }}>
          <div className="gras tronque">{d.motif}</div>
          <div className="tres-petit muted tronque">{d.numero} · {dateCourte(d.date_decaissement)} · {d.beneficiaire_nom}</div>
        </div>
        <b style={{ fontSize: '1.05rem', whiteSpace: 'nowrap', textDecoration: d.annule_le ? 'line-through' : undefined }}>{fcfa(d.montant)}</b>
      </div>
      <div className="badges mt8">
        <BadgeBon d={d} />
        {d.commission_id && <span className="badge badge-vert">{ref.nomCommission(d.commission_id)}</span>}
        {d.pieces.length > 0 && <span className="tres-petit muted"><Paperclip size={12} style={{ verticalAlign: -2 }} /> {d.pieces.length} facture{d.pieces.length > 1 ? 's' : ''}</span>}
      </div>
    </button>
  );
}

/** Détail d'un bon, avec les actions permises à la personne connectée */
export function FicheBon({ d, onChange, nomProjet }: { d: Decaissement; onChange: (d: Decaissement) => void; nomProjet?: (id: string | null) => string | null }) {
  const moi = useMoi();
  const ref = useReferentiel();
  const nav = useNavigate();
  const toast = useToast();
  const { executer, enCours } = useAction();
  const [cloture, setCloture] = useState(false);
  const [reliquat, setReliquat] = useState('');
  const s = statutBon(d);
  const tresorerie = moi.droits.tresorerie;
  const beneficiaire = d.beneficiaire_id === moi.id;
  const ouvert = s !== 'justifie' && s !== 'annule';

  const recharger = async () => onChange(await api.decaissement(d.id));

  async function confirmer() {
    if (!confirm(`Confirmez-vous avoir reçu ${fcfa(d.montant)} du trésorier pour « ${d.motif} » ?`)) return;
    await executer(async () => { await api.confirmerReception(d.id); await recharger(); }, 'Réception confirmée');
  }
  async function ajouterFacture(f: File | undefined) {
    if (!f) return;
    await executer(async () => { await api.ajouterPiece(d.id, f); await recharger(); }, 'Facture ajoutée');
  }
  async function voir(chemin: string) {
    try {
      window.open(await api.lienPiece(chemin), '_blank', 'noopener');
    } catch {
      toast("Impossible d'ouvrir la facture", true);
    }
  }
  async function cloturer(e: FormEvent) {
    e.preventDefault();
    const r = Number(reliquat.replace(/\s/g, '')) || 0;
    if (r > d.montant) return toast('Le reliquat ne peut pas dépasser le montant remis.', true);
    if (!d.pieces.length && !confirm("Aucune facture n'est jointe. Clôturer quand même ?")) return;
    const ok = await executer(async () => { await api.cloturerDecaissement(d.id, r); await recharger(); }, 'Bon clôturé');
    if (ok) setCloture(false);
  }
  async function rouvrir() {
    if (confirm('Rouvrir ce bon ? Le reliquat enregistré sera remis à zéro.')) await executer(async () => { await api.rouvrirDecaissement(d.id); await recharger(); }, 'Bon rouvert');
  }
  async function annuler() {
    const motif = prompt("Motif de l'annulation (le bon reste visible, marqué « Annulé ») :");
    if (motif === null) return;
    await executer(async () => { await api.annulerDecaissement(d.id, motif); await recharger(); }, 'Bon annulé');
  }

  const lignes: [string, string | null][] = [
    ['Date', dateLongue(d.date_decaissement)],
    ['Bénéficiaire', d.beneficiaire_nom],
    ['Commission', ref.nomCommission(d.commission_id)],
    ['Projet ou événement', nomProjet?.(d.projet_id) ?? null],
    ['Moyen', d.moyen],
    ['Autorisé par', d.autorise_par_nom],
    ['Remis par', `${d.cree_par_nom}, le ${dateCourte(d.cree_le)} à ${heure(d.cree_le)}`],
    ['Réception', d.beneficiaire_id ? (d.recu_confirme_le ? `Confirmée par ${d.beneficiaire_nom} le ${dateCourte(d.recu_confirme_le)} à ${heure(d.recu_confirme_le)}` : 'Pas encore confirmée par le bénéficiaire') : null],
    ['Reliquat rendu', d.justifie_le && d.reliquat ? fcfa(d.reliquat) : null],
    ['Clôturé', d.justifie_le ? `Par ${d.justifie_par_nom}, le ${dateCourte(d.justifie_le)}` : null],
    ['Annulé', d.annule_le ? `Le ${dateCourte(d.annule_le)} : ${d.annule_motif ?? ''}` : null],
  ];

  return (
    <>
      <div className="ligne-entre">
        <span className="petit gras muted">{d.numero}</span>
        <BadgeBon d={d} />
      </div>
      <p style={{ fontFamily: 'var(--police-titre)', fontSize: '1.7rem', marginTop: 6, textDecoration: d.annule_le ? 'line-through' : undefined }}>{fcfa(d.montant)}</p>
      <p className="tres-petit muted" style={{ marginBottom: 10 }}>{montantEnLettres(d.montant)}</p>
      <p className="gras">{d.motif}</p>
      <dl className="details-bon">
        {lignes.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>

      {beneficiaire && s === 'a_confirmer' && (
        <button className="btn btn-or btn-bloc mt12" disabled={enCours} onClick={confirmer}><CircleCheck size={18} /> J'ai bien reçu {fcfa(d.montant)}</button>
      )}

      <div className="separateur" />
      <h4 className="gras petit" style={{ marginBottom: 6 }}>Factures et reçus des achats</h4>
      {d.pieces.length ? d.pieces.map((p, i) => (
        <div key={p.id} className="titulaire">
          <span className="flex1 petit tronque">Facture {i + 1}<span className="tres-petit muted"> · {p.ajoute_par_nom}, {dateCourte(p.ajoute_le)}</span></span>
          <button className="btn btn-clair btn-petit" onClick={() => voir(p.chemin)}><FileText size={14} /> Voir</button>
        </div>
      )) : <p className="tres-petit muted">Aucune facture pour l'instant.</p>}
      {ouvert && (tresorerie || beneficiaire) && (
        <label className="fichier mt8">
          <Camera size={18} />
          <span>{enCours ? 'Envoi…' : 'Ajouter une photo de facture'}</span>
          <input type="file" accept="image/*,application/pdf" disabled={enCours} onChange={(e) => { ajouterFacture(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      )}

      <div className="separateur" />
      <button className="btn btn-clair btn-bloc" onClick={() => nav(`/document/bon/${d.id}`)}><FileText size={17} /> Voir et imprimer le bon</button>

      {tresorerie && ouvert && !cloture && (
        <button className="btn btn-bloc mt8" disabled={enCours} onClick={() => setCloture(true)}><Lock size={17} /> Clôturer : factures vérifiées</button>
      )}
      {cloture && (
        <form className="carte mt8" onSubmit={cloturer}>
          <label className="champ">
            <span>Reliquat rendu au trésorier (FCFA)</span>
            <input className="input" inputMode="numeric" placeholder="0" value={reliquat} onChange={(e) => setReliquat(e.target.value.replace(/[^\d\s]/g, ''))} autoFocus />
          </label>
          <p className="tres-petit muted" style={{ marginTop: -8, marginBottom: 12 }}>L'argent non dépensé et rendu revient dans la caisse.</p>
          <div className="ligne" style={{ gap: 8 }}>
            <button type="button" className="btn btn-clair btn-petit flex1" onClick={() => setCloture(false)}>Retour</button>
            <button className="btn btn-petit flex1" disabled={enCours}><Lock size={15} /> Clôturer</button>
          </div>
        </form>
      )}
      {tresorerie && s === 'justifie' && <button className="btn btn-clair btn-bloc mt8" disabled={enCours} onClick={rouvrir}><RotateCcw size={16} /> Rouvrir ce bon</button>}
      {tresorerie && !d.annule_le && <button className="btn btn-danger btn-bloc mt8" disabled={enCours} onClick={annuler}><Ban size={16} /> Annuler ce bon</button>}
    </>
  );
}
