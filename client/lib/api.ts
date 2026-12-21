import axios, { AxiosError } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const PRIVATE_PAGES = ['/dashboard', '/tools', '/profile'];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      if (PRIVATE_PAGES.some((p) => window.location.pathname.startsWith(p))) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// The message to show the user for a failed request.
export function errorMessage(error: unknown, fallback: string) {
  const err = error as AxiosError<{ error: string }>;
  if (err.response) return err.response.data?.error || fallback;
  return 'Could not reach the server. Please check your connection and try again.';
}

export default api;
