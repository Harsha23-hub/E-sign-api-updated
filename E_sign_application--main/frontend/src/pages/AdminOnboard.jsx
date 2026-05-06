import { useState } from 'react';
import api from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { UserPlus, ArrowRight } from 'lucide-react';
import SidebarLayout from '../layouts/SidebarLayout';

export default function AdminOnboard() {
    const { user } = useAuth();
    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('USER');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const handleCreateUser = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setMessage('');

        try {
            await api.post('/auth/admin/users', { email, username, password, role });
            setMessage(`${role === 'ADMIN' ? 'Admin' : 'User'} account created successfully!`);
            setEmail('');
            setUsername('');
            setPassword('');
            setRole('USER');
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to create user');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SidebarLayout>
            <div className="content-area">
                <div className="header-section">
                    <h1>Admin Dashboard</h1>
                    <p>Onboard new users to the E-Sign application.</p>
                </div>

                <div className="card" style={{ maxWidth: '600px', margin: '0 auto', padding: '30px' }}>
                    <h2 style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <UserPlus size={24} /> Create New User
                    </h2>

                    {message && <div style={{ padding: '15px', background: '#d4edda', color: '#155724', borderRadius: '8px', marginBottom: '20px' }}>{message}</div>}
                    {error && <div style={{ padding: '15px', background: '#f8d7da', color: '#721c24', borderRadius: '8px', marginBottom: '20px' }}>{error}</div>}

                    <form onSubmit={handleCreateUser}>
                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Email Address</label>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={inputStyle}
                                placeholder="user@example.com"
                            />
                        </div>

                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Full Name</label>
                            <input
                                type="text"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                                style={inputStyle}
                                placeholder="John Doe"
                            />
                        </div>

                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Temporary Password</label>
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                style={inputStyle}
                                placeholder="Must contain uppercase, number, symbol"
                            />
                        </div>

                        <div className="form-group" style={{ marginBottom: '30px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>User Role</label>
                            <select
                                value={role}
                                onChange={(e) => setRole(e.target.value)}
                                style={inputStyle}
                            >
                                <option value="USER">User (Standard Access)</option>
                                <option value="ADMIN">Admin (Full Access)</option>
                            </select>
                            <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '6px' }}>
                                Admins can onboard others and manage system settings.
                            </p>
                        </div>

                        <button type="submit" disabled={loading} style={buttonStyle}>
                            {loading ? 'Creating...' : 'Create Account'} <ArrowRight size={18} />
                        </button>
                    </form>
                </div>
            </div>
        </SidebarLayout>
    );
}

const inputStyle = {
    width: '100%',
    padding: '12px 16px',
    border: '2px solid #e2e8f0',
    borderRadius: '10px',
    fontSize: '1rem',
    outline: 'none',
    transition: 'all 0.2s',
    backgroundColor: 'var(--bg-card)',
    color: 'var(--text-heading)',
};

const buttonStyle = {
    width: '100%',
    padding: '14px',
    background: 'var(--primary)',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '1rem',
    fontWeight: '600',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '10px',
    transition: 'background-color 0.2s'
};
