let currentMode = 'draw';
let selectedFont = 'Great Vibes';
let uploadedImageSrc = null;

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Get Params
    const urlParams = new URLSearchParams(window.location.search);
    const docId = urlParams.get('id');
    const urlToken = urlParams.get('token');
    let docUrl = urlParams.get('url');

    if (!docId && !urlToken) {
        alert('Missing document ID or security token');
        window.location.href = 'dashboard.html';
        return;
    }

    const savedToken = localStorage.getItem('token');
    // If we have a urlToken, we might be a guest, so we don't strictly require savedToken here
    // But we'll try to use it if available.

    // 2. Fetch Document Details
    try {
        let endpoint = `/api/documents/${docId}`;
        let headers = {};

        if (urlToken) {
            endpoint = `/api/documents/public/${urlToken}`;
        } else if (savedToken) {
            headers['Authorization'] = `Bearer ${savedToken}`;
        } else {
            // Guest trying to access by ID? Redirect to login
            window.location.href = 'index.html';
            return;
        }

        const res = await fetch(endpoint, { headers });
        if (!res.ok) throw new Error('Failed to load document (Invalid token or expired)');
        const doc = await res.json();

        document.getElementById('docName').innerText = doc.filename;
        docUrl = `/${doc.filepath.replace(/\\/g, '/')}`;

        // 3. Render PDF
        await renderPDF(docUrl);

        // 4. Expiry / Reminder Logic
        const isExpired = doc.expiry_date && new Date() > new Date(doc.expiry_date);
        const reminderEl = document.getElementById('signerReminder');

        if (doc.expiry_date && !isExpired && reminderEl) {
            reminderEl.style.display = 'block';
            reminderEl.style.fontSize = '0.75rem';
            reminderEl.style.color = 'var(--primary)';
            reminderEl.style.fontWeight = '600';
            reminderEl.style.marginTop = '8px';
            reminderEl.style.textAlign = 'center';
            reminderEl.style.background = '#eef2ff';
            reminderEl.style.padding = '8px';
            reminderEl.style.borderRadius = '8px';
            reminderEl.style.border = '1px solid #c7d2fe';
            reminderEl.innerHTML = `<i data-lucide="clock" style="width:12px; height:12px; vertical-align:middle; margin-right:4px;"></i> Please sign before ${new Date(doc.expiry_date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`;
            lucide.createIcons();
        }

        if (isExpired) {
            const btnCreate = document.getElementById('btnCreateSig');
            const btnFinish = document.getElementById('btnFinish');
            const alertBox = document.querySelector('.alert');
            const alertText = alertBox.querySelector('p');
            const alertIcon = alertBox.querySelector('i');
            const expiryOverlay = document.getElementById('expiryOverlay');

            if (btnCreate) btnCreate.disabled = true;
            if (btnFinish) {
                btnFinish.disabled = true;
                btnFinish.innerText = 'Deadline Expired';
            }
            if (alertBox) {
                alertBox.style.background = '#fef2f2';
                alertBox.style.borderColor = '#fecaca';
                alertText.style.color = '#991b1b';
                alertText.innerHTML = 'This document has <b>expired</b> and signature actions are now disabled.';
                if (alertIcon) alertIcon.style.color = '#ef4444';
            }
            if (expiryOverlay) {
                expiryOverlay.style.display = 'flex';
                lucide.createIcons();
            }
        }


    } catch (err) {
        console.error(err);
        alert('Error: ' + err.message);
        window.location.href = 'index.html';
        return;
    }

    // --- Signature Pad Logic ---
    const btnCreateSig = document.getElementById('btnCreateSig'); // Updated ID
    const signModal = document.getElementById('signModal');
    const signaturePad = document.getElementById('signaturePad');
    const ctx = signaturePad.getContext('2d');
    let isDrawing = false;

    // Pad drawing events
    const startDraw = (e) => {
        isDrawing = true;
        ctx.beginPath();
        const { offsetX, offsetY } = getCoordinates(e, signaturePad);
        ctx.moveTo(offsetX, offsetY);
    };
    const draw = (e) => {
        if (!isDrawing) return;
        const { offsetX, offsetY } = getCoordinates(e, signaturePad);
        ctx.lineTo(offsetX, offsetY);
        ctx.stroke();
    };
    const endDraw = () => { isDrawing = false; };

    signaturePad.addEventListener('mousedown', startDraw);
    signaturePad.addEventListener('mousemove', draw);
    signaturePad.addEventListener('mouseup', endDraw);
    signaturePad.addEventListener('mouseout', endDraw);

    // Touch support for pad
    signaturePad.addEventListener('touchstart', (e) => { e.preventDefault(); startDraw(e.touches[0]); });
    signaturePad.addEventListener('touchmove', (e) => { e.preventDefault(); draw(e.touches[0]); });
    signaturePad.addEventListener('touchend', (e) => { e.preventDefault(); endDraw(); });

    document.getElementById('clearPad').addEventListener('click', () => {
        ctx.clearRect(0, 0, signaturePad.width, signaturePad.height);
    });

    // Button actions
    if (btnCreateSig) {
        btnCreateSig.addEventListener('click', () => {
            signModal.style.display = 'flex';
            // Reset and default to draw
            switchModalTab('draw');
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.strokeStyle = 'black';
        });
    }

    document.getElementById('applySignature').addEventListener('click', async () => {
        let finalDataUrl = null;

        if (currentMode === 'draw') {
            // Check if empty? (Advanced: check pixel data)
            finalDataUrl = signaturePad.toDataURL('image/png');
        } else if (currentMode === 'type') {
            const text = document.getElementById('typeInput').value;
            if (!text.trim()) {
                alert('Please type your name');
                return;
            }
            finalDataUrl = await generateTextSignature(text, selectedFont);
        } else if (currentMode === 'upload') {
            if (!uploadedImageSrc) {
                alert('Please upload an image first');
                return;
            }
            finalDataUrl = uploadedImageSrc;
        }

        if (finalDataUrl) {
            addSignatureToStage(finalDataUrl);
            signModal.style.display = 'none';
        }
    });

    document.getElementById('btnFinish').addEventListener('click', () => submitSignature(docId || urlToken));
});

// --- Tab & Helper Logic ---
window.switchModalTab = function (mode) {
    currentMode = mode;

    // UI Tabs
    document.querySelectorAll('.modal-tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`.modal-tab[onclick="switchModalTab('${mode}')"]`).classList.add('active');

    // Content
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.getElementById(`tab-${mode}`).classList.add('active');
}

window.selectFont = function (fontName) {
    selectedFont = fontName;
    document.querySelectorAll('.font-option').forEach(opt => {
        opt.classList.remove('selected');
        if (opt.querySelector('span').style.fontFamily.includes(fontName)) {
            opt.classList.add('selected');
            opt.querySelector('input').checked = true;
        }
    });
}

async function generateTextSignature(text, font) {
    console.log('Generating text signature:', { text, font });

    // Wait for fonts to load before rendering
    try {
        await document.fonts.load(`60px "${font}"`);
        console.log('Font loaded successfully:', font);
    } catch (e) {
        console.warn('Font loading failed, using fallback:', e);
    }

    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 150;
    const ctx = canvas.getContext('2d');

    // Transparent bg
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw Text with fallback font
    ctx.font = `60px "${font}", cursive`;
    ctx.fillStyle = 'black';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const dataUrl = canvas.toDataURL('image/png');
    console.log('Generated signature data URL length:', dataUrl.length);
    console.log('Canvas dimensions:', canvas.width, 'x', canvas.height);

    return dataUrl;
}

window.handleImageUpload = function (input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = function (e) {
            uploadedImageSrc = e.target.result;
            const preview = document.getElementById('uploadPreview');
            const img = document.getElementById('previewImg');
            img.src = uploadedImageSrc;
            preview.style.display = 'flex';
        }
        reader.readAsDataURL(input.files[0]);
    }
}

// --- PDF & Stage Logic (Same as before, slight tweaks) ---
let pdfDoc = null;
let pageNum = 1;
let pdfScale = 1.5;
let currentSignatureEL = null;
let originalPdfWidth = 0;
let originalPdfHeight = 0;

// Auto-placement coordinates
let autoSignX = 50;
let autoSignY = 50;

async function renderPDF(url) {
    try {
        const loadingTask = pdfjsLib.getDocument(url);
        pdfDoc = await loadingTask.promise;
        const page = await pdfDoc.getPage(1);
        const originalViewport = page.getViewport({ scale: 1.0 });
        originalPdfWidth = originalViewport.width;
        originalPdfHeight = originalViewport.height;

        const viewport = page.getViewport({ scale: pdfScale });
        const canvas = document.getElementById('pdfCanvas');
        const context = canvas.getContext('2d');

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const wrapper = document.getElementById('canvasWrapper');
        wrapper.style.width = `${viewport.width}px`;
        wrapper.style.height = `${viewport.height}px`;

        const renderContext = {
            canvasContext: context,
            viewport: viewport
        };
        await page.render(renderContext).promise;
        console.log('PDF Rendered');

        // --- Auto-Detect Signature Placeholder ---
        try {
            // 1. Check for PDF Annotations (Form Fields) - Primary Method
            const annotations = await page.getAnnotations();
            let signatureWidget = annotations.find(ann =>
                ann.subtype === 'Widget' &&
                (ann.fieldName?.toLowerCase().includes('sign') || ann.fieldName?.toLowerCase().includes('signature'))
            );

            if (signatureWidget) {
                console.log('Found signature widget:', signatureWidget);
                // rect is [x1, y1, x2, y2] in PDF coordinates (bottom-left origin)
                const [x1, y1, x2, y2] = signatureWidget.rect;

                // Convert to viewport (top-left origin)
                // Note: convertToViewportPoint converts a PDF point (x,y) to Canvas point (x,y)
                // pdf (0,0) -> canvas (0, height)
                const [vx1, vy1] = viewport.convertToViewportPoint(x1, y1);
                const [vx2, vy2] = viewport.convertToViewportPoint(x2, y2);

                // Calculate bounding box in canvas coords
                const rx = Math.min(vx1, vx2);
                const ry = Math.min(vy1, vy2); // Top-most Y
                const rw = Math.abs(vx1 - vx2);
                const rh = Math.abs(vy1 - vy2);

                autoSignX = rx;
                // Place signature inside the box, slightly padded
                autoSignY = ry + (rh * 0.1);

                // Center horizontally if box is wide
                if (rw > 200) autoSignX += (rw - 200) / 2;

            } else {
                // 2. Dynamic Signature Field Detection
                const textContent = await page.getTextContent();
                let signatureFieldFound = null;
                let candidates = [];

                console.log('=== Dynamic Signature Field Detection ===');
                console.log(`Page dimensions: ${originalPdfWidth} x ${originalPdfHeight}`);
                console.log(`Geographic filter: Only considering text where Y < ${(originalPdfHeight * 0.4).toFixed(1)} (bottom 60%)`);

                // Strategy: Look for ANY signature-related text in the bottom portion of the document
                // Common patterns: "signature", "sign", "authorized", "date", underscores, etc.

                const SIGNATURE_KEYWORDS = [
                    'signature',
                    'sign here',
                    'sign',
                    'authorized',
                    'signer',
                    '_____',
                    '____',
                    'name:',
                    'date:'
                ];

                // Explicit exclusions for title/header text
                const EXCLUDED_PHRASES = [
                    'e-signature',
                    'testing document',
                    'testing',
                    'document created'
                ];

                for (const item of textContent.items) {
                    const str = item.str.toLowerCase().trim();
                    const tx = item.transform;
                    const fontSize = Math.abs(tx[0]);
                    const pdfX = tx[4];
                    const pdfY = tx[5];

                    // Debug: Log first few items to understand coordinate system
                    if (candidates.length === 0) {
                        console.log(`  Scanning: "${item.str}" at Y=${pdfY.toFixed(1)} (fontSize: ${fontSize.toFixed(1)})`);
                    }

                    // Exclude title/header phrases explicitly
                    if (EXCLUDED_PHRASES.some(phrase => str.includes(phrase))) {
                        console.log(`  ❌ Excluded (title text): "${item.str}"`);
                        continue;
                    }

                    // Only consider text in the bottom 60% of the document
                    // In PDF coords, Y=0 is bottom, so LOWER Y values = lower on page
                    // We want the bottom 60%, so we skip anything where Y > 40% of height
                    if (pdfY > originalPdfHeight * 0.4) {
                        if (str.includes('signature') || str.includes('authorized')) {
                            console.log(`  ❌ Skipped (top 60%, Y=${pdfY.toFixed(1)}): "${item.str}"`);
                        }
                        continue; // Skip top 60%, focus on bottom 40%
                    }

                    // Check if this text matches any signature keyword
                    const matchedKeyword = SIGNATURE_KEYWORDS.find(keyword => str.includes(keyword));

                    if (matchedKeyword) {
                        // Calculate a score based on relevance
                        let score = 0;

                        // Highest priority: explicit signature indicators
                        if (str.includes('signature') || str.includes('sign here')) score += 100;
                        if (str.includes('authorized')) score += 150;
                        if (str.includes('signer')) score += 80;

                        // Medium priority: underscores (signature lines)
                        if (str.includes('_____')) score += 60;

                        // Lower priority: generic labels
                        if (str.includes('name') || str.includes('date')) score += 30;

                        // Prefer items with colons (labels)
                        if (str.includes(':')) score += 20;

                        // Penalize very small fonts (likely fine print)
                        if (fontSize < 8) score -= 30;

                        // Prefer lower positions (signatures usually at bottom)
                        // Lower pdfY = lower on page
                        const positionScore = (originalPdfHeight - pdfY) / originalPdfHeight * 50;
                        score += positionScore;

                        candidates.push({
                            item,
                            str,
                            tx,
                            fontSize,
                            pdfX,
                            pdfY,
                            score,
                            matchedKeyword
                        });

                        console.log(`  Found: "${item.str}" (keyword: "${matchedKeyword}", score: ${score.toFixed(1)}, Y: ${pdfY.toFixed(1)})`);
                    }
                }

                // Sort candidates by score (highest first)
                candidates.sort((a, b) => b.score - a.score);

                if (candidates.length > 0) {
                    signatureFieldFound = candidates[0];
                    console.log(`\n✅ Best match: "${signatureFieldFound.item.str}" (score: ${signatureFieldFound.score.toFixed(1)})`);

                    const [vx, vy] = viewport.convertToViewportPoint(signatureFieldFound.pdfX, signatureFieldFound.pdfY);
                    console.log(`   PDF coords: (${signatureFieldFound.pdfX.toFixed(1)}, ${signatureFieldFound.pdfY.toFixed(1)}) → Viewport: (${vx.toFixed(1)}, ${vy.toFixed(1)})`);

                    // Smart positioning based on the type of match
                    autoSignX = vx + 10;

                    if (signatureFieldFound.str.includes('sign here')) {
                        // For "sign here" instructions, place signature directly ON the text
                        // This replaces the instruction with the actual signature
                        autoSignY = vy - 30;  // Place slightly above to center on the text
                    } else if (signatureFieldFound.str.includes('authorized') ||
                        signatureFieldFound.str.includes('signature') ||
                        signatureFieldFound.str.includes('signer')) {
                        // For signature labels, place the signature BELOW the label text
                        // This ensures it appears within the signature box area
                        autoSignY = vy + 15;  // Place 15px below the label
                    } else if (signatureFieldFound.str.includes('_____')) {
                        // For underscores, place ON the line
                        autoSignY = vy - 50;
                    } else if (signatureFieldFound.str.includes(':')) {
                        // For colon labels, place to the right or slightly below
                        autoSignY = vy + 5;
                    } else {
                        // Default: place slightly below
                        autoSignY = vy + 20;
                    }

                    console.log(`   Placing signature at: (${autoSignX.toFixed(1)}, ${autoSignY.toFixed(1)})`);
                    console.log(`   Field type: ${signatureFieldFound.str.includes('sign here') ? 'Sign Here (on text)' :
                        signatureFieldFound.str.includes('authorized') ? 'Label (below)' :
                            signatureFieldFound.str.includes('_____') ? 'Line (on)' :
                                'Other'
                        }`);

                } else {
                    // Fallback: Smart positioning in typical signature area
                    console.log('⚠️ No signature field detected, using smart fallback');

                    // Place in the lower-left area where signatures typically appear
                    autoSignX = viewport.width * 0.08;  // 8% from left
                    autoSignY = viewport.height * 0.58; // 58% down the page

                    console.log(`   Fallback position: (${autoSignX.toFixed(1)}, ${autoSignY.toFixed(1)})`);
                    console.log(`   Viewport: ${viewport.width} x ${viewport.height}`);
                }
            }

        } catch (e) {
            console.error('Placeholder detection failed:', e);
            autoSignX = viewport.width / 2 - 100;
            autoSignY = viewport.height / 2 - 50;
        }

    } catch (err) {
        console.error('Error rendering PDF:', err);
        alert('Could not render PDF.');
    }
}

function getCoordinates(event, element) {
    const rect = element.getBoundingClientRect();
    let clientX = event.clientX;
    let clientY = event.clientY;

    if (event.touches && event.touches.length > 0) {
        clientX = event.touches[0].clientX;
        clientY = event.touches[0].clientY;
    } else if (event.clientX === undefined && event.targetTouches) {
        clientX = event.targetTouches[0].clientX;
        clientY = event.targetTouches[0].clientY;
    }

    return {
        offsetX: clientX - rect.left,
        offsetY: clientY - rect.top
    };
}

function addSignatureToStage(imageUrl) {
    console.log('Adding signature to stage:', { imageUrl: imageUrl.substring(0, 50) + '...', mode: currentMode });

    if (currentSignatureEL) {
        currentSignatureEL.remove();
    }

    const wrapper = document.getElementById('canvasWrapper');
    const el = document.createElement('div');
    el.className = 'signature-element';
    el.style.width = '200px';
    el.style.height = '100px';

    // Use the auto-detected coordinates
    el.style.left = `${autoSignX}px`;
    el.style.top = `${autoSignY}px`;

    // Ensure it doesn't go off-screen
    // (Simple boundary check)
    if (autoSignX + 200 > wrapper.offsetWidth) {
        el.style.left = `${wrapper.offsetWidth - 210}px`;
    }
    if (autoSignY + 100 > wrapper.offsetHeight) {
        el.style.top = `${wrapper.offsetHeight - 110}px`;
    }

    // Store metadata
    el.dataset.method = currentMode;

    const img = document.createElement('img');
    img.src = imageUrl;
    el.appendChild(img);

    const delBtn = document.createElement('div');
    delBtn.className = 'delete-btn';
    delBtn.innerHTML = '×';
    delBtn.onclick = (e) => {
        e.stopPropagation();
        el.remove();
        currentSignatureEL = null;
    };
    el.appendChild(delBtn);

    const resizeObj = document.createElement('div');
    resizeObj.className = 'resize-handle';
    el.appendChild(resizeObj);

    makeDraggable(el, wrapper);
    makeResizable(el, resizeObj);

    wrapper.appendChild(el);
    currentSignatureEL = el;
}

function makeDraggable(el, container) {
    let isDragging = false;
    let startX, startY, initialLeft, initialTop;

    const onStart = (e) => {
        if (e.target.className.includes('resize') || e.target.className.includes('delete')) return;
        isDragging = true;

        // Handle both mouse and touch
        const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;

        startX = clientX;
        startY = clientY;
        initialLeft = el.offsetLeft;
        initialTop = el.offsetTop;
        el.style.cursor = 'grabbing';

        // Prevent scrolling while dragging on mobile
        if (e.type.includes('touch')) e.preventDefault();
    };

    const onMove = (e) => {
        if (!isDragging) return;

        const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;

        const dx = clientX - startX;
        const dy = clientY - startY;

        let newLeft = initialLeft + dx;
        let newTop = initialTop + dy;

        if (newLeft < 0) newLeft = 0;
        if (newTop < 0) newTop = 0;
        if (newLeft + el.offsetWidth > container.offsetWidth) newLeft = container.offsetWidth - el.offsetWidth;
        if (newTop + el.offsetHeight > container.offsetHeight) newTop = container.offsetHeight - el.offsetHeight;

        el.style.left = `${newLeft}px`;
        el.style.top = `${newTop}px`;

        if (e.type.includes('touch')) e.preventDefault();
    };

    const onEnd = () => {
        isDragging = false;
        el.style.cursor = 'move';
    };

    el.addEventListener('mousedown', onStart);
    el.addEventListener('touchstart', onStart, { passive: false });

    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: false });

    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
}

function makeResizable(el, handle) {
    let isResizing = false;
    let startX, startY, startW, startH;

    const onStart = (e) => {
        e.stopPropagation();
        isResizing = true;

        const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;

        startX = clientX;
        startY = clientY;
        startW = el.offsetWidth;
        startH = el.offsetHeight;

        if (e.type.includes('touch')) e.preventDefault();
    };

    const onMove = (e) => {
        if (!isResizing) return;

        const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;

        const dx = clientX - startX;
        const dy = clientY - startY;
        el.style.width = `${startW + dx}px`;
        el.style.height = `${startH + dy}px`;

        if (e.type.includes('touch')) e.preventDefault();
    };

    const onEnd = () => {
        isResizing = false;
    };

    handle.addEventListener('mousedown', onStart);
    handle.addEventListener('touchstart', onStart, { passive: false });

    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: false });

    window.addEventListener('mouseup', onEnd);
    window.addEventListener('touchend', onEnd);
}

async function submitSignature(identifier) {
    if (!currentSignatureEL) {
        alert('Please create and place your signature first.');
        return;
    }

    const savedToken = localStorage.getItem('token');
    const urlParams = new URLSearchParams(window.location.search);
    const urlToken = urlParams.get('token');
    const wrapper = document.getElementById('canvasWrapper');

    const cssX = currentSignatureEL.offsetLeft;
    const cssY = currentSignatureEL.offsetTop;
    const cssW = currentSignatureEL.offsetWidth;
    const cssH = currentSignatureEL.offsetHeight;
    const method = currentSignatureEL.dataset.method || 'draw';

    const scaleFactor = originalPdfWidth / wrapper.offsetWidth;

    const plainX = cssX * scaleFactor;
    const plainY = cssY * scaleFactor;
    const plainW = cssW * scaleFactor;
    const plainH = cssH * scaleFactor;

    try {
        const btn = document.getElementById('btnFinish');
        btn.disabled = true;
        btn.innerText = 'Signing...';

        const img = currentSignatureEL.querySelector('img');

        let endpoint = `/api/documents/${identifier}/sign`;
        let headers = { 'Content-Type': 'application/json' };

        if (urlToken) {
            endpoint = `/api/documents/public/${urlToken}/sign`;
        } else if (savedToken) {
            headers['Authorization'] = `Bearer ${savedToken}`;
        }

        const res = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                signatureImage: img.src,
                x: plainX,
                y: plainY,
                width: plainW,
                height: plainH,
                signatureMethod: method
            })
        });

        const data = await res.json();
        if (res.ok) {
            alert('Document signed successfully!');
            // If we came from a token link, we might not have a dashboard to go back to
            if (urlToken) {
                // Show a success message or redirect to a "thank you" or landing page
                document.body.innerHTML = `
                    <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; font-family:sans-serif; text-align:center; background:#eef2ff;">
                        <div style="background:white; padding:40px; border-radius:24px; box-shadow:0 20px 25px -5px rgba(0,0,0,0.1);">
                            <div style="color:#10b981; margin-bottom:16px;"><i data-lucide="check-circle" style="width:64px; height:64px;"></i></div>
                            <h1 style="color:#1e293b; margin-bottom:8px;">Thank You!</h1>
                            <p style="color:#64748b; margin-bottom:32px;">The document has been successfully signed and processed.</p>
                            <a href="index.html" class="btn-premium" style="text-decoration:none;">Go to Home</a>
                        </div>
                    </div>
                `;
                lucide.createIcons();
            } else {
                window.location.href = 'dashboard.html';
            }
        } else {
            alert(data.message || 'Signing failed');
            btn.disabled = false;
            btn.innerText = 'Finish & Sign';
        }

    } catch (err) {
        console.error(err);
        alert('Error submitting signature');
        document.getElementById('btnFinish').disabled = false;
    }
}
