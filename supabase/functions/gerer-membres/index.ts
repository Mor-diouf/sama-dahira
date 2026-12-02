// Sama Dahira : gestion des membres (Supabase Edge Function « gerer-membres »)
//
// Créer un compte ou changer un code demande la clé secrète : elle reste ici, sur le serveur,
// et n'est jamais envoyée au téléphone. La fonction vérifie elle-même qui appelle.
//
// Les droits viennent du POSTE du membre (table postes) :
//   - droit « membres » (ou « parametres ») : ajouter, modifier, désactiver les membres sans poste,
//     choisir les dirigeants et adjoints de commission ;
//   - droit « parametres » : nommer aux postes, et modifier la fiche d'un membre qui occupe un poste ;
//   - dirigeant ou adjoint d'une commission : ajouter et modifier les membres simples de SA commission.
// Personne ne change son propre poste ni ne se désactive.
//
// Actions (POST, corps JSON) :
//   { action: 'installer', prenom, nom, telephone }   → premier administrateur, seulement si aucun membre n'existe
//   { action: 'creer', prenom, nom, telephone, quartier?, commission_id?, responsabilite?, categorie_id?, poste_id?, date_adhesion?, telephone_visible? }
//   { action: 'modifier', id, ...mêmes champs }
//   { action: 'nommer', id, poste_id }                → change seulement le poste
//   { action: 'nouveau_code', id }
//   { action: 'activer', id, actif }
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

const DOMAINE = Deno.env.get('AUTH_DOMAIN') || 'membres.sama-dahira.app';
const COLONNES = 'id,prenom,nom,telephone,quartier,commission_id,poste_id,responsabilite,categorie_id,telephone_visible,date_adhesion,actif,user_id';
const RESPONSABILITES = ['dirigeant', 'adjoint'];
const BANNI = '876000h'; // environ 100 ans
const POSTE_ADMIN = "Administrateur de l'application";

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

class Refus extends Error {
  constructor(message: string, public statut = 400) { super(message); }
}

const repondre = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, 'Content-Type': 'application/json' } });

interface FicheMembre {
  id: string; prenom: string; nom: string; telephone: string | null; quartier: string | null;
  commission_id: string | null; poste_id: string | null; responsabilite: string | null; categorie_id: string | null;
  telephone_visible: boolean; date_adhesion: string | null; actif: boolean; user_id: string | null;
}
interface Poste {
  id: string; droit_membres: boolean; droit_publication: boolean; droit_finances: boolean; droit_tresorerie: boolean; droit_parametres: boolean;
}

const versClient = ({ user_id, ...m }: FicheMembre) => ({ ...m, a_un_compte: !!user_id });

function normaliserTelephone(saisie: unknown) {
  let t = String(saisie ?? '').replace(/\D/g, '');
  if (t.startsWith('00')) t = t.slice(2);
  if (t.length === 9) t = `221${t}`;
  if (t.length < 11 || t.length > 15) throw new Refus('Numéro de téléphone invalide. Exemple : 77 123 45 67.');
  return t;
}

const texte = (v: unknown, max = 80) => {
  const s = String(v ?? '').trim().replace(/\s+/g, ' ');
  return s ? s.slice(0, max) : null;
};
const idOuNull = (v: unknown) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (!/^[0-9a-f-]{36}$/i.test(s)) throw new Refus('Identifiant invalide.');
  return s;
};
const dateOuNull = (v: unknown) => {
  const s = String(v ?? '').trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Refus('Date invalide.');
  return s;
};

function nouveauCode() {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0] % 1_000_000).padStart(6, '0');
}

const email = (tel: string) => `${tel}@${DOMAINE}`;

/** Traduit les erreurs de la base en phrases compréhensibles */
function erreurBase(e: { message?: string; code?: string }): Refus {
  const m = e.message ?? '';
  if (e.code === '23503' || /foreign key/i.test(m)) return new Refus('Poste, commission ou catégorie introuvable. Rechargez la page.');
  if (e.code === '23505' || /duplicate key/i.test(m)) return new Refus('Ce numéro est déjà utilisé par un autre membre.');
  return new Refus(m || 'Erreur de la base de données', e.code === 'P0001' ? 400 : 500);
}

async function trouverUtilisateur(admin: SupabaseClient, mail: string): Promise<User | null> {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === mail);
    if (u) return u;
    if (data.users.length < 1000) return null;
  }
  return null;
}

/** Crée le compte de connexion, ou reprend un compte orphelin existant en lui donnant un nouveau code */
async function creerCompte(admin: SupabaseClient, tel: string, prenom: string, nom: string, code: string) {
  const { data, error } = await admin.auth.admin.createUser({
    email: email(tel), password: code, email_confirm: true, user_metadata: { prenom, nom },
  });
  if (!error) return data.user.id;
  const existant = await trouverUtilisateur(admin, email(tel));
  if (!existant) throw error;
  const { data: lie } = await admin.from('membres').select('id').eq('user_id', existant.id).maybeSingle();
  if (lie) throw new Refus('Ce numéro est déjà relié à un autre membre.');
  const maj = await admin.auth.admin.updateUserById(existant.id, { password: code, ban_duration: 'none' });
  if (maj.error) throw maj.error;
  return existant.id;
}

async function verifierNumeroLibre(admin: SupabaseClient, tel: string, saufId?: string) {
  let q = admin.from('membres').select('id,prenom,nom').eq('telephone', tel);
  if (saufId) q = q.neq('id', saufId);
  const { data } = await q.maybeSingle();
  if (data) throw new Refus(`Ce numéro est déjà celui de ${data.prenom} ${data.nom}.`);
}

/** Premier lancement : crée le premier administrateur, uniquement si la base ne contient aucun membre */
async function installer(admin: SupabaseClient, corps: Record<string, unknown>) {
  const { count, error: e1 } = await admin.from('membres').select('id', { count: 'exact', head: true });
  if (e1) throw e1;
  if ((count ?? 0) > 0) throw new Refus("L'application est déjà installée. Demandez votre code à un membre du bureau.", 403);

  const prenom = texte(corps.prenom, 60);
  const nom = texte(corps.nom, 60);
  if (!prenom || !nom) throw new Refus('Le prénom et le nom sont obligatoires.');
  const tel = normaliserTelephone(corps.telephone);

  // Poste avec tous les droits : celui par défaut, ou à défaut on le crée
  let { data: poste } = await admin.from('postes').select('id').eq('droit_parametres', true).order('ordre').limit(1).maybeSingle();
  if (!poste) {
    const r = await admin.from('postes').insert({
      nom: POSTE_ADMIN, description: "Installe et règle l'application. Tous les droits.", ordre: 0,
      droit_membres: true, droit_publication: true, droit_finances: true, droit_tresorerie: true, droit_parametres: true,
    }).select('id').single();
    if (r.error) throw r.error;
    poste = r.data;
  }

  const code = nouveauCode();
  const userId = await creerCompte(admin, tel, prenom, nom, code);
  const { data, error } = await admin.from('membres')
    .insert({ prenom, nom, telephone: tel, user_id: userId, poste_id: poste.id })
    .select(COLONNES).single<FicheMembre>();
  if (error) {
    await admin.auth.admin.deleteUser(userId).catch(() => {});
    throw erreurBase(error);
  }
  return repondre({ membre: versClient(data), code });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return repondre({ erreur: 'Méthode non autorisée' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const corps = await req.json().catch(() => ({})) as Record<string, unknown>;
    const action = String(corps.action ?? '');

    if (action === 'installer') return await installer(admin, corps);

    // 1. Qui appelle, et avec quels droits ?
    const jeton = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: auth } = jeton ? await admin.auth.getUser(jeton) : { data: { user: null } };
    if (!auth.user) throw new Refus('Session expirée. Reconnectez-vous.', 401);

    const { data: moi } = await admin.from('membres').select(COLONNES).eq('user_id', auth.user.id).maybeSingle<FicheMembre>();
    if (!moi || !moi.actif) throw new Refus('Compte introuvable ou désactivé.', 403);
    const { data: monPoste } = moi.poste_id
      ? await admin.from('postes').select('*').eq('id', moi.poste_id).maybeSingle<Poste>()
      : { data: null };

    const parametres = !!monPoste?.droit_parametres;
    const gestion = parametres || !!monPoste?.droit_membres;
    // Dirigeant ou adjoint : gère seulement les membres simples de sa commission
    const maCommission = moi.responsabilite && moi.commission_id ? moi.commission_id : null;
    if (!gestion && !maCommission) throw new Refus('Action réservée au bureau et aux dirigeants de commission.', 403);

    const chargerCible = async () => {
      const { data } = await admin.from('membres').select(COLONNES).eq('id', String(corps.id ?? '')).maybeSingle<FicheMembre>();
      if (!data) throw new Refus('Membre introuvable.', 404);
      if (data.id === moi.id) return data;
      if (data.poste_id && !parametres) {
        throw new Refus('Ce membre occupe un poste du bureau : seul un responsable avec le droit « Paramètres » peut modifier sa fiche.', 403);
      }
      if (!gestion && (data.commission_id !== maCommission || data.responsabilite)) {
        throw new Refus('Vous pouvez seulement gérer les membres simples de votre commission.', 403);
      }
      return data;
    };

    /** Lit les champs de la fiche en appliquant les droits de l'appelant */
    const lireFiche = (cible?: FicheMembre) => {
      const prenom = texte(corps.prenom, 60);
      const nom = texte(corps.nom, 60);
      if (!prenom || !nom) throw new Refus('Le prénom et le nom sont obligatoires.');
      const telephone = normaliserTelephone(corps.telephone);
      const fiche: Record<string, unknown> = { prenom, nom, telephone, quartier: texte(corps.quartier), categorie_id: idOuNull(corps.categorie_id) };
      const date = dateOuNull(corps.date_adhesion);
      if (date) fiche.date_adhesion = date;

      if (gestion) {
        fiche.commission_id = idOuNull(corps.commission_id);
        const resp = texte(corps.responsabilite);
        if (resp && !RESPONSABILITES.includes(resp)) throw new Refus('Responsabilité inconnue.');
        fiche.responsabilite = fiche.commission_id ? resp : null;
      } else {
        // Dirigeant : le membre reste dans sa commission, sans responsabilité
        fiche.commission_id = maCommission;
        if (!cible) fiche.responsabilite = null;
      }

      // Le poste : seulement avec le droit « Paramètres », et jamais pour soi-même
      const poste = corps.poste_id === undefined ? cible?.poste_id ?? null : idOuNull(corps.poste_id);
      if (poste !== (cible?.poste_id ?? null)) {
        if (!parametres) throw new Refus('Seul un responsable avec le droit « Paramètres » peut nommer à un poste.', 403);
        if (cible?.id === moi.id) throw new Refus('Vous ne pouvez pas changer votre propre poste. Demandez à un autre responsable.', 403);
        fiche.poste_id = poste;
      }
      return fiche;
    };

    // 2. Actions
    if (action === 'creer') {
      const fiche = lireFiche();
      const tel = fiche.telephone as string;
      await verifierNumeroLibre(admin, tel);
      const code = nouveauCode();
      const userId = await creerCompte(admin, tel, fiche.prenom as string, fiche.nom as string, code);
      const { data, error } = await admin.from('membres')
        .insert({ ...fiche, user_id: userId, telephone_visible: corps.telephone_visible === true })
        .select(COLONNES).single<FicheMembre>();
      if (error) {
        await admin.auth.admin.deleteUser(userId).catch(() => {});
        throw erreurBase(error);
      }
      return repondre({ membre: versClient(data), code });
    }

    if (action === 'modifier') {
      const cible = await chargerCible();
      const fiche = lireFiche(cible);
      const tel = fiche.telephone as string;
      if (tel !== cible.telephone) {
        await verifierNumeroLibre(admin, tel, cible.id);
        if (cible.user_id) {
          const { error } = await admin.auth.admin.updateUserById(cible.user_id, { email: email(tel), email_confirm: true });
          if (error) throw new Refus(/already|exists|registered/i.test(error.message) ? 'Ce numéro est déjà utilisé par un autre compte.' : error.message);
        }
      }
      const { data, error } = await admin.from('membres').update(fiche).eq('id', cible.id).select(COLONNES).single<FicheMembre>();
      if (error) throw erreurBase(error);
      return repondre({ membre: versClient(data) });
    }

    if (action === 'nommer') {
      if (!parametres) throw new Refus('Seul un responsable avec le droit « Paramètres » peut nommer à un poste.', 403);
      const cible = await chargerCible();
      if (cible.id === moi.id) throw new Refus('Vous ne pouvez pas changer votre propre poste. Demandez à un autre responsable.', 403);
      if (!cible.actif) throw new Refus("Ce membre est désactivé. Réactivez-le d'abord.");
      const { data, error } = await admin.from('membres').update({ poste_id: idOuNull(corps.poste_id) }).eq('id', cible.id).select(COLONNES).single<FicheMembre>();
      if (error) throw erreurBase(error);
      return repondre({ membre: versClient(data) });
    }

    if (action === 'nouveau_code') {
      const cible = await chargerCible();
      if (!cible.actif) throw new Refus("Ce membre est désactivé. Réactivez-le d'abord.");
      if (!cible.telephone) throw new Refus("Ajoutez d'abord un numéro de téléphone à ce membre.");
      const code = nouveauCode();
      if (cible.user_id) {
        const { error } = await admin.auth.admin.updateUserById(cible.user_id, { password: code });
        if (error) throw error;
      } else {
        const userId = await creerCompte(admin, cible.telephone, cible.prenom, cible.nom, code);
        const { error } = await admin.from('membres').update({ user_id: userId }).eq('id', cible.id);
        if (error) throw erreurBase(error);
      }
      return repondre({ code });
    }

    if (action === 'activer') {
      const cible = await chargerCible();
      const actif = corps.actif === true;
      if (cible.id === moi.id && !actif) throw new Refus('Vous ne pouvez pas désactiver votre propre compte.', 403);
      // D'abord la fiche (le garde-fou « dernier administrateur » peut refuser), ensuite le compte
      const { data, error } = await admin.from('membres').update({ actif }).eq('id', cible.id).select(COLONNES).single<FicheMembre>();
      if (error) throw erreurBase(error);
      if (cible.user_id) {
        const { error: e2 } = await admin.auth.admin.updateUserById(cible.user_id, { ban_duration: actif ? 'none' : BANNI });
        if (e2) throw e2;
      }
      return repondre({ membre: versClient(data) });
    }

    throw new Refus('Action inconnue.');
  } catch (e) {
    if (e instanceof Refus) return repondre({ erreur: e.message }, e.statut);
    const pg = e as { message?: string; code?: string };
    if (pg?.code === 'P0001' && pg.message) return repondre({ erreur: pg.message }, 400);
    console.error(e);
    return repondre({ erreur: e instanceof Error ? e.message : (pg?.message ?? 'Erreur inattendue') }, 500);
  }
});
