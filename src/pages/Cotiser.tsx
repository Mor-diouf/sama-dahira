import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, CircleCheck, Copy, ExternalLink, HandCoins, Info, Paperclip, ReceiptText, Smartphone, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useMoi } from '../lib/auth';
import { useReferentiel } from '../lib/referentiel';
import { montantPour, parMembre, retardEnEcheances } from '../lib/cotisations';
import { useAction, useDonnees, useToast } from '../lib/hooks';
import { aujourdhuiISO, dateCourte, fcfa, telephoneLisible } from '../lib/format';
import { garderBrouillon, lienAvecMontant, lireBrouillon, oublierBrouillon } from '../lib/paiement';
import { BadgeStatut, EnTete, Erreur, Feuille, Squelettes, Vide } from '../components/ui';

const MONTANTS = [1000, 2000, 5000, 10000, 25000];
const TAILLE_MAX = 5 * 1024 * 1024;

export default function Cotiser() {
  const toast = useToast();
  const moi = useMoi();
  const ref = useReferentiel();
  const typesActifs = ref.types.filter((t) => t.actif);
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const [numeros, projets, miennes, situation] = await Promise.all([api.infosCotisation(), api.projets(), api.mesCotisations(), api.situation(moi.id)]);
    return { numeros, projets: projets.filter((p) => p.statut !== 'termine'), miennes, situation: parMembre(situation)[0] ?? null };
  });
  const [copie, setCopie] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const { executer, enCours } = useAction();

  const [montant, setMontant] = useState('');
  const [date, setDate] = useState(aujourdhuiISO());
  const [objet, setObjet] = useState('');
  const [moyen, setMoyen] = useState('');
  const [reference, setReference] = useState('');
  const [fichier, setFichier] = useState<File | null>(null);
  /** Le membre est parti payer dans Wave : on l'invite ensuite à envoyer sa déclaration */
  const [parti, setParti] = useState(false);
  const champReference = useRef<HTMLInputElement>(null);

  // Lien de paiement du moyen choisi (le premier numéro de cet opérateur qui en a un)
  const lienDuMoyen = donnees?.numeros.find((n) => n.operateur === moyen && n.lien_paiement)?.lien_paiement ?? null;
  const montantNombre = Number(montant.replace(/\s/g, ''));

  // Retour de Wave alors que le téléphone avait fermé l'application : on rouvre la déclaration
  const repris = useRef(false);
  useEffect(() => {
    if (!donnees || repris.current) return;
    repris.current = true;
    const b = lireBrouillon();
    if (!b) return;
    setMontant(b.montant); setObjet(b.objet); setMoyen(b.moyen); setDate(b.date);
    setReference(''); setFichier(null); setParti(true); setOuvert(true);
    toast(`Paiement ${b.moyen} terminé ? Envoyez maintenant votre déclaration.`);
  }, [donnees, toast]);

  async function copier(numero: string) {
    try {
      await navigator.clipboard.writeText(telephoneLisible(numero).replace(/\s/g, ''));
      setCopie(numero);
      toast('Numéro copié');
      setTimeout(() => setCopie(null), 2000);
    } catch {
      toast('Copie impossible : notez le numéro à la main.', true);
    }
  }

  function ouvrir(operateur?: string) {
    // Par défaut : la première cotisation en retard, sinon le projet à la une
    const retard = donnees?.situation?.lignes.find((l) => l.du > l.paye);
    const une = donnees?.projets.find((p) => p.a_la_une);
    const o = retard ? `t:${retard.type_id}` : typesActifs[0] ? `t:${typesActifs[0].id}` : une ? `p:${une.id}` : '';
    setObjet(o); proposer(o);
    setDate(aujourdhuiISO());
    setMoyen(operateur ?? donnees?.numeros[0]?.operateur ?? ''); setReference(''); setFichier(null); setParti(false);
    setOuvert(true);
  }

  function proposer(o: string) {
    const t = o.startsWith('t:') ? ref.types.find((x) => x.id === o.slice(2)) : null;
    if (!t) return setMontant('');
    const l = donnees?.situation?.lignes.find((x) => x.type_id === t.id);
    const reste = l ? Math.max(0, l.du - l.paye - l.en_attente) : 0;
    setMontant(String(reste || montantPour(t, moi)));
  }

  /** Ouvre Wave avec le montant déjà rempli, et garde le formulaire pour le retour */
  function payer(e: MouseEvent) {
    if (!montantNombre || montantNombre <= 0) {
      e.preventDefault();
      return toast('Indiquez d\'abord le montant.', true);
    }
    garderBrouillon({ montant, objet, moyen, date });
    setParti(true);
    // Au retour dans l'application, le champ de la référence est prêt
    setTimeout(() => champReference.current?.scrollIntoView({ block: 'center' }), 600);
  }

  async function declarer(e: FormEvent) {
    e.preventDefault();
    const m = Number(montant.replace(/\s/g, ''));
    if (!m || m <= 0) return toast('Indiquez un montant valide.', true);
    if (fichier && fichier.size > TAILLE_MAX) return toast('La capture dépasse 5 Mo.', true);
    const ok = await executer(
      () => api.declarerCotisation({
        montant: m, date_paiement: date, type_id: objet.startsWith('t:') ? objet.slice(2) : null, projet_id: objet.startsWith('p:') ? objet.slice(2) : null,
        moyen: moyen || null, reference: reference.trim() || null, fichier,
      }),
      'Merci ! Votre cotisation est en attente de confirmation.',
    );
    if (ok) { oublierBrouillon(); setParti(false); setOuvert(false); recharger(); }
  }

  async function annuler(id: string) {
    if (!confirm('Annuler cette déclaration ?')) return;
    if (await executer(() => api.annulerDeclaration(id), 'Déclaration annulée')) recharger();
  }

  const totalConfirme = (donnees?.miennes ?? []).filter((c) => c.statut === 'confirme').reduce((s, c) => s + c.montant, 0);

  return (
    <>
      <EnTete titre="Cotiser" sousTitre="Participez aux projets du Dahira" />
      {chargement ? <Squelettes n={2} hauteur={170} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : (
          <>
            {donnees!.situation && (
              <section className="carte" style={{ marginBottom: 14 }}>
                <div className="ligne-entre">
                  <h3 className="gras">Ma situation</h3>
                  {donnees!.situation.reste > 0
                    ? <span className="montant-retard">Reste {fcfa(donnees!.situation.reste)}</span>
                    : <span className="montant-ok"><CircleCheck size={16} style={{ verticalAlign: -3 }} /> À jour</span>}
                </div>
                {donnees!.situation.lignes.map((l) => {
                  const t = ref.types.find((x) => x.id === l.type_id);
                  if (!t || (l.du === 0 && l.paye === 0)) return null;
                  const reste = Math.max(0, l.du - l.paye);
                  return (
                    <div key={l.type_id} className="titulaire">
                      <div className="flex1">
                        <div className="petit gras">{t.nom}</div>
                        <div className="tres-petit muted">
                          {fcfa(l.paye)} payé sur {fcfa(l.du)}{retardEnEcheances(l, t.frequence) ? ` · ${retardEnEcheances(l, t.frequence)} de retard` : ''}
                          {l.en_attente > 0 ? ` · ${fcfa(l.en_attente)} en vérification` : ''}
                        </div>
                      </div>
                      {reste > 0 ? <span className="montant-retard">− {fcfa(reste)}</span> : <span className="montant-ok">✓</span>}
                    </div>
                  );
                })}
              </section>
            )}
            <div className="pile">
              {donnees!.numeros.map((n) => (
                <div key={n.id} className="carte numero-carte">
                  <div className="operateur">{n.operateur}</div>
                  <div className="numero">{telephoneLisible(n.numero)}</div>
                  <div className="titulaire">Titulaire : {n.titulaire}</div>
                  <div className="actions-paiement">
                    {n.lien_paiement && (
                      <button className="btn btn-or btn-petit" onClick={() => ouvrir(n.operateur)}>
                        <Smartphone size={16} /> Payer avec {n.operateur}
                      </button>
                    )}
                    <button className="btn btn-verre btn-petit" onClick={() => copier(n.numero)}>
                      {copie === n.numero ? <><Check size={16} /> Copié</> : <><Copy size={16} /> Copier le numéro</>}
                    </button>
                  </div>
                </div>
              ))}
              {!donnees!.numeros.length && <div className="carte"><Vide icone={Info} titre="Numéros bientôt disponibles" texte="Le trésorier n'a pas encore publié les numéros officiels." /></div>}
            </div>

            <section className="section carte">
              <h3 className="gras" style={{ marginBottom: 6 }}>Comment ça marche</h3>
              <ol className="etapes">
                {donnees!.numeros.some((n) => n.lien_paiement) ? (
                  <>
                    <li>Appuyez sur « Payer avec {donnees!.numeros.find((n) => n.lien_paiement)!.operateur} », choisissez ce que vous payez : l'application de paiement s'ouvre avec le montant.</li>
                    <li>Revenez ici et envoyez la déclaration (ou appuyez sur « J'ai cotisé » si vous avez payé autrement).</li>
                  </>
                ) : (
                  <>
                    <li>Envoyez votre cotisation sur un des numéros officiels ci-dessus.</li>
                    <li>Appuyez sur « J'ai cotisé » et indiquez le montant et ce que vous payez.</li>
                  </>
                )}
                <li>Le trésorier vérifie le relevé du compte et confirme.</li>
                <li>Votre cotisation passe à « Confirmé » et votre situation est mise à jour.</li>
                <li>Vous payez en espèces ? Remettez l'argent au trésorier : il l'enregistre pour vous.</li>
              </ol>
              <button className="btn btn-or btn-bloc mt12" onClick={() => ouvrir()}><HandCoins size={20} /> J'ai cotisé</button>
            </section>

            <section className="section">
              <div className="section-titre"><h3>Mes contributions</h3></div>
              {donnees!.miennes.length > 0 && (
                <div className="stats" style={{ marginBottom: 10 }}>
                  <div className="stat"><span>Confirmé</span><b>{fcfa(totalConfirme)}</b></div>
                  <div className="stat"><span>Déclarations</span><b>{donnees!.miennes.length}</b></div>
                </div>
              )}
              <div className="pile">
                {donnees!.miennes.length ? donnees!.miennes.map((c) => (
                  <div key={c.id} className="carte">
                    <div className="ligne-entre">
                      <b style={{ fontSize: '1.1rem' }}>{fcfa(c.montant)}</b>
                      <BadgeStatut statut={c.statut} />
                    </div>
                    <p className="petit muted mt8">
                      {ref.types.find((t) => t.id === c.type_id)?.nom ?? c.projet_nom ?? 'Cotisation générale'} · {dateCourte(c.date_paiement)}{c.moyen ? ` · ${c.moyen}` : ''}
                    </p>
                    {c.statut === 'confirme' && c.confirme_par_nom && (
                      <p className="tres-petit muted">Confirmé par {c.confirme_par_nom} · <Link className="lien" to={`/document/recu/${c.id}`}>Voir le reçu</Link></p>
                    )}
                    {c.note && <p className="tres-petit muted">Note du trésorier : {c.note}</p>}
                    {c.statut === 'en_attente' && (
                      <button className="lien mt8" style={{ color: 'var(--terre-500)' }} onClick={() => annuler(c.id)}>
                        <Trash2 size={13} style={{ verticalAlign: -2 }} /> Annuler la déclaration
                      </button>
                    )}
                  </div>
                )) : <div className="carte"><Vide icone={ReceiptText} titre="Aucune cotisation pour l'instant" texte="Vos déclarations et leur statut apparaîtront ici." /></div>}
              </div>
            </section>
          </>
        )}

      <Feuille ouvert={ouvert} titre={lienDuMoyen && !parti ? `Payer avec ${moyen}` : "J'ai cotisé"} onFermer={() => { setOuvert(false); oublierBrouillon(); }}>
        <form onSubmit={declarer}>
          <label className="champ">
            <span>Montant envoyé (FCFA)</span>
            <input className="input" inputMode="numeric" placeholder="5 000" value={montant} onChange={(e) => setMontant(e.target.value.replace(/[^\d\s]/g, ''))} required />
          </label>
          <div className="badges" style={{ marginTop: -6, marginBottom: 14 }}>
            {MONTANTS.map((m) => (
              <button type="button" key={m} className="badge badge-or" style={{ border: 0, padding: '6px 10px' }} onClick={() => setMontant(String(m))}>{fcfa(m)}</button>
            ))}
          </div>
          <div className="deux-colonnes">
            <label className="champ"><span>Date</span><input className="input" type="date" value={date} max={aujourdhuiISO()} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className="champ">
              <span>Moyen</span>
              <select className="select" value={moyen} onChange={(e) => setMoyen(e.target.value)}>
                {[...new Set(donnees?.numeros.map((n) => n.operateur))].map((o) => <option key={o}>{o}</option>)}
                <option value="Espèces">Espèces</option>
              </select>
            </label>
          </div>
          <label className="champ">
            <span>Pour</span>
            <select className="select" value={objet} onChange={(e) => { setObjet(e.target.value); proposer(e.target.value); }}>
              {typesActifs.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.nom}</option>)}
              {donnees?.projets.map((p) => <option key={p.id} value={`p:${p.id}`}>Projet : {p.nom}</option>)}
              <option value="">Don / cotisation générale</option>
            </select>
          </label>
          {lienDuMoyen && (
            <div style={{ marginBottom: 14 }}>
              <a className={`btn btn-bloc ${parti ? 'btn-clair' : 'btn-or'}`} href={lienAvecMontant(lienDuMoyen, montantNombre)} target="_blank" rel="noopener noreferrer" onClick={payer}>
                <ExternalLink size={18} /> {parti ? `Rouvrir ${moyen}` : `Payer ${montantNombre > 0 ? fcfa(montantNombre) : ''} avec ${moyen}`}
              </a>
              <p className="tres-petit muted mt8">
                {parti
                  ? 'Paiement fait ? Ajoutez la référence reçue par SMS (ou une capture), puis envoyez la déclaration : le trésorier la confirmera.'
                  : `L'application ${moyen} s'ouvre : vérifiez le montant, payez, puis revenez ici pour envoyer la déclaration.`}
              </p>
            </div>
          )}
          <label className="champ">
            <span>Référence de la transaction (facultatif)</span>
            <input ref={champReference} className="input" placeholder="Ex. : identifiant du SMS de confirmation" value={reference} onChange={(e) => setReference(e.target.value)} />
          </label>
          <label className="fichier" style={{ marginBottom: 16 }}>
            <Paperclip size={18} />
            <span className="tronque">{fichier ? fichier.name : 'Ajouter une capture du reçu (facultatif)'}</span>
            <input type="file" accept="image/*,application/pdf" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} />
          </label>
          <button className="btn btn-or btn-bloc" disabled={enCours}>{enCours ? 'Envoi…' : parti ? "J'ai payé : envoyer ma déclaration" : 'Envoyer ma déclaration'}</button>
        </form>
      </Feuille>
    </>
  );
}
