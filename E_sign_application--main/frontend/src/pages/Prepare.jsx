import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle, PlusCircle, User, FileText, Move, Calendar, Clock, Type, PenTool, RefreshCcw, Trash2 } from 'lucide-react';
import api from '../services/api';
import * as pdfjsLib from 'pdfjs-dist';
import appIcon from '../assets/images/app-icon.png';

// Set worker source
import { GlobalWorkerOptions } from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = pdfWorker;

export default function Prepare() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const docId = searchParams.get('id');

    const [docData, setDocData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [pdfPageSize, setPdfPageSize] = useState({ width: 0, height: 0 });
    const [fields, setFields] = useState([]); // [{ signerEmail, x, y, width, height, page: 1 }]
    const [isSaving, setIsSaving] = useState(false);
    const [activeSigner, setActiveSigner] = useState(null);
    const [activeFieldType, setActiveFieldType] = useState('signature'); // signature | date | time | text
    const [activeSignMethod, setActiveSignMethod] = useState('ANY'); // ANY | DRAW | TYPE | UPLOAD
    const [autoDetectedRotation, setAutoDetectedRotation] = useState(0);
    const [newSignerEmail, setNewSignerEmail] = useState('');
    const [isAddingSigner, setIsAddingSigner] = useState(false);

    const canvasContainerRef = useRef(null);
    const pdfCanvasRef = useRef(null);

    useEffect(() => {
        const fetchDoc = async () => {
            if (!docId) return;
            try {
                const data = await api.get(`/documents/${docId}`);
                setDocData(data);
                // Load existing fields if any
                if (data.Fields && data.Fields.length > 0) {
                    setFields(data.Fields.map(f => ({
                        signerEmail: f.signer_email,
                        x: f.x,
                        y: f.y,
                        width: f.width,
                        height: f.height,
                        page: f.page_number,
                        fieldType: f.field_type || 'signature'
                    })));
                }
            } catch (err) {
                console.error('Failed to fetch document', err);
            }
        };
        fetchDoc();
    }, [docId]);

    useEffect(() => {
        if (docData) {
            renderPdf();
        }
    }, [docData]);

    const handleAddSigner = async (e) => {
        if (e) e.preventDefault();
        if (!newSignerEmail || !newSignerEmail.includes('@')) {
            alert('Please enter a valid email address.');
            return;
        }

        setIsAddingSigner(true);
        try {
            const res = await api.post(`/documents/${docId}/add-signer`, { email: newSignerEmail });

            // Update local docData with the new signer
            setDocData(prev => ({
                ...prev,
                Signers: [...(prev.Signers || []), res.signer]
            }));

            // Set the new signer as active automatically
            setActiveSigner(res.signer.email);

            setNewSignerEmail('');
            alert('Signer added successfully!');
        } catch (err) {
            alert('Failed to add signer: ' + (err.response?.data?.message || err.message));
        } finally {
            setIsAddingSigner(false);
        }
    };

    const handleRemoveSigner = async (signerId, signerEmail) => {
        if (!window.confirm(`Are you sure you want to remove ${signerEmail}? All signature boxes assigned to them will also be removed.`)) return;

        try {
            await api.delete(`/documents/${docId}/signer/${signerId}`);

            // Update local state
            setDocData(prev => ({
                ...prev,
                Signers: prev.Signers.filter(s => s.id !== signerId)
            }));

            // Remove fields assigned to this email
            setFields(fields.filter(f => f.signerEmail !== signerEmail));

            if (activeSigner === signerEmail) {
                setActiveSigner(null);
            }

            alert('Signer removed successfully.');
        } catch (err) {
            alert('Failed to remove signer: ' + (err.response?.data?.message || err.message));
        }
    };

    const renderPdf = async () => {
        const token = localStorage.getItem('token');
        const url = `${api.defaults.baseURL}/documents/view/${docId}?token=${token}&t=${Date.now()}`;

        try {
            setLoading(true);
            const loadingTask = pdfjsLib.getDocument({
                url,
                withCredentials: false,
            });
            const pdf = await loadingTask.promise;
            const page = await pdf.getPage(1);

            const textContent = await page.getTextContent();

            const scale = 1.5;
            const viewport = page.getViewport({ scale });
            setPdfPageSize({ width: viewport.width, height: viewport.height });

            const canvas = pdfCanvasRef.current;
            if (!canvas) return;
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            context.save();
            await page.render({ canvasContext: context, viewport }).promise;
            context.restore();
        } catch (error) {
            console.error('Error rendering PDF:', error);
        } finally {
            setLoading(false);
        }
    };

    const addPlaceholder = () => {
        if (!activeSigner) {
            alert("Please select a signer first.");
            return;
        }
        const newField = {
            signerEmail: activeSigner,
            x: 50, // Default centerish
            y: 50,
            width: activeFieldType === 'signature' ? 180 : 150, // Smaller for text fields
            height: activeFieldType === 'signature' ? 90 : 40,
            page: 1,
            fieldType: activeFieldType,
            signMethod: activeFieldType === 'signature' ? activeSignMethod : 'ANY'
        };
        setFields([...fields, newField]);
    };

    const removeField = (index) => {
        setFields(fields.filter((_, i) => i !== index));
    };

    const updateFieldPos = (index, x, y) => {
        const newFields = [...fields];
        newFields[index] = { ...newFields[index], x, y };
        setFields(newFields);
    };

    const handleSave = async () => {
        if (fields.length === 0) {
            if (!window.confirm('No signature placeholders added. Standard signing will be used. Continue?')) return;
        }

        setIsSaving(true);
        try {
            // Convert pixels to percentages for backend compatibility
            const canvas = pdfCanvasRef.current;
            const normalizedFields = fields.map(f => ({
                ...f,
                x: (f.x / canvas.clientWidth) * 100,
                y: (f.y / canvas.clientHeight) * 100,
                width: (f.width / canvas.clientWidth) * 100,
                height: (f.height / canvas.clientHeight) * 100,
                fieldType: f.fieldType || 'signature',
                signMethod: f.signMethod || 'ANY'
            }));

            await api.post(`/documents/${docId}/fields`, { fields: normalizedFields, rotation: autoDetectedRotation });
            alert('Document prepared successfully! Notifications sent.');
            navigate('/dashboard');
        } catch (err) {
            console.error('Save failed', err);
            alert('Failed to save fields: ' + (err.response?.data?.message || err.message));
        } finally {
            setIsSaving(false);
        }
    };

    const [draggingIdx, setDraggingIdx] = useState(null);

    const onMouseDown = (index) => (e) => {
        setDraggingIdx(index);
    };

    const onMouseMove = (e) => {
        if (draggingIdx === null) return;
        const container = canvasContainerRef.current;
        const canvas = pdfCanvasRef.current;
        if (!container || !canvas) return;

        const rect = container.getBoundingClientRect();

        const clientX = e.clientX || e.touches?.[0]?.clientX;
        const clientY = e.clientY || e.touches?.[0]?.clientY;

        // Get the field being dragged for its dimensions
        const field = fields[draggingIdx];
        const fieldW = field.width || 180;
        const fieldH = field.height || 90;

        // getBoundingClientRect() is viewport-relative — already accounts for scroll
        // DO NOT add scrollTop — that would double-count
        let x = clientX - rect.left - (fieldW / 2);
        let y = clientY - rect.top - (fieldH / 2);

        // Use actual canvas size for bounds (not viewport rect)
        const canvasW = canvas.width;
        const canvasH = canvas.height;

        x = Math.max(0, Math.min(x, canvasW - fieldW));
        y = Math.max(0, Math.min(y, canvasH - fieldH));

        updateFieldPos(draggingIdx, x, y);

        // Auto-scroll when dragging near edges
        const scrollContainer = container.closest('main');
        if (scrollContainer) {
            const scrollRect = scrollContainer.getBoundingClientRect();
            const edgeThreshold = 60;
            if (clientY > scrollRect.bottom - edgeThreshold) {
                scrollContainer.scrollTop += 15;
            } else if (clientY < scrollRect.top + edgeThreshold) {
                scrollContainer.scrollTop -= 15;
            }
        }
    };

    const onMouseUp = () => setDraggingIdx(null);

    return (
        <div className="prepare-layout" style={{ display: 'flex', height: '100vh', background: '#f1f5f9' }} onMouseMove={onMouseMove} onMouseUp={onMouseUp} onTouchMove={onMouseMove} onTouchEnd={onMouseUp}>
            <style>{`
                .sidebar-scroll::-webkit-scrollbar { width: 6px; }
                .sidebar-scroll::-webkit-scrollbar-track { background: transparent; }
                .sidebar-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; borderRadius: 10px; }
                .sidebar-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
            `}</style>
            <aside style={{ width: '350px', background: 'white', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', zIndex: 10 }}>
                <div style={{ padding: '24px', borderBottom: '1px solid #e2e8f0' }}>
                    <button onClick={() => navigate('/dashboard')} style={{ background: 'none', border: 'none', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9rem', marginBottom: '16px' }}>
                        <ArrowLeft size={16} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                        <div style={{ height: '28px', display: 'flex', alignItems: 'center' }}>
                            <img src={appIcon} alt="Logo" style={{ height: '100%', width: 'auto', objectFit: 'contain', mixBlendMode: 'multiply' }} />
                        </div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1e293b', margin: 0 }}>Prepare Document</h2>
                    </div>
                    <p style={{ fontSize: '0.85rem', color: '#64748b' }}>Drag signature boxes for each signer.</p>
                </div>

                <div className="sidebar-scroll" style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '12px', display: 'block' }}>Select Signer</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '24px' }}>
                        {(!docData?.Signers || docData.Signers.length === 0) && (
                            <div style={{ padding: '12px', color: '#64748b', fontStyle: 'italic', fontSize: '0.9rem' }}>
                                No signers found. The document might still be processing. Please refresh.
                            </div>
                        )}
                        {docData?.Signers?.map(signer => (
                            <div
                                key={signer.email}
                                onClick={() => setActiveSigner(signer.email)}
                                style={{
                                    padding: '12px',
                                    borderRadius: '10px',
                                    border: `2px solid ${activeSigner === signer.email ? '#00A4B0' : '#f1f5f9'}`,
                                    background: activeSigner === signer.email ? 'rgba(0, 164, 176, 0.05)' : 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '12px'
                                }}
                            >
                                <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: activeSigner === signer.email ? '#00A4B0' : '#cbd5e1', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    <User size={16} />
                                </div>
                                <div style={{ flex: 1, overflow: 'hidden' }}>
                                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis' }}>{signer.email}</div>
                                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{signer.role}</div>
                                </div>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveSigner(signer.id, signer.email);
                                    }}
                                    style={{ background: 'none', border: 'none', color: '#ef4444', padding: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                    title="Remove Signer"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        ))}

                        {/* Add Signer Field */}
                        <div style={{ marginTop: '8px', border: '1px dashed #cbd5e1', borderRadius: '10px', padding: '12px', background: '#f8fafc' }}>
                            <label style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: '8px' }}>FORGOT SOMEONE?</label>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <input
                                    type="email"
                                    placeholder="Add email..."
                                    value={newSignerEmail}
                                    onChange={(e) => setNewSignerEmail(e.target.value)}
                                    style={{
                                        flex: 1,
                                        padding: '8px',
                                        borderRadius: '6px',
                                        border: '1px solid #e2e8f0',
                                        fontSize: '0.85rem',
                                        outline: 'none',
                                        color: '#1e293b', // Explicit dark text
                                        background: 'white' // Explicit white background
                                    }}
                                />
                                <button
                                    onClick={handleAddSigner}
                                    disabled={isAddingSigner}
                                    style={{ background: '#00A4B0', color: 'white', border: 'none', borderRadius: '6px', padding: '0 12px', cursor: 'pointer', fontWeight: 700 }}
                                >
                                    {isAddingSigner ? '...' : '+'}
                                </button>
                            </div>
                        </div>
                    </div>


                    <button onClick={addPlaceholder} style={{ width: '100%', padding: '12px', borderRadius: '10px', background: 'linear-gradient(135deg, #00A4B0, #00C1D0)', color: 'white', border: 'none', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '0.95rem' }}>
                        <PlusCircle size={18} /> Add {activeFieldType.charAt(0).toUpperCase() + activeFieldType.slice(1)} Area
                    </button>

                    {/* Field Type Selector */}
                    <div style={{ marginTop: '16px' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>Field Type</label>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                            <button
                                onClick={() => setActiveFieldType('signature')}
                                style={{
                                    padding: '10px',
                                    borderRadius: '8px',
                                    border: `2px solid ${activeFieldType === 'signature' ? '#00A4B0' : '#e2e8f0'}`,
                                    background: activeFieldType === 'signature' ? 'rgba(0, 164, 176, 0.05)' : 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    color: activeFieldType === 'signature' ? '#00A4B0' : '#64748b'
                                }}
                            >
                                <PenTool size={18} />
                                Signature
                            </button>
                            <button
                                onClick={() => setActiveFieldType('date')}
                                style={{
                                    padding: '10px',
                                    borderRadius: '8px',
                                    border: `2px solid ${activeFieldType === 'date' ? '#10b981' : '#e2e8f0'}`,
                                    background: activeFieldType === 'date' ? '#d1fae5' : 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    color: activeFieldType === 'date' ? '#10b981' : '#64748b'
                                }}
                            >
                                <Calendar size={18} />
                                Date
                            </button>
                            <button
                                onClick={() => setActiveFieldType('time')}
                                style={{
                                    padding: '10px',
                                    borderRadius: '8px',
                                    border: `2px solid ${activeFieldType === 'time' ? '#f59e0b' : '#e2e8f0'}`,
                                    background: activeFieldType === 'time' ? '#fef3c7' : 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    color: activeFieldType === 'time' ? '#f59e0b' : '#64748b'
                                }}
                            >
                                <Clock size={18} />
                                Time
                            </button>
                            <button
                                onClick={() => setActiveFieldType('text')}
                                style={{
                                    padding: '10px',
                                    borderRadius: '8px',
                                    border: `2px solid ${activeFieldType === 'text' ? '#6b7280' : '#e2e8f0'}`,
                                    background: activeFieldType === 'text' ? '#f3f4f6' : 'white',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    color: activeFieldType === 'text' ? '#6b7280' : '#64748b'
                                }}
                            >
                                <Type size={18} />
                                Text
                            </button>
                        </div>
                    </div>

                    {/* Signing Method Selector */}
                    {activeFieldType === 'signature' && (
                        <div style={{ marginTop: '16px' }}>
                            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '8px', display: 'block' }}>Signing Method</label>
                            <select
                                value={activeSignMethod}
                                onChange={(e) => setActiveSignMethod(e.target.value)}
                                style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #e2e8f0', outline: 'none', background: 'white', color: '#1e293b' }}
                            >
                                <option value="ANY">Any Method (Signer's Choice)</option>
                                <option value="DRAW">Draw Signature Only</option>
                                <option value="TYPE">Type Signature Only</option>
                                <option value="UPLOAD">Upload Signature Only</option>
                            </select>
                        </div>
                    )}

                    <div style={{ marginTop: '32px' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', marginBottom: '12px', display: 'block' }}>Placed Fields ({fields.length})</label>
                        {fields.map((f, i) => (
                            <div key={i} style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid #e2e8f0' }}>
                                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#475569', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.signerEmail}</div>
                                <button onClick={() => removeField(i)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.75rem' }}>Remove</button>
                            </div>
                        ))}
                    </div>
                </div>

                <div style={{ padding: '24px', borderTop: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <button onClick={handleSave} disabled={isSaving} style={{ width: '100%', padding: '14px', borderRadius: '12px', background: 'linear-gradient(135deg, #00A4B0 0%, #00C1D0 100%)', color: 'white', border: 'none', fontWeight: 700, cursor: 'pointer', fontSize: '1rem', boxShadow: '0 4px 12px rgba(0, 164, 176, 0.3)' }}>
                        {isSaving ? 'Saving...' : 'Send Now'}
                    </button>
                </div>
            </aside>

            <main style={{ flex: 1, padding: '40px', overflow: 'auto', display: 'flex', justifyContent: 'center' }}>
                <div ref={canvasContainerRef} style={{ position: 'relative', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', border: '1px solid #e2e8f0', display: 'inline-block' }}>
                    {loading && <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 5 }}>Loading document...</div>}
                    <canvas ref={pdfCanvasRef} />

                    {fields.map((f, i) => (
                        <div
                            key={i}
                            onMouseDown={onMouseDown(i)}
                            onTouchStart={onMouseDown(i)}
                            style={{
                                position: 'absolute',
                                left: `${f.x}px`,
                                top: `${f.y}px`,
                                width: `${f.width}px`,
                                height: `${f.height}px`,
                                background: f.signerEmail === activeSigner ? (f.fieldType === 'signature' ? 'rgba(0, 164, 176, 0.2)' : f.fieldType === 'date' ? 'rgba(16,185,129,0.15)' : f.fieldType === 'time' ? 'rgba(245,158,11,0.15)' : 'rgba(107,114,128,0.15)') : 'rgba(148,163,184,0.1)',
                                border: `2px ${f.signerEmail === activeSigner ? 'solid' : 'dashed'} ${f.signerEmail === activeSigner ? (f.fieldType === 'signature' ? '#00A4B0' : f.fieldType === 'date' ? '#10b981' : f.fieldType === 'time' ? '#f59e0b' : '#6b7280') : '#94a3b8'}`,
                                cursor: 'move',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: f.signerEmail === activeSigner ? (f.fieldType === 'signature' ? '#4338ca' : f.fieldType === 'date' ? '#059669' : f.fieldType === 'time' ? '#d97706' : '#4b5563') : '#64748b',
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                textAlign: 'center',
                                padding: '8px'
                            }}
                        >
                            <div style={{ position: 'absolute', top: '-22px', left: '-2px', background: f.signerEmail === activeSigner ? (f.fieldType === 'signature' ? '#00A4B0' : f.fieldType === 'date' ? '#10b981' : f.fieldType === 'time' ? '#f59e0b' : '#6b7280') : '#94a3b8', color: 'white', padding: '2px 8px', borderRadius: '4px 4px 0 0', whiteSpace: 'nowrap' }}>
                                {f.signerEmail === activeSigner ? 'Current Signer' : 'Assigned Area'}
                            </div>
                            {f.signerEmail} <br /> ({f.fieldType ? f.fieldType.charAt(0).toUpperCase() + f.fieldType.slice(1) : 'Signature'} {(!f.fieldType || f.fieldType === 'signature') && f.signMethod ? `- ${f.signMethod}` : ''})
                            <div style={{ position: 'absolute', bottom: '-4px', right: '-4px', width: '10px', height: '10px', background: 'white', border: `2px solid ${f.signerEmail === activeSigner ? (f.fieldType === 'signature' ? '#00A4B0' : f.fieldType === 'date' ? '#10b981' : f.fieldType === 'time' ? '#f59e0b' : '#6b7280') : '#94a3b8'}`, borderRadius: '50%' }} />
                        </div>
                    ))}
                </div>
            </main>
        </div>
    );
}
