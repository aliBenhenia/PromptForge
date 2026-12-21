"use client"

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { authService } from '@/services/auth-service';
import userService from '@/services/user-service';
import { AuthResponse, User } from '@/types/user';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  // Resolves to false when a two-factor code is still needed.
  login: (email: string, password: string) => Promise<boolean>;
  verify2FA: (code: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  updateProfile: (name: string, email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        if (localStorage.getItem('token')) setUser(await authService.getCurrentUser());
      } catch {
        // A rejected token is removed in lib/api.ts. A network error keeps it.
      } finally {
        setIsLoading(false);
      }
    };
    checkAuth();
  }, []);

  const startSession = ({ user, token }: AuthResponse) => {
    localStorage.setItem('token', token);
    setUser(user);
    router.push('/dashboard');
  };

  const login = async (email: string, password: string) => {
    const result = await authService.login({ email, password });
    if ('requires2FA' in result) {
      sessionStorage.setItem('2fa', result.tempToken);
      router.push('/2fa');
      return false;
    }
    startSession(result);
    return true;
  };

  const verify2FA = async (code: string) => {
    const result = await authService.verify2FA(sessionStorage.getItem('2fa') || '', code);
    sessionStorage.removeItem('2fa');
    startSession(result);
  };

  const register = async (name: string, email: string, password: string) => {
    startSession(await authService.register({ name, email, password }));
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
    router.push('/login');
  };

  const updateProfile = async (name: string, email: string) => {
    setUser(await userService.updateProfile(name, email));
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, verify2FA, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
