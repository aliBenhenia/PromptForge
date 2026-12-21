import api from '@/lib/api';
import { AuthResponse, LoginCredentials, LoginResponse, RegisterCredentials, User } from '@/types/user';

export const authService = {
  async login(credentials: LoginCredentials): Promise<LoginResponse> {
    return (await api.post('/api/auth/login', credentials)).data;
  },
  async register(credentials: RegisterCredentials): Promise<AuthResponse> {
    return (await api.post('/api/auth/register', credentials)).data;
  },
  async verify2FA(tempToken: string, code: string): Promise<AuthResponse> {
    return (await api.post('/api/auth/verify-2fa', { tempToken, code })).data;
  },
  async getCurrentUser(): Promise<User> {
    return (await api.get('/api/auth/me')).data;
  },
  async get2FAStatus(): Promise<{ is2FAEnabled: boolean }> {
    return (await api.get('/api/auth/2fa-status')).data;
  },
  async setup2FA(): Promise<{ secret: string; qrCode: string }> {
    return (await api.post('/api/auth/2fa/setup')).data;
  },
  async toggle2FA(enable: boolean, code: string): Promise<{ is2FAEnabled: boolean }> {
    return (await api.post('/api/auth/toggle-2fa', { enable, code })).data;
  },
  async logoutAll(): Promise<void> {
    await api.post('/api/auth/logout-all');
  },
};
