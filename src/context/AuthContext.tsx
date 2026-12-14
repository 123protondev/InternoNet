import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOutUser, signInWithGoogle } from '../lib/firebase.ts';
import {
  checkAdminRole,
  ensureCustomerProvisioned,
  fetchPackagesCatalog,
} from '../services/ispDataService.ts';
import { DEFAULT_ISP_PACKAGES } from '../lib/ispCatalog.ts';
import type { CustomerAccount, IspPackage, UserRole } from '../types/isp.ts';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  activePortalRole: UserRole;
  setActivePortalRole: (role: UserRole) => void;
  customer: CustomerAccount | null;
  packages: IspPackage[];
  loadingProfile: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activePortalRole, setActivePortalRoleState] = useState<UserRole>('customer');
  const [customer, setCustomer] = useState<CustomerAccount | null>(null);
  const [packages, setPackages] = useState<IspPackage[]>(DEFAULT_ISP_PACKAGES);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadWorkspaceForUser = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setIsAdmin(false);
      setActivePortalRoleState('customer');
      setCustomer(null);
      try {
        const publicPkgs = await fetchPackagesCatalog(false);
        setPackages(publicPkgs);
      } catch {
        setPackages(DEFAULT_ISP_PACKAGES);
      }
      return;
    }

    setLoadingProfile(true);
    setAuthError(null);
    try {
      const adminFlag = await checkAdminRole(currentUser);
      setIsAdmin(adminFlag);
      const loadedPackages = await fetchPackagesCatalog(true);
      setPackages(loadedPackages);
      const provisioned = await ensureCustomerProvisioned(
        currentUser,
        loadedPackages,
        adminFlag,
      );
      setCustomer(provisioned);
    } catch (error) {
      console.error('Failed loading workspace:', error);
      setAuthError(
        error instanceof Error
          ? error.message
          : 'Unable to load your subscriber workspace.',
      );
    } finally {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void loadWorkspaceForUser(nextUser);
    });
    return unsubscribe;
  }, [loadWorkspaceForUser]);

  const setActivePortalRole = useCallback(
    (role: UserRole) => {
      if (role === 'admin' && !isAdmin) return;
      setActivePortalRoleState(role);
    },
    [isAdmin],
  );

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Google sign-in was cancelled.',
      );
    }
  }, []);

  const signOut = useCallback(async () => {
    await logOutUser();
    setActivePortalRoleState('customer');
  }, []);

  const refreshWorkspace = useCallback(async () => {
    await loadWorkspaceForUser(user);
  }, [loadWorkspaceForUser, user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isAdmin,
      activePortalRole,
      setActivePortalRole,
      customer,
      packages,
      loadingProfile,
      authError,
      signIn,
      signOut,
      refreshWorkspace,
    }),
    [
      user,
      authReady,
      isAdmin,
      activePortalRole,
      setActivePortalRole,
      customer,
      packages,
      loadingProfile,
      authError,
      signIn,
      signOut,
      refreshWorkspace,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
