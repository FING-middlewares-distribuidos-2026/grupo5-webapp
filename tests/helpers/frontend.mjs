import { after, afterEach, mock } from 'node:test';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:5173' });
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'File', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent']) {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: dom.window[name] });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Import after installing the DOM so React and Testing Library bind to this document.
export const { render, renderHook, screen, within, act, waitFor, fireEvent, cleanup } = await import('@testing-library/react');
export const userEvent = (await import('@testing-library/user-event')).default;

export async function frontendModules(paths) {
  const vite = await createServer({
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  after(() => vite.close());
  return Promise.all(paths.map((path) => vite.ssrLoadModule(path)));
}

export const user = { id: 'u1', name: 'Ana Pérez', email: 'ana@example.test' };
export function post(id = 'p1', overrides = {}) {
  return { id, text: `Publicación ${id}`, createdAt: '2026-10-08T12:00:00', author: user, ...overrides };
}
export function controller(overrides = {}) {
  return {
    user, posts: [], authError: '', feedError: '', busy: false, publishing: false,
    hasMore: false, loadingMore: false,
    submitAuth: mock.fn(async () => true), clearAuthError: mock.fn(),
    logout: mock.fn(), refreshPosts: mock.fn(), loadMore: mock.fn(), publish: mock.fn(async () => true),
    readImage: mock.fn(async () => new Blob(['image'], { type: 'image/png' })),
    ...overrides,
  };
}
export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

afterEach(() => {
  cleanup();
  mock.restoreAll();
  window.sessionStorage.clear();
});
after(() => dom.window.close());
