import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { accesBureau } from './lib/types';
import { ReferentielProvider } from './lib/referentiel';
import { Layout } from './components/Layout';
import { Logo } from './components/Mosquee';
import Connexion from './pages/Connexion';
import Accueil from './pages/Accueil';
import Membres from './pages/Membres';
import Annonces from './pages/Annonces';
import LireAnnonce from './pages/LireAnnonce';
import Projets from './pages/Projets';
import Calendrier from './pages/Calendrier';
import Archives from './pages/Archives';
import Cotiser from './pages/Cotiser';
import Documents from './pages/Documents';
import LireDocument from './pages/LireDocument';
import LireArchive from './pages/LireArchive';
import Plus from './pages/Plus';
import Bureau from './pages/Bureau';
import MesBons from './pages/MesBons';
import Document, { Verifier } from './pages/Document';

export default function App() {
  const { membre, pret } = useAuth();

  if (!pret) {
    return (
      <div className="connexion" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Logo taille={120} />
      </div>
    );
  }
  if (!membre) return <Connexion />;

  return (
    <ReferentielProvider key={membre.id}>
      <Routes>
        <Route path="document/:type/:id" element={<Document />} />
        <Route path="verifier" element={<Verifier />} />
        <Route element={<Layout />}>
          <Route index element={<Accueil />} />
          <Route path="membres" element={<Membres />} />
          <Route path="annonces" element={<Annonces />} />
          <Route path="annonces/:id" element={<LireAnnonce />} />
          <Route path="projets" element={<Projets />} />
          <Route path="calendrier" element={<Calendrier />} />
          <Route path="archives" element={<Archives />} />
          <Route path="archives/:id" element={<LireArchive />} />
          <Route path="cotiser" element={<Cotiser />} />
          <Route path="documents" element={<Documents />} />
          <Route path="documents/:id" element={<LireDocument />} />
          <Route path="plus" element={<Plus />} />
          <Route path="bons" element={<MesBons />} />
          {accesBureau(membre) && <Route path="bureau" element={<Bureau />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ReferentielProvider>
  );
}
