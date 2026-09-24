import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

test('login and feed views render without runtime JSX errors', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { LoginView } = await vite.ssrLoadModule('/src/views/LoginView.jsx');
    const { FeedView } = await vite.ssrLoadModule('/src/views/FeedView.jsx');
    const login = renderToString(React.createElement(LoginView, {
      controller: { authError: '', busy: false, submitAuth() {}, clearAuthError() {} },
    }));
    const feed = renderToString(React.createElement(FeedView, {
      controller: {
        user: { name: 'Ana Demo', email: 'ana@example.test' },
        posts: [],
        feedError: '',
        publishing: false,
        logout() {},
        refreshPosts() {},
        publish() {},
      },
    }));
    assert.match(login, /Qué bueno verte de nuevo/);
    assert.match(feed, /Crear publicación/);
  } finally {
    await vite.close();
  }
});

test('demo mode works without an API and keeps posts across local accounts', async () => {
  const previousStorage = globalThis.localStorage;
  const previousFileReader = globalThis.FileReader;
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  globalThis.FileReader = class {
    async readAsDataURL(file) {
      this.result = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString('base64')}`;
      this.onload?.();
    }
  };

  try {
    const { localDataClient } = await import('../src/data/localDataClient.js');
    assert.equal((await localDataClient.me()).user, null);
    assert.equal((await localDataClient.login({ email: 'demo@plaza.com', password: 'demo12345' })).user.name, 'Alex Demo');
    assert.equal((await localDataClient.listPosts()).posts.length, 3);

    const image = new Blob([Buffer.from([137, 80, 78, 71])], { type: 'image/png' });
    const { post } = await localDataClient.publishPost('Una prueba', image);
    assert.match(post.imageUrl, /^data:image\/png;base64,/);

    await localDataClient.logout();
    assert.equal((await localDataClient.me()).user, null);
    await localDataClient.register({ name: 'Otra persona', email: 'otra@example.com', password: 'password123' });
    const posts = (await localDataClient.listPosts()).posts;
    assert.equal(posts.length, 4);
    assert.equal(posts[0].author.name, 'Alex Demo');
    assert.equal(posts[0].text, 'Una prueba');
  } finally {
    globalThis.localStorage = previousStorage;
    globalThis.FileReader = previousFileReader;
  }
});
