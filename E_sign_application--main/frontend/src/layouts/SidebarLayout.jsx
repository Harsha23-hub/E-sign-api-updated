import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LayoutGrid, FileStack, UserCircle, HelpCircle, LogOut, PenTool, ShieldCheck } from 'lucide-react';
import appIcon from '../assets/images/app-icon.png';

export default function SidebarLayout({ children }) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const navLinks = [
        { name: 'Dashboard', path: '/dashboard', icon: LayoutGrid },
        { name: 'My Documents', path: '/documents', icon: FileStack },
        { name: 'Account', path: '/profile', icon: UserCircle },
        { name: 'Help', path: '/help', icon: HelpCircle },
    ];

    if (user?.role === 'ADMIN') {
        navLinks.push({ name: 'Admin Dashboard', path: '/admin/onboard', icon: ShieldCheck });
    }

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    return (
        <div className="dashboard-layout" style={{ display: 'flex', minHeight: '100vh' }}>
            <aside className="sidebar" style={{ width: '280px', background: 'var(--sidebar-bg)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', height: '100vh', position: 'fixed', zIndex: 100 }}>
                <div className="sidebar-header" style={{ padding: '32px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '40px' }}>
                        <img src={appIcon} alt="E-Sign Icon" style={{ height: '100%', width: 'auto', objectFit: 'contain', mixBlendMode: 'multiply' }} />
                    </div>
                    <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-heading)', letterSpacing: '-0.5px' }}>E-Sign</h1>
                </div>

                <nav className="sidebar-nav" style={{ flex: 1, padding: '0 16px' }}>
                    {navLinks.map((link) => {
                        const Icon = link.icon;
                        const isActive = location.pathname === link.path;
                        return (
                            <a
                                key={link.path}
                                href="#"
                                onClick={(e) => { e.preventDefault(); navigate(link.path); }}
                                className={`nav-link ${isActive ? 'active' : ''}`}
                                style={navLinkStyle(isActive)}
                            >
                                <Icon size={20} />
                                <span>{link.name}</span>
                            </a>
                        );
                    })}
                </nav>

                <div style={{ padding: '24px', borderTop: '1px solid var(--border)' }}>
                    <a href="#" onClick={(e) => { e.preventDefault(); handleLogout(); }} className="nav-link" style={{ ...navLinkStyle(false), color: 'var(--accent)' }}>
                        <LogOut size={20} />
                        <span>Sign Out</span>
                    </a>
                </div>
            </aside>

            <div className="main-wrapper" style={{ flex: 1, marginLeft: '280px', display: 'flex' }}>
                <main className="main-content" style={{ flex: 1, padding: '32px 40px', overflowY: 'auto' }}>
                    {children}
                </main>
            </div>

            <style>{`
        .nav-link {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 16px;
          color: var(--text-body);
          text-decoration: none;
          font-weight: 600;
          border-radius: 12px;
          margin-bottom: 4px;
          transition: all 0.2s;
        }
        .nav-link:hover {
          background: var(--slate-100);
          color: var(--primary);
        }
        .nav-link.active {
          background: #eff6ff;
          color: var(--primary);
        }
      `}</style>
        </div>
    );
}

const navLinkStyle = (isActive) => ({
    // Active styles handled by class
});
