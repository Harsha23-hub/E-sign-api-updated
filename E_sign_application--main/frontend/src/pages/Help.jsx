import React, { useState, useMemo, useEffect } from 'react';
import SidebarLayout from '../layouts/SidebarLayout';
import {
    BookOpen,
    CheckCircle2,
    FileUp,
    MousePointer2,
    Type,
    Upload,
    MousePointerClick,
    Download,
    Info,
    Search,
    ChevronRight,
    ShieldCheck,
    Zap,
    Clock,
    Layout,
    HelpCircle,
    FileSearch,
    Users
} from 'lucide-react';

const CATEGORIES = [
    {
        id: 'getting-started',
        title: '🚀 Getting Started',
        description: 'Learn the basics of our e-signature platform.',
        icon: Zap
    },
    {
        id: 'document-flow',
        title: '📄 Document Flow',
        description: 'Step-by-step guide from upload to completion.',
        icon: Layout
    },
    {
        id: 'signatures',
        title: '✒️ Signature Methods',
        description: 'Everything about signing documents.',
        icon: MousePointer2
    },
    {
        id: 'compliance',
        title: '⚖️ Compliance & Audit',
        description: 'Security, legal logs, and tracking.',
        icon: ShieldCheck
    },
    {
        id: 'troubleshooting',
        title: '❓ Troubleshooting',
        description: 'Common issues and quick fixes.',
        icon: HelpCircle
    }
];

const CONTENT = [
    {
        category: 'getting-started',
        title: 'What is this platform?',
        content: 'This platform is a secure electronic signature tool designed to manage document workflows. It allows you to upload PDFs and invite multiple signers to review and sign documents electronically.',
        tags: ['overview', 'e-signature', 'manual']
    },
    {
        category: 'getting-started',
        title: 'Dashboard Overview',
        content: 'The dashboard displays your recent documents, status updates, and quick actions. You can track Sent, Received, and Completed documents at a glance.',
        tags: ['dashboard', 'navigation']
    },
    {
        category: 'document-flow',
        title: '1. Uploading a PDF',
        content: 'Click "New Request" to upload a PDF document. Ensure the file is under 10MB. Once uploaded, you will be prompted to prepare the document for signing.',
        tags: ['upload', 'pdf', 'new request']
    },
    {
        category: 'document-flow',
        title: '2. Signer Setup',
        content: 'Manually enter the email addresses of all participants. You can assign three primary roles: SENDER (the requester), SIGNER (needs to provide a signature), and REVIEWER (receives status updates).',
        tags: ['signers', 'roles', 'sender', 'signer', 'reviewer']
    },
    {
        category: 'document-flow',
        title: '3. Signing Sequence',
        content: 'You can define a sequential signing order. Signer 1 must sign before Signer 2 is notified. This ensures the document follows your specified approval workflow manually.',
        tags: ['sequence', 'order', 'workflow']
    },
    {
        category: 'signatures',
        title: 'Signature Options',
        content: 'You can sign using three methods: DRAW (using your mouse or touch screen), TYPE (choosing from premium cursive fonts), or UPLOAD (using an image of your physical signature).',
        tags: ['draw', 'type', 'upload', 'methods']
    },
    {
        category: 'signatures',
        title: 'Premium Cursive Fonts',
        content: 'When typing your signature, you can choose from various premium fonts like Dancing Script, Great Vibes, and Pinyon Script for a professional look.',
        tags: ['fonts', 'style', 'type']
    },
    {
        category: 'compliance',
        title: 'Audit Logs',
        content: 'Every action taken on a document—from creation to final signature—is recorded in a secure Audit Log. This provides a legally binding trail of evidence for each manual step.',
        tags: ['audit', 'logs', 'legal', 'security']
    },
    {
        category: 'compliance',
        title: 'Document Security',
        content: 'Documents are encrypted and stored securely. Only authorized participants in the signing sequence can access the document via their unique links.',
        tags: ['encryption', 'security', 'privacy']
    },
    {
        category: 'compliance',
        title: 'Timezone Consistency',
        content: 'To ensuresynchronization between the frontend and backend, the entire platform is synchronized to IST (Indian Standard Time, UTC+5:30). All document timestamps, audit logs, and dashboard updates are recorded and displayed in this consistent timezone.',
        tags: ['timezone', 'ist', 'sync']
    },
    {
        category: 'troubleshooting',
        title: 'Missing "Sign" Button?',
        content: 'If you cannot see the Sign button, it might not be your turn in the signing sequence. Check the document status on your dashboard to see who the current signer is.',
        tags: ['bug', 'sign button', 'missing']
    },
    {
        category: 'troubleshooting',
        title: 'Expired Links',
        content: 'For security, signing links may expire after a set period. If your link is expired, contact the sender to resend the signing request.',
        tags: ['expired', 'link', 'timeout']
    }
];

export default function Help() {
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState('getting-started');
    const [currentTime, setCurrentTime] = useState(new Date());

    // Update time every second
    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const filteredItems = useMemo(() => {
        if (!searchQuery) return CONTENT.filter(item => item.category === activeCategory);

        const query = searchQuery.toLowerCase();
        return CONTENT.filter(item =>
            item.title.toLowerCase().includes(query) ||
            item.content.toLowerCase().includes(query) ||
            item.tags.some(tag => tag.includes(query))
        );
    }, [searchQuery, activeCategory]);

    return (
        <SidebarLayout>
            <div className="manual-container" style={{
                maxWidth: '1200px',
                margin: '0 auto',
                padding: '20px',
                animation: 'fadeIn 0.5s ease-out'
            }}>
                {/* Header Section */}
                <header style={{
                    marginBottom: '48px',
                    textAlign: 'center',
                    background: 'var(--primary-gradient)',
                    padding: '60px 40px',
                    borderRadius: '32px',
                    color: 'white',
                    boxShadow: 'var(--shadow-premium)',
                    position: 'relative',
                    overflow: 'hidden'
                }}>
                    <div style={{ position: 'relative', zIndex: 1 }}>
                        {/* Live Local Clock */}
                        <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '12px',
                            background: 'rgba(255,255,255,0.15)',
                            padding: '8px 20px',
                            borderRadius: '99px',
                            marginBottom: '24px',
                            backdropFilter: 'blur(10px)',
                            border: '1px solid rgba(255,255,255,0.2)',
                            fontSize: '0.95rem',
                            fontWeight: 700
                        }}>
                            <Clock size={18} />
                            <span>IST Time: {currentTime.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric' })} • {currentTime.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</span>
                        </div>

                        <h2 style={{ fontSize: '2.8rem', fontWeight: 800, marginBottom: '16px', letterSpacing: '-0.03em' }}>
                            User Manual & Help Center
                        </h2>
                        <p style={{ fontSize: '1.2rem', opacity: 0.9, maxWidth: '700px', margin: '0 auto 32px' }}>
                            Everything you need to know about using our e-signature platform.
                            Search for topics or browse by category.
                        </p>


                        <div style={{
                            position: 'relative',
                            maxWidth: '600px',
                            margin: '0 auto'
                        }}>
                            <Search style={{
                                position: 'absolute',
                                left: '20px',
                                top: '50%',
                                transform: 'translateY(-50%)',
                                color: 'var(--slate-400)'
                            }} size={20} />
                            <input
                                type="text"
                                placeholder="Search for documentation, roles, methods..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '18px 24px 18px 56px',
                                    borderRadius: '16px',
                                    border: 'none',
                                    fontSize: '1.1rem',
                                    boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                                    outline: 'none',
                                    color: 'var(--text-heading)'
                                }}
                            />
                        </div>
                    </div>

                    {/* Decorative elements */}
                    <div style={{
                        position: 'absolute',
                        top: '-20%',
                        right: '-10%',
                        width: '300px',
                        height: '300px',
                        background: 'rgba(255,255,255,0.1)',
                        borderRadius: '50%',
                    }} />
                    <div style={{
                        position: 'absolute',
                        bottom: '-10%',
                        left: '-5%',
                        width: '200px',
                        height: '200px',
                        background: 'rgba(255,255,255,0.05)',
                        borderRadius: '50%',
                    }} />
                </header>

                <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '48px' }}>
                    {/* Sidebar Navigation */}
                    <aside>
                        <h3 style={{
                            fontSize: '0.9rem',
                            textTransform: 'uppercase',
                            letterSpacing: '0.1em',
                            color: 'var(--text-muted)',
                            marginBottom: '20px',
                            paddingLeft: '12px'
                        }}>Categories</h3>
                        <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {CATEGORIES.map(cat => (
                                <button
                                    key={cat.id}
                                    onClick={() => {
                                        setActiveCategory(cat.id);
                                        setSearchQuery('');
                                    }}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '16px',
                                        padding: '16px 20px',
                                        borderRadius: '16px',
                                        border: '1px solid transparent',
                                        background: activeCategory === cat.id ? 'white' : 'transparent',
                                        color: activeCategory === cat.id ? 'var(--primary)' : 'var(--text-body)',
                                        boxShadow: activeCategory === cat.id ? 'var(--shadow-soft)' : 'none',
                                        borderColor: activeCategory === cat.id ? 'var(--border)' : 'transparent',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s ease',
                                        textAlign: 'left'
                                    }}
                                    className="manual-nav-btn"
                                >
                                    <div style={{
                                        width: '32px',
                                        height: '32px',
                                        borderRadius: '8px',
                                        background: activeCategory === cat.id ? 'var(--primary-gradient)' : 'var(--slate-100)',
                                        color: activeCategory === cat.id ? 'white' : 'var(--slate-500)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}>
                                        <cat.icon size={18} />
                                    </div>
                                    <span style={{ fontWeight: 700 }}>{cat.title.split(' ')[1]}</span>
                                    {activeCategory === cat.id && <ChevronRight size={16} style={{ marginLeft: 'auto' }} />}
                                </button>
                            ))}
                        </nav>
                    </aside>

                    {/* Main Content Area */}
                    <main>
                        <div style={{ marginBottom: '24px' }}>
                            <h3 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-heading)', marginBottom: '8px' }}>
                                {searchQuery ? `Search Results for "${searchQuery}"` : CATEGORIES.find(c => c.id === activeCategory)?.title}
                            </h3>
                            <p style={{ color: 'var(--text-muted)' }}>
                                {searchQuery ? `Showing ${filteredItems.length} matching articles` : CATEGORIES.find(c => c.id === activeCategory)?.description}
                            </p>
                        </div>

                        <div style={{ display: 'grid', gap: '24px' }}>
                            {filteredItems.length > 0 ? (
                                filteredItems.map((item, index) => (
                                    <ManualCard key={index} item={item} />
                                ))
                            ) : (
                                <div style={{
                                    padding: '80px 40px',
                                    textAlign: 'center',
                                    background: 'white',
                                    borderRadius: '24px',
                                    border: '1px dashed var(--border)'
                                }}>
                                    <FileSearch size={48} style={{ color: 'var(--slate-300)', marginBottom: '16px' }} />
                                    <h4 style={{ color: 'var(--text-heading)', marginBottom: '8px' }}>No matches found</h4>
                                    <p style={{ color: 'var(--text-muted)' }}>Try adjusting your search or browse categories.</p>
                                </div>
                            )}
                        </div>
                    </main>
                </div>
            </div>

            <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .manual-nav-btn:hover:not(:disabled) {
          background: white !important;
          border-color: var(--border) !important;
          transform: translateX(4px);
          box-shadow: var(--shadow-soft) !important;
        }
        .manual-card:hover {
          transform: translateY(-4px);
          border-color: var(--primary) !important;
          box-shadow: var(--shadow-premium) !important;
        }
      `}</style>
        </SidebarLayout>
    );
}

function ManualCard({ item }) {
    return (
        <div
            className="manual-card"
            style={{
                background: 'white',
                padding: '32px',
                borderRadius: '24px',
                border: '1px solid var(--border)',
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                boxShadow: 'var(--shadow-soft)'
            }}
        >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                <h4 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-heading)' }}>{item.title}</h4>
                <div style={{ display: 'flex', gap: '8px' }}>
                    {item.tags.slice(0, 2).map(tag => (
                        <span key={tag} style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            background: 'var(--slate-50)',
                            color: 'var(--slate-500)',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            border: '1px solid var(--slate-100)'
                        }}>
                            {tag}
                        </span>
                    ))}
                </div>
            </div>
            <p style={{ color: 'var(--text-body)', lineHeight: '1.8', fontSize: '1.05rem' }}>
                {item.content}
            </p>
        </div>
    );
}

