import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, HandCoins, MessageCircle, Paperclip, ReceiptText, RotateCcw, Search, Settings2, X } from 'lucide-react';
import { api, PAR_PAGE, type PageCotisations } from '../../lib/api';
import { useMoi } from '../../lib/auth';
import { useReferentiel } from '../../lib/referentiel';
import { useAction, useDonnees, useToast } from '../../lib/hooks';
import { aujourdhuiISO, dateCourte, fcfa, relatif, sansAccents } from '../../lib/format';
import { montantPour, parMembre, retardEnEcheances, type SituationMembre } from '../../lib/cotisations';
import type { Cotisation, Membre, StatutCotisation } from '../../lib/types';
import { BadgeStatut, Erreur, Feuille, Squelettes, Vide } from '../../components/ui';
import { ChoixMembre } from '../../components/ChoixMembre';
import { NumerosOfficiels } from './GestionContenus';
import { DAHIRA } from '../../config';

type Vue = 'attente' | 'situation' | 'historique' | 'numeros';

export default function Tresorerie() {
  const moi = useMoi();
  const tresorerie = moi.droits.tresorerie;
  const [vue, setVue] = useState<Vue>('attente');
  const [paiement, setPaiement] = useState<{ membreId: string | null } | null>(null);
  const [version, setVersion] = useState(0);
  const apresPaiement = () => { setPaiement(null); setVersion((v) => v + 1); };

  return (
    <>
      {tresorerie && <button className="btn btn-or btn-bloc" onClick={() => setPaiement({ membreId: null })}><HandCoins size={18} /> Enregistrer un paiement reçu</button>}
      {!tresorerie && <div className="encadre"><ReceiptText size={18} /><span>Lecture seule : seul le trésorier confirme les cotisations et enregistre les paiements.</span></div>}
      <div className="segments mt16">
        <button className={vue === 'attente' ? 'actif' : ''} onClick={() => setVue('attente')}>À vérifier</button>
        <button className={vue === 'situation' ? 'actif' : ''} onClick={() => setVue('situation')}>Situation</button>
        <button className={vue === 'historique' ? 'actif' : ''} onClick={() => setVue('historique')}>Historique</button>
        {tresorerie && <button className={vue === 'numeros' ? 'actif' : ''} onClick={() => setVue('numeros')}>Numéros</button>}
      </div>
      <div className="mt16" key={version}>
        {vue === 'attente' && <ListeCotisations statuts={['en_attente']} />}
        {vue === 'situation' && <Situation onPaiement={tresorerie ? (id) => setPaiement({ membreId: id }) : undefined} />}
        {vue === 'historique' && <ListeCotisations statuts={['confirme', 'rejete']} />}
        {vue === 'numeros' && <Numeros />}
      </div>
      <Feuille ouvert={!!paiement} titre="Paiement reçu" onFermer={() => setPaiement(null)}>
        {paiement && <FormulairePaiement membreInitial={paiement.membreId} onFini={apresPaiement} />}
      </Feuille>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Déclarations à vérifier et historique                               */
/* ------------------------------------------------------------------ */
function ListeCotisations({ statuts }: { statuts: StatutCotisation[] }) {
  const moi = useMoi();
  const ref = useReferentiel();
  const toast = useToast();
  const [statut, setStatut] = useState<StatutCotisation>(statuts[0]);
  const [pages, setPages] = useState<PageCotisations[]>([]);
  const { chargement, erreur, recharger } = useDonnees(async () => {
    const p = await api.toutesCotisations(statut, 0);
    setPages([p]);
    return p;
  }, [statut]);
  const { executer, enCours } = useAction();
  const lignes = pages.flatMap((p) => p.lignes);
  const encore = pages[pages.length - 1]?.encore ?? false;

  async function plus() {
    await executer(async () => {
      const p = await api.toutesCotisations(statut, lignes.length);
      setPages((l) => [...l, p]);
    });
  }

  async function changer(c: Cotisation, nouveau: StatutCotisation) {
    let note: string | undefined;
    if (nouveau === 'rejete') {
      const n = prompt('Motif du rejet (visible par le membre) :', 'Paiement introuvable sur le relevé');
      if (n === null) return;
      note = n;
    }
    const messages = { confirme: 'Cotisation confirmée', rejete: 'Cotisation rejetée', en_attente: 'Remise en attente' };
    if (await executer(() => api.validerCotisation(c.id, nouveau, note), messages[nouveau])) recharger();
  }

  async function voirRecu(path: string) {
    try {
      window.open(await api.lienRecu(path), '_blank', 'noopener');
    } catch {
      toast("Impossible d'ouvrir le reçu", true);
    }
  }

  const objet = (c: Cotisation) => ref.types.find((t) => t.id === c.type_id)?.nom ?? c.projet_nom ?? 'Don / cotisation générale';

  return (
    <>
      {statuts.length > 1 && (
        <div className="segments" style={{ marginBottom: 12 }}>
          {statuts.map((s) => <button key={s} className={statut === s ? 'actif' : ''} onClick={() => setStatut(s)}>{s === 'confirme' ? 'Confirmées' : 'Rejetées'}</button>)}
        </div>
      )}
      {statut === 'en_attente' && (
        <div className="encadre" style={{ marginBottom: 12 }}>
          <ReceiptText size={18} />
          <span>Comparez chaque déclaration avec le relevé Wave ou Orange Money avant de confirmer. Seules les cotisations confirmées comptent.</span>
        </div>
      )}
      {chargement ? <Squelettes n={3} hauteur={130} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : (
          <div className="pile">
            {lignes.length ? lignes.map((c) => (
              <article key={c.id} className="carte">
                <div className="ligne-entre">
                  <div className="flex1">
                    <div className="gras tronque">{c.membre_nom}</div>
                    <div className="tres-petit muted">Enregistré {relatif(c.created_at).toLowerCase()}</div>
                  </div>
                  <b style={{ fontSize: '1.1rem' }}>{fcfa(c.montant)}</b>
                </div>
                <p className="petit muted mt8">{objet(c)} · payé le {dateCourte(c.date_paiement)}{c.moyen ? ` · ${c.moyen}` : ''}</p>
                {c.reference && <p className="tres-petit muted">Référence : <b>{c.reference}</b></p>}
                {c.note && <p className="tres-petit muted">Note : {c.note}</p>}
                <div className="ligne-entre mt12">
                  <BadgeStatut statut={c.statut} />
                  {c.recu_path && <button className="lien" onClick={() => voirRecu(c.recu_path!)}><Paperclip size={13} style={{ verticalAlign: -2 }} /> Voir le reçu</button>}
                </div>
                {c.confirme_par_nom && c.statut !== 'en_attente' && (
                  <p className="tres-petit muted mt8">
                    Par {c.confirme_par_nom}{c.confirme_le ? `, ${dateCourte(c.confirme_le)}` : ''}
                    {c.statut === 'confirme' && <> · <Link className="lien" to={`/document/recu/${c.id}`}>Reçu {c.numero_recu ?? ''}</Link></>}
                  </p>
                )}
                {moi.droits.tresorerie && (
                  <div className="ligne mt12" style={{ gap: 8 }}>
                    {c.statut === 'en_attente' ? (
                      <>
                        <button className="btn btn-petit flex1" disabled={enCours} onClick={() => changer(c, 'confirme')}><Check size={16} /> Confirmer</button>
                        <button className="btn btn-danger btn-petit flex1" disabled={enCours} onClick={() => changer(c, 'rejete')}><X size={16} /> Rejeter</button>
                      </>
                    ) : (
                      <button className="btn btn-clair btn-petit" disabled={enCours} onClick={() => changer(c, 'en_attente')}><RotateCcw size={15} /> Remettre en attente</button>
                    )}
                  </div>
                )}
              </article>
            )) : <Vide icone={ReceiptText} titre={statut === 'en_attente' ? 'Rien à vérifier' : 'Aucune cotisation'} texte={statut === 'en_attente' ? 'Toutes les déclarations ont été traitées.' : undefined} />}
            {encore && <button className="btn btn-clair btn-bloc" disabled={enCours} onClick={plus}>Afficher les {PAR_PAGE} suivantes</button>}
          </div>
        )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Situation : qui est à jour, qui est en retard                       */
/* ------------------------------------------------------------------ */
type FiltreSituation = 'retard' | 'ajour' | 'tous';

function Situation({ onPaiement }: { onPaiement?: (membreId: string) => void }) {
  const ref = useReferentiel();
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const [lignes, annuaire] = await Promise.all([api.situation(), api.annuaire()]);
    return { membres: parMembre(lignes), annuaire: new Map(annuaire.map((m) => [m.id, m])) };
  });
  const [filtre, setFiltre] = useState<FiltreSituation>('retard');
  const [q, setQ] = useState('');
  const [commission, setCommission] = useState('');
  const [detail, setDetail] = useState<SituationMembre | null>(null);

  const tous = donnees?.membres ?? [];
  const liste = useMemo(() => {
    const t = sansAccents(q.trim());
    return tous.filter((s) => (filtre === 'tous' || (filtre === 'retard' ? s.reste > 0 : s.reste === 0))
      && (!commission || (commission === 'aucune' ? !s.commission_id : s.commission_id === commission))
      && (!t || sansAccents(s.nom).includes(t)))
      .sort((a, b) => (filtre === 'retard' ? b.reste - a.reste : 0) || a.nom.localeCompare(b.nom));
  }, [tous, filtre, q, commission]);

  if (!ref.types.some((t) => t.actif)) {
    return <Vide icone={Settings2} titre="Aucune règle de cotisation active" texte="Un responsable avec le droit « Paramètres » doit régler et activer les cotisations (Bureau > Paramètres > Cotisations)." />;
  }
  if (chargement) return <Squelettes n={5} hauteur={56} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;

  const enRetard = tous.filter((s) => s.reste > 0);
  const totalReste = enRetard.reduce((a, s) => a + s.reste, 0);

  function exporter() {
    const types = ref.types.filter((t) => t.actif);
    const entete = ['Membre', 'Commission', ...types.flatMap((t) => [`${t.nom} : dû`, `${t.nom} : payé`]), 'Reste à payer', 'En attente de vérification'];
    const lignes = tous.map((s) => [
      s.nom, ref.nomCommission(s.commission_id) ?? '',
      ...types.flatMap((t) => { const l = s.lignes.find((x) => x.type_id === t.id); return [l?.du ?? 0, l?.paye ?? 0]; }),
      s.reste, s.en_attente,
    ]);
    const csv = [entete, ...lignes].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `situation-cotisations-${aujourdhuiISO()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const telephone = detail ? donnees!.annuaire.get(detail.membre_id)?.telephone : null;
  const rappel = detail && telephone
    ? `https://wa.me/${telephone}?text=${encodeURIComponent(`Assalamou alaykoum ${donnees!.annuaire.get(detail.membre_id)?.prenom ?? ''}. Petit rappel du ${DAHIRA.nom} : il vous reste ${fcfa(detail.reste)} de cotisations à régler. Jërëjëf !`)}`
    : null;

  return (
    <>
      <div className="stats">
        <div className="stat"><span>En retard</span><b>{enRetard.length} / {tous.length}</b></div>
        <div className="stat"><span>Reste à encaisser</span><b>{fcfa(totalReste)}</b></div>
      </div>
      <div className="recherche mt12">
        <Search size={18} />
        <input className="input" type="search" placeholder="Rechercher un membre…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher un membre" />
      </div>
      {ref.commissions.length > 0 && (
        <select className="select mt8" value={commission} onChange={(e) => setCommission(e.target.value)} aria-label="Filtrer par commission">
          <option value="">Toutes les commissions</option>
          {ref.commissions.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          <option value="aucune">Sans commission</option>
        </select>
      )}
      <div className="segments mt8">
        <button className={filtre === 'retard' ? 'actif' : ''} onClick={() => setFiltre('retard')}>En retard</button>
        <button className={filtre === 'ajour' ? 'actif' : ''} onClick={() => setFiltre('ajour')}>À jour</button>
        <button className={filtre === 'tous' ? 'actif' : ''} onClick={() => setFiltre('tous')}>Tous</button>
      </div>
      <div className="mt12">
        {liste.length ? (
          <div className="liste-membres">
            {liste.map((s) => (
              <button key={s.membre_id} className="situation-ligne" onClick={() => setDetail(s)}>
                <div className="flex1" style={{ minWidth: 0 }}>
                  <div className="gras tronque">{s.nom}</div>
                  <div className="tres-petit muted tronque">{ref.nomCommission(s.commission_id) ?? 'Sans commission'}{s.en_attente > 0 ? ` · ${fcfa(s.en_attente)} à vérifier` : ''}</div>
                </div>
                {s.reste > 0 ? <span className="montant-retard">− {fcfa(s.reste)}</span> : <span className="montant-ok">À jour</span>}
              </button>
            ))}
          </div>
        ) : <Vide icone={ReceiptText} titre={filtre === 'retard' ? 'Personne en retard' : 'Aucun membre'} />}
      </div>
      <button className="btn btn-clair btn-bloc mt12" onClick={exporter}><Download size={17} /> Télécharger pour Excel</button>

      <Feuille ouvert={!!detail} titre={detail?.nom ?? ''} onFermer={() => setDetail(null)}>
        {detail && (
          <>
            {detail.lignes.map((l) => {
              const t = ref.types.find((x) => x.id === l.type_id);
              if (!t) return null;
              const reste = Math.max(0, l.du - l.paye);
              return (
                <div key={l.type_id} className="carte">
                  <div className="ligne-entre">
                    <b className="flex1">{t.nom}</b>
                    {reste > 0 ? <span className="montant-retard">− {fcfa(reste)}</span> : <span className="montant-ok">À jour</span>}
                  </div>
                  <p className="tres-petit muted mt8">
                    {l.montant_unitaire > 0 ? `${fcfa(l.montant_unitaire)} × ${l.nb_echeances} échéance${l.nb_echeances > 1 ? 's' : ''} = ${fcfa(l.du)} dû` : 'Dispensé'}
                    {' · '}{fcfa(l.paye)} payé{l.paye > l.du ? ` (avance de ${fcfa(l.paye - l.du)})` : ''}
                  </p>
                  {retardEnEcheances(l, t.frequence) && <p className="tres-petit muted">Retard : {retardEnEcheances(l, t.frequence)}</p>}
                  {l.en_attente > 0 && <p className="tres-petit muted">{fcfa(l.en_attente)} déclaré, en attente de vérification</p>}
                </div>
              );
            })}
            {onPaiement && <button className="btn btn-or btn-bloc mt12" onClick={() => { setDetail(null); onPaiement(detail.membre_id); }}><HandCoins size={18} /> Enregistrer un paiement</button>}
            {rappel && detail.reste > 0 && <a className="btn btn-clair btn-bloc mt8" href={rappel} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Envoyer un rappel WhatsApp</a>}
          </>
        )}
      </Feuille>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Paiement reçu en main propre                                        */
/* ------------------------------------------------------------------ */
function FormulairePaiement({ membreInitial, onFini }: { membreInitial: string | null; onFini: () => void }) {
  const ref = useReferentiel();
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const [membres, projets, numeros] = await Promise.all([api.annuaire(), api.projets(), api.infosCotisation()]);
    return { membres, projets: projets.filter((p) => p.statut !== 'termine'), moyens: [...new Set(numeros.map((n) => n.operateur))] };
  });
  const { executer, enCours } = useAction();
  const typesActifs = ref.types.filter((t) => t.actif);
  const [membre, setMembre] = useState<string | null>(membreInitial);
  const [objet, setObjet] = useState(typesActifs[0] ? `t:${typesActifs[0].id}` : '');
  const [montant, setMontant] = useState('');
  const [date, setDate] = useState(aujourdhuiISO());
  const [moyen, setMoyen] = useState('Espèces');
  const [note, setNote] = useState('');

  const choisi = donnees?.membres.find((m) => m.id === membre) ?? null;
  // Montant proposé : celui de la règle pour la catégorie du membre
  function proposer(o: string, m: Membre | null) {
    const t = o.startsWith('t:') ? ref.types.find((x) => x.id === o.slice(2)) : null;
    if (t && m) setMontant(String(montantPour(t, m)));
  }

  async function valider(e: FormEvent) {
    e.preventDefault();
    const m = Number(montant.replace(/\s/g, ''));
    if (!membre || !m) return;
    const ok = await executer(() => api.enregistrerPaiement({
      membre_id: membre, montant: m, date_paiement: date,
      type_id: objet.startsWith('t:') ? objet.slice(2) : null, projet_id: objet.startsWith('p:') ? objet.slice(2) : null,
      moyen, reference: null, note: note.trim() || null,
    }), 'Paiement enregistré et confirmé');
    if (ok) onFini();
  }

  if (chargement) return <Squelettes n={3} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;

  return (
    <form onSubmit={valider}>
      <p className="petit gras" style={{ marginBottom: 8 }}>Membre</p>
      <ChoixMembre membres={donnees!.membres} choisi={membre} onChoisir={(m) => { setMembre(m.id); proposer(objet, m); }} detail={(m) => ref.nomCommission(m.commission_id)} />
      <label className="champ">
        <span>Pour</span>
        <select className="select" value={objet} onChange={(e) => { setObjet(e.target.value); proposer(e.target.value, choisi); }}>
          {typesActifs.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.nom}</option>)}
          {donnees!.projets.map((p) => <option key={p.id} value={`p:${p.id}`}>Projet : {p.nom}</option>)}
          <option value="">Don / cotisation générale</option>
        </select>
      </label>
      <div className="deux-colonnes">
        <label className="champ"><span>Montant reçu (FCFA)</span><input className="input" inputMode="numeric" value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d\s]/g, ''))} required /></label>
        <label className="champ"><span>Date</span><input className="input" type="date" value={date} max={aujourdhuiISO()} onChange={(e) => setDate(e.target.value)} required /></label>
      </div>
      <label className="champ">
        <span>Moyen</span>
        <select className="select" value={moyen} onChange={(e) => setMoyen(e.target.value)}>
          <option>Espèces</option>
          {donnees!.moyens.filter((x) => x !== 'Espèces').map((x) => <option key={x}>{x}</option>)}
        </select>
      </label>
      <label className="champ"><span>Note (facultatif)</span><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : 4 vendredis de novembre" /></label>
      <p className="tres-petit muted" style={{ marginBottom: 12 }}>Astuce : pour plusieurs échéances (par exemple 4 vendredis), saisissez le total en une seule fois.</p>
      <button className="btn btn-or btn-bloc" disabled={enCours || !membre}><Check size={18} /> Enregistrer le paiement</button>
    </form>
  );
}

function Numeros() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.infosCotisation());
  if (chargement) return <Squelettes n={2} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;
  return <NumerosOfficiels numeros={donnees!} onChange={recharger} />;
}
