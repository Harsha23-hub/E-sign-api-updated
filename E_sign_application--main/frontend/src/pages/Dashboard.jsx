import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import SidebarLayout from '../layouts/SidebarLayout';
import { PlusCircle, Files, Clock, CheckCircle2, FileText, Eye, BarChart3, Trash2, Download, Mail, PenTool, Calendar, X, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import api from '../services/api';

// API calls use relative URLs so they work through Nginx proxy in production

export default function Dashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [inboxDocs, setInboxDocs] = useState([]);
    const [sentDocs, setSentDocs] = useState([]);
    const [stats, setStats] = useState({ total: 0, pending: 0, completed: 0, expired: 0 });
    const [activeTab, setActiveTab] = useState('received'); // 'received' or 'sent'
    const [loading, setLoading] = useState(true);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [uploadData, setUploadData] = useState({
        pdf: null,
        signerEmails: [], // Array of emails instead of string
        signMyself: true,
        expiryDate: '',
        signingMode: 'sequential',
        sendType: 'immediate', // 'immediate' or 'scheduled'
        scheduledAt: ''
    });
    const [emailInput, setEmailInput] = useState(''); // To handle current typing
    const [isUploading, setIsUploading] = useState(false);
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [selectedDocLogs, setSelectedDocLogs] = useState([]);
    const [selectedDocName, setSelectedDocName] = useState('');
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [previewDocId, setPreviewDocId] = useState(null);
    const [previewDocName, setPreviewDocName] = useState('');

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [inbox, sent] = await Promise.all([
                    api.get('/documents/inbox'),
                    api.get('/documents/sent')
                ]);
                setInboxDocs(inbox);
                setSentDocs(sent);

                // 1. Create a unique set of all documents (sent + received)
                const allDocsMap = new Map();
                
                // Process inbox first (where the user is a signer)
                inbox.forEach(d => {
                    allDocsMap.set(d.id, { ...d, is_inbox: true });
                });
                
                // Process sent (where the user is the owner)
                sent.forEach(d => {
                    const existing = allDocsMap.get(d.id);
                    allDocsMap.set(d.id, { ...(existing || {}), ...d, is_sent: true });
                });

                const uniqueDocs = Array.from(allDocsMap.values());

                // 2. Calculate Stats based on the unique set
                const now = new Date();
                
                const completed = uniqueDocs.filter(d => 
                    d.status === 'SIGNED' || d.my_status === 'SIGNED' || d.status === 'COMPLETED'
                ).length;

                const expired = uniqueDocs.filter(d => {
                    const isSigned = d.status === 'SIGNED' || d.my_status === 'SIGNED' || d.status === 'COMPLETED';
                    const isDocExpired = d.expiry_date && now > new Date(d.expiry_date);
                    return isDocExpired && !isSigned;
                }).length;

                const pending = uniqueDocs.filter(d => {
                    const isSigned = d.status === 'SIGNED' || d.my_status === 'SIGNED' || d.status === 'COMPLETED';
                    const isDocExpired = d.expiry_date && now > new Date(d.expiry_date);
                    // It's pending if it's not signed and not expired
                    return !isSigned && !isDocExpired;
                }).length;

                const total = uniqueDocs.length;
                
                setStats({ total, pending, completed, expired });
            } catch (err) {
                console.error('Failed to fetch dashboard data', err);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const handleUpload = async (e) => {
        if (e) e.preventDefault();
        console.log('DEBUG: Starting upload process...');

        if (!uploadData.pdf) return alert('Please select a PDF');

        // 1. Capture intended flow state immediately
        const needsToSign = !!uploadData.signMyself;

        // 2. Extract, normalize, and deduplicate emails
        const emailSet = new Set(
            uploadData.signerEmails.map(email => email.trim().toLowerCase())
        );
        
        // Add current input if it's a valid email and not added yet
        if (emailInput && emailInput.includes('@')) {
            emailSet.add(emailInput.trim().toLowerCase());
        }

        // 3. Add current user if 'signMyself' is checked
        if (needsToSign && user?.email) {
            emailSet.add(user.email.toLowerCase());
        }

        const finalEmails = Array.from(emailSet);

        // 4. Validation
        if (finalEmails.length === 0) {
            return alert('Please enter at least one valid signer email or select "I also need to sign this document"');
        }

        console.log('DEBUG: Final Signer Emails:', finalEmails);

        setIsUploading(true);
        const formData = new FormData();
        formData.append('pdf', uploadData.pdf);
        formData.append('signerEmails', finalEmails.join(','));
        formData.append('signMyself', needsToSign);
        formData.append('signingMode', uploadData.signingMode);

        if (uploadData.expiryDate) {
            formData.append('expiryDate', uploadData.expiryDate);
        }

        if (uploadData.sendType === 'scheduled' && uploadData.scheduledAt) {
            formData.append('scheduledAt', uploadData.scheduledAt);
        }

        try {
            console.log('DEBUG: Sending POST request to /documents/upload');
            const response = await api.post('/documents/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            console.log('DEBUG: Upload Success:', response);

            // Close modal immediately for better UX
            setShowUploadModal(false);

            // Extract document ID correctly
            const newDocId = response.document?.id || response.id;

            if (newDocId) {
                console.log('DEBUG: Navigating to prepare page for doc:', newDocId);
                // Navigate to prepare page instead of signer
                navigate(`/prepare?id=${newDocId}`);

                // Reset form state including new scheduling fields
                setUploadData({
                    pdf: null,
                    signerEmails: [],
                    signMyself: true,
                    expiryDate: '',
                    signingMode: 'sequential',
                    sendType: 'immediate',
                    scheduledAt: ''
                });
                setEmailInput('');
            } else {
                // Success feedback
                alert('✅ ' + (response.message || 'Document uploaded successfully!'));
                await refreshData();
                setUploadData({ pdf: null, signerEmails: [], signMyself: true, expiryDate: '', signingMode: 'sequential' });
                setEmailInput('');
            }
        } catch (err) {
            console.error('DEBUG: Upload Error (Full):', err);
            const errMsg = err.response?.data?.message || err.message;
            alert('❌ Upload failed: ' + errMsg);
        } finally {
            setIsUploading(false);
        }
    };

    const refreshData = async () => {
        try {
            const [inbox, sent] = await Promise.all([
                api.get('/documents/inbox'),
                api.get('/documents/sent')
            ]);
            setInboxDocs(inbox);
            setSentDocs(sent);

            // 1. Create a unique set of all documents (sent + received)
            const allDocsMap = new Map();
            inbox.forEach(d => allDocsMap.set(d.id, { ...d, is_inbox: true }));
            sent.forEach(d => {
                const existing = allDocsMap.get(d.id);
                allDocsMap.set(d.id, { ...(existing || {}), ...d, is_sent: true });
            });

            const uniqueDocs = Array.from(allDocsMap.values());
            const now = new Date();

            const completed = uniqueDocs.filter(d => 
                d.status === 'SIGNED' || d.my_status === 'SIGNED' || d.status === 'COMPLETED'
            ).length;

            const expired = uniqueDocs.filter(d => {
                const isSigned = d.status === 'SIGNED' || d.my_status === 'SIGNED' || d.status === 'COMPLETED';
                const isDocExpired = d.expiry_date && now > new Date(d.expiry_date);
                return isDocExpired && !isSigned;
            }).length;

            const pending = uniqueDocs.filter(d => {
                const isSigned = d.status === 'SIGNED' || d.my_status === 'SIGNED' || d.status === 'COMPLETED';
                const isDocExpired = d.expiry_date && now > new Date(d.expiry_date);
                return !isSigned && !isDocExpired;
            }).length;

            const total = uniqueDocs.length;
            setStats({ total, pending, completed, expired });
        } catch (err) {
            console.error('Failed to refresh data', err);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Are you sure you want to delete this document? This cannot be undone.')) return;
        try {
            await api.delete(`/documents/${id}`);
            refreshData();
        } catch (err) {
            alert('Delete failed: ' + (err.response?.data?.message || err.message));
        }
    };

    const handleResend = async (id) => {
        try {
            const res = await api.post(`/documents/${id}/resend`);
            alert(res.message || 'Invitation resent!');
        } catch (err) {
            alert('Resend failed: ' + (err.response?.data?.message || err.message));
        }
    };

    const handleViewHistory = async (doc) => {
        try {
            const logs = await api.get(`/documents/${doc.id}/history`);
            setSelectedDocLogs(logs);
            setSelectedDocName(doc.filename);
            setShowHistoryModal(true);
        } catch (err) {
            alert('Failed to fetch history');
        }
    };

    const handlePreviewDoc = (doc) => {
        setPreviewDocId(doc.id);
        setPreviewDocName(doc.filename);
        setShowPreviewModal(true);
    };

    const handleClosePreview = () => {
        setPreviewDocId(null);
        setShowPreviewModal(false);
        setPreviewDocName('');
    };

    const getRecentDocs = () => {
        if (activeTab === 'received') {
            return inboxDocs.map(d => ({ ...d, is_sent: false }))
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, 10);
        } else {
            return sentDocs.map(d => ({ ...d, is_sent: true }))
                .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                .slice(0, 10);
        }
    };

    return (
        <SidebarLayout>
            <div className="dashboard-container">
                <section className="welcome-banner">
                    <div style={{ position: 'relative', zIndex: 2 }}>
                        <h2>Hello, {user?.username || 'User'}!</h2>
                        <p>
                            Welcome back to your signature workspace. You have <b>{stats.pending}</b> documents that need your urgent attention today.
                        </p>
                        <div className="welcome-actions">
                            <button className="btn-white" onClick={() => setShowUploadModal(true)}>
                                <PlusCircle size={20} /> New Request
                            </button>
                            <button className="btn-glass-white" onClick={() => navigate('/documents')}>
                                View All Documents
                            </button>
                        </div>
                    </div>
                </section>

                <div className="stats-grid">
                    <StatItem title="Total Docs" value={stats.total} icon={Files} color="var(--primary)" bg="#eef2ff" onClick={() => navigate('/documents')} />
                    <StatItem title="Awaiting" value={stats.pending} icon={Clock} color="var(--warning)" bg="#fff7ed" onClick={() => navigate('/documents?filter=pending')} />
                    <StatItem title="Completed" value={stats.completed} icon={CheckCircle2} color="var(--success)" bg="#f0fdf4" onClick={() => navigate('/documents?filter=completed')} />
                    <StatItem title="Expired" value={stats.expired} icon={Clock} color="var(--accent)" bg="#fff1f2" onClick={() => navigate('/documents?filter=expired')} />
                </div>

                <div className="dashboard-section">
                    <div className="section-header" style={{ marginBottom: '20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
                            <h3 style={{ margin: 0 }}>Recent Activity</h3>
                            <div className="dashboard-tabs" style={{ display: 'flex', gap: '16px' }}>
                                <button
                                    onClick={() => setActiveTab('received')}
                                    style={{
                                        padding: '6px 16px',
                                        borderRadius: '20px',
                                        border: 'none',
                                        background: activeTab === 'received' ? 'var(--primary-gradient)' : '#f1f5f9',
                                        color: activeTab === 'received' ? 'white' : 'var(--text-muted)',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    Received
                                </button>
                                <button
                                    onClick={() => setActiveTab('sent')}
                                    style={{
                                        padding: '6px 16px',
                                        borderRadius: '20px',
                                        border: 'none',
                                        background: activeTab === 'sent' ? 'var(--primary-gradient)' : '#f1f5f9',
                                        color: activeTab === 'sent' ? 'white' : 'var(--text-muted)',
                                        fontSize: '0.85rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    Sent
                                </button>
                            </div>
                        </div>
                        <a href="#" onClick={(e) => { e.preventDefault(); navigate('/documents'); }} className="view-all-link">
                            View All <ArrowRight size={16} />
                        </a>
                    </div>

                    <div className="tab-content">
                        <table className="modern-table">
                            <thead>
                                <tr>
                                    <th>Document Details</th>
                                    <th>Status</th>
                                    <th>Date</th>
                                    <th style={{ textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan="4" style={{ textAlign: 'center', padding: '40px' }}>Loading...</td></tr>
                                ) : getRecentDocs().length === 0 ? (
                                    <tr><td colSpan="4" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No recent activity</td></tr>
                                ) : getRecentDocs().map(doc => (
                                    <DocumentRow
                                        key={`${doc.id}-${doc.is_sent ? 'sent' : 'inbox'}`}
                                        doc={doc}
                                        type={doc.is_sent ? 'sent' : 'inbox'}
                                        activeUserEmail={user?.email}
                                        onDelete={() => handleDelete(doc.id)}
                                        onViewHistory={() => handleViewHistory(doc)}
                                        onResend={() => handleResend(doc.id)}
                                        onPreview={() => handlePreviewDoc(doc)}
                                    />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {showUploadModal && (
                <div className="modal-overlay" onClick={(e) => e.target.className === 'modal-overlay' && setShowUploadModal(false)}>
                    <div className="modal-sheet" style={{ maxWidth: '480px' }}>
                        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
                            <div style={{ width: '56px', height: '56px', background: 'var(--primary-gradient)', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: 'white', boxShadow: 'var(--shadow-premium)' }}>
                                <PlusCircle size={28} />
                            </div>
                            <h2 style={{ fontSize: '1.5rem', marginBottom: '8px', color: 'var(--text-heading)' }}>Request Signature</h2>
                            <p style={{ color: 'var(--text-muted)' }}>Upload your document and specify who needs to sign.</p>
                        </div>

                        <form onSubmit={handleUpload}>
                            <div className="form-group">
                                <label className="form-label">Upload Document</label>
                                <div
                                    style={{
                                        border: '2px dashed var(--border)',
                                        borderRadius: '16px',
                                        padding: '32px 20px',
                                        textAlign: 'center',
                                        cursor: 'pointer',
                                        background: uploadData.pdf ? '#f0fdf4' : 'var(--slate-50)',
                                        borderColor: uploadData.pdf ? 'var(--success)' : 'var(--border)',
                                        transition: 'all 0.2s'
                                    }}
                                    onClick={() => document.getElementById('pdf-upload-input').click()}
                                >
                                    <input
                                        id="pdf-upload-input"
                                        type="file"
                                        accept="application/pdf"
                                        required
                                        onChange={(e) => setUploadData({ ...uploadData, pdf: e.target.files[0] })}
                                        style={{ display: 'none' }}
                                    />
                                    {uploadData.pdf ? (
                                        <div style={{ color: 'var(--success)' }}>
                                            <CheckCircle2 size={32} style={{ margin: '0 auto 8px' }} />
                                            <p style={{ fontWeight: 600 }}>{uploadData.pdf.name}</p>
                                            <p style={{ fontSize: '0.8rem', opacity: 0.8 }}>Ready to upload</p>
                                        </div>
                                    ) : (
                                        <div style={{ color: 'var(--text-muted)' }}>
                                            <Download size={32} style={{ margin: '0 auto 8px', transform: 'rotate(180deg)' }} />
                                            <p style={{ fontWeight: 600, color: 'var(--text-heading)' }}>Click to browse</p>
                                            <p style={{ fontSize: '0.8rem' }}>PDF files only (Max 10MB)</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                             <div className="form-group">
                                <label className="form-label">Signer Emails</label>
                                <div style={{ 
                                    border: '2px solid var(--border)', 
                                    borderRadius: '12px', 
                                    padding: '8px 12px', 
                                    background: '#ffffff', // Solid white
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '8px',
                                    minHeight: '56px',
                                    alignItems: 'center',
                                    transition: 'all 0.2s',
                                    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
                                }}
                                className="email-tag-container"
                            >
                                {uploadData.signerEmails.map((email, idx) => (
                                        <div key={idx} style={{ 
                                            background: 'var(--primary-gradient)', 
                                            color: 'white', 
                                            padding: '4px 12px', 
                                            borderRadius: '20px', 
                                            fontSize: '0.8rem', 
                                            display: 'flex', 
                                            alignItems: 'center', 
                                            gap: '6px',
                                            fontWeight: 600,
                                            boxShadow: '0 2px 4px rgba(0, 164, 176, 0.2)'
                                        }}>
                                            {email}
                                            <span 
                                                onClick={() => setUploadData({ ...uploadData, signerEmails: uploadData.signerEmails.filter((_, i) => i !== idx) })}
                                                style={{ cursor: 'pointer', fontSize: '1.1rem', lineHeight: 1 }}
                                            >×</span>
                                        </div>
                                    ))}
                                    <input
                                        type="text"
                                        placeholder={uploadData.signerEmails.length === 0 ? "Enter email and press Enter or Comma..." : ""}
                                        value={emailInput}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val.endsWith(',') || val.endsWith(' ')) {
                                                const email = val.slice(0, -1).trim();
                                                if (email && email.includes('@') && !uploadData.signerEmails.includes(email)) {
                                                    setUploadData({ ...uploadData, signerEmails: [...uploadData.signerEmails, email] });
                                                    setEmailInput('');
                                                } else {
                                                    setEmailInput(val);
                                                }
                                            } else {
                                                setEmailInput(val);
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                const email = emailInput.trim();
                                                if (email && email.includes('@') && !uploadData.signerEmails.includes(email)) {
                                                    setUploadData({ ...uploadData, signerEmails: [...uploadData.signerEmails, email] });
                                                    setEmailInput('');
                                                }
                                            } else if (e.key === 'Backspace' && !emailInput && uploadData.signerEmails.length > 0) {
                                                setUploadData({ ...uploadData, signerEmails: uploadData.signerEmails.slice(0, -1) });
                                            }
                                        }}
                                        style={{ 
                                            border: 'none', 
                                            outline: 'none', 
                                            flex: 1, 
                                            fontSize: '0.9rem', 
                                            minWidth: '150px',
                                            padding: '8px 4px',
                                            color: '#1e293b', // Explicit dark text color
                                            background: 'transparent'
                                        }}
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label className="form-label">Signing Mode</label>
                                <div style={{ display: 'flex', gap: '12px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setUploadData({ ...uploadData, signingMode: 'sequential' })}
                                        style={{
                                            flex: 1,
                                            padding: '10px',
                                            borderRadius: '10px',
                                            border: `2px solid ${uploadData.signingMode === 'sequential' ? 'var(--primary)' : 'var(--border)'}`,
                                            background: uploadData.signingMode === 'sequential' ? 'var(--slate-50)' : 'white',
                                            color: uploadData.signingMode === 'sequential' ? 'var(--primary)' : 'var(--text-muted)',
                                            fontWeight: 700,
                                            fontSize: '0.85rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        Sequential
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setUploadData({ ...uploadData, signingMode: 'parallel' })}
                                        style={{
                                            flex: 1,
                                            padding: '10px',
                                            borderRadius: '10px',
                                            border: `2px solid ${uploadData.signingMode === 'parallel' ? 'var(--primary)' : 'var(--border)'}`,
                                            background: uploadData.signingMode === 'parallel' ? 'var(--slate-50)' : 'white',
                                            color: uploadData.signingMode === 'parallel' ? 'var(--primary)' : 'var(--text-muted)',
                                            fontWeight: 700,
                                            fontSize: '0.85rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        Parallel
                                    </button>
                                </div>
                                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                                    {uploadData.signingMode === 'sequential' ? 'Signers will be notified one by one in order.' : 'All signers will be notified at the same time.'}
                                </p>
                            </div>

                            <div className="form-group">
                                <label className="form-label">Send Date & Time</label>
                                <div style={{ display: 'flex', gap: '12px', marginBottom: '12px' }}>
                                    <button
                                        type="button"
                                        onClick={() => setUploadData({ ...uploadData, sendType: 'immediate' })}
                                        style={{
                                            flex: 1,
                                            padding: '8px',
                                            borderRadius: '8px',
                                            border: `2px solid ${uploadData.sendType === 'immediate' ? 'var(--primary)' : 'var(--border)'}`,
                                            background: uploadData.sendType === 'immediate' ? 'var(--slate-50)' : 'white',
                                            color: uploadData.sendType === 'immediate' ? 'var(--primary)' : 'var(--text-muted)',
                                            fontWeight: 700,
                                            fontSize: '0.8rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        Immediate
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setUploadData({ ...uploadData, sendType: 'scheduled' })}
                                        style={{
                                            flex: 1,
                                            padding: '8px',
                                            borderRadius: '8px',
                                            border: `2px solid ${uploadData.sendType === 'scheduled' ? 'var(--primary)' : 'var(--border)'}`,
                                            background: uploadData.sendType === 'scheduled' ? 'var(--slate-50)' : 'white',
                                            color: uploadData.sendType === 'scheduled' ? 'var(--primary)' : 'var(--text-muted)',
                                            fontWeight: 700,
                                            fontSize: '0.8rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        Schedule
                                    </button>
                                </div>
                                {uploadData.sendType === 'scheduled' && (
                                    <DateTimePicker 
                                        value={uploadData.scheduledAt} 
                                        onChange={(val) => setUploadData({ ...uploadData, scheduledAt: val })}
                                        minDate={new Date()}
                                    />
                                )}
                            </div>

                            <div className="form-group" style={{ marginBottom: '24px' }}>
                                <label className="form-label">Signing Deadline (Optional)</label>
                                <DateTimePicker 
                                    value={uploadData.expiryDate} 
                                    onChange={(val) => setUploadData({ ...uploadData, expiryDate: val })}
                                    minDate={new Date()}
                                />
                            </div>

                            <div style={{ marginBottom: '32px', padding: '12px', background: 'var(--slate-50)', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: 12 }}>
                                <input
                                    type="checkbox"
                                    checked={uploadData.signMyself}
                                    onChange={(e) => setUploadData({ ...uploadData, signMyself: e.target.checked })}
                                    style={{ width: '20px', height: '20px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                                />
                                <label style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-heading)', cursor: 'pointer', flex: 1 }} onClick={() => setUploadData({ ...uploadData, signMyself: !uploadData.signMyself })}>
                                    I also need to sign this document
                                </label>
                            </div>

                            <div className="modal-actions">
                                <button type="button" className="btn-secondary" style={{ flex: 1 }} onClick={() => setShowUploadModal(false)}>Cancel</button>
                                <button type="submit" className="btn-premium" style={{ flex: 2 }} disabled={isUploading}>
                                    {isUploading ? 'Sending...' : 'Send Request'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showHistoryModal && (
                <div className="modal-overlay" onClick={(e) => e.target.className === 'modal-overlay' && setShowHistoryModal(false)}>
                    <div className="modal-sheet" style={{ maxWidth: '600px' }}>
                        <h2 style={{ fontSize: '1.5rem', marginBottom: '8px', color: 'var(--text-heading)' }}>Audit History</h2>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>Timeline for: <b>{selectedDocName}</b></p>

                        <div style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '10px' }}>
                            {selectedDocLogs.length === 0 ? (
                                <p style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>No audit logs found.</p>
                            ) : selectedDocLogs.map((log, i) => (
                                <div key={log.id} style={{ display: 'flex', gap: '16px', marginBottom: '20px', position: 'relative' }}>
                                    <div style={{ position: 'absolute', left: '7px', top: '24px', bottom: '-20px', width: '2px', background: i === selectedDocLogs.length - 1 ? 'transparent' : '#e2e8f0' }}></div>
                                    <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: 'var(--primary)', border: '4px solid white', boxShadow: '0 0 0 1px #e2e8f0', zIndex: 1, marginTop: '4px' }}></div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-heading)' }}>{log.action}</span>
                                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{new Date(log.created_at || log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
                                        </div>
                                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>{log.details}</p>
                                        {log.User && <p style={{ fontSize: '0.75rem', color: 'var(--primary)', marginTop: '4px', fontWeight: 600 }}>By: {log.User.username} ({log.User.email})</p>}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <button className="btn-submit" style={{ width: '100%', marginTop: '32px' }} onClick={() => setShowHistoryModal(false)}>Close History</button>
                    </div>
                </div>
            )}

            {showPreviewModal && previewDocId && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 9999, display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', background: '#1e293b', color: 'white', flexShrink: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <FileText size={20} />
                            <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{previewDocName}</span>
                        </div>
                        <button
                            onClick={handleClosePreview}
                            style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', borderRadius: '8px', padding: '8px 16px', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}
                        >
                            ✕ Close
                        </button>
                    </div>
                    <div style={{ flex: 1 }}>
                        <iframe
                            src={`/api/documents/view/${previewDocId}?token=${encodeURIComponent(localStorage.getItem('token') || '')}`}
                            style={{ width: '100%', height: '100%', border: 'none' }}
                            title={previewDocName}
                        />
                    </div>
                </div>
            )}
        </SidebarLayout>
    );
}

function DateTimePicker({ value, onChange, minDate }) {
    const [show, setShow] = useState(false);
    const [viewDate, setViewDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(value && !isNaN(new Date(value)) ? new Date(value) : null);
    const [hours, setHours] = useState(value && !isNaN(new Date(value)) ? new Date(value).getHours() : 12);
    const [minutes, setMinutes] = useState(value && !isNaN(new Date(value)) ? new Date(value).getMinutes() : 0);
    const containerRef = useRef(null);

    useEffect(() => {
        if (value && !isNaN(new Date(value))) {
            const d = new Date(value);
            setSelectedDate(d);
            setHours(d.getHours());
            setMinutes(d.getMinutes());
        }
    }, [value]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setShow(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const daysInMonth = (month, year) => new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = (month, year) => new Date(year, month, 1).getDay();

    const formatDate = (date) => {
        if (!date) return '';
        const d = new Date(date);
        return d.toLocaleString('sv-SE').replace(' ', 'T').slice(0, 16);
    };

    const handleSet = () => {
        if (selectedDate) {
            const final = new Date(selectedDate);
            final.setHours(hours);
            final.setMinutes(minutes);
            onChange(formatDate(final));
        }
        setShow(false);
    };

    const handleToday = () => {
        const today = new Date();
        setSelectedDate(today);
        setViewDate(today);
        setHours(today.getHours());
        setMinutes(today.getMinutes());
    };

    const handleClear = () => {
        setSelectedDate(null);
        onChange('');
        setShow(false);
    };

    const renderCalendar = () => {
        const month = viewDate.getMonth();
        const year = viewDate.getFullYear();
        const days = daysInMonth(month, year);
        const firstDay = firstDayOfMonth(month, year);
        const monthName = viewDate.toLocaleString('default', { month: 'long' });

        const years = [];
        for (let y = new Date().getFullYear(); y <= new Date().getFullYear() + 10; y++) years.push(y);
        
        const months = [
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"
        ];

        const cells = [];
        for (let i = 0; i < firstDay; i++) cells.push(<div key={`empty-${i}`} />);
        for (let d = 1; d <= days; d++) {
            const isSelected = selectedDate && selectedDate.getDate() === d && selectedDate.getMonth() === month && selectedDate.getFullYear() === year;
            cells.push(
                <div 
                    key={d} 
                    onClick={() => setSelectedDate(new Date(year, month, d))}
                    style={{
                        padding: '8px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        borderRadius: '6px',
                        fontSize: '0.85rem',
                        background: isSelected ? 'var(--primary)' : 'transparent',
                        color: isSelected ? 'white' : 'var(--text-main)',
                        fontWeight: isSelected ? '700' : '500'
                    }}
                >
                    {d}
                </div>
            );
        }

        return (
            <div style={{ padding: '16px' }}>
                <style>{`
                    .dt-picker-select {
                        border: none;
                        background: #f1f5f9;
                        padding: 4px 8px;
                        border-radius: 6px;
                        font-weight: 700;
                        font-size: 0.85rem;
                        color: #1e293b;
                        outline: none;
                        cursor: pointer;
                    }
                    .dt-picker-select:hover { background: #e2e8f0; }
                `}</style>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px' }}>
                    <button type="button" onClick={() => setViewDate(new Date(year, month - 1))} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ChevronLeft size={16} /></button>
                    
                    <div style={{ display: 'flex', gap: '4px', flex: 1, justifyContent: 'center' }}>
                        <select 
                            className="dt-picker-select"
                            value={month} 
                            onChange={(e) => setViewDate(new Date(year, parseInt(e.target.value)))}
                        >
                            {months.map((m, i) => <option key={m} value={i}>{m}</option>)}
                        </select>
                        <select 
                            className="dt-picker-select"
                            value={year} 
                            onChange={(e) => setViewDate(new Date(parseInt(e.target.value), month))}
                        >
                            {years.map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>

                    <button type="button" onClick={() => setViewDate(new Date(year, month + 1))} style={{ background: '#f1f5f9', border: 'none', cursor: 'pointer', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ChevronRight size={16} /></button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', marginBottom: '12px' }}>
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <div key={d} style={{ textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)' }}>{d}</div>)}
                    {cells}
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '16px', marginTop: '8px' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '12px', textAlign: 'center', letterSpacing: '0.05em' }}>Set Time</div>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'center' }}>
                        <TimeSpinner label="HOURS" value={hours} max={23} onChange={setHours} />
                        <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--border)', paddingTop: '20px' }}>:</div>
                        <TimeSpinner label="MINS" value={minutes} max={59} onChange={setMinutes} />
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div ref={containerRef} style={{ position: 'relative' }}>
            <div 
                onClick={() => setShow(!show)}
                style={{ 
                    position: 'relative', 
                    cursor: 'pointer',
                    background: 'white',
                    border: '2px solid var(--border)',
                    borderRadius: '12px',
                    padding: '12px 16px 12px 44px',
                    fontSize: '0.9rem',
                    color: value ? 'var(--text-main)' : 'var(--text-muted)',
                    minHeight: '48px',
                    display: 'flex',
                    alignItems: 'center',
                    transition: 'all 0.2s',
                    boxShadow: show ? '0 0 0 4px rgba(0, 164, 176, 0.1)' : 'none',
                    borderColor: show ? 'var(--primary)' : 'var(--border)'
                }}
            >
                <Calendar size={18} style={{ position: 'absolute', left: '16px', color: show ? 'var(--primary)' : 'var(--text-muted)' }} />
                {value ? new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Select date & time...'}
            </div>

            {show && (
                <div style={{ 
                    position: 'absolute', 
                    top: '100%', 
                    left: 0, 
                    marginTop: '8px', 
                    background: 'white', 
                    boxShadow: '0 20px 40px rgba(0,0,0,0.15)', 
                    borderRadius: '20px', 
                    zIndex: 1000, 
                    width: '320px',
                    border: '1px solid var(--border)',
                    overflow: 'hidden',
                    animation: 'pickerFadeIn 0.2s ease-out'
                }}>
                    <style>{`
                        @keyframes pickerFadeIn {
                            from { opacity: 0; transform: translateY(-10px); }
                            to { opacity: 1; transform: translateY(0); }
                        }
                    `}</style>
                    {renderCalendar()}
                    <div style={{ 
                        background: '#f8fafc', 
                        padding: '16px', 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        borderTop: '1px solid var(--border)',
                        gap: '12px'
                    }}>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <button type="button" onClick={handleClear} style={{ background: '#fee2e2', color: '#ef4444', border: 'none', padding: '8px 14px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer' }}>Clear</button>
                            <button type="button" onClick={handleToday} style={{ background: '#eef2ff', color: 'var(--primary)', border: 'none', padding: '8px 14px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer' }}>Today</button>
                        </div>
                        <button type="button" onClick={handleSet} style={{ background: 'var(--primary-gradient)', color: 'white', border: 'none', padding: '8px 20px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: 800, cursor: 'pointer', boxShadow: '0 4px 12px rgba(0,164,176,0.3)' }}>Set Date</button>
                    </div>
                </div>
            )}
        </div>
    );
}

function TimeSpinner({ label, value, max, onChange }) {
    const increment = () => onChange(value >= max ? 0 : value + 1);
    const decrement = () => onChange(value <= 0 ? max : value - 1);

    const handleInputChange = (e) => {
        let val = parseInt(e.target.value);
        if (isNaN(val)) val = 0;
        if (val > max) val = max;
        if (val < 0) val = 0;
        onChange(val);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <span style={{ fontSize: '0.6rem', fontWeight: 800, color: 'var(--text-muted)' }}>{label}</span>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: '#f1f5f9', borderRadius: '12px', padding: '4px' }}>
                <button type="button" onClick={increment} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--primary)' }}><ChevronRight style={{ transform: 'rotate(-90deg)' }} size={16} /></button>
                <input 
                    type="number"
                    value={value.toString().padStart(2, '0')}
                    onChange={handleInputChange}
                    style={{ 
                        fontSize: '1.1rem', 
                        fontWeight: 800, 
                        color: '#1e293b', 
                        width: '44px', 
                        textAlign: 'center', 
                        padding: '4px 0',
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        appearance: 'none',
                        MozAppearance: 'textfield'
                    }}
                />
                <button type="button" onClick={decrement} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: 'var(--primary)' }}><ChevronRight style={{ transform: 'rotate(90deg)' }} size={16} /></button>
            </div>
            <style>{`
                input[type=number]::-webkit-inner-spin-button, 
                input[type=number]::-webkit-outer-spin-button { 
                    -webkit-appearance: none; 
                    margin: 0; 
                }
            `}</style>
        </div>
    );
}

function StatItem({ title, value, icon: Icon, color, bg, onClick }) {
    return (
        <div className="stat-card" onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default' }}>
            <div className="stat-icon-box" style={{ background: bg, color: color }}>
                <Icon size={28} />
            </div>
            <div className="stat-content">
                <h3>{title}</h3>
                <div className="value">{value}</div>
            </div>
        </div>
    );
}

function DocumentRow({ doc, type, activeUserEmail, onDelete, onViewHistory, onResend, onPreview }) {
    const isExpired = doc.expiry_date && new Date() > new Date(doc.expiry_date);
    const automationStatus = doc.automation_status || 'NONE';

    // Status Logic
    let status = type === 'inbox' ? doc.my_status : doc.status;
    if (isExpired && status !== 'SIGNED') status = 'EXPIRED';
    if (automationStatus === 'ANALYZING' && status === 'PENDING') status = 'ANALYZING';

    const badgeClass = status === 'SIGNED' ? 'badge-success' : (status === 'EXPIRED' ? 'badge-danger' : (status === 'ANALYZING' ? 'badge-blue' : 'badge-warning'));
    const uploadDate = new Date(doc.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });

    const handleDownload = async () => {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`/api/documents/${doc.id}/download`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                const contentType = response.headers.get('content-type');
                if (contentType && contentType.includes('application/json')) {
                    const errorData = await response.json();
                    throw new Error(errorData.message || 'Download failed');
                }
                throw new Error(`Download failed (${response.status})`);
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = doc.filename;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        } catch (err) {
            alert('Download failed: ' + err.message);
        }
    };



    return (
        <tr>
            <td>
                <div className="doc-meta">
                    <div className="doc-icon">
                        <FileText size={24} />
                    </div>
                    <div className="doc-info">
                        <h4>{doc.filename}</h4>
                        <span>{type === 'inbox' ? 'Received from ' + (doc.User?.username || 'System') : 'Sent to recipients'}</span>
                    </div>
                </div>
            </td>
            <td>
                <span className={`badge ${badgeClass}`}>
                    {status}
                </span>
            </td>
            <td style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.9rem' }}>
                {uploadDate}
            </td>
            <td className="actions-cell">

                <button
                    onClick={handleDownload}
                    className="btn-icon"
                    title="Download"
                >
                    <Download size={18} />
                </button>
                <button className="btn-icon" onClick={onPreview} title="Preview"><Eye size={18} /></button>
                <button className="btn-icon" title="History" onClick={onViewHistory}><BarChart3 size={18} /></button>
                {status === 'PENDING' && (
                    <button className="btn-icon" title="Resend" onClick={onResend} style={{ color: 'var(--primary)' }}><Mail size={18} /></button>
                )}
                <button className="btn-icon danger" onClick={onDelete} title="Delete"><Trash2 size={18} /></button>
            </td>
        </tr>
    );
}
