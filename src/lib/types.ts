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
  date_debut: string | null;
  date_fin: string | null;
  a_la_une: boolean;
}

export interface Evenement {
  id: string;
  titre: string;
  type: TypeEvenement;
  debut: string;
  lieu: string | null;
  description: string | null;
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
}

export interface DocumentDahira {
  id: string;
  titre: string;
  type: TypeDocument;
  lien: string;
  date_doc: string | null;
}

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
