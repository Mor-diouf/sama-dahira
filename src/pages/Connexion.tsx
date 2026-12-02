import { useState, type CSSProperties, type FormEvent } from 'react';
import photoMosquee from '../assets/grande-mosquee.jpg';
import { Copy, KeyRound, LogIn, Phone, Sparkles } from 'lucide-react';
import { useAuth, type ProfilDemo } from '../lib/auth';
import { api, messageErreur } from '../lib/api';
import { telephoneLisible } from '../lib/format';
import { MODE_DEMO } from '../lib/supabase';
import { DAHIRA } from '../config';
import { Logo } from '../components/Mosquee';
import { Feuille } from '../components/ui';

const PROFILS: { id: ProfilDemo; libelle: string }[] = [
  { id: 'membre', libelle: 'Membre' },
  { id: 'dirigeant', libelle: 'Dirigeant 🎩' },
  { id: 'secretaire', libelle: 'Secrétaire général' },
  { id: 'tresorier', libelle: 'Trésorier' },
];

export default function Connexion() {
  const { connecter } = useAuth();
  const [telephone, setTelephone] = useState('');
  const [code, setCode] = useState('');
  const [profil, setProfil] = useState<ProfilDemo>('membre');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [installation, setInstallation] = useState(false);

  async function soumettre(e: FormEvent) {
    e.preventDefault();
    setErreur('');
    setEnCours(true);
    try {
      await connecter(telephone, code, profil);
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="app">
      <div className="connexion">
        <div className="connexion-haut photo-mosquee" style={{ '--photo': `url(${photoMosquee})` } as CSSProperties}>
          <p className="bismillah" lang="ar">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
          <Logo taille={124} className="logo-connexion" />
          <h1>{DAHIRA.nom}</h1>
          <p className="nom-arabe" lang="ar" dir="rtl">{DAHIRA.nomArabe}</p>
          <p>{DAHIRA.sousTitre}</p>
          <div className="connexion-espace" role="img" aria-label="Grande Mosquée de Touba" />
        </div>

        <form className="connexion-form" onSubmit={soumettre}>
          <h2>Bienvenue</h2>
          <p className="muted petit" style={{ marginBottom: 18 }}>
            Connectez-vous avec votre numéro de téléphone et le code reçu du bureau.
          </p>

          {MODE_DEMO && (
            <>
              <p className="petit gras" style={{ marginBottom: 8 }}>Démonstration : choisissez un profil</p>
              <div className="roles-demo">
                {PROFILS.map((p) => (
                  <button type="button" key={p.id} className={profil === p.id ? 'actif' : ''} onClick={() => setProfil(p.id)}>
                    {p.libelle}
                  </button>
                ))}
              </div>
            </>
          )}

          <label className="champ">
            <span><Phone size={14} style={{ verticalAlign: -2 }} /> Numéro de téléphone</span>
            <input className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="77 123 45 67"
              value={telephone} onChange={(e) => setTelephone(e.target.value)} required={!MODE_DEMO} />
          </label>
          <label className="champ">
            <span><KeyRound size={14} style={{ verticalAlign: -2 }} /> Code d'accès</span>
            <input className="input" type="password" inputMode="numeric" autoComplete="current-password" placeholder="••••••"
              value={code} onChange={(e) => setCode(e.target.value)} required={!MODE_DEMO} />
          </label>

          {erreur && <p className="erreur-texte" role="alert">{erreur}</p>}

          <button className="btn btn-or btn-bloc" disabled={enCours}>
            <LogIn size={18} /> {enCours ? 'Connexion…' : 'Se connecter'}
          </button>
          <p className="pied mt16">{DAHIRA.aide}</p>
          {!MODE_DEMO && (
            <p className="pied">
              <button type="button" className="lien" onClick={() => setInstallation(true)}>Première utilisation : installer l'application</button>
            </p>
          )}
        </form>
        <Feuille ouvert={installation} titre="Première installation" onFermer={() => setInstallation(false)}>
          <Installation onCode={(tel, c) => { setTelephone(tel); setCode(c); }} />
        </Feuille>
      </div>
    </div>
  );
}

/** Création du tout premier compte (administrateur). Refusée par le serveur dès qu'un membre existe. */
function Installation({ onCode }: { onCode: (telephone: string, code: string) => void }) {
  const [f, setF] = useState({ prenom: '', nom: '', telephone: '' });
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [resultat, setResultat] = useState<{ telephone: string; code: string } | null>(null);

  async function installer(e: FormEvent) {
    e.preventDefault();
    setErreur('');
    setEnCours(true);
    try {
      const r = await api.installer(f);
      setResultat({ telephone: telephoneLisible(r.membre.telephone), code: r.code });
      onCode(telephoneLisible(r.membre.telephone), r.code);
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnCours(false);
    }
  }

  if (resultat) {
    return (
      <>
        <p className="petit">Votre compte administrateur est créé. Notez bien votre code :</p>
        <div className="code-acces">{resultat.code.slice(0, 3)} {resultat.code.slice(3)}</div>
        <button type="button" className="btn btn-clair btn-bloc" onClick={() => navigator.clipboard?.writeText(resultat.code)}><Copy size={17} /> Copier le code</button>
        <p className="petit muted mt12">Le numéro et le code sont déjà remplis : fermez cette fenêtre et appuyez sur « Se connecter ». Ensuite, allez dans <b>Plus &gt; Espace bureau &gt; Paramètres</b> pour créer le bureau, les commissions et les cotisations.</p>
      </>
    );
  }
  return (
    <form onSubmit={installer}>
      <p className="petit muted" style={{ marginBottom: 14 }}>
        À faire une seule fois, quand l'application est toute neuve. Vous devenez administrateur : vous pourrez ensuite créer les postes (Président, Secrétaire, Trésorier…), les commissions, les cotisations, et ajouter les membres.
      </p>
      <div className="deux-colonnes">
        <label className="champ"><span>Prénom</span><input className="input" value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} required /></label>
        <label className="champ"><span>Nom</span><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} required /></label>
      </div>
      <label className="champ"><span>Votre numéro de téléphone</span><input className="input" type="tel" inputMode="tel" placeholder="77 123 45 67" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} required /></label>
      {erreur && <p className="erreur-texte" role="alert">{erreur}</p>}
      <button className="btn btn-or btn-bloc" disabled={enCours}><Sparkles size={18} /> {enCours ? 'Installation…' : 'Créer mon compte administrateur'}</button>
    </form>
  );
}
