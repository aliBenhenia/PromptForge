import api from '@/lib/api';

export interface UsageStats {
  dailyUsage: { date: string; count: number }[];
  totalRequests: number;
  requestsToday: number;
  requestLimit: number;
}

export const statsService = {
  async getUserStats(): Promise<UsageStats> {
    return (await api.get('/api/stats/usage')).data;
  },
};
