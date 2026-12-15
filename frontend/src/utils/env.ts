export const env = {
  apiBaseUrl: import.meta.env.VITE_CLOUDFLARE_WORKER_BASE_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:8787',
  googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
};

