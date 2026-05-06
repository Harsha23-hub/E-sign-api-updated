import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useNavigate } from 'react-router-dom';
import { PenTool, ArrowRight, Mail, UserPlus, LogIn, RefreshCcw } from 'lucide-react';
import api from '../services/api';
import appIcon from '../assets/images/app-icon.png';

export default function LandingPage() {
    const [view, setView] = useState('login'); // login, register, reset
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [otp, setOtp] = useState('');
    const [resetStep, setResetStep] = useState(1);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const { login } = useAuth();
    const navigate = useNavigate();

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await login(email, password);
            navigate('/dashboard');
        } catch (err) {
            setError(err.response?.data?.message || 'Login failed');
        } finally {
            setLoading(false);
        }
    };



    const handleRequestOTP = async () => {
        if (!email) return setError('Email is required');
        setLoading(true);
        try {
            await api.post('/auth/request-otp', { email });
            setResetStep(2);
            setError('');
            alert('Verification code sent! (Check server terminal if testing)');
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to send OTP');
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        if (password.length < 6) return setError('Password must be at least 6 characters');
        setLoading(true);
        try {
            await api.post('/auth/reset-password', { email, otp, password });
            alert('Password reset successful! Please login with your new password.');
            setView('login');
            setResetStep(1);
            setPassword('');
            setOtp('');
        } catch (err) {
            setError(err.response?.data?.message || 'Reset failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-wrapper" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(circle at top right, #e0f2f1 0%, #F5F7FA 50%, #e0f7fa 100%)', padding: '20px' }}>
            <div className="auth-card glass" style={{ borderRadius: 'var(--radius-xl)', width: '100%', maxWidth: '440px', padding: '48px', boxShadow: 'var(--shadow-premium)' }}>
                <div className="auth-logo" style={{ display: 'flex', justifyContent: 'center', marginBottom: '32px' }}>
                    <div style={{ height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src={appIcon} alt="E-Sign Logo" style={{ height: '100%', width: 'auto', objectFit: 'contain', mixBlendMode: 'multiply' }} />
                    </div>
                </div>

                {view === 'login' && (
                    <form onSubmit={handleLogin}>
                        <h2 style={{ textAlign: 'center', marginBottom: '8px' }}>Welcome Back</h2>
                        <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '32px' }}>Please enter your details to sign in.</p>

                        {error && <div style={{ color: 'var(--accent)', marginBottom: '16px', textAlign: 'center', fontSize: '0.9rem' }}>{error}</div>}

                        <input type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} required style={inputStyle} />
                        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required style={inputStyle} />

                        <button type="submit" disabled={loading} className="btn-premium" style={{ width: '100%', height: '52px', justifyContent: 'center' }}>
                            {loading ? 'Signing in...' : 'Sign In'} <ArrowRight size={18} />
                        </button>

                        <div style={{ marginTop: '24px', textAlign: 'center', fontSize: '0.9rem' }}>
                            <p style={{ marginTop: '10px' }}><a href="#" onClick={() => setView('reset')} style={{ color: 'var(--text-muted)' }}>Forgot password?</a></p>
                        </div>
                    </form>
                )}



                {view === 'reset' && (
                    <form onSubmit={handleResetPassword}>
                        <h2 style={{ textAlign: 'center', marginBottom: '8px' }}>Reset Password</h2>
                        <p style={{ textAlign: 'center', color: 'var(--text-muted)', marginBottom: '32px' }}>Recover access to your account.</p>

                        {error && <div style={{ color: 'var(--accent)', marginBottom: '16px', textAlign: 'center', fontSize: '0.9rem' }}>{error}</div>}

                        {resetStep === 1 ? (
                            <>
                                <input type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} required style={inputStyle} />
                                <button type="button" onClick={handleRequestOTP} disabled={loading} className="btn-premium" style={{ width: '100%', height: '52px', justifyContent: 'center' }}>
                                    {loading ? 'Sending...' : 'Send Verification Code'} <Mail size={18} />
                                </button>
                            </>
                        ) : (
                            <>
                                <input type="text" placeholder="6-digit Verification Code" value={otp} onChange={(e) => setOtp(e.target.value)} required style={inputStyle} />
                                <input type="password" placeholder="New Password" value={password} onChange={(e) => setPassword(e.target.value)} required style={inputStyle} />
                                <button type="submit" disabled={loading} className="btn-premium" style={{ width: '100%', height: '52px', justifyContent: 'center' }}>
                                    {loading ? 'Resetting...' : 'Set New Password'} <RefreshCcw size={18} />
                                </button>
                            </>
                        )}

                        <div style={{ marginTop: '24px', textAlign: 'center', fontSize: '0.9rem' }}>
                            <p style={{ color: 'var(--text-muted)' }}>Remember your password? <a href="#" onClick={() => { setView('login'); setError(''); }} style={{ color: 'var(--primary)', fontWeight: '700' }}>Sign In</a></p>
                        </div>
                    </form>
                )}
            </div>

            <style>{`
        .btn-premium {
          padding: 14px 28px;
          background: var(--primary-gradient);
          color: white;
          border: none;
          border-radius: 12px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 10px 15px -3px rgba(0, 164, 176, 0.3);
          transition: all 0.2s;
          display: inline-flex;
          align-items: center;
          gap: 10px;
        }
        .btn-premium:hover {
          transform: translateY(-2px);
          box-shadow: 0 20px 25px -5px rgba(0, 164, 176, 0.4);
        }
        .btn-premium:disabled {
          opacity: 0.7;
          cursor: not-allowed;
          transform: none;
        }
      `}</style>
        </div>
    );
}

const inputStyle = {
    width: '100%',
    padding: '14px 18px',
    background: 'var(--bg-card)',
    border: '2px solid var(--border)',
    borderRadius: '12px',
    marginBottom: '16px',
    fontSize: '1rem',
    fontFamily: 'inherit',
    transition: 'all 0.2s',
    outline: 'none',
    color: 'var(--text-heading)'
};
