import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Archive, FilePlus2, Save, Trash2, Upload } from 'lucide-react';
import { api, type NouveauDocument, type NouvelleArchive } from '../../lib/api';
import { useAction, useDonnees } from '../../lib/hooks';
import { aujourdhuiISO, telephoneLisible } from '../../lib/format';
import { LIBELLE_TYPE_DOC, type InfoCotisation, type TypeDocument } from '../../lib/types';
import { Erreur, Squelettes } from '../../components/ui';
import { BoutonFichier } from '../../components/Affiche';

/** Documents et archives */
export default function GestionContenus() {
  const { donnees, chargement, erreur, recharger } = useDonnees(async () => {
    const [documents, archives] = await Promise.all([api.documents(), api.archives()]);
    return { documents, archives };
  });
  const { executer, enCours } = useAction();

  const [doc, setDoc] = useState<NouveauDocument>({ titre: '', type: 'compte_rendu', lien: '', date_doc: aujourdhuiISO() });
  const [source, setSource] = useState<'fichier' | 'lien'>('fichier');
  const [fichierDoc, setFichierDoc] = useState<File | null>(null);
  const [arch, setArch] = useState<NouvelleArchive>({ titre: '', annee: new Date().getFullYear(), resume: '', lien_photos: '', lien_compte_rendu: '' });
  const [fichiersArch, setFichiersArch] = useState<File[]>([]);

  async function ajouterDoc(e: FormEvent) {
    e.preventDefault();
    if (source === 'fichier' && !fichierDoc) return;
    const ok = await executer(() => api.ajouterDocument(doc, source === 'fichier' ? fichierDoc : null), 'Document ajouté');
    if (ok) { setDoc({ ...doc, titre: '', lien: '' }); setFichierDoc(null); recharger(); }
  }
  async function ajouterArchive(e: FormEvent) {
    e.preventDefault();
    const a = { ...arch, lien_photos: arch.lien_photos?.trim() || null, lien_compte_rendu: arch.lien_compte_rendu?.trim() || null };
    const ok = await executer(() => api.ajouterArchive(a, fichiersArch), 'Archive ajoutée');
    if (ok) { setArch({ ...arch, titre: '', resume: '', lien_photos: '', lien_compte_rendu: '' }); setFichiersArch([]); recharger(); }
  }
  async function retirer(action: () => Promise<void>) {
    if (confirm('Supprimer cet élément ? Ses fichiers seront effacés.') && await executer(action, 'Supprimé')) recharger();
  }

  if (chargement) return <Squelettes n={3} />;
  if (erreur) return <Erreur message={erreur} onReessayer={recharger} />;

  return (
    <>
      <form className="carte" onSubmit={ajouterDoc}>
        <h3 className="gras" style={{ marginBottom: 12 }}>Ajouter un document</h3>
        <label className="champ"><span>Titre</span><input className="input" value={doc.titre} onChange={(e) => setDoc({ ...doc, titre: e.target.value })} required /></label>
        <div className="deux-colonnes">
          <label className="champ">
            <span>Type</span>
            <select className="select" value={doc.type} onChange={(e) => setDoc({ ...doc, type: e.target.value as TypeDocument })}>
              {(Object.keys(LIBELLE_TYPE_DOC) as TypeDocument[]).map((t) => <option key={t} value={t}>{LIBELLE_TYPE_DOC[t]}</option>)}
            </select>
          </label>
          <label className="champ"><span>Date</span><input className="input" type="date" value={doc.date_doc} onChange={(e) => setDoc({ ...doc, date_doc: e.target.value })} /></label>
        </div>
        <div className="segments" style={{ marginBottom: 12 }}>
          <button type="button" className={source === 'fichier' ? 'actif' : ''} onClick={() => setSource('fichier')}>Fichier (PDF, photo)</button>
          <button type="button" className={source === 'lien' ? 'actif' : ''} onClick={() => setSource('lien')}>Lien Google Drive</button>
        </div>
        {source === 'fichier' ? (
          <div className="champ">
            <BoutonFichier className="btn btn-clair btn-bloc" accept="application/pdf,image/*" onChoisir={setFichierDoc}>
              <Upload size={16} /> {fichierDoc ? 'Choisir un autre fichier' : 'Choisir le fichier'}
            </BoutonFichier>
            {fichierDoc && <p className="tres-petit muted mt8">{fichierDoc.name} · {(fichierDoc.size / 1048576).toFixed(1).replace('.', ',')} Mo</p>}
            <p className="tres-petit muted mt8">Les membres le liront directement dans l'application (20 Mo au plus).</p>
          </div>
        ) : (
          <label className="champ">
            <span>Lien</span>
            <input className="input" type="url" placeholder="https://drive.google.com/…" value={doc.lien} onChange={(e) => setDoc({ ...doc, lien: e.target.value })} required />
            <span className="tres-petit muted" style={{ fontWeight: 400 }}>Dans Google Drive, partagez le fichier en « Tous les utilisateurs qui ont le lien » pour qu'il s'affiche dans l'application.</span>
          </label>
        )}
        <button className="btn btn-bloc" disabled={enCours || (source === 'fichier' && !fichierDoc)}><FilePlus2 size={17} /> {enCours ? 'Envoi en cours…' : 'Ajouter'}</button>
      </form>
      <div className="menu-liste mt12">
        {donnees!.documents.map((d) => (
          <div key={d.id} className="ligne" style={{ padding: '10px 14px', borderBottom: '1px solid var(--bordure)' }}>
            <Link to={`/documents/${d.id}`} className="flex1 tronque petit gras" style={{ padding: 0, border: 0 }}>{d.titre}</Link>
            <button className="btn btn-danger btn-petit" onClick={() => retirer(() => api.supprimerDocument(d))} aria-label={`Supprimer ${d.titre}`}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>

      <form className="carte" style={{ marginTop: 22 }} onSubmit={ajouterArchive}>
        <h3 className="gras" style={{ marginBottom: 12 }}>Ajouter une archive</h3>
        <div className="deux-colonnes">
          <label className="champ"><span>Événement</span><input className="input" value={arch.titre} onChange={(e) => setArch({ ...arch, titre: e.target.value })} required /></label>
          <label className="champ"><span>Année</span><input className="input" type="number" value={arch.annee} onChange={(e) => setArch({ ...arch, annee: Number(e.target.value) })} required /></label>
        </div>
        <label className="champ"><span>Résumé</span><textarea className="textarea" style={{ minHeight: 70 }} value={arch.resume} onChange={(e) => setArch({ ...arch, resume: e.target.value })} /></label>
        <div className="champ">
          <span>Photos et comptes rendus (PDF)</span>
          <BoutonFichier className="btn btn-clair btn-bloc" accept="image/*,application/pdf" onPlusieurs={(l) => setFichiersArch([...fichiersArch, ...l])}>
            <Upload size={16} /> Choisir des photos ou des PDF
          </BoutonFichier>
          {!!fichiersArch.length && (
            <p className="tres-petit muted mt8">
              {fichiersArch.length} fichier{fichiersArch.length > 1 ? 's' : ''} choisi{fichiersArch.length > 1 ? 's' : ''} ·{' '}
              <button type="button" className="lien-texte" onClick={() => setFichiersArch([])}>tout retirer</button>
            </p>
          )}
        </div>
        <details style={{ marginBottom: 12 }}>
          <summary className="tres-petit muted">Ou des liens Google Drive</summary>
          <label className="champ mt8"><span>Lien du dossier photos</span><input className="input" type="url" placeholder="https://drive.google.com/…" value={arch.lien_photos ?? ''} onChange={(e) => setArch({ ...arch, lien_photos: e.target.value })} /></label>
          <label className="champ"><span>Lien du compte rendu</span><input className="input" type="url" placeholder="https://" value={arch.lien_compte_rendu ?? ''} onChange={(e) => setArch({ ...arch, lien_compte_rendu: e.target.value })} /></label>
        </details>
        <button className="btn btn-bloc" disabled={enCours}><Archive size={17} /> {enCours ? 'Envoi en cours…' : 'Ajouter'}</button>
      </form>
      <div className="menu-liste mt12">
        {donnees!.archives.map((a) => (
          <div key={a.id} className="ligne" style={{ padding: '10px 14px', borderBottom: '1px solid var(--bordure)' }}>
            <Link to={`/archives/${a.id}`} className="flex1 tronque petit" style={{ padding: 0, border: 0 }}>
              <b>{a.annee} · {a.titre}</b>{a.fichiers.length ? <span className="muted"> · {a.fichiers.length} fichier{a.fichiers.length > 1 ? 's' : ''}</span> : null}
            </Link>
            <button className="btn btn-danger btn-petit" onClick={() => retirer(() => api.supprimerArchive(a))} aria-label={`Supprimer ${a.titre}`}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <p className="tres-petit muted mt8">Touchez une archive pour y ajouter ou retirer des photos (bouton « Gérer »).</p>
    </>
  );
}

/** Opérateurs proposés (on peut en écrire un autre) */
const OPERATEURS = ['Wave', 'Orange Money', 'Free Money', 'Wizall'];
const NB_MAX_NUMEROS = 5;
type LigneNumero = { id: string; numero: string; operateur: string; titulaire: string; lien_paiement: string };

/** Numéros officiels de cotisation (trésorerie) */
export function NumerosOfficiels({ numeros, onChange }: { numeros: InfoCotisation[]; onChange: () => void }) {
  const { executer, enCours } = useAction();
  const [lignes, setLignes] = useState<LigneNumero[]>(numeros.map((n) => ({ ...n, numero: telephoneLisible(n.numero), lien_paiement: n.lien_paiement ?? '' })));
  const changer = (i: number, v: Partial<LigneNumero>) => setLignes(lignes.map((x, j) => (j === i ? { ...x, ...v } : x)));

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    const ok = await executer(async () => {
      for (const l of lignes) {
        await api.modifierInfoCotisation({ ...l, id: l.id || undefined, numero: l.numero.replace(/\D/g, ''), operateur: l.operateur.trim(), titulaire: l.titulaire.trim(), lien_paiement: l.lien_paiement.trim() || null });
      }
    }, 'Numéros enregistrés');
    if (ok) onChange();
  }

  async function retirer(i: number) {
    const l = lignes[i];
    if (!l.id) return setLignes(lignes.filter((_, j) => j !== i));
    if (!confirm(`Retirer le numéro ${l.operateur} ${l.numero} ? Les membres ne le verront plus ; les paiements déjà faits restent dans l'historique.`)) return;
    if (await executer(() => api.retirerInfoCotisation(l.id), 'Numéro retiré')) setLignes(lignes.filter((_, j) => j !== i));
  }

  return (
    <form className="carte" style={{ marginTop: 22 }} onSubmit={enregistrer}>
      <h3 className="gras" style={{ marginBottom: 4 }}>Numéros officiels de cotisation</h3>
      <p className="tres-petit muted" style={{ marginBottom: 12 }}>Uniquement des comptes au nom du Dahira ou du bureau, jamais un compte personnel. Les membres voient ces numéros dans « Cotiser ».</p>
      <datalist id="operateurs">{OPERATEURS.map((o) => <option key={o} value={o} />)}</datalist>
      {lignes.map((l, i) => (
        <fieldset key={l.id || `n${i}`} className="bloc-numero">
          <div className="deux-colonnes">
            <label className="champ"><span>Opérateur</span><input className="input" list="operateurs" value={l.operateur} onChange={(e) => changer(i, { operateur: e.target.value })} placeholder="Wave" required /></label>
            <label className="champ"><span>Numéro</span><input className="input" inputMode="tel" value={l.numero} onChange={(e) => changer(i, { numero: e.target.value })} placeholder="77 000 00 00" required /></label>
          </div>
          <label className="champ"><span>Titulaire du compte</span><input className="input" value={l.titulaire} onChange={(e) => changer(i, { titulaire: e.target.value })} placeholder="Dahira Tazawoudou Choubane" required /></label>
          <label className="champ">
            <span>Lien de paiement (facultatif)</span>
            <input className="input" type="url" inputMode="url" pattern="https://.+" title="Le lien doit commencer par https://" value={l.lien_paiement} onChange={(e) => changer(i, { lien_paiement: e.target.value })} placeholder="https://pay.wave.com/m/…" />
          </label>
          <p className="tres-petit muted" style={{ marginBottom: 10 }}>
            Si le compte est un compte marchand (Wave Business, par exemple), collez son lien de paiement : le membre aura un bouton « Payer avec {l.operateur.trim() || 'Wave'} » qui ouvre directement l'application avec le montant déjà rempli. Sans lien, il copie le numéro.
            Pour un autre opérateur que Wave, écrivez {'{montant}'} dans le lien à l'endroit du montant.
          </p>
          <button type="button" className="btn btn-clair btn-petit" disabled={enCours} onClick={() => retirer(i)}><Trash2 size={15} /> Retirer ce numéro</button>
        </fieldset>
      ))}
      {lignes.length < NB_MAX_NUMEROS && (
        <button type="button" className="btn btn-clair btn-petit" style={{ marginBottom: 14 }} onClick={() => setLignes([...lignes, { id: '', numero: '', operateur: lignes.length ? '' : 'Wave', titulaire: '', lien_paiement: '' }])}>+ Ajouter un numéro</button>
      )}
      <button className="btn btn-bloc" disabled={enCours || !lignes.length}><Save size={17} /> Enregistrer les numéros</button>
    </form>
  );
}
