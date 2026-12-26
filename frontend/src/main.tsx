import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource-variable/bricolage-grotesque';
import './style.css';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router';
import { api, token, type Me } from './api';
import { Admin } from './pages/Admin';
import { Donor } from './pages/Donor';
import { Home } from './pages/Home';
import { Hospital } from './pages/Hospital';
import { Register, SignIn } from './pages/SignIn';
import { Loading, Session, useSession } from './ui';

function Header() {
  const { me, signOut } = useSession();
  return (
    <header className="top">
      <Link to="/" className="brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2c5 7 9 11.600 9 17a9 9 0 0 1-18 0C7 13.600 11 9 16 2z" /></svg><i>Blood</i>Bridge</Link>
      <nav aria-label="Main">
        <NavLink to="/" end>Stock</NavLink>
        {me ? <><NavLink to="/dashboard">Dashboard</NavLink><button onClick={() => void signOut()}>Sign out</button></>
          : <><NavLink to="/sign-in">Sign in</NavLink><NavLink to="/register" className="button primary small">Register</NavLink></>}
      </nav>
    </header>
  );
}

function Dashboard() {
  const { me } = useSession();
  if (me === undefined) return <main id="main" tabIndex={-1}><Loading what="your dashboard" /></main>;
  if (!me) return <Navigate to="/sign-in" replace />;
  return me.role === 'donor' ? <Donor me={me} /> : me.role === 'hospital' ? <Hospital me={me} /> : <Admin />;
}

const TITLES: Record<string, string> = { '/': 'Blood stock', '/sign-in': 'Sign in', '/register': 'Register', '/dashboard': 'Dashboard' };

function App() {
  const [me, setMe] = useState<Me | null>();
  const { pathname } = useLocation();
  const refresh = useCallback(async () => {
    if (!token.get()) return setMe(null);
    try { setMe(await api<Me>('GET', '/me')); } catch { setMe((old) => old ?? null); }
  }, []);
  useEffect(() => {
    void refresh();
    const out = () => setMe(null);
    window.addEventListener('signed-out', out);
    return () => window.removeEventListener('signed-out', out);
  }, [refresh]);
  useEffect(() => { document.title = `${TITLES[pathname] ?? 'Page not found'} - BloodBridge`; window.scrollTo(0, 0); }, [pathname]);
  const signIn = (t: string, user: Me) => { token.set(t); setMe(user); };
  const signOut = async () => { await api('POST', '/logout').catch(() => {}); token.clear(); setMe(null); };
  return (
    <Session.Provider value={{ me, refresh, signIn, signOut }}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('main')?.focus(); }}>Skip to content</a>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="*" element={<main id="main" tabIndex={-1}><h1>Page not found</h1><p>This address does not lead anywhere. <Link to="/">See the current stock</Link>.</p></main>} />
      </Routes>
      <footer><p>BloodBridge is a demonstration, not a blood bank. In an emergency in India, call 112.</p><p><a href="https://github.com/obstinix/bloodbridge">Source code</a></p></footer>
    </Session.Provider>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><App /></BrowserRouter></StrictMode>);
