/** Réglages du Dahira : modifiez librement ces textes */
export const DAHIRA = {
  nom: 'Dahira Tazawoudou Choubane',
  /** Nom en arabe, affiché sur l'écran de connexion */
  nomArabe: 'دائرة تزود الشباب',
  /** Nom court, affiché sous l'icône du téléphone (12 caractères maximum) */
  nomCourt: 'Tazawoudou',
  sousTitre: 'Dahira des disciples de Serigne Touba',
  ville: 'Touba Guédiawaye',
  /** Lieu de réunion, affiché sur les bons et les reçus */
  siege: 'Keur Serigne Bi',
  /** Message affiché sous le formulaire de connexion */
  aide: "Vous n'avez pas de code ? Demandez-le à un membre du bureau.",
};

/**
 * Clé publique des notifications (VAPID). Elle peut être publiée sans risque.
 * Sa clé privée se trouve dans les secrets de la fonction Supabase « notifier ».
 * Si vous la changez, chaque membre devra réactiver les notifications.
 */
export const CLE_PUBLIQUE_NOTIFICATIONS = 'BDbc2vMzdjv3qrI2i-DxjrnxyWR1u9-mBC0iwHNkpjjKqaqaKOF0D-9lVuKHt1LQQO3ECYfzDrrbZjJ8ARVBSEE';

/**
 * Domaine technique utilisé pour transformer un numéro de téléphone en identifiant Supabase.
 * Il doit être identique dans scripts/import-membres.mjs. Aucun e-mail n'est envoyé.
 */
export const DOMAINE_IDENTIFIANT = import.meta.env.VITE_AUTH_DOMAIN || 'membres.sama-dahira.app';
