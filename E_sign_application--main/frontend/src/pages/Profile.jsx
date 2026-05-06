import { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import SidebarLayout from '../layouts/SidebarLayout';
import { User, Shield, Key, Save, Mail, Edit3, Trash2, PenTool } from 'lucide-react';
import api from '../services/api';

export default function Profile() {
    const { user, setUser } = useAuth();
    const [username, setUsername] = useState(user?.username || '');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [signatures, setSignatures] = useState([]);

    useEffect(() => {
        fetchSignatures();
    }, []);

    const fetchSignatures = async () => {
        try {
            const data = await api.get('/signatures');
            setSignatures(data);
        } catch (err) {
            console.error('Failed to fetch signatures', err);
        }
    };

    const handleDeleteSignature = async (id) => {
        if (!window.confirm('Are you sure you want to delete this signature?')) return;
        try {
            await api.delete(`/signatures/${id}`);
            setSignatures(signatures.filter(s => s.id !== id));
            setMessage({ type: 'success', text: 'Signature deleted' });
        } catch (err) {
            setMessage({ type: 'error', text: 'Failed to delete signature' });
        }
    };

    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await api.put('/auth/profile', { username });
            setUser({ ...user, username });
            setMessage({ type: 'success', text: 'Profile updated successfully!' });
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Update failed' });
        } finally {
            setLoading(false);
        }
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await api.put('/auth/password', { currentPassword, newPassword });
            setMessage({ type: 'success', text: 'Password changed successfully!' });
            setCurrentPassword('');
            setNewPassword('');
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Password change failed' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <SidebarLayout>
            <div className="dashboard-container">
                <header className="profile-header">
                    <h2>Account Settings</h2>
                    <p>Manage your profile and security preferences.</p>
                </header>

                {message.text && (
                    <div className={`glass message-banner ${message.type === 'success' ? 'success' : 'error'}`} style={{
                        padding: '16px 24px',
                        borderRadius: '16px',
                        marginBottom: '32px',
                        border: `1px solid ${message.type === 'success' ? 'var(--success)' : 'var(--accent)'}`,
                        color: message.type === 'success' ? '#10b981' : '#ef4444',
                        background: message.type === 'success' ? '#f0fdf4' : '#fef2f2'
                    }}>
                        {message.text}
                    </div>
                )}

                <div className="profile-grid">
                    {/* Personal Info */}
                    <section className="settings-card glass">
                        <div className="card-header">
                            <div className="icon-box primary">
                                <User size={24} />
                            </div>
                            <div className="card-title">
                                <h3>Personal Information</h3>
                                <p>Update your public display name.</p>
                            </div>
                        </div>

                        <form onSubmit={handleUpdateProfile}>
                            <div className="form-group">
                                <label className="form-label"><Mail size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Email Address</label>
                                <input type="email" value={user?.email} disabled className="form-input" style={{ opacity: 0.6, background: '#f8fafc' }} />
                            </div>
                            <div className="form-group">
                                <label className="form-label"><Edit3 size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Full Name</label>
                                <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="form-input" placeholder="Your Name" />
                            </div>
                            <button type="submit" disabled={loading} className="btn-premium" style={{ width: '100%', justifyContent: 'center' }}>
                                <Save size={18} /> {loading ? 'Saving...' : 'Save Changes'}
                            </button>
                        </form>
                    </section>

                    {/* Security */}
                    <section className="settings-card glass">
                        <div className="card-header">
                            <div className="icon-box dark">
                                <Shield size={24} />
                            </div>
                            <div className="card-title">
                                <h3>Security</h3>
                                <p>Secure your account with a strong password.</p>
                            </div>
                        </div>

                        <form onSubmit={handleChangePassword}>
                            <div className="form-group">
                                <label className="form-label">Current Password</label>
                                <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="form-input" placeholder="••••••••" />
                            </div>
                            <div className="form-group">
                                <label className="form-label">New Password</label>
                                <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="form-input" placeholder="••••••••" />
                            </div>
                            <button type="submit" disabled={loading} className="btn-white" style={{ width: '100%', justifyContent: 'center', border: '1px solid var(--border)' }}>
                                <Key size={18} /> Update Password
                            </button>
                        </form>
                    </section>
                </div>

                {/* Signature Library */}
                <section className="settings-card glass" style={{ marginTop: '32px' }}>
                    <div className="card-header">
                        <div className="icon-box primary">
                            <PenTool size={24} />
                        </div>
                        <div className="card-title">
                            <h3>Signature Library</h3>
                            <p>Manage your saved signatures for quick access.</p>
                        </div>
                    </div>

                    {signatures.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '40px', background: '#f8fafc', borderRadius: '16px', border: '1px dashed var(--border)' }}>
                            <p style={{ color: 'var(--text-muted)' }}>You haven't saved any signatures yet.</p>
                        </div>
                    ) : (
                        <div className="signature-grid">
                            {signatures.map(sig => (
                                <div key={sig.id} className="signature-card">
                                    <button
                                        onClick={() => handleDeleteSignature(sig.id)}
                                        className="delete-btn"
                                        title="Delete Signature"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                    <div className="sig-image-container">
                                        <img src={sig.data} alt="saved signature" style={{ maxWidth: '100%', maxHeight: '60px', objectFit: 'contain' }} />
                                    </div>
                                    <div className="sig-footer">
                                        <span className="sig-type-badge">{sig.type}</span>
                                        <span className="sig-date">{new Date(sig.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </SidebarLayout>
    );
}
