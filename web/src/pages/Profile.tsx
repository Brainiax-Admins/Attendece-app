import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import {
  IconAlert,
  IconBadge,
  IconBriefcase,
  IconClock,
  IconKey,
  IconLogOut,
  IconMail,
  IconSpark,
  IconUser,
  IconWifi,
} from '../icons';
import { preview } from '../preview';

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function Profile() {
  const { profile, previewMode, logout, busy, error } = useAuth();
  const [office, setOffice] = useState(preview.isOffice());

  if (!profile) return null;

  return (
    <div className="profile-screen">
      <section className="profile-hero">
        <div className="profile-avatar">{initials(profile.name)}</div>
        <div className="profile-hero-copy">
          <h1 className="profile-name">{profile.name}</h1>
          <p className="caption profile-role">
            {profile.department || 'Employee'} · {profile.employeeCode}
          </p>
          <div className="profile-badges">
            <span className="chip ok">
              <span className="status-dot" aria-hidden />
              {previewMode ? 'Preview session' : 'Active profile'}
            </span>
          </div>
        </div>
      </section>

      <section className="panel profile-card" aria-label="Employee details">
        <h2 className="section-title">Employee details</h2>
        <div className="detail-list">
          <div className="detail-row">
            <span className="row-label">
              <IconUser size={18} />
              Full name
            </span>
            <strong>{profile.name}</strong>
          </div>
          <div className="detail-row">
            <span className="row-label">
              <IconBadge size={18} />
              Employee ID
            </span>
            <strong>{profile.employeeCode}</strong>
          </div>
          <div className="detail-row">
            <span className="row-label">
              <IconBriefcase size={18} />
              Department
            </span>
            <strong>{profile.department || '—'}</strong>
          </div>
          <div className="detail-row">
            <span className="row-label">
              <IconClock size={18} />
              Shift
            </span>
            <strong>
              {profile.shift.name}
              <span className="detail-sub">
                {profile.shift.start}–{profile.shift.end}
              </span>
            </strong>
          </div>
          <div className="detail-row">
            <span className="row-label">
              <IconMail size={18} />
              Email
            </span>
            <strong className="detail-email">{profile.email}</strong>
          </div>
        </div>
      </section>

      <div className="profile-actions">
        {previewMode ? (
          <button
            type="button"
            className="btn btn-ghost"
            style={{ marginTop: 0 }}
            onClick={() => {
              const next = !office;
              preview.setOffice(next);
              setOffice(next);
            }}
          >
            <IconWifi size={16} />
            {office ? 'Simulate outside office' : 'Simulate office network'}
          </button>
        ) : (
          <Link to="/password" className="btn btn-ghost" style={{ marginTop: 0, textDecoration: 'none' }}>
            <IconKey size={16} />
            Change password
          </Link>
        )}

        <button
          type="button"
          className="btn btn-danger"
          style={{ marginTop: 0 }}
          disabled={busy}
          onClick={() => void logout()}
        >
          {previewMode ? <IconSpark size={16} /> : <IconLogOut size={16} />}
          {previewMode ? 'Exit preview' : 'Sign out'}
        </button>
      </div>

      {error ? (
        <div className="error">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      ) : null}
    </div>
  );
}
