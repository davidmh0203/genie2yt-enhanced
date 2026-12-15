import '@testing-library/jest-dom';

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: jest.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

// Mock environment variables
process.env.VITE_API_BASE_URL = 'http://localhost:8787';
process.env.VITE_GOOGLE_CLIENT_ID = 'test-client-id';

// Mock import.meta.env for Vite
Object.defineProperty(globalThis, 'import', {
  value: {
    meta: {
      env: {
        VITE_API_BASE_URL: 'http://localhost:8787',
        VITE_GOOGLE_CLIENT_ID: 'test-client-id',
      },
    },
  },
  writable: true,
});

// Browser configuration is provided explicitly in unit tests.
jest.mock('../src/utils/env', () => ({ env: { apiBaseUrl: 'http://localhost:8787', googleClientId: 'test-client-id' } }));
