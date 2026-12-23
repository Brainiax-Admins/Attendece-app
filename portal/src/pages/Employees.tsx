import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type Employee } from '../api';
import { useAuth } from '../auth';
import { IconAlert, IconPlus, IconUsers } from '../icons';

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function Employees() {
  const { token } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [createdPwd, setCreatedPwd] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    email: '',
    department: '',
    shift: 'Day',
  });

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const res = await api.employees(token);
      setEmployees(res.employees);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load employees.');
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setError(null);
    setCreatedPwd(null);
    try {
      const created = await api.createEmployee(token, form);
      setCreatedPwd(created.temporaryPassword);
      setForm({ code: '', name: '', email: '', department: '', shift: 'Day' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create employee.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-pad emp-page">
      <header className="page-head">
        <div>
          <div className="eyebrow">
            <IconUsers size={13} />
            Directory
          </div>
          <h1>Employees</h1>
          <p className="muted">Provision accounts for the office workforce.</p>
        </div>
      </header>

      <div className="emp-grid">
        <section className="card table-card">
          <div className="card-head">
            <div className="card-head-left">
              <div className="card-head-icon">
                <IconUsers size={18} />
              </div>
              <div>
                <div className="card-kicker">People</div>
                <h2>Staff directory</h2>
              </div>
            </div>
            <span className="pill present">{employees.length} people</span>
          </div>
          {error ? (
            <div className="banner bad">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          ) : null}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>ID</th>
                  <th>Department</th>
                  <th>Email</th>
                  <th>Shift</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <div className="person-cell">
                        <span className="avatar-sm">{initials(e.name)}</span>
                        <strong>{e.name}</strong>
                      </div>
                    </td>
                    <td>{e.employeeCode}</td>
                    <td>{e.department}</td>
                    <td>{e.email}</td>
                    <td>{e.shift}</td>
                    <td>
                      <span className={`pill ${e.active ? 'present' : 'absent'}`}>
                        {e.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card form-card">
          <div className="card-head-left" style={{ marginBottom: '0.25rem' }}>
            <div className="card-head-icon">
              <IconPlus size={18} />
            </div>
            <div>
              <div className="card-kicker">Provision</div>
              <h2>Add employee</h2>
            </div>
          </div>
          <form className="stack" onSubmit={onCreate}>
            <label className="field">
              <span>Employee ID</span>
              <input
                required
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                placeholder="BRX-011"
              />
            </label>
            <label className="field">
              <span>Full name</span>
              <input
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Email</span>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Department</span>
              <input
                required
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
              />
            </label>
            <label className="field">
              <span>Shift</span>
              <input
                value={form.shift}
                onChange={(e) => setForm((f) => ({ ...f, shift: e.target.value }))}
              />
            </label>
            <button className="btn primary" disabled={busy}>
              <IconPlus size={16} />
              {busy ? 'Saving…' : 'Create employee'}
            </button>
            {createdPwd ? (
              <div className="banner ok">
                Temporary password: <code>{createdPwd}</code>
              </div>
            ) : null}
          </form>
        </aside>
      </div>
    </div>
  );
}
