import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, PenTool, Info, X, Trash2, CheckCircle, PlusCircle, AlertTriangle, RefreshCcw } from 'lucide-react';
import api from '../services/api';
import * as pdfjsLib from 'pdfjs-dist';
import appIcon from '../assets/images/app-icon.png';

// Worker source will be set inside renderPdf to ensure context-safety

export default function Signer() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const docId = searchParams.get('id');
    const docToken = searchParams.get('token');

    // Core State
    const [docData, setDocData] = useState(null);
    const [fields, setFields] = useState([]); // Added missing state
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [signaturePos, setSignaturePos] = useState({ x: 50, y: 50 }); // Default top-leftish
    const [isDragging, setIsDragging] = useState(false);
    const [isResizing, setIsResizing] = useState(false);
    const [isSigning, setIsSigning] = useState(false);
    const [signatureImage, setSignatureImage] = useState(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [pdfPageSize, setPdfPageSize] = useState({ width: 0, height: 0 }); // For relative calcs
    const [textFieldValues, setTextFieldValues] = useState({}); // For text field inputs: { fieldId: value }
    const [verificationNeeded, setVerificationNeeded] = useState(false);
    const [needsConsent, setNeedsConsent] = useState(false);
    const [declined, setDeclined] = useState(false);
    const [maskedEmail, setMaskedEmail] = useState('');
    const [otp, setOtp] = useState('');
    const [verifying, setVerifying] = useState(false);
    const [resending, setResending] = useState(false);

    // Refs
    const canvasContainerRef = useRef(null); // Container for the PDF canvas
    const pdfCanvasRef = useRef(null); // The actual canvas element
    const signatureCanvasRef = useRef(null); // Canvas for drawing signature in modal

    // Signature Tab State
    const [activeTab, setActiveTab] = useState('draw'); // draw, type, upload, saved
    const [typedName, setTypedName] = useState('');
    const [selectedFont, setSelectedFont] = useState('Dancing Script');
    const [fontSize, setFontSize] = useState(60);
    const [savedSignatures, setSavedSignatures] = useState([]);
    const [saveToLibrary, setSaveToLibrary] = useState(false);

    const requiredSignatureField = fields.find(f => (f.field_type === 'signature' || !f.field_type) && f.sign_method && f.sign_method !== 'ANY');
    const requiredMethod = requiredSignatureField ? requiredSignatureField.sign_method.toLowerCase() : null;

    useEffect(() => {
        if (showModal && requiredMethod) {
            setActiveTab(requiredMethod);
        }
    }, [showModal, requiredMethod]);

    useEffect(() => {
        const fetchDoc = async () => {
            try {
                let data;
                if (docToken) {
                    data = await api.get(`/documents/public/${docToken}`);
                    if (data.needsVerification) {
                        setVerificationNeeded(true);
                        setNeedsConsent(true);
                        setMaskedEmail(data.email);
                        setLoading(false);
                        return;
                    }
                } else if (docId) {
                    data = await api.get(`/documents/${docId}`);
                }
                setDocData(data);
                if (data && data.Fields && data.Fields.length > 0) {
                    // Find fields for this signer
                    // signer_email comes from backend for both token and auth-based flows
                    let myEmail = data.signer_email || '';

                    // Fallback: if authenticated (no token), try to get email from JWT
                    if (!myEmail && !docToken) {
                        try {
                            const jwtToken = localStorage.getItem('token');
                            if (jwtToken) {
                                const payload = JSON.parse(atob(jwtToken.split('.')[1]));
                                myEmail = payload.email || '';
                            }
                        } catch (e) {
                            console.warn('Could not decode JWT for email fallback');
                        }
                    }

                    console.log('🔍 Filtering fields for signer:', myEmail, 'Total fields:', data.Fields.length);
                    const myFields = myEmail
                        ? data.Fields.filter(f => f.signer_email && f.signer_email.toLowerCase() === myEmail.toLowerCase())
                        : data.Fields; // If no email found, show all fields as fallback
                    setFields(myFields);

                    // If signature fields exist, set initial signature position to the first signature field
                    const signatureFields = myFields.filter(f => f.field_type === 'signature' || !f.field_type);
                    if (signatureFields.length > 0) {
                        setSignaturePos({
                            x: signatureFields[0].x,
                            y: signatureFields[0].y,
                            width: signatureFields[0].width,
                            height: signatureFields[0].height
                        });
                    }
                } else {
                    setFields([]);
                }
            } catch (err) {
                console.error('Failed to fetch document', err);
            }
        };
        fetchDoc();
    }, [docId, docToken]);

    useEffect(() => {
        if (docData) {
            // Pass whether fields exist directly from docData to avoid race condition
            // (fields state might not be updated yet when this effect fires)
            const myEmail = docData.signer_email || '';
            const hasPreAssignedFields = docData.Fields && docData.Fields.length > 0 &&
                docData.Fields.some(f => f.signer_email && f.signer_email.toLowerCase() === myEmail.toLowerCase());
            renderPdf(hasPreAssignedFields);
        }
    }, [docData]);

    useEffect(() => {
        if (showModal && !docToken) {
            fetchSavedSignatures();
        }
    }, [showModal, docToken]);

    const fetchSavedSignatures = async () => {
        try {
            const data = await api.get('/signatures');
            setSavedSignatures(data);
        } catch (err) {
            console.error('Failed to fetch signatures', err);
        }
    };

    const getPdfUrl = () => {
        const token = localStorage.getItem('token');
        const t = Date.now();
        if (docToken) return `${api.defaults.baseURL}/documents/public/view/${docToken}?t=${t}`;
        if (docData?.id) return `${api.defaults.baseURL}/documents/view/${docData.id}?token=${token}&t=${t}`;
        return '';
    };

    const renderPdf = async (hasPreAssignedFields = false) => {
        const url = getPdfUrl();
        if (!url) return;

        // Set worker source if not already set
        if (!pdfjsLib.GlobalWorkerOptions.workerSrc) {
            try {
                const pdfWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs');
                pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker.default;
            } catch (e) {
                console.error('Failed to load PDF worker locally, falling back to CDN', e);
                pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
            }
        }

        try {
            setLoading(true);
            const loadingTask = pdfjsLib.getDocument(url);
            const pdf = await loadingTask.promise;

            // Render first page only for now (MVP)
            const page = await pdf.getPage(1);

            const textContent = await page.getTextContent();
            let autoRotate = 0;

            if (textContent.items.length > 0) {
                let itemsWithInvertedScale = 0;
                let validItems = 0;

                for (const item of textContent.items) {
                    if (!item.str.trim() || item.str.length < 2) continue;
                    validItems++;
                    const tx = item.transform;
                    // If both scaleX and scaleY are negative, it's a 180-deg rotation
                    // We check for tx[0] < 0 and tx[3] < 0
                    if (tx[0] < -0.1 && tx[3] < -0.1) itemsWithInvertedScale++;
                }

                if (validItems > 5 && itemsWithInvertedScale > validItems * 0.4) {
                    autoRotate = 180;
                }
            }

            const scale = 1.5; // Better resolution
            const viewport = page.getViewport({ scale, rotation: (page.rotate + autoRotate) % 360 });
            setPdfPageSize({ width: viewport.width, height: viewport.height });

            const canvas = pdfCanvasRef.current;
            if (!canvas) {
                console.warn('Canvas not ready yet, retrying...');
                setTimeout(() => renderPdf(hasPreAssignedFields), 100);
                return;
            }

            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            context.save();

            const renderContext = {
                canvasContext: context,
                viewport: viewport,
            };
            await page.render(renderContext).promise;
            context.restore();

            // --- Auto-Placement Logic ---
            // Only auto-place if NO pre-assigned fields exist (from Prepare page)
            // When fields exist, fetchDoc already set signaturePos to the field position
            if (!hasPreAssignedFields) {
                const textContent = await page.getTextContent();
                let foundPlaceholder = false;

                // Keywords to look for
                const keywords = ['Sign Here', 'Signature:', 'Authorized Signature', 'Sign:'];

                for (const item of textContent.items) {
                    const text = item.str.trim();
                    // Simple keyword check
                    if (keywords.some(k => text.toLowerCase().includes(k.toLowerCase()))) {
                        console.log('🎯 Found placeholder:', text, item.transform);

                        const tx = item.transform;
                        const viewportPoint = viewport.convertToViewportPoint(tx[4], tx[5]);

                        const x = (viewportPoint[0] / viewport.width) * 100;
                        const y = ((viewportPoint[1] - 40) / viewport.height) * 100;

                        setSignaturePos({ x, y, width: 20, height: 10 });
                        foundPlaceholder = true;
                        break;
                    }
                }

                if (!foundPlaceholder) {
                    console.log('⚠️ No "Sign Here" placeholder found. Defaulting to bottom area.');
                    // Default to near bottom of document (not middle)
                    setSignaturePos({ x: 10, y: 80, width: 25, height: 12 });
                }
            } else {
                console.log('✅ Pre-assigned fields exist, skipping auto-placement. Using field position.');
                // Update signaturePos to first signature field immediately for visual feedback
                const sigFields = docData.Fields.filter(f => f.field_type === 'signature' || !f.field_type);
                if (sigFields.length > 0) {
                    setSignaturePos({
                        x: parseFloat(sigFields[0].x),
                        y: parseFloat(sigFields[0].y),
                        width: parseFloat(sigFields[0].width) || 25,
                        height: parseFloat(sigFields[0].height) || 12
                    });
                }
            }

        } catch (error) {
            console.error('Error rendering PDF:', error);
            // alert('Failed to load PDF. Please refresh.'); // Don't alert, show UI error
        } finally {
            setLoading(false);
        }
    };

    const handleSign = async () => {
        // Check if there are signature fields
        const signatureFields = fields.filter(f => f.field_type === 'signature' || !f.field_type);
        const hasSignatureField = signatureFields.length > 0;

        if (hasSignatureField && !signatureImage) {
            return alert('Please create and place your signature on the document first.');
        }

        // Validate text fields are filled
        const textFields = fields.filter(f => f.field_type === 'text');
        const emptyTextFields = textFields.filter(f => !textFieldValues[f.id] || !textFieldValues[f.id].trim());
        if (emptyTextFields.length > 0) {
            return alert('Please fill in all text fields before signing.');
        }

        setIsSigning(true);
        try {
            // Collect all field values
            const payload = {
                signatureImage, // Root image for convenience
                signatureMethod: activeTab,
                isRelative: true,
                // These root coordinates are used by backend if fieldValues is empty
                x: signaturePos.x,
                y: signaturePos.y,
                width: signaturePos.width,
                height: signaturePos.height,
                fieldValues: fields.map((f, index) => {
                    const isSignatureField = f.field_type === 'signature' || !f.field_type;
                    const fieldVal = f.field_type === 'date' ? new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'short', day: 'numeric' })
                        : f.field_type === 'time' ? new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true })
                            : f.field_type === 'text' ? (textFieldValues[f.id || index] || '')
                                : (isSignatureField ? signatureImage : '');

                    // Logic for signature position:
                    // 1. If it's the only signature field, use the current draggable position
                    // 2. If there are multiple, keep their original pre-defined positions
                    const finalX = isSignatureField && fields.filter(sig => sig.field_type === 'signature' || !sig.field_type).length === 1
                        ? (signaturePos.x ?? f.x)
                        : f.x;
                    const finalY = isSignatureField && fields.filter(sig => sig.field_type === 'signature' || !sig.field_type).length === 1
                        ? (signaturePos.y ?? f.y)
                        : f.y;

                    return {
                        id: f.id || `field-${index}`,
                        type: f.field_type || 'signature',
                        x: finalX,
                        y: finalY,
                        width: isSignatureField && fields.length === 1 ? (signaturePos.width ?? f.width) : f.width,
                        height: isSignatureField && fields.length === 1 ? (signaturePos.height ?? f.height) : f.height,
                        value: fieldVal
                    };
                })
            };

            if (docToken) {
                await api.post(`/documents/public/${docToken}/sign`, payload);
            } else {
                await api.post(`/documents/${docId}/sign`, payload);
            }
            alert('Document signed successfully!');
            navigate('/dashboard');
        } catch (err) {
            console.error('Signing failed', err);
            alert('Signing failed: ' + (err.response?.data?.message || err.message));
        } finally {
            setIsSigning(false);
        }
    };

    const stopDragging = () => {
        setIsDragging(false);
        setIsResizing(false);
    };

    const handleDocumentDrag = (e) => {
        if (!isDragging && !isResizing) return;
        const container = canvasContainerRef.current;
        const canvas = pdfCanvasRef.current;
        if (!container || !canvas) return;

        const rect = container.getBoundingClientRect();
        const clientX = e.clientX || e.touches?.[0]?.clientX;
        const clientY = e.clientY || e.touches?.[0]?.clientY;
        if (!clientX || !clientY) return;

        // --- Handle Resizing ---
        if (isResizing) {
            const sigLeft_px = (signaturePos.x / 100) * canvas.clientWidth;
            const sigTop_px = (signaturePos.y / 100) * canvas.clientHeight;

            const newWidth_px = (clientX - rect.left) - sigLeft_px;
            const newHeight_px = (clientY - rect.top) - sigTop_px;

            const relW = (newWidth_px / canvas.clientWidth) * 100;
            const relH = (newHeight_px / canvas.clientHeight) * 100;

            // Minimum size (5% width, 2% height) and Maximum size (rest of canvas)
            const finalW = Math.max(5, Math.min(relW, 95));
            const finalH = Math.max(2, Math.min(relH, 95));

            setSignaturePos(prev => ({ ...prev, width: finalW, height: finalH }));
            return;
        }

        // --- Handle Dragging ---
        // getBoundingClientRect() is viewport-relative and already accounts for scroll
        // Center the signature under the mouse/touch point
        const sigW_px = (signaturePos.width ? (signaturePos.width / 100) * canvas.clientWidth : 180);
        const sigH_px = (signaturePos.height ? (signaturePos.height / 100) * canvas.clientHeight : 90);

        let x = clientX - rect.left - (sigW_px / 2);
        let y = clientY - rect.top - (sigH_px / 2);

        // Convert to percentage relative to the actual canvas (document content)
        let relX = (x / canvas.clientWidth) * 100;
        let relY = (y / canvas.clientHeight) * 100;

        // Safety check: Ensure width/height are limited to reasonable percentages
        // to prevent clamping 'stuck in middle' bugs if DB has old pixel data
        let newWidth = signaturePos.width > 50 ? 25 : (signaturePos.width || 25);
        let newHeight = signaturePos.height > 50 ? 12 : (signaturePos.height || 12);

        if (fields.length > 0) {
            const nearestField = fields.reduce((prev, curr) => {
                const distPrev = Math.sqrt(Math.pow(relX - prev.x, 2) + Math.pow(relY - prev.y, 2));
                const distCurr = Math.sqrt(Math.pow(relX - curr.x, 2) + Math.pow(relY - curr.y, 2));
                return distPrev < distCurr ? prev : curr;
            }, fields[0]);

            const dist = Math.sqrt(Math.pow(relX - nearestField.x, 2) + Math.pow(relY - nearestField.y, 2));
            if (dist < 10) { // Snapping tolerance (10%)
                relX = nearestField.x;
                relY = nearestField.y;
                newWidth = nearestField.width;
                newHeight = nearestField.height;
            }
        }

        // Ensure bounds 0-100%
        relX = Math.max(0, Math.min(relX, 100 - newWidth));
        relY = Math.max(0, Math.min(relY, 100 - newHeight));

        setSignaturePos({ x: relX, y: relY, width: newWidth, height: newHeight });

        // Auto-scroll when dragging near edges of the scrollable main area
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

    const startDrawing = (e) => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        const clientX = e.clientX || e.touches?.[0]?.clientX;
        const clientY = e.clientY || e.touches?.[0]?.clientY;
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        ctx.beginPath();
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#000';
        ctx.moveTo(x, y);
        setIsDrawing(true);
    };

    const draw = (e) => {
        if (!isDrawing) return;
        const canvas = signatureCanvasRef.current;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        const clientX = e.clientX || e.touches?.[0]?.clientX;
        const clientY = e.clientY || e.touches?.[0]?.clientY;
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    // ... (rest of signature canvas logic same as before)
    const stopDrawing = () => setIsDrawing(false);

    const clearCanvas = () => {
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => setSignatureImage(event.target.result);
        reader.readAsDataURL(file);
    };

    const generateTypedSignature = () => {
        try {
            if (!typedName.trim()) return null;
            if (typeof document === 'undefined') {
                console.error('Document is undefined');
                return null;
            }
            const canvas = document.createElement('canvas');
            canvas.width = 400;
            canvas.height = 130;
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = 'black';
            const fontToUse = selectedFont || 'sans-serif';
            ctx.font = `${fontSize}px "${fontToUse}"`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(typedName, 200, 65);
            const dataUrl = canvas.toDataURL('image/png');
            if (!dataUrl || dataUrl === 'data:,') {
                throw new Error('Canvas toDataURL returned empty string');
            }
            return dataUrl;
        } catch (e) {
            console.error('Error in generateTypedSignature:', e);
            throw e;
        }
    };

    const applySignature = async () => {
        try {
            let finalImage = null;
            if (activeTab === 'draw') {
                if (signatureCanvasRef.current) {
                    finalImage = signatureCanvasRef.current.toDataURL();
                }
            } else if (activeTab === 'type') {
                if (!typedName || !typedName.trim()) {
                    return alert('Please type your name first.');
                }
                finalImage = generateTypedSignature();
            } else if (activeTab === 'upload') {
                finalImage = signatureImage;
            } else if (activeTab === 'saved') {
                finalImage = signatureImage;
            }
            if (!finalImage || finalImage === 'data:,') {
                return alert('Please create or select a valid signature first.');
            }
            setSignatureImage(finalImage);

            // Only set to assigned field position if signature hasn't been dragged yet
            // (i.e., it's still at the default 50,50 position)
            if (fields.length > 0) {
                const isDefaultPos = signaturePos.x === 50 && signaturePos.y === 50 && !signaturePos.width;
                if (isDefaultPos) {
                    setSignaturePos({
                        x: fields[0].x,
                        y: fields[0].y,
                        width: fields[0].width,
                        height: fields[0].height
                    });
                }
            }

            setShowModal(false);
            if (saveToLibrary && activeTab !== 'saved') {
                api.post('/signatures', {
                    type: activeTab.toUpperCase(),
                    data: finalImage,
                    font: activeTab === 'type' ? selectedFont : null,
                    label: `Saved ${activeTab}`
                }).catch(e => console.error('Save failed', e));
            }
        } catch (err) {
            console.error('Error applying signature:', err);
            alert('Error generating signature. Please try again.');
        }
    };

    const useSavedSignature = (sig) => {
        setSignatureImage(sig.data);

        // Only set to assigned field position if signature hasn't been dragged yet
        if (fields.length > 0) {
            const isDefaultPos = signaturePos.x === 50 && signaturePos.y === 50 && !signaturePos.width;
            if (isDefaultPos) {
                setSignaturePos({
                    x: fields[0].x,
                    y: fields[0].y,
                    width: fields[0].width,
                    height: fields[0].height
                });
            }
        }

        setShowModal(false);
    };

    const handleAccept = async () => {
        setNeedsConsent(false);
        await handleRequestOTP();
    };

    const handleDecline = () => {
        setDeclined(true);
    };

    const handleRequestOTP = async () => {
        setResending(true);
        try {
            await api.post(`/documents/public/${docToken}/request-otp`);
            alert('Verification code sent! Please check your email.');
        } catch (err) {
            alert('Failed to send code: ' + (err.response?.data?.message || err.message));
        } finally {
            setResending(false);
        }
    };

    const handleVerifyOTP = async (e) => {
        e.preventDefault();
        if (otp.length !== 6) return alert('Please enter a 6-digit code');

        setVerifying(true);
        try {
            await api.post(`/documents/public/${docToken}/verify-otp`, { otp });
            setVerificationNeeded(false);
            // Re-fetch document data now that we are verified
            const data = await api.get(`/documents/public/${docToken}`);
            setDocData(data);
            if (data && data.Fields && data.Fields.length > 0) {
                const myEmail = data.signer_email || '';
                const myFields = data.Fields.filter(f => f.signer_email && f.signer_email.toLowerCase() === myEmail.toLowerCase());
                setFields(myFields);
            }
        } catch (err) {
            alert('Verification failed: ' + (err.response?.data?.message || err.message));
        } finally {
            setVerifying(false);
        }
    };

    const isExpired = docData?.expiry_date && new Date() > new Date(docData.expiry_date);
    const canSign = docData?.role === 'SIGNER' || docData?.role === 'SENDER';

    if (declined) {
        return (
            <div style={{ minHeight: '100vh', background: '#eef2ff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                <div style={{ maxWidth: '400px', width: '100%', background: 'white', padding: '40px', borderRadius: '24px', boxShadow: '0 20px 50px rgba(0,0,0,0.1)', textAlign: 'center' }}>
                    <div style={{ width: '80px', height: '80px', background: '#fee2e2', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                        <Info size={40} color="#ef4444" />
                    </div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '12px', color: '#1E293B' }}>Document Declined</h2>
                    <p style={{ color: '#64748B', marginBottom: '32px', fontSize: '0.95rem', lineHeight: '1.6' }}>
                        You have declined to sign this document. If this was a mistake, please refresh the page.
                    </p>
                    <button onClick={() => window.location.reload()} style={{ width: '100%', padding: '14px', borderRadius: '12px', border: '1px solid #E2E8F0', background: 'white', fontWeight: 700, cursor: 'pointer' }}>
                        Back to Consent
                    </button>
                </div>
            </div>
        );
    }

    if (verificationNeeded && needsConsent) {
        return (
            <div style={{ minHeight: '100vh', background: '#eef2ff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                <div style={{ maxWidth: '460px', width: '100%', background: 'white', padding: '48px', borderRadius: '28px', boxShadow: '0 25px 60px -12px rgba(0,0,0,0.1)', textAlign: 'center' }}>
                    <div style={{ width: '80px', height: '80px', background: 'rgba(0, 164, 176, 0.08)', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 28px' }}>
                        <ArrowLeft size={36} color="#00A4B0" style={{ transform: 'rotate(135deg)' }} />
                    </div>
                    <h2 style={{ fontSize: '1.75rem', fontWeight: 800, marginBottom: '16px', color: '#0F172A', letterSpacing: '-0.025em' }}>Sign Document</h2>
                    <p style={{ color: '#475569', marginBottom: '40px', fontSize: '1rem', lineHeight: '1.6' }}>
                        You have been requested to sign a document. Please accept the invitation to proceed with identity verification and signing.
                    </p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <button onClick={handleAccept} className="btn-premium" style={{ width: '100%', justifyContent: 'center', height: '56px', background: 'linear-gradient(135deg, #00A4B0 0%, #00C1D0 100%)', color: 'white', border: 'none', borderRadius: '14px', fontSize: '1.05rem', fontWeight: 700, cursor: 'pointer', transition: 'all 0.2s', boxShadow: '0 10px 15px -3px rgba(0, 164, 176, 0.3)' }}>
                            Accept and Continue
                        </button>
                        <button onClick={handleDecline} style={{ width: '100%', height: '56px', background: 'transparent', color: '#64748B', border: '2px solid #E2E8F0', borderRadius: '14px', fontSize: '1.05rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s' }}>
                            Decline
                        </button>
                    </div>

                    <p style={{ marginTop: '32px', fontSize: '0.85rem', color: '#94A3B8' }}>
                        By clicking accept, you agree to our Terms of Service and Privacy Policy.
                    </p>
                </div>
            </div>
        );
    }

    if (verificationNeeded) {
        return (
            <div style={{ minHeight: '100vh', background: '#eef2ff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
                <div style={{ maxWidth: '400px', width: '100%', background: 'white', padding: '40px', borderRadius: '24px', boxShadow: '0 20px 50px rgba(0,0,0,0.1)', textAlign: 'center' }}>
                    <div style={{ width: '80px', height: '80px', background: 'rgba(0, 164, 176, 0.1)', borderRadius: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
                        <CheckCircle size={40} color="#00A4B0" />
                    </div>
                    <h2 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '12px', color: '#1E293B' }}>Verify Identity</h2>
                    <p style={{ color: '#64748B', marginBottom: '32px', fontSize: '0.95rem', lineHeight: '1.6' }}>
                        For security, a verification code has been sent to <strong>{maskedEmail}</strong>. Please enter skip it to view and sign the document.
                    </p>

                    <form onSubmit={handleVerifyOTP}>
                        <input
                            type="text"
                            maxLength="6"
                            placeholder="code"
                            value={otp}
                            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                            style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '2px solid #E2E8F0', fontSize: '1.5rem', textAlign: 'center', letterSpacing: '8px', fontWeight: 700, marginBottom: '20px', outline: 'none' }}
                        />
                        <button type="submit" className="btn-premium" disabled={verifying || otp.length !== 6} style={{ width: '100%', justifyContent: 'center', height: '54px', background: 'linear-gradient(135deg, #00A4B0 0%, #00C1D0 100%)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 700, cursor: 'pointer' }}>
                            {verifying ? 'Verifying...' : 'Unlock Document'}
                        </button>
                    </form>

                    <p style={{ marginTop: '24px', fontSize: '0.9rem', color: '#64748B' }}>
                        Didn't receive code? {' '}
                        <button onClick={handleRequestOTP} disabled={resending} style={{ background: 'none', border: 'none', color: '#00A4B0', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                            {resending ? 'Sending...' : 'Resend OTP'}
                        </button>
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div className="signer-layout" style={{ display: 'flex', height: '100vh', background: '#eef2ff' }} onMouseMove={handleDocumentDrag} onTouchMove={handleDocumentDrag} onMouseUp={stopDragging} onTouchEnd={stopDragging}>
            <aside className="sidebar-tools" style={{ width: '320px', background: 'white', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', zIndex: 20, boxShadow: 'var(--shadow-soft)' }}>
                <div className="tool-header" style={{ padding: '24px', borderBottom: '1px solid var(--border)' }}>
                    <a href="#" onClick={(e) => { e.preventDefault(); navigate('/dashboard'); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '16px' }}>
                        <ArrowLeft size={16} /> Back to Dashboard
                    </a>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                        <div style={{ height: '32px', display: 'flex', alignItems: 'center' }}>
                            <img src={appIcon} alt="Logo" style={{ height: '100%', width: 'auto', objectFit: 'contain', mixBlendMode: 'multiply' }} />
                        </div>
                        <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-heading)', margin: 0 }}>Sign Document</h2>
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {docData?.filename || 'Loading...'}
                        {docData?.role && <span style={{ marginLeft: '8px', padding: '2px 6px', background: '#eef2ff', color: 'var(--primary)', borderRadius: '4px', fontSize: '0.7rem' }}>{docData.role}</span>}
                    </p>
                </div>

                <div className="tool-body" style={{ padding: '24px', flex: 1, overflowY: 'auto' }}>
                    <div style={{ marginBottom: '24px' }}>
                        <label style={{ display: 'block', fontWeight: 700, fontSize: '0.8rem', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px' }}>Signature Tools</label>
                        {canSign ? (
                            !signatureImage ? (
                                <button className="btn-premium" onClick={() => setShowModal(true)} style={{ width: '100%', marginBottom: '12px', height: '50px', display: 'flex', justifyContent: 'center', gap: '12px' }} disabled={isExpired}>
                                    <PenTool size={20} /> Create Signature
                                </button>
                            ) : (
                                <div className="sig-preview-card" style={{ padding: '16px', border: '2px solid var(--primary)', borderRadius: '12px', textAlign: 'center', background: 'white', boxShadow: '0 4px 12px rgba(0, 164, 176, 0.1)' }}>
                                    <img src={signatureImage} alt="signature" style={{ maxWidth: '100%', maxHeight: '60px', objectFit: 'contain' }} />
                                    <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '12px' }}>
                                        <button onClick={() => setShowModal(true)} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: '8px', padding: '6px 10px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--text-body)' }} disabled={isExpired}><PenTool size={14} /> Change</button>
                                        <button onClick={() => setSignatureImage(null)} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: '8px', padding: '6px 10px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', color: '#ef4444' }} disabled={isExpired}><Trash2 size={14} /> Clear</button>
                                    </div>
                                </div>
                            )
                        ) : (
                            <div style={{ padding: '20px', background: '#f8fafc', border: '1px dashed var(--border)', borderRadius: '12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                <PenTool size={24} style={{ marginBottom: '8px', opacity: 0.5 }} />
                                <p>Signing tools are disabled for your role ({docData?.role || 'Observer'}).</p>
                            </div>
                        )}
                    </div>

                    {!canSign && docData && (
                        <div style={{ background: '#fef2f2', padding: '16px', borderRadius: '12px', border: '1px solid #fecaca', display: 'flex', gap: '12px', marginBottom: '24px' }}>
                            <Info size={20} color="#ef4444" style={{ flexShrink: 0 }} />
                            <p style={{ fontSize: '0.85rem', color: '#991b1b', lineHeight: '1.4' }}>
                                <strong>Read-Only Mode:</strong> You are <strong>not</strong> authorized to sign this document.
                            </p>
                        </div>
                    )}
                </div>

                <div className="tool-footer" style={{ padding: '24px', borderTop: '1px solid var(--border)', background: '#f9fafb' }}>
                    <button className="btn-premium" onClick={handleSign} disabled={isSigning || isExpired || !canSign || docData?.my_status === 'SIGNED'} style={{ width: '100%', justifyContent: 'center', opacity: (!signatureImage && !isExpired && canSign) ? 0.7 : 1 }}>
                        <CheckCircle size={20} />
                        {isSigning ? 'Signing...' : (isExpired ? 'EXPIRED' : (docData?.my_status === 'SIGNED' ? 'SIGNED' : (canSign ? 'Finish & Sign' : 'Access Restricted')))}
                    </button>
                </div>
            </aside>

            {/* MAIN PDF CANVAS AREA */}
            <main className="pdf-container" style={{ flex: 1, position: 'relative', background: '#525659', overflow: 'auto', display: 'flex', justifyContent: 'center', padding: '40px' }}>
                <div ref={canvasContainerRef} className="canvas-wrapper" style={{ position: 'relative', boxShadow: '0 0 40px rgba(0,0,0,0.5)', background: 'white', display: 'inline-block', alignSelf: 'flex-start' }}>
                    <div style={{ display: loading ? 'block' : 'none', padding: '100px', textAlign: 'center', color: '#666' }}>
                        <div className="animate-spin" style={{ width: '40px', height: '40px', border: '4px solid #f3f3f3', borderTop: '4px solid var(--primary)', borderRadius: '50%', margin: '0 auto 20px' }} />
                        Loading Document...
                    </div>

                    <canvas ref={pdfCanvasRef} style={{ display: loading ? 'none' : 'block', maxWidth: '100%' }} />

                    {/* Assigned Fields - Render different UI based on field_type */}
                    {fields.map((f, i) => {
                        const fieldType = f.field_type || 'signature';
                        const isSignature = fieldType === 'signature';
                        const isDate = fieldType === 'date';
                        const isTime = fieldType === 'time';
                        const isText = fieldType === 'text';

                        // Get colors based on type
                        const colors = {
                            signature: { border: '#00A4B0', bg: 'rgba(0, 164, 176, 0.05)', label: '#00A4B0' },
                            date: { border: '#10b981', bg: 'rgba(16,185,129,0.05)', label: '#10b981' },
                            time: { border: '#f59e0b', bg: 'rgba(245,158,11,0.05)', label: '#f59e0b' },
                            text: { border: '#6b7280', bg: 'rgba(107,114,128,0.05)', label: '#6b7280' }
                        };
                        const color = colors[fieldType];

                        return (
                            <div
                                key={i}
                                style={{
                                    position: 'absolute',
                                    left: `${f.x}%`,
                                    top: `${f.y}%`,
                                    width: `${f.width}%`,
                                    height: `${f.height}%`,
                                    border: `2px ${isSignature ? 'dashed' : 'solid'} ${color.border}`,
                                    background: color.bg,
                                    pointerEvents: isSignature ? 'none' : 'auto',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: color.label,
                                    fontSize: '0.65rem',
                                    fontWeight: 700,
                                    zIndex: 5,
                                }}
                            >
                                <div style={{ position: 'absolute', top: '-22px', left: '-2px', background: color.label, color: 'white', padding: '2px 8px', borderRadius: '4px 4px 0 0', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                                    {isSignature ? 'Sign Here' : isDate ? 'Date' : isTime ? 'Time' : 'Text'}: {f.signer_email}
                                </div>

                                {/* Signature field - just placeholder */}
                                {isSignature && <span>PLACE SIGNATURE HERE</span>}

                                {/* Date field - auto-filled */}
                                {isDate && (
                                    <div style={{ width: '95%', padding: '6px', background: 'white', border: `1px solid ${color.border}`, borderRadius: '4px', textAlign: 'center', color: '#374151', fontSize: '0.85rem', fontWeight: 600 }}>
                                        {new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'short', day: 'numeric' })}
                                    </div>
                                )}

                                {/* Time field - auto-filled */}
                                {isTime && (
                                    <div style={{ width: '95%', padding: '6px', background: 'white', border: `1px solid ${color.border}`, borderRadius: '4px', textAlign: 'center', color: '#374151', fontSize: '0.85rem', fontWeight: 600 }}>
                                        {new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </div>
                                )}

                                {/* Text field - input */}
                                {isText && (
                                    <input
                                        type="text"
                                        value={textFieldValues[f.id || i] || ''}
                                        onChange={(e) => setTextFieldValues({ ...textFieldValues, [f.id || i]: e.target.value })}
                                        onMouseDown={(e) => e.stopPropagation()} // Prevent drag trigger
                                        placeholder="Type here..."
                                        style={{ width: '95%', padding: '6px', border: `1px solid ${color.border}`, borderRadius: '4px', outline: 'none', fontSize: '0.85rem', color: '#1f2937' }}
                                    />
                                )}
                            </div>
                        );
                    })}

                    {!loading && signatureImage && !isExpired && (
                        <div
                            onMouseDown={() => setIsDragging(true)}
                            onTouchStart={() => setIsDragging(true)}
                            style={{
                                position: 'absolute',
                                left: `${signaturePos.x}%`,
                                top: `${signaturePos.y}%`,
                                width: signaturePos.width ? `${signaturePos.width}%` : '180px',
                                height: signaturePos.height ? `${signaturePos.height}%` : '90px',
                                border: '2px solid var(--primary)',
                                background: 'rgba(255, 255, 255, 0.2)',
                                backdropFilter: 'blur(2px)',
                                cursor: 'move',
                                zIndex: 9999,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 8px 32px rgba(0,0,0,0.2)'
                            }}
                        >
                            <div style={{ position: 'absolute', top: '-24px', left: 0, background: 'var(--primary)', color: 'white', fontSize: '10px', padding: '2px 8px', borderRadius: '4px 4px 0 0', fontWeight: 700 }}>SIGN HERE</div>
                            <img src={signatureImage} alt="draggable signature" style={{ width: '100%', height: '100%', pointerEvents: 'none', objectFit: 'contain' }} />
                            {/* Resize Handle */}
                            <div
                                onMouseDown={(e) => { e.stopPropagation(); setIsResizing(true); }}
                                onTouchStart={(e) => { e.stopPropagation(); setIsResizing(true); }}
                                style={{
                                    position: 'absolute',
                                    bottom: '-6px',
                                    right: '-6px',
                                    width: '14px',
                                    height: '14px',
                                    background: 'var(--primary)',
                                    border: '2px solid white',
                                    borderRadius: '50%',
                                    cursor: 'nwse-resize',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                                    zIndex: 10001
                                }}
                            />
                        </div>
                    )}
                </div>
            </main>

            {/* SIGNATURE MODAL */}
            {showModal && (
                <div className="modal-overlay">
                    <div className="modal-sheet" style={{ maxWidth: '600px', padding: '0', overflow: 'hidden' }}>
                        <div style={{ padding: '24px', background: 'white', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h3 style={{ margin: 0 }}>Create Your Signature</h3>
                            <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X /></button>
                        </div>

                        {requiredMethod && (
                            <div style={{ background: '#eff6ff', color: '#1e40af', padding: '12px', fontSize: '0.85rem', fontWeight: 600, textAlign: 'center', borderBottom: '1px solid #bfdbfe' }}>
                                The sender has required you to {requiredMethod === 'draw' ? 'draw' : requiredMethod === 'type' ? 'type' : 'upload'} your signature.
                            </div>
                        )}
                        <div className="tabs-nav" style={{ display: 'flex', background: '#f8fafc', padding: '0 12px' }}>
                            {(!requiredMethod || requiredMethod === 'draw') && <div className={`sig-tab ${activeTab === 'draw' ? 'active' : ''}`} onClick={() => setActiveTab('draw')}>Draw</div>}
                            {(!requiredMethod || requiredMethod === 'type') && <div className={`sig-tab ${activeTab === 'type' ? 'active' : ''}`} onClick={() => setActiveTab('type')}>Type</div>}
                            {(!requiredMethod || requiredMethod === 'upload') && <div className={`sig-tab ${activeTab === 'upload' ? 'active' : ''}`} onClick={() => setActiveTab('upload')}>Upload</div>}
                            {!requiredMethod && savedSignatures.length > 0 && (
                                <div className={`sig-tab ${activeTab === 'saved' ? 'active' : ''}`} onClick={() => setActiveTab('saved')}>Library ({savedSignatures.length})</div>
                            )}
                        </div>

                        <div style={{ padding: '32px' }}>
                            {activeTab === 'draw' && (
                                <div>
                                    <div style={{ border: '2px dashed var(--border)', borderRadius: '16px', background: '#f8fafc', position: 'relative' }}>
                                        <canvas
                                            ref={signatureCanvasRef}
                                            width={534}
                                            height={200}
                                            onMouseDown={startDrawing}
                                            onMouseMove={draw}
                                            onMouseUp={stopDrawing}
                                            onMouseOut={stopDrawing}
                                            onTouchStart={startDrawing}
                                            onTouchMove={draw}
                                            onTouchEnd={stopDrawing}
                                            style={{ cursor: 'crosshair', display: 'block' }}
                                        />
                                        <button onClick={clearCanvas} style={{ position: 'absolute', top: '12px', right: '12px', background: 'white', border: '1px solid var(--border)', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: 600 }}>Clear</button>
                                    </div>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '12px', textAlign: 'center' }}>Draw your signature using your mouse or touch screen</p>
                                </div>
                            )}

                            {activeTab === 'type' && (
                                <div>
                                    <input
                                        type="text"
                                        placeholder="Type your name..."
                                        className="form-input"
                                        value={typedName}
                                        onChange={(e) => setTypedName(e.target.value)}
                                        style={{ marginBottom: '24px', fontSize: '1.2rem', padding: '16px' }}
                                    />
                                    <div style={{ marginBottom: '24px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                                            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>Font Size: {fontSize}px</label>
                                            <button onClick={() => setFontSize(60)} style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>Reset</button>
                                        </div>
                                        <input
                                            type="range"
                                            min="30"
                                            max="100"
                                            value={fontSize}
                                            onChange={(e) => setFontSize(parseInt(e.target.value))}
                                            style={{ width: '100%', accentColor: 'var(--primary)' }}
                                        />
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', maxHeight: '300px', overflowY: 'auto', padding: '4px' }}>
                                        {['Dancing Script', 'Great Vibes', 'Pinyon Script', 'Alex Brush', 'Allura', 'Sacramento', 'Meie Script', 'Mrs Saint Delafield', 'Arizonia', 'Petit Formal Script'].map(f => (
                                            <div key={f} onClick={() => setSelectedFont(f)} style={{ padding: '16px 8px', border: `2px solid ${selectedFont === f ? 'var(--primary)' : 'var(--border)'}`, borderRadius: '12px', cursor: 'pointer', textAlign: 'center', background: selectedFont === f ? 'rgba(0, 164, 176, 0.05)' : 'white', transition: 'all 0.2s', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '120px', gap: '8px' }}>
                                                <div style={{ fontFamily: f, fontSize: `${fontSize / 40}rem`, color: '#1e293b', flex: 1, display: 'flex', alignItems: 'center' }}>
                                                    {typedName || 'Signature'}
                                                </div>
                                                <div style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                    {f}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {activeTab === 'upload' && (
                                <div style={{ border: '2px dashed var(--border)', borderRadius: '20px', padding: '40px', textAlign: 'center', background: '#f8fafc' }}>
                                    <input type="file" id="sig-upload" hidden accept="image/*" onChange={handleFileUpload} />
                                    <label htmlFor="sig-upload" style={{ cursor: 'pointer' }}>
                                        <div style={{ width: '64px', height: '64px', background: 'white', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', boxShadow: 'var(--shadow-soft)' }}>
                                            <PlusCircle color="var(--primary)" />
                                        </div>
                                        <h4 style={{ marginBottom: '4px' }}>Upload Image</h4>
                                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>PNG, JPG or SVG (Max 2MB)</p>
                                    </label>
                                </div>
                            )}

                            {activeTab === 'saved' && (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', maxHeight: '300px', overflowY: 'auto' }}>
                                    {savedSignatures.map(sig => (
                                        <div key={sig.id} onClick={() => useSavedSignature(sig)} style={{ padding: '16px', border: '1px solid var(--border)', borderRadius: '12px', cursor: 'pointer', background: 'white', textAlign: 'center' }} className="hover-card">
                                            <img src={sig.data} alt="saved sig" style={{ maxWidth: '100%', maxHeight: '40px', objectFit: 'contain' }} />
                                            <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '8px' }}>{new Date(sig.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {activeTab !== 'saved' && (
                                <div style={{ marginTop: '24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <input type="checkbox" id="save-lib" checked={saveToLibrary} onChange={(e) => setSaveToLibrary(e.target.checked)} />
                                    <label htmlFor="save-lib" style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-body)', cursor: 'pointer' }}>Save this signature for future use</label>
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '12px', marginTop: '32px' }}>
                                <button className="btn-secondary" onClick={() => setShowModal(false)} style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
                                {activeTab !== 'saved' && (
                                    <button className="btn-premium" onClick={applySignature} style={{ flex: 1, justifyContent: 'center' }}>Adopt & Use</button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
            .btn-premium { padding: 12px 24px; background: var(--primary-gradient); color: white; border: none; border-radius: 12px; font-weight: 700; cursor: pointer; display: inline-flex; alignItems: center; gap: 10px; transition: all 0.2s; }
            .btn-premium:hover { transform: translateY(-1px); filter: brightness(1.1); }
            .btn-premium:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
            `}</style>
        </div>
    );
}
