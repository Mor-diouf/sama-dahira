export type StatutProjet = 'idee' | 'en_cours' | 'termine';
export type TypeEvenement = 'reunion' | 'religieux' | 'collecte' | 'sortie';
export type StatutCotisation = 'en_attente' | 'confirme' | 'rejete';
export type TypeDocument = 'compte_rendu' | 'reglement' | 'affiche' | 'autre';
export type Responsabilite = 'dirigeant' | 'adjoint';
export type Frequence = 'hebdomadaire' | 'mensuelle' | 'annuelle' | 'adhesion';

/* ----- Organisation (réglée dans Bureau > Paramètres) ----- */
export type Droit = 'membres' | 'publication' | 'finances' | 'tresorerie' | 'parametres';
export type Droits = Record<Droit, boolean>;

export interface Poste {
  id: string;
  nom: string;
  description: string | null;
  ordre: number;
  droit_membres: boolean;
  droit_publication: boolean;
  droit_finances: boolean;
  droit_tresorerie: boolean;
  droit_parametres: boolean;
}

export interface Commission {
  id: string;
  nom: string;
  description: string | null;
  ordre: number;
}

export interface Categorie {
  id: string;
  nom: string;
  ordre: number;
}

export interface TypeCotisation {
  id: string;
  nom: string;
  description: string | null;
  montant: number;
  frequence: Frequence;
  debut: string;
  fin: string | null;
  /** Montant selon la catégorie du membre : { idCategorie: montant } */
  montants_categorie: Record<string, number>;
  actif: boolean;
  ordre: number;
}

export interface HistoriquePoste {
  id: string;
  membre_id: string;
  membre_nom: string;
  poste_nom: string;
  debut: string;
  fin: string | null;
}

export const LIBELLE_DROIT: Record<Droit, { titre: string; texte: string }> = {
  membres: { titre: 'Membres', texte: 'Ajouter, modifier et désactiver les membres, choisir les dirigeants de commission' },
  publication: { titre: 'Publication', texte: 'Annonces, événements, projets, documents et archives' },
  finances: { titre: 'Voir les finances', texte: 'Voir toutes les cotisations et qui est en retard, sans rien modifier' },
  tresorerie: { titre: 'Trésorerie', texte: 'Confirmer les cotisations, enregistrer les paiements, numéros officiels' },
  parametres: { titre: 'Paramètres', texte: 'Postes, commissions, règles de cotisation, nominations au bureau' },
};

export const LIBELLE_FREQUENCE: Record<Frequence, string> = {
  hebdomadaire: 'Chaque semaine',
  mensuelle: 'Chaque mois',
  annuelle: 'Chaque année',
  adhesion: "Une fois, à l'adhésion",
};

export const LIBELLE_RESPONSABILITE: Record<Responsabilite, string> = {
  dirigeant: '🎩 Dirigeant',
  adjoint: 'Adjoint',
};

/** Droits effectifs d'un poste : « Paramètres » comprend « Membres », « Trésorerie » comprend « Voir les finances » */
export function droitsDuPoste(p: Poste | null | undefined): Droits {
  return {
    membres: !!p && (p.droit_membres || p.droit_parametres),
    publication: !!p?.droit_publication,
    finances: !!p && (p.droit_finances || p.droit_tresorerie),
    tresorerie: !!p?.droit_tresorerie,
    parametres: !!p?.droit_parametres,
  };
}
export const AUCUN_DROIT: Droits = droitsDuPoste(null);

/* ----- Membres ----- */
export interface Membre {
  id: string;
  prenom: string;
  nom: string;
  telephone: string | null;
  quartier: string | null;
  commission_id: string | null;
  poste_id: string | null;
  responsabilite: Responsabilite | null;
  categorie_id: string | null;
  telephone_visible: boolean;
  date_adhesion: string | null;
}

/** Membre connecté, avec les droits de son poste */
export interface Moi extends Membre {
  droits: Droits;
}

/** Accès à l'espace bureau : un poste avec au moins un droit, ou dirigeant / adjoint d'une commission */
export const estResponsableCommission = (m: Membre | null) => !!m?.responsabilite && !!m.commission_id;
export const accesBureau = (m: Moi | null) => !!m && (Object.values(m.droits).some(Boolean) || estResponsableCommission(m));

export interface Annonce {
  id: string;
  titre: string;
  texte: string;
  important: boolean;
  auteur_nom: string | null;
  publie_le: string;
  /** Chemin de l'image dans l'espace « affiches », et son adresse publique */
  image: string | null;
  image_url: string | null;
  modifie_le: string | null;
}

export interface Projet {
  id: string;
  nom: string;
  description: string | null;
  responsable: string | null;
  statut: StatutProjet;
  objectif: number;
  montant_collecte: number;
  montant_depense: number;
  /** Part des dépenses saisie à la main (le reste vient des bons de décaissement) */
  depense_saisie?: number;
  date_debut: string | null;
  date_fin: string | null;
  a_la_une: boolean;
  /** Chemin de l'affiche dans le stockage, et son adresse pour l'afficher */
  affiche: string | null;
  affiche_url: string | null;
}

export interface Evenement {
  id: string;
  titre: string;
  type: TypeEvenement;
  debut: string;
  lieu: string | null;
  /** Lieu enregistré (Bureau > Lieux), avec sa position sur la carte */
  lieu_id: string | null;
  description: string | null;
  /** Chemin de l'affiche dans le stockage, et son adresse pour l'afficher */
  affiche: string | null;
  affiche_url: string | null;
  /** Membre qui reçoit le Dahira (il partage la position exacte) */
  organisateur_id: string | null;
  organisateur_nom: string | null;
  /** Position exacte propre à l'événement (sinon celle du lieu enregistré) */
  latitude: number | null;
  longitude: number | null;
  position_le: string | null;
  nb_oui: number;
  nb_non: number;
  ma_reponse: boolean | null;
}

export interface Archive {
  id: string;
  titre: string;
  annee: number;
  resume: string | null;
  lien_photos: string | null;
  lien_compte_rendu: string | null;
  /** Photos et comptes rendus envoyés dans l'application */
  fichiers: FichierArchive[];
}

export interface FichierArchive {
  id: string;
  archive_id: string;
  chemin: string;
  nom: string | null;
  type_fichier: string;
  taille: number | null;
  ordre: number;
}

export interface Cotisation {
  id: string;
  membre_id: string;
  membre_nom?: string;
  montant: number;
  date_paiement: string;
  moyen: string | null;
  reference: string | null;
  projet_id: string | null;
  projet_nom?: string | null;
  type_id: string | null;
  recu_path: string | null;
  statut: StatutCotisation;
  numero_recu?: string | null;
  code_verif?: string | null;
  confirme_par_nom: string | null;
  confirme_le: string | null;
  note: string | null;
  created_at: string;
}

/** Une ligne de situation : un membre face à une règle de cotisation */
export interface Situation {
  membre_id: string;
  prenom: string;
  nom: string;
  commission_id: string | null;
  type_id: string;
  montant_unitaire: number;
  nb_echeances: number;
  du: number;
  paye: number;
  en_attente: number;
}

export interface InfoCotisation {
  id: string;
  numero: string;
  operateur: string;
  titulaire: string;
  /** Lien qui ouvre directement le paiement (ex. lien Wave Business) */
  lien_paiement: string | null;
}

/* ----- Lieux ----- */
export interface Lieu {
  id: string;
  nom: string;
  adresse: string | null;
  indications: string | null;
  latitude: number | null;
  longitude: number | null;
  principal: boolean;
  ordre: number;
}

export interface DocumentDahira {
  id: string;
  titre: string;
  type: TypeDocument;
  /** Lien externe (Google Drive…), ou null si le document est un fichier de l'application */
  lien: string | null;
  /** Fichier dans l'espace « documents » (PDF ou image) */
  chemin: string | null;
  type_fichier: string | null;
  taille: number | null;
  date_doc: string | null;
}

export const estImage = (type: string | null | undefined) => !!type && type.startsWith('image/');
export const estPdf = (type: string | null | undefined) => type === 'application/pdf';

export const LIBELLE_TYPE_EVT: Record<TypeEvenement, string> = {
  reunion: 'Réunion',
  religieux: 'Religieux',
  collecte: 'Collecte',
  sortie: 'Sortie',
};

export const LIBELLE_STATUT_PROJET: Record<StatutProjet, string> = {
  idee: 'Idée',
  en_cours: 'En cours',
  termine: 'Terminé',
};

export const LIBELLE_STATUT_COTI: Record<StatutCotisation, string> = {
  en_attente: 'En attente',
  confirme: 'Confirmé',
  rejete: 'Rejeté',
};

export const LIBELLE_TYPE_DOC: Record<TypeDocument, string> = {
  compte_rendu: 'Compte rendu',
  reglement: 'Règlement',
  affiche: 'Affiche',
  autre: 'Autre',
};

/* ----- Gestion des membres ----- */
export interface MembreGestion extends Membre {
  actif: boolean;
  /** false : fiche sans compte de connexion (le bouton « Nouveau code » en crée un) */
  a_un_compte: boolean;
}

export interface FicheMembreSaisie {
  prenom: string;
  nom: string;
  telephone: string;
  quartier: string;
  commission_id: string;
  responsabilite: Responsabilite | '';
  categorie_id: string;
  poste_id: string;
  date_adhesion: string;
}

/** Peut ouvrir et modifier la fiche (mêmes règles que la fonction serveur) */
export function peutGerer(moi: Moi, cible: MembreGestion) {
  if (cible.id === moi.id) return true;
  if (cible.poste_id) return moi.droits.parametres;
  if (moi.droits.membres) return true;
  return estResponsableCommission(moi) && cible.commission_id === moi.commission_id && !cible.responsabilite;
}

/* ----- Caisse ----- */
export type StatutBon = 'a_confirmer' | 'a_justifier' | 'justifie' | 'annule';

export interface PieceJustificative {
  id: string;
  decaissement_id: string;
  chemin: string;
  nom: string | null;
  ajoute_par_nom: string | null;
  ajoute_le: string;
}

export interface Decaissement {
  id: string;
  numero: string;
  code_verif: string;
  date_decaissement: string;
  montant: number;
  moyen: string | null;
  motif: string;
  commission_id: string | null;
  projet_id: string | null;
  beneficiaire_id: string | null;
  beneficiaire_nom: string;
  autorise_par_nom: string | null;
  cree_par_nom: string;
  cree_le: string;
  recu_confirme_le: string | null;
  reliquat: number;
  justifie_le: string | null;
  justifie_par_nom: string | null;
  annule_le: string | null;
  annule_motif: string | null;
  pieces: PieceJustificative[];
}

export const statutBon = (d: Pick<Decaissement, 'annule_le' | 'justifie_le' | 'beneficiaire_id' | 'recu_confirme_le'>): StatutBon =>
  d.annule_le ? 'annule' : d.justifie_le ? 'justifie' : d.beneficiaire_id && !d.recu_confirme_le ? 'a_confirmer' : 'a_justifier';

export const LIBELLE_STATUT_BON: Record<StatutBon, string> = {
  a_confirmer: 'Réception à confirmer',
  a_justifier: 'Factures attendues',
  justifie: 'Justifié',
  annule: 'Annulé',
};

export interface SoldeCaisse {
  total_cotisations: number;
  total_autres: number;
  total_decaisse: number;
  total_reliquats: number;
  solde: number;
  bons_a_justifier: number;
  montant_a_justifier: number;
}

export interface LigneJournal {
  jour: string;
  nature: 'cotisations' | 'entree' | 'decaissement' | 'reliquat';
  montant: number;
  libelle: string;
  reference_id: string | null;
  quand: string | null;
}

/** Résultat de la vérification d'un document imprimé (code QR) */
export interface DocumentVerifie {
  type: 'bon' | 'recu';
  numero: string;
  date: string;
  montant: number;
  personne: string;
  objet: string;
  statut: string;
}

/** Données d'un reçu de cotisation */
export interface Recu extends Cotisation {
  membre_nom: string;
  objet: string;
}

/* ----- Notifications ----- */
export interface ReglagesNotifications {
  /** Heure d'envoi des rappels (heure du Sénégal) */
  heure_envoi: number;
  veille_actif: boolean;
  hebdo_actif: boolean;
  /** 1 = lundi … 5 = vendredi … 7 = dimanche */
  hebdo_jour: number;
  /** Heure du Dahira, affichée dans le rappel (« 21:00 ») */
  hebdo_heure: string | null;
  retard_actif: boolean;
}
