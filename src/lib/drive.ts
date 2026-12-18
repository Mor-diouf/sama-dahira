/**
 * Liens Google Drive et Google Docs : adresse d'aperçu à intégrer dans l'application.
 * Le fichier ou le dossier doit être partagé « Tous les utilisateurs qui ont le lien ».
 */
export function apercuGoogle(lien: string | null | undefined): { url: string; dossier: boolean } | null {
  if (!lien) return null;
  let u: URL;
  try { u = new URL(lien); } catch { return null; }
  const id = (re: RegExp) => u.pathname.match(re)?.[1] ?? null;

  if (u.hostname === 'drive.google.com') {
    const dossier = id(/\/folders\/([\w-]+)/);
    if (dossier) return { url: `https://drive.google.com/embeddedfolderview?id=${dossier}#grid`, dossier: true };
    const fichier = id(/\/file\/d\/([\w-]+)/) ?? u.searchParams.get('id');
    if (fichier) return { url: `https://drive.google.com/file/d/${fichier}/preview`, dossier: false };
  }
  if (u.hostname === 'docs.google.com') {
    const m = u.pathname.match(/\/(document|spreadsheets|presentation)\/d\/([\w-]+)/);
    if (m) return { url: `https://docs.google.com/${m[1]}/d/${m[2]}/preview`, dossier: false };
  }
  return null;
}
