import React from 'react';
import { createRoot } from 'react-dom/client';
import { useAppController } from './controllers/useAppController.js';
import { LoginView } from './views/LoginView.jsx';
import { FeedView } from './views/FeedView.jsx';
import './styles.css';

function App() {
  const controller = useAppController();
  if (!controller.ready) return <div className="splash"><span className="brand-mark">✳</span><span>Twitter.</span></div>;
  return controller.user
    ? <FeedView controller={controller} />
    : <LoginView controller={controller} />;
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
