import { supabase, MODE_DEMO } from './supabase';
import * as demo from './demo';
import type {
  Annonce, Archive, Categorie, FichierArchive, Commission, Cotisation, Decaissement, DocumentDahira, DocumentVerifie, Evenement, FicheMembreSaisie,
  HistoriquePoste, InfoCotisation, LigneJournal, Lieu, Membre, MembreGestion, Moi, PieceJustificative, Poste, Projet, Recu, ReglagesNotifications, Situation,
  SoldeCaisse, StatutCotisation, TypeCotisation, TypeDocument, TypeEvenement,
} from './types';
import { droitsDuPoste } from './types';
import { normaliserTelephone } from './format';
import { montantPour, nbEcheances } from './cotisations';
import { compresserImage, QUALITE_AFFICHE } from './images';

export interface NouvelleCotisation {
  montant: number;
  date_paiement: string;
  type_id: string | null;
  projet_id: string | null;
  moyen: string | null;
  reference: string | null;
  fichier: File | null;
}
export interface PaiementRecu {
  membre_id: string;
  montant: number;
  date_paiement: string;
  type_id: string | null;
  projet_id: string | null;
  moyen: string | null;
  reference: string | null;
  note: string | null;
}
export interface NouvelEvenement {
  titre: string; type: TypeEvenement; debut: string; lieu: string; lieu_id: string | null; description: string;
  organisateur_id: string | null; organisateur_nom: string | null; latitude: number | null; longitude: number | null;
}
export interface NouveauDocument { titre: string; type: TypeDocument; lien: string; date_doc: string }
export interface NouvelleArchive { titre: string; annee: number; resume: string; lien_photos: string | null; lien_compte_rendu: string | null }
export type SaisieLieu = Omit<Lieu, 'id'> & { id?: string };
export type SaisieNumero = { id?: string; numero: string; operateur: string; titulaire: string; lien_paiement: string | null };
export interface NouveauProjet {
  id?: string; nom: string; description: string; responsable: string; statut: Projet['statut'];
  objectif: number; montant_depense: number; date_debut: string | null; date_fin: string | null; a_la_une: boolean;
  /** Affiche actuelle (chemin), pour la retirer du stockage si elle change */
  affiche?: string | null;
}
/** Affiche à l'enregistrement : nouvelle image, null pour la retirer, undefined pour ne rien changer */
export type ChangementAffiche = File | null | undefined;
export interface NouvelleAnnonce { id?: string; titre: string; texte: string; important: boolean; image?: string | null }
export interface Referentiel {
  postes: Poste[];
  commissions: Commission[];
  categories: Categorie[];
  types: TypeCotisation[];
  lieux: Lieu[];
}
export type SaisieMembre = FicheMembreSaisie & { telephone_visible?: boolean };
export interface PageCotisations { lignes: Cotisation[]; encore: boolean }
export interface NouveauDecaissement {
  montant: number;
  date: string;
  motif: string;
  beneficiaire_id: string | null;
  /** Personne extérieure, si le bénéficiaire n'est pas un membre */
  beneficiaire_nom: string;
  commission_id: string | null;
  projet_id: string | null;
  moyen: string | null;
  autorise_par: string | null;
}

/** Types d'événements pour lesquels on demande « Je viens / Je ne viens pas » */
export const AVEC_REPONSE: TypeEvenement[] = ['reunion', 'sortie'];
/** Nombre de cotisations chargées à la fois dans l'historique de la trésorerie */
export const PAR_PAGE = 100;

// Membre connecté : renseigné par le contexte d'authentification
let moi: Moi | null = null;
export const definirMembreCourant = (m: Moi | null) => { moi = m; };
const membreCourant = () => {
  if (!moi) throw new Error('Session expirée. Reconnectez-vous.');
  return moi;
};

export function messageErreur(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(msg)) return 'Numéro ou code incorrect.';
  if (/failed to fetch|network/i.test(msg)) return 'Pas de connexion internet. Réessayez.';
  if (/row-level security|permission denied/i.test(msg)) return "Vous n'avez pas le droit de faire cette action.";
  if (/rate limit|too many/i.test(msg)) return 'Trop de tentatives. Patientez quelques minutes.';
  if (/failed to send a request/i.test(msg)) return 'Pas de connexion internet. Réessayez.';
  if (/duplicate key|already exists/i.test(msg)) return 'Ce nom existe déjà.';
  if (/cotisations_type_id_fkey|violates foreign key constraint.*cotisations/i.test(msg)) {
    return 'Des paiements utilisent cette règle : désactivez-la plutôt que de la supprimer.';
  }
  if (/does not exist|schema cache|could not find/i.test(msg)) {
    return "La base de données n'est pas à jour : exécutez le script 003_organisation.sql dans Supabase.";
  }
  return msg;
}

const extension = (f: File) => (f.type === 'image/jpeg' ? 'jpg' : (f.name.split('.').pop() || 'jpg').toLowerCase());
const versDecaissement = (d: Decaissement): Decaissement => ({
  ...d, montant: Number(d.montant), reliquat: Number(d.reliquat),
  pieces: [...(d.pieces ?? [])].sort((a, b) => a.ajoute_le.localeCompare(b.ajoute_le)),
});

/** Remplace le texte vide par null avant l'envoi */
/** Nom de fichier imprévisible pour une affiche (l'espace « affiches » est public) */
const cheminAffiche = (dossier: string, f: File) => `${dossier}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extension(f)}`;
const urlAffiche = (chemin: string | null) => (chemin ? sb().storage.from('affiches').getPublicUrl(chemin).data.publicUrl : null);
async function deposerAffiche(f: File, dossier: 'evenements' | 'projets' | 'annonces' = 'evenements'): Promise<string> {
  const fichier = await compresserImage(f, QUALITE_AFFICHE);
  if (!/^image\/(jpeg|png|webp)$/.test(fichier.type)) throw new Error('Format non pris en charge : choisissez une image JPEG, PNG ou WebP.');
  const chemin = cheminAffiche(dossier, fichier);
  ok(await sb().storage.from('affiches').upload(chemin, fichier, { contentType: fichier.type, cacheControl: '31536000', upsert: false }));
  return chemin;
}
const versAnnonce = (a: Annonce): Annonce => ({ ...a, image: a.image ?? null, modifie_le: a.modifie_le ?? null, image_url: urlAffiche(a.image ?? null) });
/**
 * Demande au serveur d'envoyer tout de suite les notifications en attente (annonce, événement, paiement…).
 * Sans réponse, la tâche programmée les envoie dans la minute : un échec ici ne bloque rien.
 */
function envoyerNotifications() {
  sb().functions.invoke('notifier', { body: {} }).catch(() => undefined);
}
/** Retrait d'une ancienne affiche : un échec ne bloque pas l'action principale */
async function retirerAffiche(chemin: string | null) {
  if (chemin) await sb().storage.from('affiches').remove([chemin]).catch(() => undefined);
}
/** Fichiers des documents et archives (espace privé « documents ») */
const TAILLE_MAX_DOCUMENT = 20 * 1024 * 1024;
async function deposerDocument(dossier: string, f: File): Promise<{ chemin: string; type_fichier: string; taille: number; nom: string }> {
  const fichier = await compresserImage(f);
  if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(fichier.type)) throw new Error(`« ${f.name} » : choisissez un PDF ou une photo (JPEG, PNG, WebP).`);
  if (fichier.size > TAILLE_MAX_DOCUMENT) throw new Error(`« ${f.name} » dépasse 20 Mo.`);
  const ext = fichier.type === 'application/pdf' ? 'pdf' : extension(fichier);
  const chemin = `${dossier}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  ok(await sb().storage.from('documents').upload(chemin, fichier, { contentType: fichier.type, upsert: false }));
  return { chemin, type_fichier: fichier.type, taille: fichier.size, nom: f.name };
}
async function retirerDocuments(chemins: (string | null)[]) {
  const l = chemins.filter((c): c is string => !!c);
  if (l.length) await sb().storage.from('documents').remove(l).catch(() => undefined);
}
/**
 * Suppression vérifiée : sans le droit nécessaire, Supabase ne supprime rien mais ne signale aucune erreur.
 * On demande la ligne supprimée en retour pour le savoir.
 */
async function supprimerLigne(table: string, id: string) {
  const r = ok(await sb().from(table).delete().eq('id', id).select('id')) as { id: string }[];
  if (!r.length) throw new Error("Suppression refusée : votre poste n'a pas le droit « Publication », ou l'élément a déjà été supprimé.");
}
const ouNull = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

/* ===================================================================== */
/* Supabase                                                              */
/* ===================================================================== */
function ok<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}
const sb = () => supabase!;

const COLONNES_MEMBRE = 'id,prenom,nom,telephone,quartier,commission_id,poste_id,responsabilite,categorie_id,telephone_visible,date_adhesion';
const COLONNES_GESTION = `${COLONNES_MEMBRE},actif,user_id`;

/** Appelle la fonction serveur « gerer-membres » (elle seule peut créer des comptes et des codes) */
async function appelGestion<T>(action: string, donnees: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().functions.invoke('gerer-membres', { body: { action, ...donnees } });
  if (!error) return data as T;
  const reponse = (error as { context?: Response }).context;
  if (reponse instanceof Response) {
    if (reponse.status === 404 && !reponse.headers.get('content-type')?.includes('json')) {
      throw new Error("La gestion des membres n'est pas encore installée sur Supabase (fonction « gerer-membres »).");
    }
    const corps = await reponse.json().catch(() => null) as { erreur?: string; message?: string } | null;
    if (corps?.erreur) throw new Error(corps.erreur);
    if (reponse.status === 404) throw new Error("La gestion des membres n'est pas encore installée sur Supabase (fonction « gerer-membres »).");
    if (reponse.status === 401) throw new Error('Session expirée. Reconnectez-vous.');
  }
  throw new Error(error.message);
}

/** Champs de la fiche envoyés à la fonction serveur */
const ficheVersServeur = (f: SaisieMembre) => ({
  prenom: f.prenom, nom: f.nom, telephone: f.telephone, quartier: f.quartier,
  commission_id: f.commission_id || null, responsabilite: f.responsabilite || null, categorie_id: f.categorie_id || null,
  poste_id: f.poste_id || null, date_adhesion: f.date_adhesion || null, telephone_visible: f.telephone_visible,
});

const versCotisation = (c: Cotisation & { membre?: { prenom: string; nom: string } | null; projet?: { nom: string } | null }): Cotisation => {
  const { membre, projet, ...reste } = c;
  return { ...reste, montant: Number(c.montant), membre_nom: membre ? `${membre.prenom} ${membre.nom}` : c.membre_nom, projet_nom: projet?.nom ?? null };
};

const apiSupabase = {
  /** Fiche et droits du membre connecté */
  async chargerMoi(userId: string): Promise<Moi | null> {
    const r = ok(await sb().from('membres').select(`${COLONNES_MEMBRE},poste:postes(*)`).eq('user_id', userId).maybeSingle()) as (Membre & { poste: Poste | null }) | null;
    if (!r) return null;
    const { poste, ...m } = r;
    return { ...m, droits: droitsDuPoste(poste) };
  },
  async installer(f: { prenom: string; nom: string; telephone: string }): Promise<{ membre: MembreGestion; code: string }> {
    return appelGestion('installer', f);
  },

  async annuaire(): Promise<Membre[]> {
    return ok(await sb().rpc('annuaire')) as Membre[];
  },
  async referentiel(): Promise<Referentiel> {
    const [postes, commissions, categories, types, lieux] = await Promise.all([
      sb().from('postes').select('*').order('ordre').order('nom'),
      sb().from('commissions').select('*').order('ordre').order('nom'),
      sb().from('categories').select('*').order('ordre').order('nom'),
      sb().from('types_cotisation').select('*').order('ordre').order('nom'),
      sb().from('lieux').select('id,nom,adresse,indications,latitude,longitude,principal,ordre').order('principal', { ascending: false }).order('ordre').order('nom'),
    ]);
    return {
      postes: ok(postes) as Poste[],
      commissions: ok(commissions) as Commission[],
      categories: ok(categories) as Categorie[],
      types: (ok(types) as TypeCotisation[]).map((t) => ({ ...t, montant: Number(t.montant), montants_categorie: t.montants_categorie ?? {} })),
      lieux: ok(lieux) as Lieu[],
    };
  },
  async annonces(limite?: number): Promise<Annonce[]> {
    let q = sb().from('annonces').select('*').order('publie_le', { ascending: false });
    if (limite) q = q.limit(limite);
    return (ok(await q) as Annonce[]).map(versAnnonce);
  },
  async annonce(id: string): Promise<Annonce | null> {
    const a = ok(await sb().from('annonces').select('*').eq('id', id).maybeSingle()) as Annonce | null;
    return a && versAnnonce(a);
  },
  async projets(): Promise<Projet[]> {
    const rows = ok(await sb().from('projets_bilan').select('*').order('a_la_une', { ascending: false }).order('created_at', { ascending: false })) as Projet[];
    return rows.map((p) => ({
      ...p, objectif: Number(p.objectif), montant_collecte: Number(p.montant_collecte), montant_depense: Number(p.montant_depense),
      affiche: p.affiche ?? null, affiche_url: urlAffiche(p.affiche ?? null),
    }));
  },
  async evenements(): Promise<Evenement[]> {
    const depuis = new Date();
    depuis.setFullYear(depuis.getFullYear() - 1);
    const lignes = ok(await sb().from('evenements').select('id,titre,type,debut,lieu,lieu_id,description,affiche,organisateur_id,organisateur_nom,latitude,longitude,position_le').gte('debut', depuis.toISOString()).order('debut')) as Omit<Evenement, 'nb_oui' | 'nb_non' | 'ma_reponse' | 'affiche_url'>[];
    const evts = lignes.map((e) => ({ ...e, affiche_url: urlAffiche(e.affiche) }));
    const ids = evts.filter((e) => AVEC_REPONSE.includes(e.type)).map((e) => e.id);
    if (!ids.length) return evts.map((e) => ({ ...e, nb_oui: 0, nb_non: 0, ma_reponse: null }));
    const [comptes, miennes] = await Promise.all([
      sb().from('presences_compte').select('*').in('evenement_id', ids),
      sb().from('presences').select('evenement_id,reponse').eq('membre_id', membreCourant().id).in('evenement_id', ids),
    ]);
    const c = new Map((ok(comptes) as { evenement_id: string; nb_oui: number; nb_non: number }[]).map((x) => [x.evenement_id, x]));
    const r = new Map((ok(miennes) as { evenement_id: string; reponse: boolean }[]).map((x) => [x.evenement_id, x.reponse]));
    return evts.map((e) => ({ ...e, nb_oui: Number(c.get(e.id)?.nb_oui ?? 0), nb_non: Number(c.get(e.id)?.nb_non ?? 0), ma_reponse: r.has(e.id) ? r.get(e.id)! : null }));
  },
  async repondrePresence(evenementId: string, reponse: boolean) {
    ok(await sb().from('presences').upsert({ evenement_id: evenementId, membre_id: membreCourant().id, reponse, repondu_le: new Date().toISOString() }, { onConflict: 'evenement_id,membre_id' }));
  },
  async presencesEvenement(evenementId: string): Promise<{ nom: string; reponse: boolean }[]> {
    const rows = ok(await sb().from('presences').select('reponse, membre:membres(prenom,nom)').eq('evenement_id', evenementId)) as unknown as { reponse: boolean; membre: { prenom: string; nom: string } | null }[];
    return rows.map((x) => ({ nom: x.membre ? `${x.membre.prenom} ${x.membre.nom}` : 'Membre', reponse: x.reponse })).sort((a, b) => a.nom.localeCompare(b.nom));
  },
  async archives(): Promise<Archive[]> {
    const rows = ok(await sb().from('archives').select('*, fichiers:archives_fichiers(id,archive_id,chemin,nom,type_fichier,taille,ordre)')
      .order('annee', { ascending: false }).order('created_at', { ascending: false })) as Archive[];
    return rows.map((a) => ({ ...a, fichiers: [...(a.fichiers ?? [])].sort((x, y) => x.ordre - y.ordre) }));
  },
  async documents(): Promise<DocumentDahira[]> {
    return ok(await sb().from('documents').select('*').order('date_doc', { ascending: false, nullsFirst: false })) as DocumentDahira[];
  },
  /** Adresses temporaires (1 heure) pour lire des fichiers privés */
  async liensFichiers(chemins: string[]): Promise<Record<string, string>> {
    if (!chemins.length) return {};
    const r = ok(await sb().storage.from('documents').createSignedUrls(chemins, 3600)) as { path: string | null; signedUrl: string }[];
    return Object.fromEntries(r.filter((x) => x.path && x.signedUrl).map((x) => [x.path!, x.signedUrl]));
  },
  async infosCotisation(): Promise<InfoCotisation[]> {
    return ok(await sb().from('infos_cotisation').select('id,numero,operateur,titulaire,lien_paiement').eq('actif', true).order('ordre')) as InfoCotisation[];
  },
  async mesCotisations(): Promise<Cotisation[]> {
    const rows = ok(await sb().from('cotisations').select('*, projet:projets(nom)').eq('membre_id', membreCourant().id).order('created_at', { ascending: false })) as Cotisation[];
    return rows.map(versCotisation);
  },
  /** Situation « à jour / en retard » : la mienne, ou celle de tous les membres que j'ai le droit de voir */
  async situation(membreId?: string): Promise<Situation[]> {
    const rows = ok(await sb().rpc('situation_cotisations', { p_membre: membreId ?? null })) as Situation[];
    return rows.map((l) => ({ ...l, montant_unitaire: Number(l.montant_unitaire), du: Number(l.du), paye: Number(l.paye), en_attente: Number(l.en_attente) }));
  },
  async declarerCotisation(d: NouvelleCotisation) {
    const m = membreCourant();
    let recu_path: string | null = null;
    if (d.fichier) {
      const { data: u } = await sb().auth.getUser();
      const fichier = await compresserImage(d.fichier);
      recu_path = `${u.user!.id}/${Date.now()}.${extension(fichier)}`;
      ok(await sb().storage.from('recus').upload(recu_path, fichier, { contentType: fichier.type, upsert: false }));
    }
    ok(await sb().from('cotisations').insert({
      membre_id: m.id, montant: d.montant, date_paiement: d.date_paiement, type_id: d.type_id, projet_id: d.projet_id,
      moyen: d.moyen, reference: d.reference, recu_path,
    }));
  },
  async annulerDeclaration(id: string) {
    ok(await sb().from('cotisations').delete().eq('id', id).eq('statut', 'en_attente'));
  },
  async changerVisibilite(visible: boolean) {
    ok(await sb().rpc('changer_visibilite', { p_visible: visible }));
  },

  /* ----- Notifications ----- */
  async enregistrerAbonnement(a: { endpoint: string; p256dh: string; auth: string }) {
    ok(await sb().rpc('enregistrer_abonnement', { p_endpoint: a.endpoint, p_p256dh: a.p256dh, p_auth: a.auth }));
  },
  async retirerAbonnement(endpoint: string) { ok(await sb().rpc('retirer_abonnement', { p_endpoint: endpoint })); },
  /** Met une notification d'essai dans la file, puis demande au serveur de l'envoyer tout de suite */
  async notificationEssai(): Promise<number> {
    const id = ok(await sb().rpc('notification_essai')) as number;
    // Ici on attend la réponse : si le serveur d'envoi a un problème (clés, réglages), on l'affiche
    const { error } = await sb().functions.invoke('notifier', { body: {} });
    if (error) {
      let raison = error.message;
      try {
        const j = await (error as { context?: Response }).context?.json();
        if (j?.erreur) raison = j.erreur;
      } catch { /* réponse illisible : on garde le message général */ }
      throw new Error(`Le serveur d'envoi a répondu : ${raison}`);
    }
    return id;
  },
  async resultatEssai(id: number): Promise<string | null> {
    return ok(await sb().rpc('resultat_essai', { p_id: id })) as string | null;
  },
  async reglagesNotifications(): Promise<ReglagesNotifications> {
    return ok(await sb().from('reglages_notifications').select('heure_envoi,veille_actif,hebdo_actif,hebdo_jour,hebdo_heure,retard_actif').eq('id', 1).single()) as ReglagesNotifications;
  },
  async enregistrerReglagesNotifications(r: ReglagesNotifications) {
    ok(await sb().from('reglages_notifications').update({ ...r, hebdo_heure: ouNull(r.hebdo_heure) }).eq('id', 1));
  },

  /* ----- Bureau : publication ----- */
  /** Publie (sans id) ou modifie une annonce ; image : fichier = nouvelle, null = retirée, absente = inchangée */
  async enregistrerAnnonce(a: NouvelleAnnonce, image?: ChangementAffiche) {
    const { id, image: ancienne = null, ...v } = a;
    const nouvelle = image ? await deposerAffiche(image, 'annonces') : null;
    const valeurs = image === undefined ? v : { ...v, image: nouvelle };
    try {
      if (id) {
        const r = ok(await sb().from('annonces').update({ ...valeurs, modifie_le: new Date().toISOString() }).eq('id', id).select('id'));
        if (!r?.length) throw new Error("Modification refusée : il faut le droit « Publication ».");
      } else {
        const m = membreCourant();
        ok(await sb().from('annonces').insert({ ...valeurs, auteur_id: m.id, auteur_nom: `${m.prenom} ${m.nom}` }));
        envoyerNotifications();
      }
    } catch (e) {
      await retirerAffiche(nouvelle);
      throw e;
    }
    if (image !== undefined) await retirerAffiche(ancienne);
  },
  async supprimerAnnonce(a: Pick<Annonce, 'id' | 'image'>) {
    await supprimerLigne('annonces', a.id);
    await retirerAffiche(a.image);
  },
  async creerEvenement(e: NouvelEvenement, affiche: File | null = null) {
    const chemin = affiche ? await deposerAffiche(affiche) : null;
    const r = await sb().from('evenements').insert({ ...e, lieu: ouNull(e.lieu), affiche: chemin, position_le: e.latitude != null ? new Date().toISOString() : null });
    if (r.error) await retirerAffiche(chemin);
    ok(r);
    envoyerNotifications();
  },
  /** Ajoute, remplace (fichier) ou retire (null) l'affiche d'un événement */
  async changerAfficheEvenement(e: Pick<Evenement, 'id' | 'affiche'>, affiche: File | null) {
    const chemin = affiche ? await deposerAffiche(affiche) : null;
    const r = await sb().from('evenements').update({ affiche: chemin }).eq('id', e.id);
    if (r.error) { await retirerAffiche(chemin); ok(r); }
    await retirerAffiche(e.affiche);
  },
  /** Position exacte d'un événement, envoyée par l'organisateur sur place (ou par le bureau) */
  async partagerPositionEvenement(id: string, p: { latitude: number; longitude: number }) {
    ok(await sb().rpc('partager_position_evenement', { p_id: id, p_latitude: p.latitude, p_longitude: p.longitude }));
    envoyerNotifications();
  },
  async supprimerEvenement(e: Pick<Evenement, 'id' | 'affiche'>) {
    await supprimerLigne('evenements', e.id);
    await retirerAffiche(e.affiche);
  },
  async enregistrerProjet(p: NouveauProjet, affiche?: ChangementAffiche) {
    const { id, affiche: ancienne = null, ...v } = p;
    const nouvelle = affiche ? await deposerAffiche(affiche, 'projets') : null;
    const valeurs = affiche === undefined ? v : { ...v, affiche: nouvelle };
    try {
      if (valeurs.a_la_une) ok(await sb().from('projets').update({ a_la_une: false }).eq('a_la_une', true));
      if (id) ok(await sb().from('projets').update(valeurs).eq('id', id));
      else ok(await sb().from('projets').insert(valeurs));
    } catch (e) {
      await retirerAffiche(nouvelle);
      throw e;
    }
    if (affiche !== undefined) await retirerAffiche(ancienne);
  },
  async supprimerProjet(p: Pick<Projet, 'id' | 'affiche'>) {
    await supprimerLigne('projets', p.id);
    await retirerAffiche(p.affiche);
  },
  /** Document : un fichier envoyé (PDF, photo) ou un lien */
  async ajouterDocument(d: NouveauDocument, fichier: File | null) {
    const f = fichier ? await deposerDocument('docs', fichier) : null;
    const r = await sb().from('documents').insert({
      titre: d.titre.trim(), type: d.type, date_doc: d.date_doc || null,
      lien: f ? null : ouNull(d.lien), chemin: f?.chemin ?? null, type_fichier: f?.type_fichier ?? null, taille: f?.taille ?? null,
    });
    if (r.error) await retirerDocuments([f?.chemin ?? null]);
    ok(r);
  },
  async supprimerDocument(d: Pick<DocumentDahira, 'id' | 'chemin'>) {
    await supprimerLigne('documents', d.id);
    await retirerDocuments([d.chemin]);
  },
  async ajouterArchive(a: NouvelleArchive, fichiers: File[] = []): Promise<string> {
    const { id } = ok(await sb().from('archives').insert({ ...a, resume: ouNull(a.resume) }).select('id').single()) as { id: string };
    if (fichiers.length) await this.ajouterFichiersArchive(id, fichiers, 0);
    return id;
  },
  /** Ajoute des photos ou des PDF à une archive, à la suite des fichiers existants */
  async ajouterFichiersArchive(archiveId: string, fichiers: File[], ordreDepart: number) {
    for (const [i, f] of fichiers.entries()) {
      const d = await deposerDocument(`archives/${archiveId}`, f);
      const r = await sb().from('archives_fichiers').insert({ archive_id: archiveId, ...d, ordre: ordreDepart + i });
      if (r.error) { await retirerDocuments([d.chemin]); ok(r); }
    }
  },
  async supprimerFichierArchive(f: Pick<FichierArchive, 'id' | 'chemin'>) {
    await supprimerLigne('archives_fichiers', f.id);
    await retirerDocuments([f.chemin]);
  },
  async supprimerArchive(a: Pick<Archive, 'id' | 'fichiers'>) {
    await supprimerLigne('archives', a.id);
    await retirerDocuments(a.fichiers.map((f) => f.chemin));
  },

  /* ----- Bureau : paramètres ----- */
  async enregistrerPoste(p: Omit<Poste, 'id'> & { id?: string }) {
    const { id, ...v } = p;
    const valeurs = { ...v, description: ouNull(v.description) };
    if (id) ok(await sb().from('postes').update(valeurs).eq('id', id));
    else ok(await sb().from('postes').insert(valeurs));
  },
  async supprimerPoste(id: string) { ok(await sb().from('postes').delete().eq('id', id)); },
  async enregistrerCommission(c: Omit<Commission, 'id'> & { id?: string }) {
    const { id, ...v } = c;
    const valeurs = { ...v, description: ouNull(v.description) };
    if (id) ok(await sb().from('commissions').update(valeurs).eq('id', id));
    else ok(await sb().from('commissions').insert(valeurs));
  },
  async supprimerCommission(id: string) { ok(await sb().from('commissions').delete().eq('id', id)); },
  async enregistrerCategorie(c: Omit<Categorie, 'id'> & { id?: string }) {
    const { id, ...v } = c;
    if (id) ok(await sb().from('categories').update(v).eq('id', id));
    else ok(await sb().from('categories').insert(v));
  },
  async supprimerCategorie(id: string) { ok(await sb().from('categories').delete().eq('id', id)); },
  async enregistrerTypeCotisation(t: Omit<TypeCotisation, 'id'> & { id?: string }) {
    const { id, ...v } = t;
    const valeurs = { ...v, description: ouNull(v.description), fin: v.fin || null };
    if (id) ok(await sb().from('types_cotisation').update(valeurs).eq('id', id));
    else ok(await sb().from('types_cotisation').insert(valeurs));
  },
  async supprimerTypeCotisation(id: string) { ok(await sb().from('types_cotisation').delete().eq('id', id)); },
  async enregistrerLieu(l: SaisieLieu) {
    const { id, ...v } = l;
    const valeurs = { ...v, nom: v.nom.trim(), adresse: ouNull(v.adresse), indications: ouNull(v.indications) };
    // Un seul siège : on retire d'abord la marque à l'ancien
    if (valeurs.principal) {
      let q = sb().from('lieux').update({ principal: false }).eq('principal', true);
      if (id) q = q.neq('id', id);
      ok(await q);
    }
    if (id) ok(await sb().from('lieux').update(valeurs).eq('id', id));
    else ok(await sb().from('lieux').insert(valeurs));
  },
  async supprimerLieu(id: string) { await supprimerLigne('lieux', id); },
  async historiquePostes(): Promise<HistoriquePoste[]> {
    return ok(await sb().from('historique_postes').select('*').order('debut', { ascending: false }).limit(300)) as HistoriquePoste[];
  },

  /* ----- Membres (bureau et dirigeants de commission) ----- */
  async membresGestion(): Promise<MembreGestion[]> {
    const rows = ok(await sb().from('membres').select(COLONNES_GESTION).order('prenom').order('nom')) as (Omit<MembreGestion, 'a_un_compte'> & { user_id: string | null })[];
    return rows.map(({ user_id, ...m }) => ({ ...m, a_un_compte: !!user_id }));
  },
  async creerMembre(f: SaisieMembre): Promise<{ membre: MembreGestion; code: string }> {
    return appelGestion('creer', ficheVersServeur(f));
  },
  async modifierMembre(id: string, f: SaisieMembre): Promise<MembreGestion> {
    return (await appelGestion<{ membre: MembreGestion }>('modifier', { id, ...ficheVersServeur(f) })).membre;
  },
  async nommer(id: string, posteId: string | null): Promise<MembreGestion> {
    return (await appelGestion<{ membre: MembreGestion }>('nommer', { id, poste_id: posteId })).membre;
  },
  async nouveauCode(id: string): Promise<string> {
    return (await appelGestion<{ code: string }>('nouveau_code', { id })).code;
  },
  async activerMembre(id: string, actif: boolean): Promise<MembreGestion> {
    return (await appelGestion<{ membre: MembreGestion }>('activer', { id, actif })).membre;
  },

  /* ----- Trésorerie ----- */
  async toutesCotisations(statut: StatutCotisation, depuis = 0): Promise<PageCotisations> {
    const rows = ok(await sb().from('cotisations')
      .select('*, membre:membres!cotisations_membre_fk(prenom,nom), projet:projets(nom)')
      .eq('statut', statut).order('created_at', { ascending: false }).range(depuis, depuis + PAR_PAGE)) as Cotisation[];
    return { lignes: rows.slice(0, PAR_PAGE).map(versCotisation), encore: rows.length > PAR_PAGE };
  },
  async validerCotisation(id: string, statut: StatutCotisation, note?: string) {
    ok(await sb().rpc('valider_cotisation', { p_id: id, p_statut: statut, p_note: note ?? null }));
    envoyerNotifications();
  },
  async enregistrerPaiement(p: PaiementRecu) {
    ok(await sb().rpc('enregistrer_paiement', {
      p_membre: p.membre_id, p_montant: p.montant, p_date: p.date_paiement, p_type: p.type_id, p_projet: p.projet_id,
      p_moyen: p.moyen, p_reference: p.reference, p_note: p.note,
    }));
    envoyerNotifications();
  },
  async lienRecu(path: string): Promise<string> {
    const r = ok(await sb().storage.from('recus').createSignedUrl(path, 3600)) as { signedUrl: string };
    return r.signedUrl;
  },
  async modifierInfoCotisation(i: SaisieNumero) {
    const { id, ...v } = i;
    const valeurs = { ...v, lien_paiement: ouNull(v.lien_paiement) };
    if (id) ok(await sb().from('infos_cotisation').update(valeurs).eq('id', id));
    else ok(await sb().from('infos_cotisation').insert(valeurs));
  },
  /** Le numéro n'est plus affiché, mais reste dans l'historique des paiements */
  async retirerInfoCotisation(id: string) { ok(await sb().from('infos_cotisation').update({ actif: false }).eq('id', id)); },

  /* ----- Caisse et documents ----- */
  async soldeCaisse(): Promise<SoldeCaisse> {
    const [r] = ok(await sb().rpc('solde_caisse')) as SoldeCaisse[];
    return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v)])) as unknown as SoldeCaisse;
  },
  async journalCaisse(depuis = 0): Promise<{ lignes: LigneJournal[]; encore: boolean }> {
    const rows = ok(await sb().rpc('journal_caisse', { p_limite: PAR_PAGE + 1, p_depuis: depuis })) as LigneJournal[];
    return { lignes: rows.slice(0, PAR_PAGE).map((l) => ({ ...l, montant: Number(l.montant) })), encore: rows.length > PAR_PAGE };
  },
  /** Bons visibles : tous pour les finances, les siens pour un bénéficiaire, ceux de sa commission pour un dirigeant */
  async decaissements(seulementMiens = false): Promise<Decaissement[]> {
    let q = sb().from('decaissements').select('*, pieces:pieces_decaissement(*)').order('date_decaissement', { ascending: false }).order('cree_le', { ascending: false });
    if (seulementMiens) q = q.eq('beneficiaire_id', membreCourant().id);
    return (ok(await q) as Decaissement[]).map(versDecaissement);
  },
  async decaissement(id: string): Promise<Decaissement> {
    return versDecaissement(ok(await sb().from('decaissements').select('*, pieces:pieces_decaissement(*)').eq('id', id).single()) as Decaissement);
  },
  async creerDecaissement(d: NouveauDecaissement): Promise<string> {
    const id = ok(await sb().rpc('creer_decaissement', {
      p_montant: d.montant, p_date: d.date, p_motif: d.motif, p_beneficiaire: d.beneficiaire_id, p_beneficiaire_nom: d.beneficiaire_nom,
      p_commission: d.commission_id, p_projet: d.projet_id, p_moyen: d.moyen, p_autorise_par: d.autorise_par,
    })) as string;
    envoyerNotifications();
    return id;
  },
  async confirmerReception(id: string) { ok(await sb().rpc('confirmer_reception', { p_id: id })); },
  async ajouterPiece(id: string, f: File) {
    const fichier = await compresserImage(f);
    const chemin = `${id}/${Date.now()}.${extension(fichier)}`;
    ok(await sb().storage.from('justificatifs').upload(chemin, fichier, { contentType: fichier.type, upsert: false }));
    ok(await sb().rpc('ajouter_piece', { p_id: id, p_chemin: chemin, p_nom: f.name }));
  },
  async lienPiece(chemin: string): Promise<string> {
    const r = ok(await sb().storage.from('justificatifs').createSignedUrl(chemin, 3600)) as { signedUrl: string };
    return r.signedUrl;
  },
  async cloturerDecaissement(id: string, reliquat: number) { ok(await sb().rpc('cloturer_decaissement', { p_id: id, p_reliquat: reliquat })); },
  async rouvrirDecaissement(id: string) { ok(await sb().rpc('rouvrir_decaissement', { p_id: id })); },
  async annulerDecaissement(id: string, motif: string) { ok(await sb().rpc('annuler_decaissement', { p_id: id, p_motif: motif })); },
  async ajouterEntree(e: { montant: number; date: string; motif: string }) {
    ok(await sb().rpc('ajouter_entree', { p_montant: e.montant, p_date: e.date, p_motif: e.motif }));
  },
  async annulerEntree(id: string) { ok(await sb().rpc('annuler_entree', { p_id: id })); },
  /** Reçu d'une cotisation confirmée (le membre lui-même ou la trésorerie) */
  async recu(id: string): Promise<Recu> {
    const c = ok(await sb().from('cotisations')
      .select('*, membre:membres!cotisations_membre_fk(prenom,nom), projet:projets(nom), type:types_cotisation(nom)').eq('id', id).single()) as
      Cotisation & { membre: { prenom: string; nom: string } | null; projet: { nom: string } | null; type: { nom: string } | null };
    const { type, ...reste } = c;
    const v = versCotisation(reste);
    return { ...v, membre_nom: v.membre_nom ?? '', objet: type?.nom ?? c.projet?.nom ?? 'Cotisation générale' };
  },
  async verifierDocument(numero: string, code: string): Promise<DocumentVerifie | null> {
    const r = ok(await sb().rpc('verifier_document', { p_numero: numero, p_code: code })) as DocumentVerifie | null;
    return r ? { ...r, montant: Number(r.montant) } : null;
  },
};

/* ===================================================================== */
/* Démonstration (en mémoire)                                            */
/* ===================================================================== */
const pause = () => new Promise((r) => setTimeout(r, 180));
const nouvelId = () => Math.random().toString(36).slice(2);
const nomMembre = (id: string) => {
  const m = demo.membres.find((x) => x.id === id);
  return m ? `${m.prenom} ${m.nom}` : '?';
};
const nomProjet = (id: string | null) => demo.projets.find((p) => p.id === id)?.nom ?? null;
const posteDemo = (id: string | null) => demo.postes.find((p) => p.id === id) ?? null;
const droitsDemo = (m: Membre) => droitsDuPoste(posteDemo(m.poste_id));
const versMoi = (m: Membre): Moi => {
  const { actif: _a, ...f } = m as Membre & { actif?: boolean };
  return { ...f, droits: droitsDemo(m) };
};
const versGestion = ({ ...m }: (typeof demo.membres)[number]): MembreGestion => ({ ...m, a_un_compte: true });
const codeDemo = () => String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');

/** Mêmes règles que la fonction serveur gerer-membres */
function droitsGestionDemo() {
  const m = membreCourant();
  const d = droitsDemo(m);
  const maCommission = m.responsabilite && m.commission_id ? m.commission_id : null;
  if (!d.membres && !maCommission) throw new Error('Action réservée au bureau et aux dirigeants de commission.');
  return { moi: m, d, maCommission };
}
function cibleDemo(id: string) {
  const { moi: m, d, maCommission } = droitsGestionDemo();
  const c = demo.membres.find((x) => x.id === id);
  if (!c) throw new Error('Membre introuvable.');
  if (c.id === m.id) return c;
  if (c.poste_id && !d.parametres) throw new Error('Ce membre occupe un poste du bureau : seul un responsable avec le droit « Paramètres » peut modifier sa fiche.');
  if (!d.membres && (c.commission_id !== maCommission || c.responsabilite)) throw new Error('Vous pouvez seulement gérer les membres simples de votre commission.');
  return c;
}
function ficheDemo(f: SaisieMembre, cible?: (typeof demo.membres)[number]) {
  const { moi: m, d, maCommission } = droitsGestionDemo();
  if (!f.prenom.trim() || !f.nom.trim()) throw new Error('Le prénom et le nom sont obligatoires.');
  const tel = normaliserTelephone(f.telephone);
  if (tel.length < 11 || tel.length > 15) throw new Error('Numéro de téléphone invalide. Exemple : 77 123 45 67.');
  const doublon = demo.membres.find((x) => x.telephone === tel && x.id !== cible?.id);
  if (doublon) throw new Error(`Ce numéro est déjà celui de ${doublon.prenom} ${doublon.nom}.`);
  const poste = f.poste_id || null;
  if (poste !== (cible?.poste_id ?? null)) {
    if (!d.parametres) throw new Error('Seul un responsable avec le droit « Paramètres » peut nommer à un poste.');
    if (cible?.id === m.id) throw new Error('Vous ne pouvez pas changer votre propre poste. Demandez à un autre responsable.');
  }
  const commission_id = d.membres ? f.commission_id || null : maCommission;
  return {
    prenom: f.prenom.trim(), nom: f.nom.trim(), telephone: tel, quartier: ouNull(f.quartier), categorie_id: f.categorie_id || null,
    commission_id, responsabilite: d.membres ? (commission_id ? f.responsabilite || null : null) : cible?.responsabilite ?? null,
    poste_id: poste, ...(f.date_adhesion ? { date_adhesion: f.date_adhesion } : {}),
  };
}
function tracerDemo(m: Membre, ancien: string | null) {
  if (ancien === m.poste_id) return;
  const auj = new Date().toISOString().slice(0, 10);
  demo.historiquePostes.filter((h) => h.membre_id === m.id && !h.fin).forEach((h) => { h.fin = auj; });
  const p = posteDemo(m.poste_id);
  if (p) demo.historiquePostes.unshift({ id: nouvelId(), membre_id: m.id, membre_nom: `${m.prenom} ${m.nom}`, poste_nom: p.nom, debut: auj, fin: null });
}
function garderAdminDemo() {
  if (!demo.membres.some((m) => m.actif && posteDemo(m.poste_id)?.droit_parametres)) {
    throw new Error('Il doit rester au moins un membre actif avec le droit « Paramètres ». Nommez d\'abord quelqu\'un d\'autre.');
  }
}
/** Applique une modification et l'annule si elle retire le dernier administrateur */
function avecGardeFou(action: () => void, annuler: () => void) {
  action();
  try { garderAdminDemo(); } catch (e) { annuler(); throw e; }
}
function exigerFinancesDemo() {
  if (!droitsDemo(membreCourant()).finances) throw new Error('Action réservée aux responsables des finances');
}
const statutBonDemo = (d: Decaissement) => (d.annule_le ? 'annule' : d.justifie_le ? 'justifie' : d.beneficiaire_id && !d.recu_confirme_le ? 'a_confirmer' : 'a_justifier');
function exigerDemo(droit: 'parametres' | 'tresorerie') {
  if (!droitsDemo(membreCourant())[droit]) throw new Error("Vous n'avez pas le droit de faire cette action.");
}
function enregistrerDemo<T extends { id: string }>(liste: T[], v: Omit<T, 'id'> & { id?: string }) {
  exigerDemo('parametres');
  if (v.id) Object.assign(liste.find((x) => x.id === v.id)!, v);
  else liste.push({ ...v, id: nouvelId() } as T);
}
function retirerDemo<T extends { id: string }>(liste: T[], id: string) {
  exigerDemo('parametres');
  const i = liste.findIndex((x) => x.id === id);
  if (i >= 0) liste.splice(i, 1);
}

const apiDemo: typeof apiSupabase = {
  async chargerMoi(id) {
    const m = demo.membres.find((x) => x.id === id && x.actif);
    return m ? versMoi(m) : null;
  },
  async installer() {
    await pause();
    throw new Error("L'application est déjà installée (mode démonstration).");
  },
  async annuaire() {
    await pause();
    const m = membreCourant();
    const voitTout = droitsDemo(m).membres;
    const maCommission = m.responsabilite ? m.commission_id : null;
    return demo.membres
      .filter((x) => x.actif)
      .map(({ actif: _a, ...x }) => ({ ...x, telephone: x.telephone_visible || voitTout || x.id === m.id || (maCommission && x.commission_id === maCommission) ? x.telephone : null }))
      .sort((a, b) => `${a.prenom} ${a.nom}`.localeCompare(`${b.prenom} ${b.nom}`));
  },
  async referentiel() {
    await pause();
    const tri = <T extends { ordre: number; nom: string }>(l: T[]) => [...l].sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom));
    const lieux = [...demo.lieux].sort((a, b) => Number(b.principal) - Number(a.principal) || a.ordre - b.ordre || a.nom.localeCompare(b.nom));
    return { postes: tri(demo.postes), commissions: tri(demo.commissions), categories: tri(demo.categories), types: tri(demo.typesCotisation), lieux };
  },
  async annonces(limite?: number) {
    await pause();
    const t = [...demo.annonces].sort((a, b) => b.publie_le.localeCompare(a.publie_le)).map((a) => ({ ...a, image_url: a.image }));
    return limite ? t.slice(0, limite) : t;
  },
  async annonce(id) {
    await pause();
    const a = demo.annonces.find((x) => x.id === id);
    return a ? { ...a, image_url: a.image } : null;
  },
  async projets() {
    await pause();
    return demo.projets
      .map((p) => ({
        ...p,
        depense_saisie: p.montant_depense,
        montant_depense: p.montant_depense + demo.decaissements.filter((d) => d.projet_id === p.id && !d.annule_le).reduce((s, d) => s + d.montant - d.reliquat, 0),
        montant_collecte: demo.cotisations.filter((c) => c.projet_id === p.id && c.statut === 'confirme').reduce((s, c) => s + c.montant, 0),
        affiche_url: p.affiche,
      }))
      .sort((a, b) => Number(b.a_la_une) - Number(a.a_la_une));
  },
  async evenements() {
    await pause();
    return [...demo.evenements].sort((a, b) => a.debut.localeCompare(b.debut)).map((e) => {
      const p = demo.presences.filter((x) => x.evenement_id === e.id);
      const mienne = p.find((x) => x.membre_id === moi?.id);
      return { ...e, affiche_url: e.affiche, nb_oui: p.filter((x) => x.reponse).length, nb_non: p.filter((x) => !x.reponse).length, ma_reponse: mienne ? mienne.reponse : null };
    });
  },
  async repondrePresence(evenementId, reponse) {
    await pause();
    const m = membreCourant();
    const p = demo.presences.find((x) => x.evenement_id === evenementId && x.membre_id === m.id);
    if (p) p.reponse = reponse;
    else demo.presences.push({ evenement_id: evenementId, membre_id: m.id, reponse });
  },
  async presencesEvenement(evenementId) {
    await pause();
    return demo.presences.filter((x) => x.evenement_id === evenementId).map((x) => ({ nom: nomMembre(x.membre_id), reponse: x.reponse })).sort((a, b) => a.nom.localeCompare(b.nom));
  },
  async archives() { await pause(); return [...demo.archives].sort((a, b) => b.annee - a.annee).map((a) => ({ ...a, fichiers: [...a.fichiers].sort((x, y) => x.ordre - y.ordre) })); },
  async liensFichiers(chemins) { await pause(); return Object.fromEntries(chemins.map((c) => [c, c])); },
  async documents() { await pause(); return [...demo.documents].sort((a, b) => (b.date_doc ?? '').localeCompare(a.date_doc ?? '')); },
  async infosCotisation() { await pause(); return demo.infosCotisation; },
  async mesCotisations() {
    await pause();
    const m = membreCourant();
    return demo.cotisations.filter((c) => c.membre_id === m.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((c) => ({ ...c, projet_nom: nomProjet(c.projet_id) }));
  },
  async situation(membreId) {
    await pause();
    const m = membreCourant();
    const d = droitsDemo(m);
    const maCommission = m.responsabilite ? m.commission_id : null;
    const visibles = demo.membres.filter((x) => x.actif && (!membreId || x.id === membreId)
      && (x.id === m.id || d.finances || (maCommission && x.commission_id === maCommission)));
    const types = demo.typesCotisation.filter((t) => t.actif).sort((a, b) => a.ordre - b.ordre);
    return visibles.sort((a, b) => `${a.prenom} ${a.nom}`.localeCompare(`${b.prenom} ${b.nom}`)).flatMap((x) => types.map((t): Situation => {
      const unitaire = montantPour(t, x);
      const nb = nbEcheances(t.frequence, t.debut, t.fin, x.date_adhesion);
      const siennes = demo.cotisations.filter((c) => c.membre_id === x.id && c.type_id === t.id);
      const somme = (s: string) => siennes.filter((c) => c.statut === s).reduce((acc, c) => acc + c.montant, 0);
      return { membre_id: x.id, prenom: x.prenom, nom: x.nom, commission_id: x.commission_id, type_id: t.id, montant_unitaire: unitaire, nb_echeances: nb, du: unitaire * nb, paye: somme('confirme'), en_attente: somme('en_attente') };
    }));
  },
  async declarerCotisation(d) {
    await pause();
    demo.cotisations.push({
      id: nouvelId(), membre_id: membreCourant().id, montant: d.montant, date_paiement: d.date_paiement, moyen: d.moyen, reference: d.reference,
      projet_id: d.projet_id, type_id: d.type_id, recu_path: d.fichier ? URL.createObjectURL(d.fichier) : null, statut: 'en_attente', confirme_par_nom: null, confirme_le: null, note: null, created_at: new Date().toISOString(),
    });
  },
  async annulerDeclaration(id) {
    await pause();
    const i = demo.cotisations.findIndex((c) => c.id === id && c.statut === 'en_attente');
    if (i >= 0) demo.cotisations.splice(i, 1);
  },
  async enregistrerAbonnement() { await pause(); },
  async retirerAbonnement() { await pause(); },
  async notificationEssai() { await pause(); return 1; },
  async resultatEssai() { await pause(); return '1 envoyée(s), 0 échec(s), 0 téléphone(s) retiré(s)'; },
  async reglagesNotifications() { await pause(); return { ...demo.reglagesNotifications }; },
  async enregistrerReglagesNotifications(r) {
    await pause();
    exigerDemo('parametres');
    Object.assign(demo.reglagesNotifications, r, { hebdo_heure: r.hebdo_heure?.trim() || null });
  },
  async changerVisibilite(visible) {
    await pause();
    const m = demo.membres.find((x) => x.id === membreCourant().id);
    if (m) m.telephone_visible = visible;
  },
  async enregistrerAnnonce(a, image) {
    await pause();
    const { id, image: ancienne = null, ...v } = a;
    const chemin = image === undefined ? ancienne : image ? URL.createObjectURL(await compresserImage(image, QUALITE_AFFICHE)) : null;
    if (id) Object.assign(demo.annonces.find((x) => x.id === id)!, v, { image: chemin, modifie_le: new Date().toISOString() });
    else {
      const m = membreCourant();
      demo.annonces.push({ ...v, image: chemin, image_url: null, modifie_le: null, id: nouvelId(), auteur_nom: `${m.prenom} ${m.nom}`, publie_le: new Date().toISOString() });
    }
  },
  async supprimerAnnonce(a) { await pause(); demo.annonces.splice(demo.annonces.findIndex((x) => x.id === a.id), 1); },
  async creerEvenement(e, affiche = null) {
    await pause();
    const chemin = affiche ? URL.createObjectURL(await compresserImage(affiche, QUALITE_AFFICHE)) : null;
    demo.evenements.push({ ...e, lieu: e.lieu.trim() || null, affiche: chemin, position_le: e.latitude != null ? new Date().toISOString() : null, id: nouvelId() });
  },
  async changerAfficheEvenement(e, affiche) {
    await pause();
    demo.evenements.find((x) => x.id === e.id)!.affiche = affiche ? URL.createObjectURL(await compresserImage(affiche, QUALITE_AFFICHE)) : null;
  },
  async partagerPositionEvenement(id, p) {
    await pause();
    const e = demo.evenements.find((x) => x.id === id);
    if (!e) throw new Error('Événement introuvable.');
    if (e.organisateur_id !== membreCourant().id && !droitsDemo(membreCourant()).publication) throw new Error("Seul l'organisateur ou le bureau peut indiquer la position.");
    Object.assign(e, p, { position_le: new Date().toISOString() });
  },
  async supprimerEvenement(e) { await pause(); demo.evenements.splice(demo.evenements.findIndex((x) => x.id === e.id), 1); },
  async enregistrerProjet(p, affiche) {
    await pause();
    if (p.a_la_une) demo.projets.forEach((x) => { x.a_la_une = false; });
    const { affiche: ancienne = null, ...v } = p;
    const chemin = affiche === undefined ? ancienne : affiche ? URL.createObjectURL(await compresserImage(affiche, QUALITE_AFFICHE)) : null;
    if (v.id) Object.assign(demo.projets.find((x) => x.id === v.id)!, v, { affiche: chemin });
    else demo.projets.push({ ...v, affiche: chemin, id: nouvelId() });
  },
  async supprimerProjet(p) { await pause(); demo.projets.splice(demo.projets.findIndex((x) => x.id === p.id), 1); },
  async ajouterDocument(d, fichier) {
    await pause();
    const f = fichier ? await compresserImage(fichier) : null;
    demo.documents.push({
      id: nouvelId(), titre: d.titre.trim(), type: d.type, date_doc: d.date_doc || null,
      lien: f ? null : d.lien.trim() || null, chemin: f ? URL.createObjectURL(f) : null, type_fichier: f?.type ?? null, taille: f?.size ?? null,
    });
  },
  async supprimerDocument(d) { await pause(); demo.documents.splice(demo.documents.findIndex((x) => x.id === d.id), 1); },
  async ajouterArchive(a, fichiers = []) {
    await pause();
    const id = nouvelId();
    demo.archives.push({ ...a, resume: a.resume.trim() || null, id, fichiers: [] });
    await this.ajouterFichiersArchive(id, fichiers, 0);
    return id;
  },
  async ajouterFichiersArchive(archiveId, fichiers, ordreDepart) {
    const a = demo.archives.find((x) => x.id === archiveId)!;
    for (const [i, brut] of fichiers.entries()) {
      const f = await compresserImage(brut);
      a.fichiers.push({ id: nouvelId(), archive_id: archiveId, chemin: URL.createObjectURL(f), nom: brut.name, type_fichier: f.type, taille: f.size, ordre: ordreDepart + i });
    }
  },
  async supprimerFichierArchive(f) {
    await pause();
    for (const a of demo.archives) { const i = a.fichiers.findIndex((x) => x.id === f.id); if (i >= 0) a.fichiers.splice(i, 1); }
  },
  async supprimerArchive(a) { await pause(); demo.archives.splice(demo.archives.findIndex((x) => x.id === a.id), 1); },

  async enregistrerPoste(p) {
    await pause();
    const avant = p.id ? { ...posteDemo(p.id)! } : null;
    avecGardeFou(() => enregistrerDemo(demo.postes, p), () => { if (avant) Object.assign(posteDemo(avant.id)!, avant); });
  },
  async supprimerPoste(id) {
    await pause();
    const n = demo.membres.filter((m) => m.poste_id === id).length;
    if (n) throw new Error(`Ce poste est encore attribué à ${n} membre(s). Retirez-le d'abord de leur fiche.`);
    retirerDemo(demo.postes, id);
  },
  async enregistrerCommission(c) { await pause(); enregistrerDemo(demo.commissions, c); },
  async supprimerCommission(id) {
    await pause();
    retirerDemo(demo.commissions, id);
    demo.membres.filter((m) => m.commission_id === id).forEach((m) => { m.commission_id = null; m.responsabilite = null; });
  },
  async enregistrerCategorie(c) { await pause(); enregistrerDemo(demo.categories, c); },
  async supprimerCategorie(id) {
    await pause();
    retirerDemo(demo.categories, id);
    demo.membres.filter((m) => m.categorie_id === id).forEach((m) => { m.categorie_id = null; });
  },
  async enregistrerTypeCotisation(t) { await pause(); enregistrerDemo(demo.typesCotisation, { ...t, fin: t.fin || null }); },
  async supprimerTypeCotisation(id) {
    await pause();
    if (demo.cotisations.some((c) => c.type_id === id)) throw new Error('Des paiements utilisent cette règle : désactivez-la plutôt que de la supprimer.');
    retirerDemo(demo.typesCotisation, id);
  },
  async enregistrerLieu(l) {
    await pause();
    if (!droitsDemo(membreCourant()).publication && !droitsDemo(membreCourant()).parametres) throw new Error("Vous n'avez pas le droit de faire cette action.");
    if (l.principal) demo.lieux.forEach((x) => { if (x.id !== l.id) x.principal = false; });
    const v = { ...l, adresse: l.adresse?.trim() || null, indications: l.indications?.trim() || null };
    if (v.id) Object.assign(demo.lieux.find((x) => x.id === v.id)!, v);
    else demo.lieux.push({ ...v, id: nouvelId() });
  },
  async supprimerLieu(id) {
    await pause();
    demo.lieux.splice(demo.lieux.findIndex((x) => x.id === id), 1);
    demo.evenements.filter((e) => e.lieu_id === id).forEach((e) => { e.lieu_id = null; });
  },
  async historiquePostes() { await pause(); return [...demo.historiquePostes]; },

  async membresGestion() {
    await pause();
    const { d, maCommission, moi: m } = droitsGestionDemo();
    return demo.membres
      .filter((x) => d.membres || d.finances || x.id === m.id || x.commission_id === maCommission)
      .sort((a, b) => `${a.prenom} ${a.nom}`.localeCompare(`${b.prenom} ${b.nom}`)).map(versGestion);
  },
  async creerMembre(f) {
    await pause();
    const v = ficheDemo(f);
    const m = { id: nouvelId(), telephone_visible: !!f.telephone_visible, date_adhesion: new Date().toISOString().slice(0, 10), actif: true, ...v };
    demo.membres.push(m);
    tracerDemo(m, null);
    return { membre: versGestion(m), code: codeDemo() };
  },
  async modifierMembre(id, f) {
    await pause();
    const m = cibleDemo(id);
    const v = ficheDemo(f, m);
    const avant = { ...m };
    avecGardeFou(() => Object.assign(m, v), () => Object.assign(m, avant));
    tracerDemo(m, avant.poste_id);
    return versGestion(m);
  },
  async nommer(id, posteId) {
    await pause();
    exigerDemo('parametres');
    const m = cibleDemo(id);
    if (m.id === membreCourant().id) throw new Error('Vous ne pouvez pas changer votre propre poste. Demandez à un autre responsable.');
    if (!m.actif) throw new Error("Ce membre est désactivé. Réactivez-le d'abord.");
    const ancien = m.poste_id;
    avecGardeFou(() => { m.poste_id = posteId; }, () => { m.poste_id = ancien; });
    tracerDemo(m, ancien);
    return versGestion(m);
  },
  async nouveauCode(id) {
    await pause();
    const m = cibleDemo(id);
    if (!m.actif) throw new Error("Ce membre est désactivé. Réactivez-le d'abord.");
    return codeDemo();
  },
  async activerMembre(id, actif) {
    await pause();
    const m = cibleDemo(id);
    if (id === membreCourant().id && !actif) throw new Error('Vous ne pouvez pas désactiver votre propre compte.');
    avecGardeFou(() => { m.actif = actif; }, () => { m.actif = !actif; });
    return versGestion(m);
  },

  async toutesCotisations(statut, depuis = 0) {
    await pause();
    const toutes = demo.cotisations
      .filter((c) => c.statut === statut)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((c) => ({ ...c, membre_nom: nomMembre(c.membre_id), projet_nom: nomProjet(c.projet_id) }));
    return { lignes: toutes.slice(depuis, depuis + PAR_PAGE), encore: toutes.length > depuis + PAR_PAGE };
  },
  async validerCotisation(id, statut, note) {
    await pause();
    exigerDemo('tresorerie');
    const m = membreCourant();
    const c = demo.cotisations.find((x) => x.id === id);
    if (!c) throw new Error('Cotisation introuvable');
    Object.assign(c, { statut, note: note ?? c.note, confirme_par_nom: statut === 'en_attente' ? null : `${m.prenom} ${m.nom}`, confirme_le: statut === 'en_attente' ? null : new Date().toISOString() });
  },
  async enregistrerPaiement(p) {
    await pause();
    exigerDemo('tresorerie');
    if (!(p.montant > 0)) throw new Error('Montant invalide');
    const m = membreCourant();
    demo.cotisations.push({
      id: nouvelId(), membre_id: p.membre_id, montant: p.montant, date_paiement: p.date_paiement, moyen: p.moyen, reference: p.reference,
      projet_id: p.projet_id, type_id: p.type_id, recu_path: null, statut: 'confirme', confirme_par_nom: `${m.prenom} ${m.nom}`,
      confirme_le: new Date().toISOString(), note: p.note, created_at: new Date().toISOString(),
    });
  },
  async lienRecu(path) { return path; },
  async modifierInfoCotisation(i) {
    await pause();
    exigerDemo('tresorerie');
    const v = { ...i, lien_paiement: i.lien_paiement?.trim() || null };
    if (v.id) Object.assign(demo.infosCotisation.find((x) => x.id === v.id)!, v);
    else demo.infosCotisation.push({ ...v, id: nouvelId() });
  },
  async retirerInfoCotisation(id) {
    await pause();
    exigerDemo('tresorerie');
    demo.infosCotisation.splice(demo.infosCotisation.findIndex((x) => x.id === id), 1);
  },

  async soldeCaisse() {
    await pause();
    exigerFinancesDemo();
    const somme = (l: { montant: number }[]) => l.reduce((a, x) => a + x.montant, 0);
    const bons = demo.decaissements.filter((d) => !d.annule_le);
    const cot = somme(demo.cotisations.filter((c) => c.statut === 'confirme'));
    const autres = somme(demo.entreesCaisse.filter((e) => !e.annule_le));
    const sorties = somme(bons);
    const reliquats = bons.reduce((a, d) => a + d.reliquat, 0);
    const ouverts = bons.filter((d) => !d.justifie_le);
    return { total_cotisations: cot, total_autres: autres, total_decaisse: sorties, total_reliquats: reliquats, solde: cot + autres - sorties + reliquats, bons_a_justifier: ouverts.length, montant_a_justifier: somme(ouverts) };
  },
  async journalCaisse(depuis = 0) {
    await pause();
    exigerFinancesDemo();
    const parJour = new Map<string, { montant: number; n: number }>();
    demo.cotisations.filter((c) => c.statut === 'confirme').forEach((c) => {
      const j = parJour.get(c.date_paiement) ?? { montant: 0, n: 0 };
      parJour.set(c.date_paiement, { montant: j.montant + c.montant, n: j.n + 1 });
    });
    const lignes: LigneJournal[] = [
      ...[...parJour].map(([jour, v]): LigneJournal => ({ jour, nature: 'cotisations', montant: v.montant, libelle: `Cotisations et dons (${v.n} paiement${v.n > 1 ? 's' : ''})`, reference_id: null, quand: null })),
      ...demo.entreesCaisse.filter((e) => !e.annule_le).map((e): LigneJournal => ({ jour: e.date_entree, nature: 'entree', montant: e.montant, libelle: e.motif, reference_id: e.id, quand: e.cree_le })),
      ...demo.decaissements.filter((d) => !d.annule_le).map((d): LigneJournal => ({ jour: d.date_decaissement, nature: 'decaissement', montant: d.montant, libelle: `${d.numero} · ${d.motif} · ${d.beneficiaire_nom}`, reference_id: d.id, quand: d.cree_le })),
      ...demo.decaissements.filter((d) => !d.annule_le && d.reliquat > 0).map((d): LigneJournal => ({ jour: d.justifie_le!.slice(0, 10), nature: 'reliquat', montant: d.reliquat, libelle: `Reliquat rendu · ${d.numero}`, reference_id: d.id, quand: d.justifie_le })),
    ].sort((a, b) => b.jour.localeCompare(a.jour) || (b.quand ?? '').localeCompare(a.quand ?? ''));
    return { lignes: lignes.slice(depuis, depuis + PAR_PAGE), encore: lignes.length > depuis + PAR_PAGE };
  },
  async decaissements(seulementMiens = false) {
    await pause();
    const m = membreCourant();
    const d = droitsDemo(m);
    const maCommission = m.responsabilite ? m.commission_id : null;
    return demo.decaissements
      .filter((x) => (seulementMiens ? x.beneficiaire_id === m.id : d.finances || x.beneficiaire_id === m.id || (maCommission && x.commission_id === maCommission)))
      .sort((a, b) => b.date_decaissement.localeCompare(a.date_decaissement) || b.cree_le.localeCompare(a.cree_le))
      .map((x) => ({ ...x, pieces: [...x.pieces] }));
  },
  async decaissement(id) {
    await pause();
    const x = demo.decaissements.find((b) => b.id === id);
    if (!x) throw new Error('Bon introuvable');
    return { ...x, pieces: [...x.pieces] };
  },
  async creerDecaissement(d) {
    await pause();
    exigerDemo('tresorerie');
    if (!(d.montant > 0)) throw new Error('Montant invalide');
    if (!d.motif.trim()) throw new Error('Indiquez le motif du décaissement');
    const m = membreCourant();
    const nom = d.beneficiaire_id ? nomMembre(d.beneficiaire_id) : d.beneficiaire_nom.trim();
    if (!nom) throw new Error("Indiquez qui reçoit l'argent");
    const annee = d.date.slice(0, 4);
    const n = demo.decaissements.filter((x) => x.numero.startsWith(`BD-${annee}`)).length + 1;
    const id = nouvelId();
    demo.decaissements.push({
      id, numero: `BD-${annee}-${String(n).padStart(4, '0')}`, code_verif: nouvelId(), date_decaissement: d.date, montant: d.montant, moyen: d.moyen,
      motif: d.motif.trim(), commission_id: d.commission_id, projet_id: d.projet_id, beneficiaire_id: d.beneficiaire_id, beneficiaire_nom: nom,
      autorise_par_nom: d.autorise_par, cree_par_nom: `${m.prenom} ${m.nom}`, cree_le: new Date().toISOString(), recu_confirme_le: null,
      reliquat: 0, justifie_le: null, justifie_par_nom: null, annule_le: null, annule_motif: null, pieces: [],
    });
    return id;
  },
  async confirmerReception(id) {
    await pause();
    const x = demo.decaissements.find((b) => b.id === id);
    if (!x || x.beneficiaire_id !== membreCourant().id || x.recu_confirme_le || x.annule_le) throw new Error('Ce bon ne vous est pas destiné, ou il est déjà confirmé.');
    x.recu_confirme_le = new Date().toISOString();
  },
  async ajouterPiece(id, f) {
    await pause();
    const x = demo.decaissements.find((b) => b.id === id);
    const m = membreCourant();
    if (!x || x.justifie_le || x.annule_le || !(droitsDemo(m).tresorerie || x.beneficiaire_id === m.id)) throw new Error('Vous ne pouvez pas ajouter de facture à ce bon.');
    const fichier = await compresserImage(f);
    const piece: PieceJustificative = { id: nouvelId(), decaissement_id: id, chemin: URL.createObjectURL(fichier), nom: f.name, ajoute_par_nom: `${m.prenom} ${m.nom}`, ajoute_le: new Date().toISOString() };
    x.pieces.push(piece);
  },
  async lienPiece(chemin) { return chemin; },
  async cloturerDecaissement(id, reliquat) {
    await pause();
    exigerDemo('tresorerie');
    const x = demo.decaissements.find((b) => b.id === id);
    if (!x || x.annule_le || x.justifie_le) throw new Error('Bon introuvable, annulé ou déjà clôturé.');
    if (reliquat < 0 || reliquat > x.montant) throw new Error('Le reliquat ne peut pas dépasser le montant remis.');
    const m = membreCourant();
    Object.assign(x, { reliquat, justifie_le: new Date().toISOString(), justifie_par_nom: `${m.prenom} ${m.nom}` });
  },
  async rouvrirDecaissement(id) {
    await pause();
    exigerDemo('tresorerie');
    const x = demo.decaissements.find((b) => b.id === id);
    if (x && !x.annule_le) Object.assign(x, { reliquat: 0, justifie_le: null, justifie_par_nom: null });
  },
  async annulerDecaissement(id, motif) {
    await pause();
    exigerDemo('tresorerie');
    if (!motif.trim()) throw new Error("Indiquez le motif de l'annulation");
    const x = demo.decaissements.find((b) => b.id === id);
    if (!x || x.annule_le) throw new Error('Bon introuvable ou déjà annulé.');
    Object.assign(x, { annule_le: new Date().toISOString(), annule_motif: motif.trim() });
  },
  async ajouterEntree(e) {
    await pause();
    exigerDemo('tresorerie');
    if (!(e.montant > 0)) throw new Error('Montant invalide');
    const m = membreCourant();
    demo.entreesCaisse.push({ id: nouvelId(), date_entree: e.date, montant: e.montant, motif: e.motif.trim(), cree_par_nom: `${m.prenom} ${m.nom}`, cree_le: new Date().toISOString(), annule_le: null });
  },
  async annulerEntree(id) {
    await pause();
    exigerDemo('tresorerie');
    const e = demo.entreesCaisse.find((x) => x.id === id);
    if (e) e.annule_le = new Date().toISOString();
  },
  async recu(id) {
    await pause();
    const c = demo.cotisations.find((x) => x.id === id);
    if (!c) throw new Error('Reçu introuvable');
    const objet = demo.typesCotisation.find((t) => t.id === c.type_id)?.nom ?? nomProjet(c.projet_id) ?? 'Cotisation générale';
    const numero = c.numero_recu ?? (c.statut === 'confirme' ? `RC-${(c.confirme_le ?? c.created_at).slice(0, 4)}-${String(demo.cotisations.indexOf(c) + 1).padStart(4, '0')}` : null);
    return { ...c, numero_recu: numero, code_verif: c.code_verif ?? 'demo', membre_nom: nomMembre(c.membre_id), projet_nom: nomProjet(c.projet_id), objet };
  },
  async verifierDocument(numero) {
    await pause();
    const b = demo.decaissements.find((x) => x.numero === numero);
    if (b) return { type: 'bon', numero, date: b.date_decaissement, montant: b.montant, personne: b.beneficiaire_nom, objet: b.motif, statut: statutBonDemo(b) };
    return null;
  },
};

export const api = MODE_DEMO ? apiDemo : apiSupabase;
