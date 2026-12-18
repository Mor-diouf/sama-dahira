/**
 * Lecture d'un PDF dans l'application, page par page (PDF.js).
 * Chrome sur Android n'affiche pas les PDF dans une page : sans ce lecteur, le fichier serait téléchargé.
 * Version « legacy » de PDF.js : compatible avec les téléphones plus anciens.
 * Les pages sont dessinées au moment où elles arrivent à l'écran, pour ménager la mémoire du téléphone.
 */
import { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import urlTravailleur from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = urlTravailleur;

type DocumentPdf = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
const ZOOMS = [1, 1.5, 2, 3];

export default function LecteurPdf({ url, onEchec }: { url: string; onEchec?: () => void }) {
  const [doc, setDoc] = useState<DocumentPdf | null>(null);
  const [formats, setFormats] = useState<number[]>([]);  // hauteur / largeur de chaque page
  const [erreur, setErreur] = useState(false);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    let annule = false;
    const tache = pdfjs.getDocument({ url, isEvalSupported: false });
    tache.promise.then(async (d) => {
      const f: number[] = [];
      for (let i = 1; i <= d.numPages; i++) {
        const v = (await d.getPage(i)).getViewport({ scale: 1 });
        f.push(v.height / v.width);
      }
      if (!annule) { setFormats(f); setDoc(d); }
    }).catch(() => { if (!annule) { setErreur(true); onEchec?.(); } });
    return () => { annule = true; tache.destroy(); };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  if (erreur) return <p className="petit muted">Ce PDF ne peut pas être affiché ici. Utilisez le bouton « Ouvrir » pour le lire avec le téléphone.</p>;
  if (!doc) return <div className="squelette" style={{ height: 420, borderRadius: 12 }} aria-label="Chargement du PDF" />;

  return (
    <>
      <div className="ligne-entre" style={{ marginBottom: 8 }}>
        <span className="tres-petit muted">{doc.numPages} page{doc.numPages > 1 ? 's' : ''}</span>
        <span className="ligne" style={{ gap: 6 }}>
          <button type="button" className="btn btn-clair btn-petit" onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0} aria-label="Réduire"><ZoomOut size={15} /></button>
          <span className="tres-petit" style={{ minWidth: 40, textAlign: 'center' }}>{ZOOMS[zoom] * 100} %</span>
          <button type="button" className="btn btn-clair btn-petit" onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1} aria-label="Agrandir"><ZoomIn size={15} /></button>
        </span>
      </div>
      <div className="lecteur-pdf">
        <div style={{ width: `${ZOOMS[zoom] * 100}%` }}>
          {formats.map((ratio, i) => <PagePdf key={`${zoom}-${i}`} doc={doc} numero={i + 1} ratio={ratio} />)}
        </div>
      </div>
    </>
  );
}

function PagePdf({ doc, numero, ratio }: { doc: DocumentPdf; numero: number; ratio: number }) {
  const boite = useRef<HTMLDivElement>(null);
  const toile = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = boite.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); o.disconnect(); } }, { rootMargin: '600px 0px' });
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !toile.current || !boite.current) return;
    let tache: { cancel: () => void } | null = null;
    let annule = false;
    (async () => {
      const page = await doc.getPage(numero);
      if (annule || !toile.current || !boite.current) return;
      const largeur = boite.current.clientWidth;
      const echelle = (largeur / page.getViewport({ scale: 1 }).width) * Math.min(window.devicePixelRatio || 1, 2);
      const vue = page.getViewport({ scale: echelle });
      const c = toile.current;
      c.width = Math.floor(vue.width);
      c.height = Math.floor(vue.height);
      const t = page.render({ canvasContext: c.getContext('2d')!, viewport: vue });
      tache = t;
      await t.promise.catch(() => undefined);
    })();
    return () => { annule = true; tache?.cancel(); };
  }, [visible, doc, numero]);

  return (
    <div ref={boite} className="page-pdf" style={{ aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={toile} aria-label={`Page ${numero}`} />
    </div>
  );
}
