import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, MODE_DEMO } from './supabase';
import { api, definirMembreCourant } from './api';
import { DEMO_PROFILS } from './demo';
import { normaliserTelephone } from './format';
import { DOMAINE_IDENTIFIANT } from '../config';
import { oublierCeTelephone } from './notifications';
import type { Moi } from './types';

export type ProfilDemo = keyof typeof DEMO_PROFILS;

interface AuthCtx {
  membre: Moi | null;
  pret: boolean;
  connecter: (telephone: string, code: string, profilDemo?: ProfilDemo) => Promise<void>;
  deconnecter: () => Promise<void>;
  majMembre: (m: Partial<Moi>) => void;
  /** Relit la fiche et les droits (après un changement de poste, par exemple) */
  rafraichir: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);
const CLE_DEMO = 'sama-dahira-demo-profil';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [membre, setMembre] = useState<Moi | null>(null);
  const [pret, setPret] = useState(false);

  const appliquer = useCallback((m: Moi | null) => {
    definirMembreCourant(m);
    setMembre(m);
  }, []);

  const idCourant = useCallback(async (): Promise<string | null> => {
    if (MODE_DEMO) {
      try { return localStorage.getItem(CLE_DEMO); } catch { return null; }
    }
    const { data } = await supabase!.auth.getSession();
    return data.session?.user.id ?? null;
  }, []);

  useEffect(() => {
    idCourant()
      .then(async (id) => appliquer(id ? await api.chargerMoi(id) : null))
      .catch(() => appliquer(null))
      .finally(() => setPret(true));
    if (MODE_DEMO) return;
    const { data: abo } = supabase!.auth.onAuthStateChange((evt) => {
      if (evt === 'SIGNED_OUT') appliquer(null);
    });
    return () => abo.subscription.unsubscribe();
  }, [appliquer, idCourant]);

  const connecter = useCallback(async (telephone: string, code: string, profilDemo?: ProfilDemo) => {
    if (MODE_DEMO) {
      const id = DEMO_PROFILS[profilDemo ?? 'membre'];
      try { localStorage.setItem(CLE_DEMO, id); } catch { /* ignoré */ }
      appliquer(await api.chargerMoi(id));
      return;
    }
    const tel = normaliserTelephone(telephone);
    if (tel.length < 11) throw new Error('Numéro de téléphone invalide.');
    const { data, error } = await supabase!.auth.signInWithPassword({ email: `${tel}@${DOMAINE_IDENTIFIANT}`, password: code.trim() });
    if (error) throw new Error(error.message);
    const m = await api.chargerMoi(data.user.id);
    if (!m) {
      await supabase!.auth.signOut();
      throw new Error("Ce compte n'est relié à aucun membre. Contactez le bureau.");
    }
    appliquer(m);
  }, [appliquer]);

  const deconnecter = useCallback(async () => {
    if (MODE_DEMO) {
      try { localStorage.removeItem(CLE_DEMO); } catch { /* ignoré */ }
    } else {
      await oublierCeTelephone();
      await supabase!.auth.signOut();
    }
    appliquer(null);
  }, [appliquer]);

  const majMembre = useCallback((p: Partial<Moi>) => {
    setMembre((m) => {
      const n = m ? { ...m, ...p } : m;
      definirMembreCourant(n);
      return n;
    });
  }, []);

  const rafraichir = useCallback(async () => {
    const id = await idCourant();
    if (id) {
      const m = await api.chargerMoi(id);
      if (m) appliquer(m);
    }
  }, [appliquer, idCourant]);

  return <Ctx.Provider value={{ membre, pret, connecter, deconnecter, majMembre, rafraichir }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth hors AuthProvider');
  return c;
}

/** À utiliser dans les pages protégées : le membre est forcément connecté */
export function useMoi(): Moi {
  return useAuth().membre!;
}
