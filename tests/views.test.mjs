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
