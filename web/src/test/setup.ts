import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';

const fetchOriginal = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = () => new Promise<Response>(() => {});
});

afterEach(() => {
  cleanup();
  globalThis.fetch = fetchOriginal;
});
