import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, messageErreur, type Referentiel } from './api';
import type { Poste } from './types';

/** Postes, commissions, catégories et règles de cotisation : chargés une fois, partagés par toutes les pages */
interface RefCtx extends Referentiel {
  pret: boolean;
  erreur: string | null;
  recharger: () => Promise<void>;
  poste: (id: string | null | undefined) => Poste | null;
  nomPoste: (id: string | null | undefined) => string | null;
  nomCommission: (id: string | null | undefined) => string | null;
  nomCategorie: (id: string | null | undefined) => string | null;
}

const VIDE: Referentiel = { postes: [], commissions: [], categories: [], types: [], lieux: [] };
const Ctx = createContext<RefCtx | null>(null);

export function ReferentielProvider({ children }: { children: ReactNode }) {
  const [ref, setRef] = useState<Referentiel>(VIDE);
  const [pret, setPret] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = useCallback(async () => {
    try {
      setRef(await api.referentiel());
      setErreur(null);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setPret(true);
    }
  }, []);

  useEffect(() => { recharger(); }, [recharger]);

  const valeur = useMemo<RefCtx>(() => {
    const postes = new Map(ref.postes.map((p) => [p.id, p]));
    const commissions = new Map(ref.commissions.map((c) => [c.id, c.nom]));
    const categories = new Map(ref.categories.map((c) => [c.id, c.nom]));
    return {
      ...ref, pret, erreur, recharger,
      poste: (id) => (id ? postes.get(id) ?? null : null),
      nomPoste: (id) => (id ? postes.get(id)?.nom ?? null : null),
      nomCommission: (id) => (id ? commissions.get(id) ?? null : null),
      nomCategorie: (id) => (id ? categories.get(id) ?? null : null),
    };
  }, [ref, pret, erreur, recharger]);

  return <Ctx.Provider value={valeur}>{children}</Ctx.Provider>;
}

export function useReferentiel() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useReferentiel hors ReferentielProvider');
  return c;
}
