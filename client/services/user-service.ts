import api from '@/lib/api';
import { User } from '@/types/user';

const userService = {
  async updateProfile(name: string, email: string): Promise<User> {
    return (await api.put('/api/user/profile', { name, email })).data;
  },
  // A new password ends every session, so the server returns a fresh token.
  async updatePassword(currentPassword: string, newPassword: string): Promise<void> {
    const { data } = await api.put('/api/user/password', { currentPassword, newPassword });
    localStorage.setItem('token', data.token);
  },
};

export default userService;
