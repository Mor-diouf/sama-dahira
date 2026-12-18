/**
 * Données fictives du mode démonstration (utilisé tant que Supabase n'est pas configuré).
 * Les dates sont calculées à partir d'aujourd'hui pour que la démo reste toujours à jour.
 */
import type {
  Annonce, Archive, Categorie, Commission, Cotisation, Decaissement, DocumentDahira, Evenement, HistoriquePoste, InfoCotisation, Lieu, Membre, ReglagesNotifications, Poste, Projet, TypeCotisation,
} from './types';

function dans(jours: number, h = 20, m = 0) {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}
const jourISO = (jours: number) => dans(jours, 12).slice(0, 10);

// Générateur pseudo-aléatoire déterministe : la démo est identique à chaque ouverture
let graine = 7;
const alea = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
const choisir = <T,>(t: T[]) => t[Math.floor(alea() * t.length)];

const PRENOMS_H = ['Mamadou', 'Cheikh', 'Fallou', 'Modou', 'Serigne Saliou', 'Abdou', 'Moustapha', 'Ibrahima', 'Ousmane', 'Aliou', 'Babacar', 'Mor', 'Bassirou', 'Pape', 'Saliou', 'Massamba', 'Khadim', 'Lamine'];
const PRENOMS_F = ['Fatou', 'Aminata', 'Mame Diarra', 'Sokhna', 'Khady', 'Awa', 'Ndeye', 'Mariama', 'Bineta', 'Coumba', 'Astou', 'Seynabou', 'Mame Fama', 'Adja', 'Rokhaya'];
const NOMS = ['Diop', 'Ndiaye', 'Fall', 'Mbaye', 'Gueye', 'Sow', 'Faye', 'Sarr', 'Thiam', 'Cissé', 'Seck', 'Ba', 'Ndour', 'Lô', 'Mbacké', 'Kane', 'Diagne', 'Sène', 'Touré', 'Niang'];
const QUARTIERS = ['Parcelles Assainies', 'Médina', 'Guédiawaye', 'Pikine', 'Grand Yoff', 'Thiaroye', 'Keur Massar', 'Rufisque', 'Ouakam'];

const poste = (id: string, nom: string, ordre: number, d: [boolean, boolean, boolean, boolean, boolean], description: string | null = null): Poste => ({
  id, nom, description, ordre, droit_membres: d[0], droit_publication: d[1], droit_finances: d[2], droit_tresorerie: d[3], droit_parametres: d[4],
});
export const postes: Poste[] = [
  poste('po-admin', "Administrateur de l'application", 0, [true, true, true, true, true], "Installe et règle l'application. Tous les droits."),
  poste('po-diawrigne', 'Diawrigne (Président)', 1, [true, true, true, false, true], 'Dirige le Dahira.'),
  poste('po-sg', 'Secrétaire général', 2, [true, true, true, false, true], 'Accepte les nouveaux membres, convoque les réunions, rédige les comptes rendus.'),
  poste('po-tresorier', 'Trésorier', 3, [false, false, true, true, false], "Reçoit l'argent et confirme les cotisations."),
  poste('po-commissaire', 'Commissaire aux comptes', 4, [false, false, true, false, false], 'Contrôle les comptes, sans pouvoir les modifier.'),
  poste('po-bureau', 'Membre du bureau', 5, [true, true, false, false, false], 'Publie les annonces et gère les membres.'),
];

export const commissions: Commission[] = ['Café gui', 'Organisation', 'Sonorisation', 'Finance', 'Culturelle', 'Audio & visuel', 'Administration']
  .map((nom, i) => ({ id: `co-${i}`, nom, description: null, ordre: i + 1 }));
const co = (nom: string) => commissions.find((c) => c.nom === nom)!.id;

export const categories: Categorie[] = [
  { id: 'ca-h', nom: 'Homme', ordre: 1 },
  { id: 'ca-f', nom: 'Femme', ordre: 2 },
  { id: 'ca-e', nom: 'Enfant', ordre: 3 },
];

// Dernier vendredi, il y a 10 semaines
const vendredi = (() => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 2) % 7) - 70);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const debutMois = (() => {
  const d = new Date();
  d.setMonth(d.getMonth() - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
})();

export const typesCotisation: TypeCotisation[] = [
  { id: 't-vendredi', nom: 'Cotisation du vendredi', description: 'Chaque vendredi', montant: 100, frequence: 'hebdomadaire', debut: vendredi, fin: null, montants_categorie: { 'ca-e': 50 }, actif: true, ordre: 1 },
  { id: 't-mois', nom: 'Cotisation mensuelle', description: 'Chaque mois', montant: 1000, frequence: 'mensuelle', debut: debutMois, fin: null, montants_categorie: { 'ca-f': 500, 'ca-e': 0 }, actif: true, ordre: 2 },
  { id: 't-adhesion', nom: "Frais d'adhésion", description: "Une seule fois, à l'inscription", montant: 200, frequence: 'adhesion', debut: jourISO(-30), fin: null, montants_categorie: {}, actif: true, ordre: 3 },
];

export const DEMO_PROFILS = {
  membre: 'm-ibrahima',
  dirigeant: 'm-fatou',
  secretaire: 'm-aminata',
  tresorier: 'm-modou',
} as const;

type MembreDemo = Membre & { actif: boolean };
const fiche = (m: Partial<MembreDemo> & Pick<Membre, 'id' | 'prenom' | 'nom' | 'telephone'>): MembreDemo => ({
  quartier: null, commission_id: null, poste_id: null, responsabilite: null, categorie_id: 'ca-h', telephone_visible: true, date_adhesion: jourISO(-800), actif: true, ...m,
});

export const membres: MembreDemo[] = [
  fiche({ id: 'm-ibrahima', prenom: 'Ibrahima', nom: 'Ndiaye', telephone: '221771112233', quartier: 'Parcelles Assainies', commission_id: co('Culturelle'), date_adhesion: '2021-03-14' }),
  fiche({ id: 'm-aminata', prenom: 'Aminata', nom: 'Sarr', telephone: '221762223344', quartier: 'Médina', commission_id: co('Administration'), poste_id: 'po-sg', categorie_id: 'ca-f', date_adhesion: '2018-09-02' }),
  fiche({ id: 'm-modou', prenom: 'Modou', nom: 'Fall', telephone: '221783334455', quartier: 'Grand Yoff', commission_id: co('Finance'), poste_id: 'po-tresorier', date_adhesion: '2016-01-20' }),
  fiche({ id: 'm-cheikh', prenom: 'Cheikh', nom: 'Mbacké', telephone: '221704445566', quartier: 'Médina', poste_id: 'po-diawrigne', date_adhesion: '2015-05-11' }),
  fiche({ id: 'm-sokhna', prenom: 'Sokhna', nom: 'Gueye', telephone: '221775556677', quartier: 'Pikine', commission_id: co('Finance'), poste_id: 'po-commissaire', categorie_id: 'ca-f', telephone_visible: false, date_adhesion: '2017-11-30' }),
  fiche({ id: 'm-fatou', prenom: 'Fatou', nom: 'Diop', telephone: '221776667788', quartier: 'Guédiawaye', commission_id: co('Café gui'), responsabilite: 'dirigeant', categorie_id: 'ca-f', date_adhesion: '2019-04-05' }),
];
for (let i = 0; i < 43; i++) {
  const femme = alea() < 0.45;
  const tel = `2217${choisir(['0', '6', '7', '8'])}${String(Math.floor(alea() * 1e7)).padStart(7, '0')}`;
  membres.push(fiche({
    id: `m-${i}`,
    prenom: choisir(femme ? PRENOMS_F : PRENOMS_H),
    nom: choisir(NOMS),
    telephone: tel,
    quartier: choisir(QUARTIERS),
    commission_id: alea() < 0.7 ? choisir(commissions).id : null,
    categorie_id: alea() < 0.1 ? 'ca-e' : femme ? 'ca-f' : 'ca-h',
    telephone_visible: alea() < 0.6,
    date_adhesion: alea() < 0.15 ? jourISO(-Math.floor(alea() * 25)) : `${2012 + Math.floor(alea() * 13)}-0${1 + Math.floor(alea() * 9)}-1${Math.floor(alea() * 9)}`,
  }));
}
membres.find((m) => m.id === 'm-3')!.responsabilite = membres.find((m) => m.id === 'm-3')!.commission_id ? 'adjoint' : null;

export const historiquePostes: HistoriquePoste[] = [
  { id: 'h1', membre_id: 'm-cheikh', membre_nom: 'Cheikh Mbacké', poste_nom: 'Diawrigne (Président)', debut: jourISO(-300), fin: null },
  { id: 'h2', membre_id: 'm-aminata', membre_nom: 'Aminata Sarr', poste_nom: 'Secrétaire général', debut: jourISO(-300), fin: null },
  { id: 'h3', membre_id: 'm-modou', membre_nom: 'Modou Fall', poste_nom: 'Trésorier', debut: jourISO(-300), fin: null },
  { id: 'h4', membre_id: 'm-sokhna', membre_nom: 'Sokhna Gueye', poste_nom: 'Commissaire aux comptes', debut: jourISO(-300), fin: null },
  { id: 'h5', membre_id: 'm-4', membre_nom: 'Ancien membre', poste_nom: 'Trésorier', debut: jourISO(-665), fin: jourISO(-300) },
];

export const annonces: Annonce[] = [
  { id: 'a1', titre: 'Préparatifs du Grand Magal', texte: "Chers disciples, la commission Organisation lance les préparatifs du Grand Magal de Touba. Les cotisations pour le transport et la restauration sont ouvertes dès aujourd'hui.\n\nQue Serigne Touba agrée nos efforts.", important: true, auteur_nom: 'Cheikh Mbacké', image: null, image_url: null, modifie_le: null, publie_le: dans(-1, 9, 30) },
  { id: 'a2', titre: 'Kourel de vendredi', texte: 'Le kourel se réunit vendredi après la prière de Ichâ à Keur Serigne Bi. Les nouveaux membres de la commission culturelle sont les bienvenus.', important: false, auteur_nom: 'Aminata Sarr', image: null, image_url: null, modifie_le: null, publie_le: dans(-3, 18) },
  { id: 'a3', titre: 'Bilan de la journée de Set Setal', texte: "Merci aux 65 membres présents pour le nettoyage de la mosquée du quartier. Les photos sont disponibles dans l'onglet Archives.", important: false, auteur_nom: 'Aminata Sarr', image: null, image_url: null, modifie_le: null, publie_le: dans(-8, 11) },
  { id: 'a4', titre: 'Numéro officiel de cotisation', texte: "Les cotisations se font sur le numéro du trésorier, visible dans l'onglet Cotiser.", important: true, auteur_nom: 'Modou Fall', image: null, image_url: null, modifie_le: null, publie_le: dans(-15, 10) },
];

export const projets: Omit<Projet, 'montant_collecte' | 'affiche_url'>[] = [
  { id: 'p1', nom: 'Participation au Grand Magal', description: 'Transport, hébergement et restauration des membres pour le Magal de Touba, plus la contribution du Dahira.', responsable: 'Cheikh Mbacké', statut: 'en_cours', objectif: 3500000, montant_depense: 450000, date_debut: jourISO(-30), date_fin: jourISO(60), a_la_une: true, affiche: null },
  { id: 'p2', nom: 'Matériel de sonorisation', description: 'Achat de micros et d\'un amplificateur pour les kourels.', responsable: 'Modou Fall', statut: 'en_cours', objectif: 1800000, montant_depense: 0, date_debut: jourISO(-90), date_fin: jourISO(30), a_la_une: false, affiche: null },
  { id: 'p3', nom: 'Fulk du Ramadan', description: 'Contribution du Dahira au Fulk.', responsable: 'Aminata Sarr', statut: 'termine', objectif: 900000, montant_depense: 870000, date_debut: jourISO(-300), date_fin: jourISO(-200), a_la_une: false, affiche: null },
];

/** Positions fictives, pour la démonstration seulement */
export const lieux: Lieu[] = [
  { id: 'l1', nom: 'Keur Serigne Bi (siège)', adresse: 'Guédiawaye', indications: 'Portail vert, en face de la boutique.', latitude: 14.7766, longitude: -17.3962, principal: true, ordre: 0 },
  { id: 'l2', nom: 'Mosquée du quartier', adresse: 'Guédiawaye', indications: null, latitude: 14.7731, longitude: -17.3905, principal: false, ordre: 1 },
];

export const evenements: Omit<Evenement, 'nb_oui' | 'nb_non' | 'ma_reponse' | 'affiche_url'>[] = [
  { id: 'e1', titre: 'Réunion du bureau', type: 'reunion', debut: dans(4, 20, 30), lieu: null, lieu_id: 'l1', description: 'Ordre du jour : préparatifs du Magal, bilan financier des deux derniers mois.', affiche: null, organisateur_id: null, organisateur_nom: null, latitude: null, longitude: null, position_le: null },
  { id: 'e2', titre: 'Kourel et récital de xassaïdes', type: 'religieux', debut: dans(2, 21), lieu: null, lieu_id: 'l1', description: 'Récital de xassaïdes par le kourel du Dahira, suivi d\'une causerie.', affiche: null, organisateur_id: null, organisateur_nom: null, latitude: null, longitude: null, position_le: null },
  { id: 'e3', titre: 'Journée de collecte', type: 'collecte', debut: dans(14, 9), lieu: 'Guédiawaye', lieu_id: null, description: 'Collecte pour le projet Grand Magal.', affiche: null, organisateur_id: null, organisateur_nom: null, latitude: null, longitude: null, position_le: null },
  { id: 'e4', titre: 'Ziar à Touba', type: 'sortie', debut: dans(23, 6), lieu: 'Départ : Keur Serigne Bi', lieu_id: 'l1', description: 'Visite pieuse à Touba. Merci de confirmer votre présence.', affiche: null, organisateur_id: null, organisateur_nom: null, latitude: null, longitude: null, position_le: null },
  { id: 'e6', titre: 'Set Setal de la mosquée', type: 'collecte', debut: dans(-8, 8), lieu: null, lieu_id: 'l2', description: 'Journée de nettoyage.', affiche: null, organisateur_id: null, organisateur_nom: null, latitude: null, longitude: null, position_le: null },
];

export const presences: { evenement_id: string; membre_id: string; reponse: boolean }[] = [];
for (const e of evenements.filter((x) => x.type === 'reunion' || x.type === 'sortie')) {
  for (const m of membres.slice(3)) if (alea() < 0.55) presences.push({ evenement_id: e.id, membre_id: m.id, reponse: alea() < 0.82 });
}

export const archives: Archive[] = [
  { id: 'r1', titre: 'Set Setal de la mosquée', annee: new Date().getFullYear(), resume: '65 membres mobilisés pour le nettoyage et la peinture de la mosquée du quartier.', lien_photos: 'https://drive.google.com', lien_compte_rendu: null, fichiers: [] },
  { id: 'r2', titre: 'Grand Magal de Touba', annee: new Date().getFullYear(), resume: 'Contribution du Dahira remise au comité d\'organisation.', lien_photos: 'https://drive.google.com', lien_compte_rendu: 'https://drive.google.com', fichiers: [] },
];

export const documents: DocumentDahira[] = [
  { id: 'd1', titre: 'Règlement intérieur du Dahira', type: 'reglement', lien: 'https://drive.google.com', chemin: null, type_fichier: null, taille: null, date_doc: jourISO(-400) },
  { id: 'd2', titre: 'Compte rendu : réunion du bureau', type: 'compte_rendu', lien: 'https://drive.google.com', chemin: null, type_fichier: null, taille: null, date_doc: jourISO(-56) },
];

export const infosCotisation: InfoCotisation[] = [
  { id: 'i1', numero: '700000001', operateur: 'Wave', titulaire: 'Trésorier du Dahira', lien_paiement: null },
  { id: 'i2', numero: '770000002', operateur: 'Orange Money', titulaire: 'Trésorier du Dahira', lien_paiement: null },
];

export const cotisations: Cotisation[] = [];
let n = 0;
const coti = (c: Partial<Cotisation> & Pick<Cotisation, 'membre_id' | 'montant'>): Cotisation => ({
  id: `c${n++}`, date_paiement: jourISO(-5), moyen: 'Wave', reference: null, projet_id: null, type_id: null, recu_path: null,
  statut: 'confirme', confirme_par_nom: 'Modou Fall', confirme_le: dans(-4), note: null, created_at: dans(-5), ...c,
});
// Cotisations régulières : certains membres à jour, d'autres en retard
for (const m of membres) {
  const assiduite = alea();
  const complet = assiduite > 0.45; // environ la moitié des membres est à jour
  const semaines = complet ? 11 : Math.floor(10 * assiduite);
  if (semaines) cotisations.push(coti({ membre_id: m.id, montant: semaines * (m.categorie_id === 'ca-e' ? 50 : 100), type_id: 't-vendredi', date_paiement: jourISO(-3), moyen: choisir(['Wave', 'Espèces']) }));
  const mois = complet ? 3 : Math.floor(2 * assiduite);
  const parMois = m.categorie_id === 'ca-f' ? 500 : m.categorie_id === 'ca-e' ? 0 : 1000;
  if (mois && parMois) cotisations.push(coti({ membre_id: m.id, montant: mois * parMois, type_id: 't-mois', date_paiement: jourISO(-10), moyen: choisir(['Wave', 'Orange Money']) }));
  if (alea() < 0.3) cotisations.push(coti({ membre_id: m.id, montant: choisir([2000, 5000, 10000]), projet_id: choisir(['p1', 'p1', 'p2']), date_paiement: jourISO(-Math.floor(alea() * 60)) }));
}
for (const [p, montant] of [['p1', 1450000], ['p2', 820000], ['p3', 900000]] as const) {
  cotisations.push(coti({ membre_id: 'm-cheikh', montant, projet_id: p, date_paiement: jourISO(-20), note: 'Collecte groupée' }));
}
cotisations.push(
  coti({ membre_id: 'm-ibrahima', montant: 10000, date_paiement: jourISO(-2), reference: 'TX8F2K', projet_id: 'p1', statut: 'en_attente', confirme_par_nom: null, confirme_le: null, created_at: dans(-2) }),
  coti({ membre_id: 'm-4', montant: 1000, date_paiement: jourISO(-1), reference: 'WV-99812', type_id: 't-mois', statut: 'en_attente', confirme_par_nom: null, confirme_le: null, created_at: dans(-1) }),
  coti({ membre_id: 'm-9', montant: 400, date_paiement: jourISO(0), moyen: 'Orange Money', type_id: 't-vendredi', statut: 'en_attente', confirme_par_nom: null, confirme_le: null, created_at: dans(0, 9) }),
);

/* ----- Caisse ----- */
export const entreesCaisse: { id: string; date_entree: string; montant: number; motif: string; cree_par_nom: string; cree_le: string; annule_le: string | null }[] = [
  { id: 'en1', date_entree: jourISO(-90), montant: 350000, motif: 'Solde de départ de la caisse', cree_par_nom: 'Modou Fall', cree_le: dans(-90), annule_le: null },
];

const bon = (b: Partial<Decaissement> & Pick<Decaissement, 'id' | 'numero' | 'montant' | 'motif' | 'beneficiaire_nom'>): Decaissement => ({
  code_verif: 'demo', date_decaissement: jourISO(-5), moyen: 'Espèces', commission_id: null, projet_id: null, beneficiaire_id: null,
  autorise_par_nom: 'Aminata Sarr', cree_par_nom: 'Modou Fall', cree_le: dans(-5), recu_confirme_le: null, reliquat: 0,
  justifie_le: null, justifie_par_nom: null, annule_le: null, annule_motif: null, pieces: [], ...b,
});
const an = new Date().getFullYear();
export const decaissements: Decaissement[] = [
  bon({ id: 'bd1', numero: `BD-${an}-0001`, montant: 120000, motif: 'Location des chaises et de la bâche', beneficiaire_nom: 'Cheikh Mbacké', beneficiaire_id: 'm-cheikh', commission_id: co('Organisation'), date_decaissement: jourISO(-40), cree_le: dans(-40), recu_confirme_le: dans(-40), reliquat: 5000, justifie_le: dans(-35), justifie_par_nom: 'Modou Fall',
    pieces: [{ id: 'pj1', decaissement_id: 'bd1', chemin: 'https://drive.google.com', nom: 'facture-location.jpg', ajoute_par_nom: 'Cheikh Mbacké', ajoute_le: dans(-36) }] }),
  bon({ id: 'bd2', numero: `BD-${an}-0002`, montant: 75000, motif: 'Café et berndé du Grand Magal', beneficiaire_nom: 'Fatou Diop', beneficiaire_id: 'm-fatou', commission_id: co('Café gui'), projet_id: 'p1', date_decaissement: jourISO(-3), cree_le: dans(-3) }),
  bon({ id: 'bd3', numero: `BD-${an}-0003`, montant: 300000, motif: 'Contribution du Dahira au Fulk', beneficiaire_nom: 'Comité d\u2019organisation du Fulk', projet_id: 'p3', moyen: 'Wave', autorise_par_nom: 'Cheikh Mbacké', date_decaissement: jourISO(-2), cree_le: dans(-2) }),
];

export const reglagesNotifications: ReglagesNotifications = {
  heure_envoi: 10, veille_actif: true, hebdo_actif: true, hebdo_jour: 5, hebdo_heure: '21:00', retard_actif: true,
};
