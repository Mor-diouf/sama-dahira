/**
 * Réduit une photo avant l'envoi (1600 px au plus, JPEG) : une photo de téléphone passe de 3-5 Mo à 200-400 Ko.
 * L'espace de stockage gratuit de Supabase (1 Go) suffit ainsi pour des milliers de reçus.
 * Les PDF et les fichiers non lisibles par le navigateur (HEIC sur certains téléphones) sont envoyés tels quels.
 */
const COTE_MAX = 1600;
const QUALITE = 0.72;

/** Réglages pour une affiche : elle contient du texte qui doit rester lisible */
export const QUALITE_AFFICHE = { coteMax: 2048, qualite: 0.85 };

export async function compresserImage(fichier: File, { coteMax = COTE_MAX, qualite = QUALITE } = {}): Promise<File> {
  if (!fichier.type.startsWith('image/') || fichier.type === 'image/gif') return fichier;
  try {
    const image = await createImageBitmap(fichier);
    const echelle = Math.min(1, coteMax / Math.max(image.width, image.height));
    const largeur = Math.round(image.width * echelle);
    const hauteur = Math.round(image.height * echelle);
    const canvas = document.createElement('canvas');
    canvas.width = largeur;
    canvas.height = hauteur;
    const ctx = canvas.getContext('2d');
    if (!ctx) return fichier;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, largeur, hauteur);
    ctx.drawImage(image, 0, 0, largeur, hauteur);
    image.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', qualite));
    if (!blob || blob.size >= fichier.size) return fichier;
    const nom = fichier.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], nom, { type: 'image/jpeg' });
  } catch {
    return fichier;
  }
}
