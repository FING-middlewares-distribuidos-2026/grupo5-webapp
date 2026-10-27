import { useCallback, useEffect, useRef, useState } from 'react';
import { SESSION_EXPIRED_EVENT } from '../services/apiClient.js';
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
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const sessionVersion = useRef(0);
  const feedVersion = useRef(0);
  const loadedPages = useRef(1);
  const loadingPage = useRef(false);

  const clearSession = useCallback(() => {
    sessionVersion.current += 1;
    feedVersion.current += 1;
    loadedPages.current = 1;
    loadingPage.current = false;
    setUser(null);
    setPosts([]);
    setHasMore(false);
    setLoadingMore(false);
    setPublishing(false);
    setFeedError('');
  }, []);

  const refreshPosts = useCallback(async () => {
    if (loadingPage.current) return;
    const session = sessionVersion.current;
    const version = ++feedVersion.current;
    try {
      const pages = await Promise.all(Array.from({ length: loadedPages.current }, (_, page) => postsService.listPage(page)));
      if (session !== sessionVersion.current || version !== feedVersion.current) return;
      setPosts([...new Map(pages.flatMap((page) => page.posts).map((post) => [post.id, post])).values()]);
      setHasMore(!pages.at(-1).last);
      setFeedError('');
    } catch (error) {
      if (session === sessionVersion.current && version === feedVersion.current) setFeedError(error.message);
    }
  }, []);

  useEffect(() => {
    let active = true;
    function expired() {
      clearSession();
      setAuthError('Tu sesión venció. Iniciá sesión nuevamente.');
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    authService.currentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser);
      })
      .catch((error) => { if (active && error.status !== 401) setAuthError(error.message); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; window.removeEventListener(SESSION_EXPIRED_EVENT, expired); };
  }, [clearSession]);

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
      clearSession();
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
      clearSession();
    } catch (error) {
      setFeedError(error.message);
    }
  }

  async function publish(text, image) {
    const session = sessionVersion.current;
    setPublishing(true);
    setFeedError('');
    try {
      const post = await postsService.publish(text, image);
      if (session !== sessionVersion.current) return false;
      feedVersion.current += 1;
      setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)]);
      return true;
    } catch (error) {
      if (session === sessionVersion.current) setFeedError(error.message);
      return false;
    } finally {
      if (session === sessionVersion.current) setPublishing(false);
    }
  }

  async function loadMore() {
    if (!hasMore || loadingPage.current) return;
    loadingPage.current = true;
    setLoadingMore(true);
    const session = sessionVersion.current;
    const version = ++feedVersion.current;
    try {
      const page = await postsService.listPage(loadedPages.current);
      if (session !== sessionVersion.current || version !== feedVersion.current) return;
      loadedPages.current += 1;
      setPosts((current) => [...new Map([...current, ...page.posts].map((post) => [post.id, post])).values()]);
      setHasMore(!page.last);
      setFeedError('');
    } catch (error) {
      if (session === sessionVersion.current) setFeedError(error.message);
    } finally {
      if (session === sessionVersion.current) {
        loadingPage.current = false;
        setLoadingMore(false);
      }
    }
  }

  function readImage(image) {
    return postsService.readImage(image);
  }

  return { user, ready, posts, authError, feedError, busy, publishing, hasMore, loadingMore, loadMore, submitAuth, logout, publish, refreshPosts, readImage, clearAuthError: () => setAuthError('') };
}
