import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';

export function LoginView({ controller }) {
  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const isRegister = mode === 'register';

  function switchMode() {
    setMode(isRegister ? 'login' : 'register');
    controller.clearAuthError();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    await controller.submitAuth(mode, values);
  }

  return (
    <div className="auth-page">
      <section className="auth-story">
        <div className="auth-story-inner">
          <div className="brand brand-light"><span className="brand-mark">✳</span><span>plaza<span className="brand-dot">.</span></span></div>
          <div className="story-content">
            <div className="story-kicker"><span className="pulse-dot" /> UN ESPACIO PARA TODOS</div>
            <h1>Las buenas<br />conversaciones<br /><em>empiezan acá.</em></h1>
            <p>Compartí lo que pensás, lo que ves y lo que te inspira. Un lugar simple para conectar a través de las ideas.</p>
            <div className="story-art" aria-hidden="true">
              <div className="story-art-circle story-art-circle-one" />
              <div className="story-art-circle story-art-circle-two" />
              <div className="floating-card floating-card-one"><span className="floating-avatar avatar-peach">M</span><span><strong>María</strong><small>Pequeñas ideas, grandes charlas ✨</small></span></div>
              <div className="floating-card floating-card-two"><span className="floating-avatar avatar-lilac">L</span><span><strong>Lucas</strong><small>Un momento para compartir 🌿</small></span></div>
            </div>
          </div>
          <p className="story-footer">Un lugar para compartir, sin vueltas.</p>
        </div>
      </section>

      <main className="auth-main">
        <div className="auth-mobile-brand brand"><span className="brand-mark">✳</span><span>plaza<span className="brand-dot">.</span></span></div>
        <div className="auth-card">
          <span className="eyebrow">BIENVENIDO A PLAZA</span>
          <h2>{isRegister ? 'Creá tu cuenta' : 'Qué bueno verte de nuevo'}</h2>
          <p className="auth-subtitle">{isRegister ? 'Sumate a la conversación. Te va a llevar un minuto.' : 'Ingresá para ver qué está pasando y compartir algo nuevo.'}</p>

          <form onSubmit={handleSubmit}>
            {isRegister && <label className="field-label" htmlFor="name">Tu nombre<div className="input-wrap"><UserRound size={18} /><input id="name" autoComplete="name" placeholder="¿Cómo te llamás?" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} required minLength={2} maxLength={50} /></div></label>}
            <label className="field-label" htmlFor="email">Correo electrónico<div className="input-wrap"><Mail size={18} /><input id="email" type="email" autoComplete="email" placeholder="tu@correo.com" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} required /></div></label>
            <label className="field-label" htmlFor="password">Contraseña<div className="input-wrap"><LockKeyhole size={18} /><input id="password" type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder={isRegister ? 'Mínimo 8 caracteres' : 'Tu contraseña'} value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} required minLength={isRegister ? 8 : undefined} /><button className="password-toggle" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            {controller.authError && <p className="form-error" role="alert">{controller.authError}</p>}
            <button className="primary-button auth-submit" type="submit" disabled={controller.busy}>{controller.busy ? 'Un momento...' : isRegister ? 'Crear cuenta' : 'Entrar a Plaza'} {!controller.busy && <ArrowRight size={18} />}</button>
          </form>

          <p className="auth-switch">{isRegister ? '¿Ya tenés una cuenta?' : '¿Todavía no tenés cuenta?'} <button type="button" onClick={switchMode}>{isRegister ? 'Iniciá sesión' : 'Registrate gratis'}</button></p>
          {controller.demoMode && <div className="demo-access"><span>Modo demo · sin servidor</span><p>Entrá con <strong>demo@plaza.com</strong> y <strong>demo12345</strong></p><button type="button" onClick={() => { setMode('login'); setValues({ name: '', email: 'demo@plaza.com', password: 'demo12345' }); controller.clearAuthError(); }}>Usar cuenta demo <ArrowRight size={15} /></button></div>}
        </div>
        <div className="auth-note">{controller.demoMode ? 'Los datos de prueba se guardan en este navegador.' : 'Tus ideas tienen un lugar acá.'} <span>✳</span></div>
      </main>
    </div>
  );
}
