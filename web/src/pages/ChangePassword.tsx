import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { IconAlert, IconCheck, IconKey, IconShield } from '../icons';

export default function ChangePassword({ first = false }: { first?: boolean }) {
  const { changePassword, busy, error } = useAuth();
  const navigate = useNavigate();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (next.length < 10) {
      setLocalError('Use at least 10 characters.');
      return;
    }
    if (next !== confirm) {
      setLocalError('New passwords do not match.');
      return;
    }
    try {
      await changePassword(current, next);
      if (!first) navigate('/profile');
    } catch {
      /* auth.error */
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="brand-mark" aria-hidden>
        <IconKey size={26} />
      </div>
      <h1>{first ? 'Create password' : 'Change password'}</h1>
      <p className="caption">
        {first
          ? 'Replace the temporary password before punching.'
          : 'Choose a new password for your account.'}
      </p>

      <div className="field">
        <label htmlFor="cur">Current password</label>
        <div className="field-shell">
          <span className="field-icon">
            <IconShield size={18} />
          </span>
          <input
            id="cur"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            disabled={busy}
            required
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="next">New password</label>
        <div className="field-shell">
          <span className="field-icon">
            <IconKey size={18} />
          </span>
          <input
            id="next"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            disabled={busy}
            required
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="confirm">Confirm new password</label>
        <div className="field-shell">
          <span className="field-icon">
            <IconCheck size={18} />
          </span>
          <input
            id="confirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            disabled={busy}
            required
          />
        </div>
      </div>

      <button className="btn btn-primary" disabled={busy}>
        <IconCheck size={18} />
        {busy ? 'Saving…' : 'Save password'}
      </button>
      {(localError || error) && (
        <div className="error">
          <IconAlert size={18} />
          <span>{localError || error}</span>
        </div>
      )}
    </form>
  );
}
