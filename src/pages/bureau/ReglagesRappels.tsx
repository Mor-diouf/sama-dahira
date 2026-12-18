import { useEffect, useState, type FormEvent } from 'react';
import { BellRing, Save } from 'lucide-react';
import { api } from '../../lib/api';
import { useAction, useDonnees } from '../../lib/hooks';
import type { ReglagesNotifications } from '../../lib/types';
import { Erreur, Squelettes } from '../../components/ui';

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Rappels automatiques envoyés sur les téléphones (Paramètres > Rappels) */
export default function ReglagesRappels() {
  const { donnees, chargement, erreur, recharger } = useDonnees(() => api.reglagesNotifications());
  const { executer, enCours } = useAction();
  const [r, setR] = useState<ReglagesNotifications | null>(null);
  useEffect(() => { if (donnees) setR(donnees); }, [donnees]);
  const maj = (v: Partial<ReglagesNotifications>) => setR((x) => (x ? { ...x, ...v } : x));

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (r && await executer(() => api.enregistrerReglagesNotifications(r), 'Rappels enregistrés')) recharger();
  }

  if (chargement || !r) return erreur ? <Erreur message={erreur} onReessayer={recharger} /> : <Squelettes n={3} />;
  const jour = JOURS[r.hebdo_jour - 1];

  return (
    <form className="carte" onSubmit={enregistrer}>
      <h3 className="gras" style={{ marginBottom: 4 }}><BellRing size={17} style={{ verticalAlign: -3 }} /> Rappels automatiques</h3>
      <p className="tres-petit muted" style={{ marginBottom: 14 }}>
        Envoyés aux membres qui ont activé les notifications. Les annonces, les nouveaux événements et les confirmations de paiement partent tout de suite, sans réglage.
      </p>

      <div className="deux-colonnes">
        <label className="champ">
          <span>Jour du Dahira</span>
          <select className="select" value={r.hebdo_jour} onChange={(e) => maj({ hebdo_jour: Number(e.target.value) })}>
            {JOURS.map((j, i) => <option key={j} value={i + 1}>{j.charAt(0).toUpperCase() + j.slice(1)}</option>)}
          </select>
        </label>
        <label className="champ">
          <span>Heure du Dahira</span>
          <input className="input" type="time" value={r.hebdo_heure ?? ''} onChange={(e) => maj({ hebdo_heure: e.target.value || null })} />
        </label>
      </div>
      <label className="champ">
        <span>Heure d'envoi des rappels</span>
        <select className="select" value={r.heure_envoi} onChange={(e) => maj({ heure_envoi: Number(e.target.value) })}>
          {Array.from({ length: 16 }, (_, i) => i + 6).map((h) => <option key={h} value={h}>{h} h</option>)}
        </select>
      </label>

      <label className="case"><input type="checkbox" checked={r.hebdo_actif} onChange={(e) => maj({ hebdo_actif: e.target.checked })} /> Rappel du Dahira chaque {jour}</label>
      <label className="case"><input type="checkbox" checked={r.retard_actif} onChange={(e) => maj({ retard_actif: e.target.checked })} /> Rappel de cotisation chaque {jour}, aux membres qui ont un reste à régler</label>
      <label className="case"><input type="checkbox" checked={r.veille_actif} onChange={(e) => maj({ veille_actif: e.target.checked })} /> Rappel la veille de chaque événement du calendrier</label>

      <p className="tres-petit muted" style={{ marginBottom: 14 }}>
        Exemple, le {jour} à {r.heure_envoi} h : « Dahira aujourd'hui · Rendez-vous{r.hebdo_heure ? ` à ${r.hebdo_heure.replace(':', ' h ').replace(' h 00', ' h')}` : ''} au siège. »
      </p>
      <button className="btn btn-bloc" disabled={enCours}><Save size={17} /> Enregistrer</button>
    </form>
  );
}
