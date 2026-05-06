document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const showRegister = document.getElementById('showRegister');
    const showLogin = document.getElementById('showLogin');
    const registerCard = document.getElementById('registerCard');

    if (showRegister) {
        showRegister.addEventListener('click', (e) => {
            e.preventDefault();
            const registerSection = document.getElementById('registerSection');
            const loginSection = document.getElementById('loginSection');
            if (registerSection) {
                registerSection.style.display = 'block';
                document.getElementById('regStep1').style.display = 'block';
                document.getElementById('regStep2').style.display = 'none';
            }
            if (loginSection) loginSection.style.display = 'none';
        });
    }

    const sendRegOTPBtn = document.getElementById('sendRegOTP');
    if (sendRegOTPBtn) {
        sendRegOTPBtn.addEventListener('click', async () => {
            const emailInput = document.getElementById('reg-email');
            const email = emailInput ? emailInput.value.trim() : '';
            if (!email) {
                alert('Please enter your email');
                return;
            }

            try {
                sendRegOTPBtn.disabled = true;
                const originalText = sendRegOTPBtn.innerHTML;
                sendRegOTPBtn.innerText = 'Sending...';

                const res = await fetch('/api/auth/register-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email })
                });
                const data = await res.json();
                if (res.ok) {
                    alert(data.message);
                    document.getElementById('regStep1').style.display = 'none';
                    document.getElementById('regStep2').style.display = 'block';
                } else {
                    alert(data.message);
                }
                sendRegOTPBtn.innerHTML = originalText;
            } catch (err) {
                console.error(err);
                alert('Failed to send code');
            } finally {
                sendRegOTPBtn.disabled = false;
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('reg-email').value.trim();
            const otp = document.getElementById('reg-otp').value.trim();
            const username = document.getElementById('reg-username').value.trim();
            const password = document.getElementById('reg-password').value;

            if (!validatePassword(password)) return;

            try {
                const res = await fetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, email, password, otp })
                });
                const data = await res.json();
                if (res.ok) {
                    alert('Registration successful! Please login.');
                    location.reload();
                } else {
                    alert(data.message);
                }
            } catch (err) {
                console.error(err);
                alert('Registration failed');
            }
        });
    }

    if (showLogin) {
        showLogin.addEventListener('click', (e) => {
            e.preventDefault();
            const registerSection = document.getElementById('registerSection');
            const loginSection = document.getElementById('loginSection');
            const resetSection = document.getElementById('resetSection');
            if (registerSection) registerSection.style.display = 'none';
            if (resetSection) resetSection.style.display = 'none';
            if (loginSection) loginSection.style.display = 'block';
        });
    }

    const showReset = document.getElementById('showReset');
    const backToLogin = document.getElementById('backToLogin');
    const resetForm = document.getElementById('resetForm');
    const sendOTPBtn = document.getElementById('sendOTP');
    const otpStep1 = document.getElementById('otpStep1');
    const otpStep2 = document.getElementById('otpStep2');

    if (showReset) {
        showReset.addEventListener('click', (e) => {
            e.preventDefault();
            const loginSection = document.getElementById('loginSection');
            const resetSection = document.getElementById('resetSection');
            if (loginSection) loginSection.style.display = 'none';
            if (resetSection) resetSection.style.display = 'block';
            if (otpStep1) otpStep1.style.display = 'block';
            if (otpStep2) otpStep2.style.display = 'none';
        });
    }

    if (backToLogin) {
        backToLogin.addEventListener('click', (e) => {
            e.preventDefault();
            const loginSection = document.getElementById('loginSection');
            const resetSection = document.getElementById('resetSection');
            if (resetSection) resetSection.style.display = 'none';
            if (loginSection) loginSection.style.display = 'block';
        });
    }

    if (sendOTPBtn) {
        sendOTPBtn.addEventListener('click', async () => {
            const emailInput = document.getElementById('reset-email');
            const email = emailInput ? emailInput.value : '';
            if (!email) {
                alert('Please enter your email');
                return;
            }

            try {
                sendOTPBtn.disabled = true;
                sendOTPBtn.innerText = 'Sending...';
                const res = await fetch('/api/auth/request-otp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email })
                });
                const data = await res.json();
                if (res.ok) {
                    alert(data.message);
                    if (otpStep1) otpStep1.style.display = 'none';
                    if (otpStep2) otpStep2.style.display = 'block';
                } else {
                    alert(data.message);
                }
            } catch (err) {
                console.error(err);
                alert('Failed to send code');
            } finally {
                sendOTPBtn.disabled = false;
                sendOTPBtn.innerText = 'Send Recovery Code';
            }
        });
    }

    // Validate Password
    const validatePassword = (password) => {
        if (password.length < 6 || password.length > 16) {
            alert('Password must be between 6 and 16 characters');
            return false;
        }
        if (!/[A-Z]/.test(password)) {
            alert('Password must contain at least one uppercase letter');
            return false;
        }
        if (!/[0-9]/.test(password)) {
            alert('Password must contain at least one number');
            return false;
        }
        if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
            alert('Password must contain at least one symbol');
            return false;
        }
        return true;
    };

    if (resetForm) {
        resetForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('reset-email').value.trim();
            const otp = document.getElementById('reset-otp').value.trim();
            const password = document.getElementById('reset-password').value;

            if (!validatePassword(password)) return;

            try {
                const res = await fetch('/api/auth/reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, otp, password })
                });
                const data = await res.json();
                if (res.ok) {
                    alert('Password reset successful! Please login.');
                    const resetSection = document.getElementById('resetSection');
                    const loginSection = document.getElementById('loginSection');
                    if (resetSection) resetSection.style.display = 'none';
                    if (loginSection) loginSection.style.display = 'block';
                    resetForm.reset();
                } else {
                    alert(data.message);
                }
            } catch (err) {
                console.error(err);
                alert('Reset failed');
            }
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('email').value.trim();
            const password = document.getElementById('password').value;

            try {
                const res = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await res.json();
                if (res.ok) {
                    localStorage.setItem('token', data.token);
                    window.location.href = 'dashboard.html';
                } else {
                    alert(data.message);
                }
            } catch (err) {
                console.error(err);
                alert('Login failed');
            }
        });
    }

    // Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            localStorage.removeItem('token');
            window.location.href = 'index.html';
        });
    }

    // Add Signer Button Logic
    const addSignerBtn = document.getElementById('addSignerBtn');
    if (addSignerBtn) {
        addSignerBtn.addEventListener('click', () => {
            const container = document.getElementById('signerInputs');
            const div = document.createElement('div');
            div.style.marginBottom = '8px';
            div.innerHTML = `<input type="email" name="signerEmail" placeholder="email@example.com" style="width: 100%; padding: 14px; background: #f9fafb; border: 1px solid var(--border); border-radius: 12px;">`;
            container.appendChild(div);
        });
    }

    // Upload Form
    const uploadForm = document.getElementById('uploadForm');
    if (uploadForm) {
        uploadForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fileInput = document.getElementById('pdfFile');

            // Collect all signer emails
            const signerInputs = document.querySelectorAll('input[name="signerEmail"]');
            const signerEmails = Array.from(signerInputs).map(input => input.value).filter(val => val.trim() !== '');

            const file = fileInput.files[0];

            const formData = new FormData();
            formData.append('pdf', file);
            // Append as comma separated string or individual fields (Backend implemented to split comma string or handle array)
            // Let's send as comma separated string to match common formData patterns or JSON
            // But simple FormData with same key 'signerEmails' sends list if backend uses multer/body-parser correctly.
            // My backend controller logic: signersList = Array.isArray(signerEmails) ? ... : .split()
            // Let's just append one key with JSON string or comma separated. Comma separated is safest for simple parsing.
            if (signerEmails.length > 0) {
                formData.append('signerEmails', signerEmails.join(','));
            }

            const signMyself = document.getElementById('signMyself').checked;
            formData.append('signMyself', signMyself);

            const expiryDateInput = document.getElementById('expiryDate');
            if (expiryDateInput && expiryDateInput.value) {
                formData.append('expiryDate', expiryDateInput.value);
            }

            try {
                const token = localStorage.getItem('token');
                const res = await fetch('/api/documents/upload', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`
                    },
                    body: formData
                });

                if (res.ok) {
                    alert('Upload successful');
                    closeModal('uploadModal'); // Close modal on success
                    loadDocuments();
                    fileInput.value = '';
                    // Reset signers
                    const container = document.getElementById('signerInputs');
                    container.innerHTML = '<div style="margin-bottom: 8px;"><input type="email" name="signerEmail" placeholder="email@example.com" style="width: 100%; padding: 14px; background: #f9fafb; border: 1px solid var(--border); border-radius: 12px;"></div>';
                } else {
                    alert('Upload failed');
                }
            } catch (err) {
                console.error(err);
                alert('Error uploading');
            }
        });
    }

    // Initialize Dashboard data if on dashboard page
    if (document.getElementById('inboxList') || document.getElementById('sentList') || document.getElementById('allDocsList')) {
        loadDocuments();
    }
});

async function loadDocuments() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        // Fetch both Inbox and Sent in parallel
        const [inboxRes, sentRes] = await Promise.all([
            fetch('/api/documents/inbox', { headers: { 'Authorization': `Bearer ${token}` } }),
            fetch('/api/documents/sent', { headers: { 'Authorization': `Bearer ${token}` } })
        ]);

        const inboxDocs = await inboxRes.json();
        const sentDocs = await sentRes.json();

        let currentUsername = 'User';
        try {
            const profileRes = await fetch('/api/auth/profile', { headers: { 'Authorization': `Bearer ${token}` } });
            const user = await profileRes.json();
            currentUsername = user.username || user.email.split('@')[0];
            const welcomeEl = document.getElementById('welcomeUserName');
            if (welcomeEl) welcomeEl.innerText = currentUsername;
        } catch (e) { console.error('Profile error', e); }

        // Calculate Stats
        const now = new Date();

        // Use a Map to ensure unique document counts (prevents double-counting self-sent docs)
        const allUniqueDocsMap = new Map();
        [...inboxDocs, ...sentDocs].forEach(d => {
            if (!allUniqueDocsMap.has(d.id)) {
                allUniqueDocsMap.set(d.id, d);
            }
        });
        const allUniqueDocs = Array.from(allUniqueDocsMap.values());

        const pendingAction = inboxDocs.filter(d => {
            const isExpired = d.expiry_date && now > new Date(d.expiry_date);
            return d.my_status === 'PENDING' && !isExpired;
        }).length;

        const completed = sentDocs.filter(d => d.status === 'SIGNED').length;

        const expiredCount = allUniqueDocs.filter(d => {
            const isExpired = d.expiry_date && now > new Date(d.expiry_date);
            const isSigned = (d.my_status === 'SIGNED' || d.status === 'SIGNED');
            return isExpired && !isSigned;
        }).length;

        const totalDocuments = allUniqueDocs.length;

        if (document.getElementById('statTotal')) document.getElementById('statTotal').innerText = totalDocuments;
        if (document.getElementById('statPending')) document.getElementById('statPending').innerText = pendingAction;
        if (document.getElementById('statCompleted')) document.getElementById('statCompleted').innerText = completed;
        if (document.getElementById('statExpired')) document.getElementById('statExpired').innerText = expiredCount;

        // Update Hero Banner Text
        const pendingCountEl = document.getElementById('pendingActionCount');
        if (pendingCountEl) pendingCountEl.innerText = pendingAction;

        // Render Inbox (Dashboard)
        const inboxList = document.getElementById('inboxList');
        if (inboxList) {
            inboxList.innerHTML = '';
            if (inboxDocs.length === 0) {
                inboxList.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 40px; color: var(--text-muted);">No signature requests found</td></tr>';
            }
            inboxDocs.forEach(doc => {
                const tr = document.createElement('tr');
                const uploadDate = new Date(doc.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric' });
                const fromUser = doc.User ? doc.User.username || doc.User.email : 'Unknown';

                const isExpired = doc.expiry_date && new Date() > new Date(doc.expiry_date);
                const showBadgeClass = isExpired && doc.my_status !== 'SIGNED' ? 'badge-red' : (doc.my_status === 'SIGNED' ? 'badge-green' : 'badge-orange');
                const showStatus = isExpired && doc.my_status !== 'SIGNED' ? 'EXPIRED' : doc.my_status;

                let signNowBtn = '';
                if (showStatus === 'PENDING') {
                    signNowBtn = `<button class="btn-premium" style="padding: 6px 14px; font-size: 0.8rem; height: auto; line-height: 1;" onclick="window.location.href='/signer.html?id=${doc.id}'">Sign Now</button>`;
                } else if (showStatus === 'EXPIRED') {
                    signNowBtn = `<span style="color: #ef4444; font-size: 0.7rem; font-weight: 800; margin-right: 4px;">EXPIRED</span>`;
                }

                const previewUrl = `/${doc.filepath.replace(/\\/g, '/')}`;

                tr.innerHTML = `
                    <td>
                        <div class="doc-info">
                            <div class="doc-icon-box"><i data-lucide="file-text" style="width:20px;"></i></div>
                            <div>
                                <div style="font-weight: 700; color: var(--text-heading); font-size: 0.95rem;">${doc.filename}</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Sent ${uploadDate}</div>
                            </div>
                        </div>
                    </td>
                    <td style="font-size: 0.85rem; font-weight: 600; color: var(--text-body);">${fromUser}</td>
                    <td class="td-center"><span class="badge ${showBadgeClass}">${showStatus}</span></td>
                    <td class="td-right">
                        <div class="actions-group">
                            <div class="action-slot wide">
                                ${showStatus === 'PENDING'
                        ? `<a href="/signer.html?id=${doc.id}" class="btn-sign-primary" title="Click to Sign">Sign Now</a>`
                        : `<span class="status-hint">${showStatus}</span>`}
                            </div>
                            <div class="action-slot">
                                ${doc.status === 'SIGNED'
                        ? `<button onclick="downloadDoc(${doc.id}, '${doc.filename}')" class="action-btn" title="Download Signed PDF"><i data-lucide="download" style="width:16px;"></i></button>`
                        : `<button class="action-btn disabled" title="Available after signing"><i data-lucide="download" style="width:16px;"></i></button>`}
                            </div>
                            <div class="action-slot"><button onclick="viewDocument('${previewUrl}', '${doc.filename}')" class="action-btn" title="Quick View"><i data-lucide="eye" style="width:16px;"></i></button></div>
                            <div class="action-slot"><button onclick="viewHistory(${doc.id})" class="action-btn" title="Audit Log"><i data-lucide="history" style="width:16px;"></i></button></div>
                            <div class="action-slot"><button onclick="deleteDocument(${doc.id})" class="action-btn btn-delete" title="Delete"><i data-lucide="trash-2" style="width:16px;"></i></button></div>
                        </div>
                    </td>
                `;
                inboxList.appendChild(tr);
            });
        }

        // Render Sent (Dashboard)
        const sentList = document.getElementById('sentList');
        if (sentList) {
            sentList.innerHTML = '';
            if (sentDocs.length === 0) {
                sentList.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 40px; color: var(--text-muted);">You haven\'t sent any requests yet</td></tr>';
            }
            sentDocs.forEach(doc => {
                const tr = document.createElement('tr');
                const isExpired = doc.expiry_date && new Date() > new Date(doc.expiry_date);
                const showBadgeClass = isExpired && doc.status !== 'SIGNED' ? 'badge-red' : (doc.status === 'SIGNED' ? 'badge-green' : 'badge-orange');
                const showStatus = isExpired && doc.status !== 'SIGNED' ? 'EXPIRED' : doc.status;

                const uploadDate = new Date(doc.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric' });

                // Avatars summary
                let avatarsHtml = '<div class="avatar-stack">';
                if (doc.Signers && doc.Signers.length > 0) {
                    doc.Signers.forEach((s, idx) => {
                        if (idx < 3) {
                            const initials = s.email.substring(0, 1).toUpperCase();
                            const bg = s.status === 'SIGNED' ? '#ecfdf5' : '#fff7ed';
                            const color = s.status === 'SIGNED' ? '#059669' : '#d97706';
                            avatarsHtml += `<div class="avatar" style="background: ${bg}; color: ${color};" title="${s.email} (${s.status})">${initials}</div>`;
                        }
                    });
                    if (doc.Signers.length > 3) avatarsHtml += `<div class="avatar" style="background: #f1f5f9; color: #64748b;">+${doc.Signers.length - 3}</div>`;
                } else {
                    avatarsHtml += `<div class="avatar" title="Self Only" style="background: #eff6ff; color: var(--primary);">ME</div>`;
                }
                avatarsHtml += '</div>';

                let statusLabel = '';
                if (showStatus === 'EXPIRED') {
                    statusLabel = `<span style="color: #ef4444; font-size: 0.7rem; font-weight: 800; margin-right: 4px;">EXPIRED</span>`;
                } else if (showStatus !== 'SIGNED') {
                    statusLabel = `<span style="color: var(--orange); font-size: 0.7rem; font-weight: 800; text-transform: uppercase;">Awaiting</span>`;
                }

                const previewUrl = `/${doc.filepath.replace(/\\/g, '/')}`;

                tr.innerHTML = `
                    <td>
                        <div class="doc-info">
                            <div class="doc-icon-box"><i data-lucide="file-text" style="width:20px;"></i></div>
                            <div>
                                <div style="font-weight: 700; color: var(--text-heading); font-size: 0.95rem;">${doc.filename}</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Created ${uploadDate}</div>
                            </div>
                        </div>
                    </td>
                    <td class="td-center">${avatarsHtml}</td>
                    <td class="td-center"><span class="badge ${showBadgeClass}">${showStatus}</span></td>
                    <td class="td-right">
                        <div class="actions-group">
                            <div class="action-slot wide">
                                <span class="status-hint">${showStatus === 'SIGNED' ? 'COMPLETED' : (showStatus === 'EXPIRED' ? 'EXPIRED' : 'AWAITING')}</span>
                            </div>
                            <div class="action-slot">
                                ${doc.status === 'SIGNED'
                        ? `<button onclick="downloadDoc(${doc.id}, '${doc.filename}')" class="action-btn" title="Download Signed PDF"><i data-lucide="download" style="width:16px;"></i></button>`
                        : `<button class="action-btn disabled" title="Available after signing"><i data-lucide="download" style="width:16px;"></i></button>`}
                            </div>
                            <div class="action-slot"><button onclick="viewDocument('${previewUrl}', '${doc.filename}')" class="action-btn" title="Quick View"><i data-lucide="eye" style="width:16px;"></i></button></div>
                            <div class="action-slot"><button onclick="viewHistory(${doc.id})" class="action-btn" title="Audit Log"><i data-lucide="history" style="width:16px;"></i></button></div>
                            <div class="action-slot"><button onclick="deleteDocument(${doc.id})" class="action-btn btn-delete" title="Delete"><i data-lucide="trash-2" style="width:16px;"></i></button></div>
                        </div>
                    </td>
                `;
                sentList.appendChild(tr);
            });
        }

        // Render UNIFIED List (My Documents Page)
        const allDocsList = document.getElementById('allDocsList');
        if (allDocsList) {
            allDocsList.innerHTML = '';

            // Merge & normalize
            // Inbox items: type='received', status=my_status
            const inboxNorm = inboxDocs.map(d => ({ ...d, type: 'received', finalStatus: d.my_status }));
            // Sent items: type='sent', status=status
            const sentNorm = sentDocs.map(d => ({ ...d, type: 'sent', finalStatus: d.status }));

            const allUnified = [...inboxNorm, ...sentNorm].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            if (allUnified.length === 0) {
                allDocsList.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 40px; color: var(--text-muted);">No documents found</td></tr>';
            } else {
                allUnified.forEach(doc => {
                    const tr = document.createElement('tr');
                    tr.className = 'doc-row'; // For filtering

                    const isExpired = doc.expiry_date && new Date() > new Date(doc.expiry_date);
                    const isSigned = doc.finalStatus === 'SIGNED';
                    const showStatus = isExpired && !isSigned ? 'EXPIRED' : doc.finalStatus;
                    const badgeClass = isSigned ? 'badge-green' : (showStatus === 'EXPIRED' ? 'badge-red' : 'badge-orange');

                    tr.dataset.status = showStatus;

                    const dateStr = new Date(doc.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric' });

                    const typeBadge = doc.type === 'sent'
                        ? `<span class="doc-type-badge">SENT</span>`
                        : `<span class="doc-type-badge" style="background:#eff6ff; color:#3b82f6;">INBOX</span>`;

                    let primaryAction = '';
                    if (doc.type === 'received' && doc.finalStatus === 'PENDING' && !isExpired) {
                        primaryAction = `<a href="signer.html?id=${doc.id}&url=/${doc.filepath.replace(/\\/g, '/')}" class="btn-premium btn-small" style="padding: 6px 12px; height: auto;">Sign Now</a>`;
                    } else if (isExpired && !isSigned) {
                        primaryAction = `<span style="color: #ef4444; font-size: 0.7rem; font-weight: 800; margin-right: 8px;">EXPIRED</span>`;
                    } else if (!isSigned) {
                        primaryAction = `<span style="color: var(--orange); font-size: 0.7rem; font-weight: 800; text-transform: uppercase;">Waiting</span>`;
                    }

                    const previewUrl = `/${doc.filepath.replace(/\\/g, '/')}`;

                    tr.innerHTML = `
                        <td>
                            <div class="doc-info">
                                <div class="doc-icon-box"><i data-lucide="file-text" style="width:20px;"></i></div>
                                <div>
                                    <div style="font-weight: 700; color: var(--text-heading); font-size: 0.95rem;">${doc.filename}</div>
                                    <div style="font-size: 0.75rem; color: var(--text-muted);">${dateStr}</div>
                                </div>
                            </div>
                        </td>
                        <td class="td-center">${typeBadge}</td>
                        <td style="font-size: 0.9rem; font-weight: 600;">${doc.type === 'sent' ? currentUsername : (doc.User ? doc.User.username : 'Sender')}</td>
                        <td class="td-center"><span class="badge ${badgeClass}">${showStatus}</span></td>
                        <td class="td-right">
                            <div class="actions-group">
                                <div class="action-slot wide">
                                    ${(doc.access_token && doc.finalStatus === 'PENDING' && !isExpired)
                            ? `<a href="signer.html?token=${doc.access_token}" class="btn-sign-primary" title="Click to Sign">Sign Now</a>`
                            : (doc.type === 'received' && doc.finalStatus === 'PENDING' && !isExpired)
                                ? `<a href="signer.html?id=${doc.id}&url=/${doc.filepath.replace(/\\/g, '/')}" class="btn-sign-primary" title="Click to Sign">Sign Now</a>`
                                : `<span class="status-hint">${showStatus}</span>`}
                                </div>
                                <div class="action-slot">
                                    ${isSigned
                            ? `<button onclick="downloadDoc(${doc.id}, '${doc.filename}')" class="action-btn" title="Download Signed PDF"><i data-lucide="download" style="width:16px;"></i></button>`
                            : `<button class="action-btn disabled" title="Available after signing"><i data-lucide="download" style="width:16px;"></i></button>`}
                                </div>
                                <div class="action-slot"><button onclick="viewDocument('${previewUrl}', '${doc.filename}')" class="action-btn" title="Quick View"><i data-lucide="eye" style="width:16px;"></i></button></div>
                                <div class="action-slot"><button onclick="viewHistory(${doc.id})" class="action-btn" title="Audit Log"><i data-lucide="history" style="width:16px;"></i></button></div>
                                <div class="action-slot"><button onclick="deleteDocument(${doc.id})" class="action-btn btn-delete" title="Delete"><i data-lucide="trash-2" style="width:16px;"></i></button></div>
                            </div>
                        </td>
                    `;
                    allDocsList.appendChild(tr);
                });
            }
        }

        // Populate Activity Feed (Right Sidebar)
        const allDocs = [...inboxDocs, ...sentDocs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const activityList = document.getElementById('globalActivityList');
        if (activityList) {
            activityList.innerHTML = '';
            if (allDocs.length === 0) {
                activityList.innerHTML = '<div style="color: var(--text-muted); font-size: 0.8rem; text-align:center; margin-top: 20px;">No recent activity</div>';
            }
            allDocs.slice(0, 5).forEach(doc => {
                const item = document.createElement('div');
                item.className = 'activity-item';
                const timeStr = new Date(doc.created_at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
                const action = doc.status === 'SIGNED' ? 'Document completed' : 'New request created';
                item.innerHTML = `
                    <div class="activity-point" style="background: ${doc.status === 'SIGNED' ? 'var(--success)' : 'var(--primary)'}"></div>
                    <div class="activity-content">
                        <p>${action}</p>
                        <span>${doc.filename} • ${timeStr}</span>
                    </div>
                `;
                activityList.appendChild(item);
            });
        }

        // Finalize icons for new elements
        if (window.lucide) {
            window.lucide.createIcons();
        }
    } catch (err) {
        console.error('Error loading documents:', err);
    }
}

// Function called by View History button
window.viewHistory = async function (docId) {
    const token = localStorage.getItem('token');
    try {
        const res = await fetch(`/api/documents/${docId}/history`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const logs = await res.json();

        const list = document.getElementById('historyList');
        list.innerHTML = '';

        if (logs.length === 0) {
            list.innerHTML = `<div style="text-align:center; padding: 40px; color: var(--text-muted);">No activity history found for this document.</div>`;
        } else {
            // Container for timeline
            const timelineContainer = document.createElement('div');
            timelineContainer.style.position = 'relative';
            timelineContainer.style.paddingLeft = '12px';

            logs.forEach((log, index) => {
                const item = document.createElement('div');
                item.style.position = 'relative';
                item.style.paddingBottom = '32px';
                item.style.display = 'flex';
                item.style.gap = '20px';

                // Vertical Line
                if (index !== logs.length - 1) {
                    const line = document.createElement('div');
                    line.style.position = 'absolute';
                    line.style.left = '11px';
                    line.style.top = '24px';
                    line.style.bottom = '0';
                    line.style.width = '2px';
                    line.style.background = '#e2e8f0';
                    item.appendChild(line);
                }

                const time = new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' });
                const user = log.User ? (log.User.username || log.User.email) : 'System';

                let icon = 'circle';
                let iconColor = 'var(--primary)';
                let iconBg = '#eff6ff';

                if (log.action === 'UPLOADED') { icon = 'upload-cloud'; iconColor = '#6366f1'; iconBg = '#eef2ff'; }
                if (log.action === 'SIGNED') { icon = 'check-circle'; iconColor = '#10b981'; iconBg = '#ecfdf5'; }
                if (log.action === 'COMPLETED') { icon = 'award'; iconColor = '#8b5cf6'; iconBg = '#f5f3ff'; }
                if (log.action === 'EXPIRED') { icon = 'clock-off'; iconColor = '#ef4444'; iconBg = '#fef2f2'; }

                item.innerHTML += `
                    <div style="width: 24px; height: 24px; border-radius: 50%; background: ${iconBg}; color: ${iconColor}; display: flex; align-items: center; justify-content: center; z-index: 2; flex-shrink: 0; box-shadow: 0 0 0 4px white;">
                        <i data-lucide="${icon}" style="width: 14px; height: 14px;"></i>
                    </div>
                    <div style="flex: 1; padding-top: 2px;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
                            <div style="font-weight: 800; color: #111827; font-size: 1rem; letter-spacing: -0.2px;">${log.action}</div>
                            <div style="font-size: 0.75rem; color: #111827; font-weight: 800; background: #f1f5f9; padding: 2px 8px; border-radius: 6px;">${time}</div>
                        </div>
                        <div style="color: #374151; font-size: 0.9rem; line-height: 1.5; margin-bottom: 8px; font-weight: 700;">${log.details || 'No additional details available.'}</div>
                        <div style="display: flex; align-items: center; gap: 6px; font-size: 0.8rem; color: #4b5563; font-weight: 800;">
                            <i data-lucide="user" style="width: 14px;"></i>
                            <span>Action by: <b style="color: var(--primary);">${user}</b></span>
                        </div>
                    </div>
                `;
                timelineContainer.appendChild(item);
            });
            list.appendChild(timelineContainer);
            if (window.lucide) window.lucide.createIcons();
        }

        document.getElementById("historyModal").style.display = "flex";
    } catch (err) {
        console.error(err);
        alert('Failed to load history');
    }
}

// Function called by Delete button
window.deleteDocument = async function (docId) {
    if (!confirm('Are you sure you want to delete this document? This will remove all signatures and audit logs forever. This action cannot be undone.')) return;

    const token = localStorage.getItem('token');
    try {
        const res = await fetch(`/api/documents/${docId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.ok) {
            // Refresh the lists
            loadDocuments();
        } else {
            const data = await res.json();
            alert(data.message || 'Deletion failed');
        }
    } catch (err) {
        console.error(err);
        alert('An error occurred while deleting');
    }
}

// Function to download document securely
window.downloadDoc = async function (docId, filename) {
    const token = localStorage.getItem('token');
    try {
        const res = await fetch(`/api/documents/${docId}/download`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (res.ok) {
            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = filename || 'document.pdf';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
        } else {
            const data = await res.json();
            alert(data.message || 'Download failed');
        }
    } catch (err) {
        console.error(err);
        alert('An error occurred while downloading');
    }
}

// Function called by Eye button
window.viewDocument = function (url, filename) {
    const modal = document.getElementById('previewModal');
    const frame = document.getElementById('previewFrame');
    const title = document.getElementById('previewTitle');

    if (modal && frame) {
        title.innerText = filename || 'Document Preview';
        frame.src = url;
        modal.style.display = 'flex';
    }
}

// Global scope for HTML onclick
window.switchTab = function (tabName) {
    // Buttons
    document.querySelectorAll('.tab-link').forEach(btn => btn.classList.remove('active'));
    // Content
    document.querySelectorAll('.tab-content').forEach(content => content.style.display = 'none');

    if (tabName === 'inbox') {
        const btn = document.querySelector('.tab-link:nth-child(1)');
        if (btn) btn.classList.add('active');
        const tab = document.getElementById('inboxTab');
        if (tab) tab.style.display = 'block';
    } else {
        const btn = document.querySelector('.tab-link:nth-child(2)');
        if (btn) btn.classList.add('active');
        const tab = document.getElementById('sentTab');
        if (tab) tab.style.display = 'block';
    }
}

// Sidebar toggle for mobile
window.toggleSidebar = function () {
    const sidebar = document.querySelector('.sidebar');
    if (sidebar) {
        sidebar.style.transform = sidebar.style.transform === 'translateX(0%)' ? 'translateX(-100%)' : 'translateX(0%)';
    }
}
// Sidebar Tab Switcher Helper
// Filter Documents
window.filterDocs = function (status, btn) {
    if (btn) {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    }

    status = status.toUpperCase();
    const rows = document.querySelectorAll('#allDocsList .doc-row');

    rows.forEach(row => {
        const docStatus = row.dataset.status;
        if (status === 'ALL') {
            row.style.display = 'table-row';
        } else if (status === 'SIGNED') {
            if (docStatus === 'SIGNED' || docStatus === 'COMPLETED') row.style.display = 'table-row';
            else row.style.display = 'none';
        } else if (status === 'UNSIGNED') {
            if (docStatus === 'PENDING') row.style.display = 'table-row';
            else row.style.display = 'none';
        }
    });
}


// Sidebar Tab Switcher Helper
// Sidebar Tab Switcher Helper
window.switchSidebarTab = function (tab, element) {
    if (tab === 'dashboard') {
        window.location.href = 'dashboard.html';
    } else if (tab === 'documents') {
        window.location.href = 'documents.html';
    }

    // Update active state in sidebar
    document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));
    if (element) element.classList.add('active');
}

// Settings & Dark Mode Logic
async function initSettings() {
    const token = localStorage.getItem('token');
    if (!token) return;

    try {
        const res = await fetch('/api/auth/profile', {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const user = await res.json();

        // Apply Global Preference (Dark Mode)
        if (user.preferences) {
            if (user.preferences.darkTheme) {
                document.body.classList.add('dark-mode');
            } else {
                document.body.classList.remove('dark-mode');
            }

            // If we are on settings page, populate inputs
            const notifyToggle = document.getElementById('notifyToggle');
            const themeToggle = document.getElementById('themeToggle');
            const timezoneSelect = document.getElementById('timezoneSelect');
            const languageSelect = document.getElementById('languageSelect');

            if (notifyToggle) notifyToggle.checked = user.preferences.emailNotifications;
            if (themeToggle) themeToggle.checked = user.preferences.darkTheme;
            if (timezoneSelect) timezoneSelect.value = user.preferences.timezone || 'IST';
            if (languageSelect) languageSelect.value = user.preferences.language || 'en';
        }

    } catch (err) {
        console.error('Error loading settings:', err);
    }
}

// Setup Event Listeners for Settings Page
if (document.getElementById('saveSettingsBtn')) {
    document.getElementById('saveSettingsBtn').addEventListener('click', async () => {
        const notifyToggle = document.getElementById('notifyToggle');
        const themeToggle = document.getElementById('themeToggle');
        const timezoneSelect = document.getElementById('timezoneSelect');
        const languageSelect = document.getElementById('languageSelect');

        const preferences = {
            emailNotifications: notifyToggle.checked,
            darkTheme: themeToggle.checked,
            timezone: timezoneSelect.value,
            language: languageSelect.value
        };

        const token = localStorage.getItem('token');
        try {
            const res = await fetch('/api/auth/profile', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ preferences })
            });

            if (res.ok) {
                alert('Preferences saved successfully!');
                // Apply theme immediately
                if (preferences.darkTheme) document.body.classList.add('dark-mode');
                else document.body.classList.remove('dark-mode');
            } else {
                alert('Failed to save settings');
            }
        } catch (err) {
            console.error('Error saving settings:', err);
            alert('Error saving settings');
        }
    });
}

// Immediate Theme Toggle Preview
const themeToggle = document.getElementById('themeToggle');
if (themeToggle) {
    themeToggle.addEventListener('change', (e) => {
        if (e.target.checked) document.body.classList.add('dark-mode');
        else document.body.classList.remove('dark-mode');
    });
}

// Help Page Smart Search Logic
if (window.location.pathname.includes('help.html')) {
    const knowledgeBase = [
        {
            keywords: 'sign signature how to draw pending inbox',
            question: 'How do I sign a document?',
            answer: 'Go to your <b>Inbox</b> tab. You will see a list of documents waiting for you. Click the <b>"Sign Now"</b> button. A signing pad will appear where you can draw your signature using your mouse, trackpad, or touch screen. Once you are happy with it, click <b>Submit</b>.'
        },
        {
            keywords: 'send request upload pdf create new recipient',
            question: 'How do I send a document for signature?',
            answer: 'Navigate to the <b>Dashboard</b> and click the <b>"New Request"</b> button (or "+"). Upload your PDF file. In the "Signers" section, enter the email addresses of the people who need to sign. You can add multiple signers. Finally, click <b>Send Request</b>.'
        },
        {
            keywords: 'delete remove trash cancel document',
            question: 'How do I delete a document?',
            answer: 'Go to your <b>My Documents</b> page. Find the document you want to remove. Click the <b>Trash Icon</b> (Delete button) next to it. Be careful: this action is permanent and cannot be undone. It will remove the document for all parties.'
        },
        {
            keywords: 'legal binding admissible court law compliance',
            question: 'Is this legally binding?',
            answer: 'Yes. Our e-signature tool captures secure digital timestamps, IP addresses, and user identity verification for every action. These audit logs form a legally admissible trail of evidence compliant with major e-signature laws.'
        },
        {
            keywords: 'password reset forgot change login account',
            question: 'How do I reset my password?',
            answer: 'On the Login screen, click the <b>"Forgot Password?"</b> link. Enter your registered email address. We will send you a temporary OTP code. Enter the code along with your new password to restore access to your account.'
        },
        {
            keywords: 'self sign myself own document only me',
            question: 'Can I sign a document myself?',
            answer: 'Yes. When creating a request, check the <b>"I also need to sign"</b> box, or simply add your own email address as one of the signers. You will receive a request in your Inbox just like any other signer.'
        },
        {
            keywords: 'audit log history tracking track status timestamps',
            question: 'How do I track the status of my document?',
            answer: 'In the <b>My Documents</b> list, you can see the status badge (e.g., PENDING, SIGNED). For more details, click the <b>"Audit Log"</b> (Chart Icon) button to see a full timeline of who viewed, signed, or created the document and when.'
        },
        {
            keywords: 'download save pdf copy completed',
            question: 'How do I download a signed copy?',
            answer: 'Once a document is fully signed by all parties, its status changes to <b>SIGNED</b>. A "Download" button (Download Icon) will appear next to it in your dashboard. Click it to save the final PDF to your device.'
        }
    ];

    const searchInput = document.getElementById('faqSearch');
    const searchResults = document.getElementById('searchResults');
    const staticFaqList = document.getElementById('faqList');

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();

            if (query.length === 0) {
                // Show default static list
                if (searchResults) searchResults.style.display = 'none';
                if (staticFaqList) staticFaqList.style.display = 'flex';
                return;
            }

            // Perform Smart Search
            const hits = knowledgeBase.filter(item => {
                // Check if query words appear in keywords or question
                return item.keywords.includes(query) || item.question.toLowerCase().includes(query) || item.answer.toLowerCase().includes(query);
            });

            // Specific scoring could be added here, but simple filter is usually enough for this scale.

            // Display Results
            if (staticFaqList) staticFaqList.style.display = 'none';
            if (searchResults) {
                searchResults.style.display = 'flex';
                searchResults.innerHTML = '';

                if (hits.length === 0) {
                    searchResults.innerHTML = `
                        <div style="text-align: center; padding: 40px; color: var(--text-muted);">
                            <i data-lucide="help-circle" style="width: 48px; height: 48px; margin-bottom: 16px; opacity: 0.5;"></i>
                            <p>No answers found for "${query}". <br>Try different keywords or contact support.</p>
                        </div>
                    `;
                    if (window.lucide) window.lucide.createIcons();
                } else {
                    hits.forEach(hit => {
                        const div = document.createElement('div');
                        div.className = 'faq-item';
                        div.innerHTML = `
                            <div class="faq-question" style="font-weight: 800; color: var(--text-heading); margin-bottom: 8px; font-size: 1.1rem; display: flex; align-items: center; gap: 8px;">
                                <i data-lucide="sparkles" style="width: 16px; color: var(--primary);"></i> ${hit.question}
                            </div>
                            <p style="color: var(--text-body); font-size: 0.95rem; line-height: 1.6;">${hit.answer}</p>
                            <div style="height: 1px; background: var(--border); margin-top: 24px;"></div>
                        `;
                        searchResults.appendChild(div);
                    });
                    if (window.lucide) window.lucide.createIcons();
                }
            }
        });
    }
}

