import { useCallback, useEffect, useState } from 'react';
import { authService } from '../services/authService.js';
import { postsService } from '../services/postsService.js';

export function useAppController() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [posts, setPosts] = useState([]);
  const [authError, setAuthError] = useState('');
  const [feedError, setFeedError] = useState('');
  const [busy, setBusy] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const refreshPosts = useCallback(async () => {
    try {
      const nextPosts = await postsService.list();
      setPosts(nextPosts);
      setFeedError('');
    } catch (error) {
      setFeedError(error.message);
    }
  }, []);

  useEffect(() => {
    let active = true;
    authService.currentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch(() => {})
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    refreshPosts();
    const interval = window.setInterval(refreshPosts, 20000);
    return () => window.clearInterval(interval);
  }, [user, refreshPosts]);

  async function submitAuth(mode, values) {
    setBusy(true);
    setAuthError('');
    try {
      const nextUser = mode === 'register'
        ? await authService.register(values)
        : await authService.login(values);
      setUser(nextUser);
      return true;
    } catch (error) {
      setAuthError(error.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await authService.logout();
      setUser(null);
      setPosts([]);
      setFeedError('');
    } catch (error) {
      setFeedError(error.message);
    }
  }

  async function publish(text, image) {
    setPublishing(true);
    setFeedError('');
    try {
      const post = await postsService.publish(text, image);
      setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)]);
      return true;
    } catch (error) {
      setFeedError(error.message);
      return false;
    } finally {
      setPublishing(false);
    }
  }

  return { user, ready, posts, authError, feedError, busy, publishing, demoMode: authService.isDemoMode, submitAuth, logout, publish, refreshPosts, clearAuthError: () => setAuthError('') };
}
