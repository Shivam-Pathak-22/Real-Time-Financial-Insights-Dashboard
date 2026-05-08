import { useState } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { clearSession, getUser } from './api';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Portfolio } from './pages/Portfolio';
import { Insights } from './pages/Insights';
import { Alerts } from './pages/Alerts';
import { useAlertStream } from './ws';

export default function App() {
  const user = getUser();
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  return <Shell />;
}

function Shell() {
  const user = getUser()!;
  const nav = useNavigate();
  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);

  useAlertStream(a => {
    setToast({
      title: `Alert: ${a.symbol} ${a.op} ${a.threshold}`,
      body: `Triggered at $${a.price.toFixed(2)}`,
    });
    setTimeout(() => setToast(null), 6000);
  });

  function logout() {
    clearSession();
    nav('/login');
    location.reload();
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h1>◆ Fin Insights</h1>
        <NavLink to="/" end>Dashboard</NavLink>
        <NavLink to="/portfolio">Portfolio</NavLink>
        <NavLink to="/insights">AI Insights</NavLink>
        <NavLink to="/alerts">Alerts</NavLink>
        <div className="spacer" />
        <div className="user">{user.name ?? user.email}</div>
        <button className="secondary" onClick={logout}>Sign out</button>
        <p className="disclaimer">Educational use only. Simulated data.</p>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      {toast && (
        <div className="toast">
          <h4>{toast.title}</h4>
          <p>{toast.body}</p>
        </div>
      )}
    </div>
  );
}
