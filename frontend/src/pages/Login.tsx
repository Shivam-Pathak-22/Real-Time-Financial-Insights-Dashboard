import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setSession } from '../api';

export function Login() {
  const nav = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('demo@demo.io');
  const [password, setPassword] = useState('demo123');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const r = mode === 'login'
        ? await api.login(email, password)
        : await api.register(email, password, name);
      setSession(r.token, r.user);
      nav('/');
      location.reload();
    } catch (e: any) {
      setErr(e.message ?? 'failed');
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setErr('');
    setBusy(true);
    try {
      const r = await api.googleMock(email || 'guest@google.mock', name || 'Google User');
      setSession(r.token, r.user);
      nav('/');
      location.reload();
    } catch (e: any) {
      setErr(e.message ?? 'failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-card">
      <h1>{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
      <p className="muted">Demo account: <code>demo@demo.io</code> / <code>demo123</code></p>
      <form onSubmit={submit}>
        {mode === 'register' && (
          <div className="field">
            <label>Name</label>
            <input value={name} onChange={e => setName(e.target.value)} />
          </div>
        )}
        <div className="field">
          <label>Email</label>
          <input value={email} onChange={e => setEmail(e.target.value)} type="email" required />
        </div>
        <div className="field">
          <label>Password</label>
          <input value={password} onChange={e => setPassword(e.target.value)} type="password" required minLength={6} />
        </div>
        <div className="error">{err}</div>
        <div className="actions">
          <button disabled={busy}>{mode === 'login' ? 'Sign in' : 'Register'}</button>
          <button type="button" className="secondary" onClick={google} disabled={busy}>Continue with Google</button>
        </div>
      </form>
      <p className="muted" style={{ marginTop: 16 }}>
        {mode === 'login' ? 'No account?' : 'Have an account?'}{' '}
        <a href="#" onClick={e => { e.preventDefault(); setMode(mode === 'login' ? 'register' : 'login'); }}>
          {mode === 'login' ? 'Register' : 'Sign in'}
        </a>
      </p>
    </div>
  );
}
