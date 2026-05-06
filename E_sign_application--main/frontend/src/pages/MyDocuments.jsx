import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import SidebarLayout from '../layouts/SidebarLayout';
import { PlusCircle, Files, Clock, CheckCircle2, FileText, Eye, BarChart3, Trash2, Download, Mail, PenTool } from 'lucide-react';
import api from '../services/api';

// API calls use relative URLs so they work through Nginx proxy in production

export default function MyDocuments() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [inboxDocs, setInboxDocs] = useState([]);
    const [sentDocs, setSentDocs] = useState([]);
    const [activeTab, setActiveTab] = useState('all');
    const [loading, setLoading] = useState(true);
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [selectedDocLogs, setSelectedDocLogs] = useState([]);
    const [selectedDocName, setSelectedDocName] = useState('');
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [previewDocId, setPreviewDocId] = useState(null);
    const [previewDocName, setPreviewDocName] = useState('');

    const refreshData = async () => {
        setLoading(true);
        try {
            const [inbox, sent] = await Promise.all([
                api.get('/documents/inbox'),
                api.get('/documents/sent')
            ]);
            setInboxDocs(inbox);
            setSentDocs(sent);
        } catch (err) {
            console.error('Fetch error:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refreshData();
        const filter = searchParams.get('filter');
        if (filter) {
            // Map URL filter to tab if applicable, or handle status filtering
            if (filter === 'pending') setActiveTab('inbox');
            else if (filter === 'completed') setActiveTab('sent');
            // 'all' is default, 'expired' we handle in getDisplayDocs
        }
    }, [searchParams]);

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

    const getDisplayDocs = () => {
        const inbox = Array.isArray(inboxDocs) ? inboxDocs.map(d => ({ ...d, is_sent: false })) : [];
        const sent = Array.isArray(sentDocs) ? sentDocs.map(d => ({ ...d, is_sent: true })) : [];

        let filtered = [];
        const filter = searchParams.get('filter');

        if (filter) {
            if (filter === 'pending') {
                filtered = [...inbox, ...sent].filter(d => (d.status === 'PENDING' || d.my_status === 'PENDING') && !(d.expiry_date && new Date() > new Date(d.expiry_date)));
            } else if (filter === 'completed') {
                filtered = [...inbox, ...sent].filter(d => d.status === 'SIGNED' || d.my_status === 'SIGNED');
            } else if (filter === 'expired') {
                filtered = [...inbox, ...sent].filter(d => d.expiry_date && new Date() > new Date(d.expiry_date));
            }
        } else {
            if (activeTab === 'all') {
                filtered = [...inbox, ...sent];
            } else if (activeTab === 'inbox') {
                filtered = inbox.filter(d => d.my_status === 'PENDING');
            } else if (activeTab === 'sent') {
                filtered = sent;
            }
        }

        const unique = [];
        const seen = new Set();
        filtered.forEach(d => {
            // Use ID only for uniqueness in 'all' tab
            if (!seen.has(d.id)) {
                unique.push(d);
                seen.add(d.id);
            }
        });

        return unique.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    };

    return (
        <SidebarLayout>
            <div style={{ marginBottom: '32px' }}>
                <h2 style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-heading)' }}>My Documents</h2>
                <p style={{ color: 'var(--text-muted)' }}>Manage and track all your signature requests.</p>
            </div>

            <div className="tab-container" style={{ background: 'white', borderRadius: 'var(--radius-xl)', padding: '32px', boxShadow: 'var(--shadow-soft)', border: '1px solid var(--border)' }}>
                <div className="tabs-nav" style={{ display: 'flex', gap: '32px', borderBottom: '1px solid var(--border)', marginBottom: '32px' }}>
                    <div className={`tab-link ${activeTab === 'all' ? 'active' : ''}`} onClick={() => setActiveTab('all')} style={tabLinkStyle(activeTab === 'all')}>All Documents</div>
                    <div className={`tab-link ${activeTab === 'inbox' ? 'active' : ''}`} onClick={() => setActiveTab('inbox')} style={tabLinkStyle(activeTab === 'inbox')}>Received Documents</div>
                    <div className={`tab-link ${activeTab === 'sent' ? 'active' : ''}`} onClick={() => setActiveTab('sent')} style={tabLinkStyle(activeTab === 'sent')}>Sent Documents</div>
                </div>

                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                        <thead>
                            <tr style={{ textAlign: 'left', background: '#f8fafc' }}>
                                <th style={{ padding: '16px 20px', color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: 700 }}>Document Details</th>
                                <th style={{ padding: '16px 20px', color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: 700 }}>Recipients</th>
                                <th style={{ padding: '16px 20px', color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: 700 }}>Status</th>
                                <th style={{ padding: '16px 20px', color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="4" style={{ textAlign: 'center', padding: '40px' }}>Loading...</td></tr>
                            ) : getDisplayDocs().length === 0 ? (
                                <tr><td colSpan="4" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No documents found</td></tr>
                            ) : getDisplayDocs().map(doc => (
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

            {showHistoryModal && (
                <div className="modal-overlay" onClick={(e) => e.target.className === 'modal-overlay' && setShowHistoryModal(false)}>
                    <div className="modal-sheet" style={{ maxWidth: '600px' }}>
                        <h2 style={{ fontSize: '1.5rem', marginBottom: '8px', color: 'var(--text-heading)' }}>Audit History</h2>
                        <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>Timeline for: <b>{selectedDocName}</b></p>

                        <div style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '12px' }}>
                            {selectedDocLogs.length === 0 ? (
                                <p style={{ textAlign: 'center', padding: '20px', color: 'var(--text-muted)' }}>No audit logs found.</p>
                            ) : selectedDocLogs.map((log, i) => (
                                <div key={log.id} style={{ display: 'flex', gap: '16px', marginBottom: '20px', position: 'relative' }}>
                                    <div style={{ position: 'absolute', left: '7px', top: '24px', bottom: i === selectedDocLogs.length - 1 ? '0' : '-20px', width: '2px', background: i === selectedDocLogs.length - 1 ? 'transparent' : '#e2e8f0' }}></div>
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

                        <button className="btn-premium" style={{ width: '100%', marginTop: '32px', justifyContent: 'center' }} onClick={() => setShowHistoryModal(false)}>Close Window</button>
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

function DocumentRow({ doc, type, activeUserEmail, onDelete, onViewHistory, onResend, onPreview }) {
    const isExpired = doc.expiry_date && new Date() > new Date(doc.expiry_date);
    const automationStatus = doc.automation_status || 'NONE';

    let status = doc.status;
    let statusColor = '#00A4B0';
    let statusBg = 'rgba(0, 164, 176, 0.1)';

    if (status === 'COMPLETED' || status === 'SIGNED') {
        statusColor = '#10b981';
        statusBg = 'rgba(16, 185, 129, 0.1)';
    } else if (isExpired) {
        status = 'EXPIRED';
        statusColor = '#ef4444';
        statusBg = 'rgba(239, 68, 68, 0.1)';
    }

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
            <td style={{ padding: '24px 20px', borderBottom: '1px solid #f9fafb' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '40px', height: '40px', background: '#f8fafc', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                        <FileText size={20} />
                    </div>
                    <div>
                        <div style={{ fontWeight: 700, color: 'var(--text-heading)', fontSize: '0.95rem' }}>{doc.filename}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>Created {new Date(doc.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}</div>
                    </div>
                </div>
            </td>
            <td style={{ padding: '24px 20px', borderBottom: '1px solid #f9fafb' }}>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-body)' }}>
                    {doc.Signers && doc.Signers.length > 0 ? (
                        doc.Signers.map(s => (
                            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: s.status === 'COMPLETED' ? '#10b981' : '#f59e0b' }} />
                                {s.email} <span style={{ fontSize: '0.7rem', opacity: 0.6 }}>({s.role})</span>
                            </div>
                        ))
                    ) : (
                        <span style={{ color: 'var(--text-muted)' }}>{doc.signer_email || '0 recipients'}</span>
                    )}
                </div>
            </td>
            <td style={{ padding: '24px 20px', borderBottom: '1px solid #f9fafb' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '6px 12px', borderRadius: '20px', background: statusBg, color: statusColor, fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    {status}
                    {automationStatus === 'ANALYZING' && <span className="animate-pulse">●</span>}
                </div>
            </td>
            <td style={{ padding: '24px 20px', borderBottom: '1px solid #f9fafb', textAlign: 'right' }}>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', alignItems: 'center' }}>

                    <button onClick={handleDownload} className="btn-outline-icon" title="Download">
                        <Download size={16} />
                    </button>
                    <button className="btn-outline-icon" onClick={onPreview} title="Preview"><Eye size={16} /></button>
                    <button className="btn-outline-icon" title="View Audit Logs" onClick={onViewHistory}><BarChart3 size={16} /></button>
                    {status === 'PENDING' && (
                        <button className="btn-outline-icon" title="Resend Invitation" onClick={onResend} style={{ color: 'var(--primary)', borderColor: 'rgba(0, 164, 176, 0.2)' }}><Mail size={16} /></button>
                    )}
                    <button className="btn-outline-icon" style={{ borderColor: 'rgba(239,68,68,0.2)', color: '#ef4444' }} onClick={onDelete} title="Delete"><Trash2 size={16} /></button>
                </div>
            </td>
        </tr>
    );
}

const tabLinkStyle = (isActive) => ({
    padding: '12px 0',
    color: isActive ? 'var(--primary)' : 'var(--text-muted)',
    fontWeight: 700,
    fontSize: '0.9rem',
    cursor: 'pointer',
    position: 'relative',
    borderBottom: isActive ? '2px solid var(--primary)' : '2px solid transparent',
    transition: 'all 0.2s'
});
