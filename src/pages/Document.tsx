import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { ArrowLeft, CircleCheck, CircleX, Printer, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useDonnees } from '../lib/hooks';
import { useReferentiel } from '../lib/referentiel';
import { dateCourte, dateLongue, fcfa, heure } from '../lib/format';
import { montantEnLettres } from '../lib/lettres';
import { LIBELLE_STATUT_BON, statutBon, type Decaissement, type Recu } from '../lib/types';
import { DAHIRA } from '../config';
import { Logo } from '../components/Mosquee';
import { Erreur, Squelettes } from '../components/ui';

const lienVerification = (numero: string, code: string) =>
  `${window.location.origin}/verifier?n=${encodeURIComponent(numero)}&c=${encodeURIComponent(code)}`;

function useQr(texte: string | null) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!texte) return;
    QRCode.toDataURL(texte, { margin: 1, width: 220, color: { dark: '#0B3B2C', light: '#ffffff' } }).then(setSrc).catch(() => setSrc(null));
  }, [texte]);
  return src;
}

/** Bon de décaissement ou reçu de cotisation, prêt à imprimer ou à enregistrer en PDF */
export default function Document() {
  const { type, id } = useParams<{ type: 'bon' | 'recu'; id: string }>();
  const nav = useNavigate();
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    if (type === 'bon') {
      const [bon, projets] = await Promise.all([api.decaissement(id!), api.projets()]);
      return { bon, projet: projets.find((p) => p.id === bon.projet_id)?.nom ?? null, recu: null };
    }
    return { bon: null, projet: null, recu: await api.recu(id!) };
  }, [type, id]);

  const numero = donnees?.bon?.numero ?? donnees?.recu?.numero_recu ?? null;
  const code = donnees?.bon?.code_verif ?? donnees?.recu?.code_verif ?? null;
  const qr = useQr(numero && code ? lienVerification(numero, code) : null);

  useEffect(() => {
    if (numero) document.title = `${numero} · ${DAHIRA.nom}`;
    return () => { document.title = DAHIRA.nom; };
  }, [numero]);

  return (
    <div className="page-document">
      <div className="barre-document">
        <button className="btn btn-clair btn-petit" onClick={() => nav(-1)}><ArrowLeft size={16} /> Retour</button>
        <button className="btn btn-petit" disabled={!donnees} onClick={() => window.print()}><Printer size={16} /> Imprimer ou PDF</button>
      </div>
      <p className="tres-petit muted barre-document-aide">Pour l'envoyer sur WhatsApp : « Imprimer ou PDF », puis « Enregistrer au format PDF ».</p>
      {chargement ? <Squelettes n={2} hauteur={200} />
        : erreur ? <Erreur message={erreur} onReessayer={recharger} />
        : donnees!.bon ? <FeuilleBon d={donnees!.bon} projet={donnees!.projet} qr={qr} />
        : <FeuilleRecu r={donnees!.recu!} qr={qr} />}
    </div>
  );
}

function EnTeteDocument({ titre, numero, date }: { titre: string; numero: string; date: string }) {
  return (
    <>
      <header className="doc-entete">
        <Logo taille={70} />
        <div>
          <div className="doc-nom">{DAHIRA.nom}</div>
          <div className="doc-lieu">{DAHIRA.sousTitre}</div>
          <div className="doc-lieu">{[DAHIRA.siege, DAHIRA.ville].filter(Boolean).join(' · ')}</div>
        </div>
      </header>
      <div className="doc-titre">
        <h1>{titre}</h1>
        <div><b>N° {numero}</b><br />{dateLongue(date)}</div>
      </div>
    </>
  );
}

function Montant({ montant }: { montant: number }) {
  return (
    <div className="doc-montant">
      <b>{fcfa(montant)}</b>
      <span>Arrêté à la somme de : {montantEnLettres(montant)}</span>
    </div>
  );
}

function PiedDocument({ qr }: { qr: string | null }) {
  return (
    <footer className="doc-pied">
      {qr && <img src={qr} alt="Code QR de vérification" width={92} height={92} />}
      <p>
        Document généré par l'application du {DAHIRA.nom}. Pour vérifier qu'il est authentique, scannez ce code :
        l'application affiche le document tel qu'il est enregistré. Toute différence signale un faux.
      </p>
    </footer>
  );
}

function FeuilleBon({ d, projet, qr }: { d: Decaissement; projet: string | null; qr: string | null }) {
  const ref = useReferentiel();
  const s = statutBon(d);
  const lignes: [string, string | null][] = [
    ['Remis à', d.beneficiaire_nom],
    ['Commission', ref.nomCommission(d.commission_id)],
    ['Motif', d.motif],
    ['Projet ou événement', projet],
    ['Moyen de paiement', d.moyen],
    ['Autorisé par', d.autorise_par_nom],
    ['Reliquat rendu', d.justifie_le && d.reliquat ? fcfa(d.reliquat) : null],
    ['Justificatifs', d.pieces.length ? `${d.pieces.length} facture${d.pieces.length > 1 ? 's' : ''} jointe${d.pieces.length > 1 ? 's' : ''}` : null],
  ];
  return (
    <article className={`doc-feuille${d.annule_le ? ' doc-annule' : ''}`}>
      <EnTeteDocument titre="Bon de décaissement" numero={d.numero} date={d.date_decaissement} />
      <Montant montant={d.montant} />
      <table className="doc-table"><tbody>
        {lignes.filter(([, v]) => v).map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
      </tbody></table>
      <div className="doc-signatures">
        <div>
          <span>Le trésorier</span>
          <b>{d.cree_par_nom}</b>
          <em><CircleCheck size={13} /> Validé le {dateCourte(d.cree_le)} à {heure(d.cree_le)}</em>
        </div>
        <div>
          <span>Le bénéficiaire</span>
          <b>{d.beneficiaire_nom}</b>
          {d.beneficiaire_id
            ? d.recu_confirme_le
              ? <em><CircleCheck size={13} /> Réception confirmée le {dateCourte(d.recu_confirme_le)} à {heure(d.recu_confirme_le)}</em>
              : <em className="doc-attente">Réception non encore confirmée</em>
            : <em className="doc-attente">Signature :</em>}
        </div>
      </div>
      <div className="doc-cachet"><span>Cachet du Dahira</span></div>
      <p className="doc-statut">État : <b>{LIBELLE_STATUT_BON[s]}</b>{d.annule_le ? ` le ${dateCourte(d.annule_le)} (${d.annule_motif ?? ''})` : ''}</p>
      <PiedDocument qr={qr} />
    </article>
  );
}

function FeuilleRecu({ r, qr }: { r: Recu; qr: string | null }) {
  if (r.statut !== 'confirme' || !r.numero_recu) {
    return (
      <div className="carte">
        <p className="gras">Reçu pas encore disponible</p>
        <p className="petit muted">Le reçu est créé quand le trésorier confirme le paiement.{r.statut === 'rejete' ? ' Ce paiement a été rejeté.' : ''}</p>
      </div>
    );
  }
  const lignes: [string, string | null][] = [
    ['Reçu de', r.membre_nom],
    ['Pour', r.objet],
    ['Payé le', dateLongue(r.date_paiement)],
    ['Moyen de paiement', r.moyen],
    ['Référence', r.reference],
  ];
  return (
    <article className="doc-feuille">
      <EnTeteDocument titre="Reçu de cotisation" numero={r.numero_recu} date={r.confirme_le ?? r.date_paiement} />
      <Montant montant={r.montant} />
      <table className="doc-table"><tbody>
        {lignes.filter(([, v]) => v).map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
      </tbody></table>
      <div className="doc-signatures">
        <div>
          <span>Le trésorier</span>
          <b>{r.confirme_par_nom}</b>
          {r.confirme_le && <em><CircleCheck size={13} /> Paiement confirmé le {dateCourte(r.confirme_le)} à {heure(r.confirme_le)}</em>}
        </div>
      </div>
      <p className="doc-statut">Jërëjëf pour votre contribution. Que Serigne Touba agrée vos efforts.</p>
      <PiedDocument qr={qr} />
    </article>
  );
}

/** Page ouverte en scannant le code QR d'un document imprimé */
export function Verifier() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const numero = params.get('n') ?? '';
  const code = params.get('c') ?? '';
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.verifierDocument(numero, code), [numero, code]);

  return (
    <div className="page-document">
      <div className="barre-document">
        <button className="btn btn-clair btn-petit" onClick={() => nav('/')}><ArrowLeft size={16} /> Accueil</button>
      </div>
      <div className="carte">
        <h2 className="gras" style={{ marginBottom: 10 }}><ShieldCheck size={20} style={{ verticalAlign: -4 }} /> Vérification du document {numero}</h2>
        {chargement ? <Squelettes n={1} />
          : erreur ? <Erreur message={erreur} onReessayer={recharger} />
          : donnees ? (
            <>
              <p className="montant-ok" style={{ marginBottom: 10 }}><CircleCheck size={18} style={{ verticalAlign: -4 }} /> Document enregistré dans l'application</p>
              <table className="doc-table"><tbody>
                <tr><th>Type</th><td>{donnees.type === 'bon' ? 'Bon de décaissement' : 'Reçu de cotisation'}</td></tr>
                <tr><th>Date</th><td>{dateLongue(donnees.date)}</td></tr>
                <tr><th>Montant</th><td><b>{fcfa(donnees.montant)}</b></td></tr>
                <tr><th>{donnees.type === 'bon' ? 'Remis à' : 'Reçu de'}</th><td>{donnees.personne}</td></tr>
                <tr><th>Objet</th><td>{donnees.objet}</td></tr>
                <tr><th>État</th><td>{donnees.type === 'bon' ? LIBELLE_STATUT_BON[donnees.statut as keyof typeof LIBELLE_STATUT_BON] ?? donnees.statut : donnees.statut === 'confirme' ? 'Confirmé' : 'Non valable'}</td></tr>
              </tbody></table>
              {(donnees.statut === 'annule' || (donnees.type === 'recu' && donnees.statut !== 'confirme')) && (
                <p className="montant-retard mt12"><CircleX size={16} style={{ verticalAlign: -3 }} /> Ce document n'est plus valable.</p>
              )}
              <p className="tres-petit muted mt12">Comparez ces informations avec le papier : le montant et le nom doivent être identiques.</p>
            </>
          ) : (
            <p className="montant-retard"><CircleX size={18} style={{ verticalAlign: -4 }} /> Aucun document ne correspond. Ce papier n'a pas été produit par l'application, ou il a été modifié.</p>
          )}
      </div>
    </div>
  );
}
