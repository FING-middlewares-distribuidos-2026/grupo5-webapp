import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Home, ImagePlus, LogOut, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import { postsService } from '../services/postsService.js';

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
}

function dateLabel(date) {
  return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(date));
}

function Avatar({ name, large = false }) {
  return <div className={`avatar ${large ? 'avatar-large' : ''}`} aria-label={name}>{initials(name)}</div>;
}

function Composer({ controller }) {
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!image) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function selectImage(event) {
    const file = event.target.files?.[0];
    if (file) setImage(file);
  }

  async function submit(event) {
    event.preventDefault();
    if (!text.trim() && !image) return;
    if (await controller.publish(text, image)) {
      setText('');
      setImage(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return <form className="composer card" onSubmit={submit}>
    <div className="composer-top"><Avatar name={controller.user.name} /><div className="composer-fields"><label htmlFor="post-text" className="sr-only">Escribí tu publicación</label><textarea id="post-text" placeholder="¿Qué te gustaría compartir?" value={text} maxLength={500} onChange={(event) => setText(event.target.value)} rows={3} /></div></div>
    {preview && <div className="image-preview"><img src={preview} alt="Vista previa de la imagen" /><button type="button" onClick={() => { setImage(null); if (inputRef.current) inputRef.current.value = ''; }} aria-label="Quitar imagen"><X size={17} /></button></div>}
    <div className="composer-bottom"><div className="composer-actions"><input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={selectImage} className="sr-only" id="post-image" /><label htmlFor="post-image" className="add-image"><ImagePlus size={19} /><span>Agregar imagen</span></label><span className="character-count">{text.length}/500</span></div><button className="primary-button publish-button" type="submit" disabled={controller.publishing || (!text.trim() && !image)}>{controller.publishing ? 'Publicando...' : 'Publicar'} {!controller.publishing && <Send size={16} />}</button></div>
  </form>;
}

function PostImage({ image, author, viewerId }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const isOwner = author.id === viewerId;

  useEffect(() => {
    if (!isOwner) return undefined;
    let active = true;
    let objectUrl = '';
    setUrl('');
    setError('');
    postsService.readImage(image).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch((reason) => { if (active) setError(reason.message); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [image.refS3, image.contentType, isOwner]);

  if (!isOwner) return <p className="image-status">Imagen disponible sólo para su autor.</p>;
  if (error) return <p className="image-status" role="status">{error}</p>;
  return url
    ? <img className="post-image" src={url} alt={`Imagen publicada por ${author.name}`} loading="lazy" onError={() => setError('No se pudo mostrar la imagen.')} />
    : <p className="image-status" role="status">Cargando imagen...</p>;
}

function Post({ post, viewerId }) {
  return <article className="post card"><div className="post-header"><Avatar name={post.author.name} /><div className="post-meta"><strong>{post.author.name}</strong><span>{dateLabel(post.createdAt)}</span></div><span className="post-mark" aria-hidden="true">✳</span></div>{post.text && <p className="post-text">{post.text}</p>}{post.image && <PostImage image={post.image} author={post.author} viewerId={viewerId} />}</article>;
}

export function FeedView({ controller }) {
  const firstName = controller.user.name.split(' ')[0];
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">✳</span><span>Twitter<span className="brand-dot">.</span></span></div>
      <nav className="sidebar-nav" aria-label="Navegación principal"><span className="nav-item active"><Home size={20} strokeWidth={2.3} /> Inicio</span></nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-profile"><Avatar name={controller.user.name} /><div><strong>{controller.user.name}</strong><small>{controller.user.email}</small></div></div>
      <button className="logout-button" type="button" onClick={controller.logout}><LogOut size={18} /> Cerrar sesión</button>
    </aside>

    <main className="feed-main">
      <header className="mobile-header"><div className="brand"><span className="brand-mark">✳</span><span>Twitter<span className="brand-dot">.</span></span></div><button type="button" onClick={controller.logout} aria-label="Cerrar sesión"><LogOut size={20} /></button></header>
      <div className="feed-content">
        <section className="welcome-banner"><div><div className="banner-tag"><Sparkles size={14} /> TU ESPACIO, TUS IDEAS</div><h1>Hola, {firstName} <span>👋</span></h1><p>¿Qué tenés para contar hoy?</p></div><div className="banner-decoration" aria-hidden="true"><span className="decoration-one">✳</span><span className="decoration-two">✦</span><span className="decoration-three">✳</span></div></section>
        <div className="section-heading"><div><span className="eyebrow">COMPARTÍ CON TODOS</span><h2>Crear publicación</h2></div></div>
        <Composer controller={controller} />
        {controller.feedError && <div className="feed-error" role="alert">{controller.feedError}</div>}
        <div className="section-heading feed-heading"><div><span className="eyebrow">LA CONVERSACIÓN</span><h2>Publicaciones <span className="post-count">{controller.posts.length}</span></h2></div><button type="button" className="refresh-button" onClick={controller.refreshPosts} title="Actualizar publicaciones"><RefreshCw size={17} /> <span>Actualizar</span></button></div>
        <div className="post-list">{controller.posts.length ? controller.posts.map((post) => <Post key={post.id} post={post} viewerId={controller.user.id} />) : <div className="empty-feed card"><div className="empty-icon"><Sparkles size={26} /></div><h3>La conversación empieza con vos</h3><p>Todavía no hay publicaciones. Compartí la primera idea de Twitter.</p><a href="#post-text" onClick={(event) => { event.preventDefault(); document.getElementById('post-text')?.focus(); }}>Escribir algo <ArrowUpRight size={16} /></a></div>}</div>
        {controller.hasMore && <button type="button" className="refresh-button load-more" onClick={controller.loadMore} disabled={controller.loadingMore}>{controller.loadingMore ? 'Cargando...' : 'Cargar más publicaciones'}</button>}
        <footer className="feed-footer">Hecho para compartir las cosas que importan. <span>✳</span></footer>
      </div>
    </main>
  </div>;
}
