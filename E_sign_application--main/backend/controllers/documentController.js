const Document = require('../models/Document');
const Signer = require('../models/Signer');
const User = require('../models/User');
const Field = require('../models/Field');
const fs = require('fs');
const path = require('path');
const { PDFDocument, rgb, StandardFonts, degrees } = require('pdf-lib');
const emailService = require('../services/emailService');
const auditService = require('../services/auditService');
const AuditLog = require('../models/AuditLog');
const crypto = require('crypto');
const aiService = require('../services/aiService');
const workflowService = require('../services/workflowService');
const orchestratorService = require('../services/orchestratorService');

// Helper to generate document hash from buffer
const genBufferHash = (buffer) => {
    return crypto.createHash('sha256').update(buffer).digest('hex');
};

// Helper to reliably recover Buffer from Sequelize blob field
const getValidBuffer = (data) => {
    if (!data) return Buffer.alloc(0);
    if (Buffer.isBuffer(data)) return data;
    if (data.data) return Buffer.from(data.data);
    if (typeof data === 'string' && data.includes(',')) {
        const numbers = data.split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n));
        return Buffer.from(numbers);
    }
    return Buffer.from(data);
};

exports.uploadDocument = async (req, res) => {
    try {
        console.log('--- NEW BUFFER UPLOAD ---');
        let { signerEmails, signMyself, expiryDate, signingMode, scheduledAt } = req.body;

        const shouldSignMyself = signMyself === 'true' || signMyself === true;
        let signersList = [];
        if (signerEmails) {
            const list = Array.isArray(signerEmails) ? signerEmails : signerEmails.split(',');
            signersList = list.map(e => e.trim()).filter(e => e !== '');
        }

        if (shouldSignMyself) {
            const userEmail = req.user.email.toLowerCase();
            const alreadyInList = signersList.some(e => e.toLowerCase() === userEmail);
            if (!alreadyInList) {
                signersList.push(req.user.email);
            }
        }

        const isScheduled = scheduledAt && new Date(scheduledAt) > new Date();
        const initialStatus = isScheduled ? 'SCHEDULED' : 'PENDING';

        const newDoc = await Document.create({
            filename: req.file.originalname,
            filepath: 'DATABASE_STORED',
            uploaded_by: req.user.id,
            status: initialStatus,
            automation_status: 'ANALYZING',
            verification_hash: genBufferHash(req.file.buffer),
            expiry_date: expiryDate || null,
            signing_mode: signingMode || 'sequential',
            scheduled_at: isScheduled ? scheduledAt : null,
            file_data: req.file.buffer
        });

        const activeSigners = new Set(signersList.map(e => e.toLowerCase()));
        const finalSignersList = Array.from(activeSigners);

        if (finalSignersList.length > 0) {
            await Promise.all(finalSignersList.map(async (email, index) => {
                await Signer.findOrCreate({
                    where: { document_id: newDoc.id, email: email },
                    defaults: {
                        role: 'SIGNER',
                        signing_order: index + 1,
                        status: 'PENDING',
                        access_token: crypto.randomBytes(32).toString('hex')
                    }
                });
            }));
        }

        await auditService.logEvent(newDoc.id, req.user.id, 'UPLOADED', `Uploaded by ${req.user.username || 'User ' + req.user.id}`);

        if (!isScheduled) {
            exports.runAutomation(newDoc.id, signersList, req.user).catch(err => {
                console.error(`❌ Background Automation Error for Doc ${newDoc.id}:`, err);
            });
        }

        res.status(201).json({
            message: isScheduled ? 'Document scheduled for future send!' : 'Document uploaded and processing started!',
            document: newDoc
        });

    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ message: 'Upload failed: ' + error.message });
    }
};

exports.saveFields = async (req, res) => {
    try {
        const { id } = req.params;
        const { fields, rotation } = req.body;

        const doc = await Document.findByPk(id);
        if (!doc) return res.status(404).json({ message: 'Document not found' });

        // Only owner can prepare the document
        if (doc.uploaded_by !== req.user.id) {
            return res.status(403).json({ message: 'Only the document owner can prepare fields.' });
        }

        // Save rotation
        if (rotation !== undefined) {
            doc.rotation = rotation;
            await doc.save();
        }

        // Delete existing fields for this document if any
        await Field.destroy({ where: { document_id: id } });

        // Create new fields
        const createdFields = await Promise.all(fields.map(f =>
            Field.create({
                document_id: id,
                signer_email: f.signerEmail,
                page_number: f.pageNumber || 1,
                x: f.x,
                y: f.y,
                width: f.width,
                height: f.height,
                field_type: f.fieldType || 'signature', // Support all field types
                sign_method: f.signMethod || 'ANY'
            })
        ));

        await auditService.logEvent(id, req.user.id, 'FIELDS_PREPARED', `Signature placeholders placed for ${fields.length} areas.`);

        // --- TRIGGER AUTOMATION / SEND EMAILS HERE ---
        // Now that fields are prepared, we are ready to send.
        const allSigners = await Signer.findAll({ where: { document_id: id } });

        // If status is still ANALYZING, force it to ACTIVE
        if (doc.automation_status === 'ANALYZING') {
            doc.automation_status = 'ACTIVE';
            await doc.save();
        }

        // Trigger Orchestrator to send invitations (FIRE & FORGET)
        if (allSigners.length > 0) {
            console.log(`🚀 Fields Saved. Triggering Orchestrator for Doc ${id} (Background)`);

            // Run in background to keep UI responsive
            (async () => {
                try {
                    const decision = await orchestratorService.decideNextAction('DOC_READY', doc, allSigners);
                    await exports.handleOrchestratorAction(decision, doc, allSigners);
                } catch (err) {
                    console.error(`❌ Background Orchestrator Error for Doc ${id}:`, err);
                }
            })();
        }

        res.json({ message: 'Fields saved! Invitations are being sent.', fields: createdFields });
    } catch (error) {
        console.error('Save fields error:', error);
        res.status(500).json({ message: 'Failed to save fields: ' + error.message });
    }
};

/**
 * Autonomous Automation Engine (AI Analysis + n8n Workflow)
 */
exports.runAutomation = async (docId, manualSigners, uploader) => {
    try {
        const doc = await Document.findByPk(docId);
        if (!doc) return;

        await auditService.logEvent(docId, uploader.id, 'ANALYSIS_STARTED', 'AI recipient analysis started');

        // 1. AI Analysis (GPT)
        console.log(`🔍 AI Analyzing: ${doc.filename}`);
        const aiResult = await aiService.analyzeDocument(doc.file_data);
        const signersData = aiResult.signers || [];

        // 2. Merge Manual and AI Signers (Case-insensitive, unique)
        const activeSigners = new Set(manualSigners.map(e => e.toLowerCase()));

        signersData.forEach(s => {
            if (s.email && s.email.trim()) {
                activeSigners.add(s.email.toLowerCase().trim());
            }
        });

        const finalSigners = Array.from(activeSigners);

        // 3. Create Signer Entries with Roles and Order (Idempotent)
        const signers = await Promise.all(finalSigners.map(async (email, index) => {
            const aiInfo = signersData.find(s => s.email?.toLowerCase() === email) || {};
            const [signerInstance] = await Signer.findOrCreate({
                where: { document_id: docId, email: email },
                defaults: {
                    role: aiInfo.role || 'SIGNER',
                    signing_order: aiInfo.order || (index + 1),
                    status: 'PENDING',
                    access_token: crypto.randomBytes(32).toString('hex')
                }
            });
            return signerInstance;
        }));

        // 4. Update Document Status
        doc.automation_status = 'ACTIVE';
        await doc.save();

        // 5. Let Orchestrator decide the first action
        // REMOVED: Do NOT send invitations here anymore. 
        // Invitations are now triggered in 'saveFields' or a manual 'send' action.
        console.log(`✅ Automation for Doc ${docId} finished (Signers refined). Waiting for user to Prepare/Send.`);

        /* 
        try {
            if (signers.length > 0) {
                const decision = await orchestratorService.decideNextAction('DOC_READY', doc, signers);
                await exports.handleOrchestratorAction(decision, doc, signers);
            } else {
                console.log(`⚠️ No signers found for Document ${docId}`);
                await auditService.logEvent(docId, uploader.id, 'AGENT_WARNING', 'No recipients detected for this document');
            }
        } catch (orchestratorErr) {
            console.error('❌ Orchestrator Failure in runAutomation:', orchestratorErr);
        }
        */

    } catch (err) {
        console.error('❌ Automation Process Failed:', err);
        const doc = await Document.findByPk(docId);
        if (doc) {
            doc.automation_status = 'ERROR';
            await doc.save();
        }
    }
};

exports.getSentDocuments = async (req, res) => {
    try {
        const docs = await Document.findAll({
            where: { uploaded_by: req.user.id },
            include: [Signer] // Include signer status
        });
        const mappedDocs = docs.map(doc => {
            const docObj = doc.toJSON();
            // Case-insensitive find
            const mySignerEntry = doc.Signers.find(s => s.email.toLowerCase() === req.user.email.toLowerCase());
            if (mySignerEntry) {
                docObj.my_status = mySignerEntry.status;
                docObj.access_token = mySignerEntry.access_token;
            }
            return docObj;
        });
        res.json(mappedDocs);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Fetch failed' });
    }
};

exports.getInboxDocuments = async (req, res) => {
    try {
        console.log('DEBUG: Fetching inbox for email:', req.user.email);
        // Find all Signer entries for this user
        const signerEntries = await Signer.findAll({
            where: { email: req.user.email },
            include: [{
                model: Document,
                include: [
                    { model: User, attributes: ['username', 'email'] },
                    { model: Signer } // Include all signers for metadata
                ]
            }]
        });
        console.log('DEBUG: Found entries:', signerEntries.length);

        // Map to document structure
        const docs = signerEntries.map(entry => {
            const doc = entry.Document.toJSON();
            doc.my_status = entry.status; // Add specific status for this user
            doc.access_token = entry.access_token; // Include token for secure link
            return doc;
        });

        res.json(docs);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Fetch failed' });
    }
};

exports.getDocumentById = async (req, res) => {
    try {
        const { id } = req.params;
        const doc = await Document.findByPk(id, {
            include: [Signer, Field]
        });

        if (!doc) {
            return res.status(404).json({ message: 'Document not found' });
        }

        // Check if user has access
        const hasAccess = doc.uploaded_by === req.user.id ||
            doc.Signers.some(s => s.email.toLowerCase() === req.user.email.toLowerCase());

        if (!hasAccess) {
            return res.status(403).json({ message: 'Access denied' });
        }

        const my_signer = doc.Signers.find(s => s.email.toLowerCase() === req.user.email.toLowerCase());
        const responseData = doc.toJSON();
        if (my_signer) {
            responseData.my_status = my_signer.status;
            responseData.role = my_signer.role;
            responseData.signer_email = my_signer.email; // Needed by Signer page to filter fields
        }

        res.json(responseData);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Fetch failed' });
    }
};


exports.requestSignerOTP = async (req, res) => {
    try {
        const { token } = req.params;
        const signer = await Signer.findOne({ where: { access_token: token } });
        if (!signer) return res.status(404).json({ message: 'Invalid token' });

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        signer.verification_otp = otp;
        signer.verification_otp_expires = expires;
        await signer.save();

        // Send Email (Simulated or Real)
        await emailService.sendOTP(signer.email, otp, 'signing');

        res.json({ message: 'Verification code sent to your email!' });
    } catch (error) {
        console.error('Signer OTP Request Error:', error);
        res.status(500).json({ message: 'Error generating verification code' });
    }
};

exports.verifySignerOTP = async (req, res) => {
    try {
        const { token } = req.params;
        const { otp } = req.body;

        const signer = await Signer.findOne({ where: { access_token: token } });
        if (!signer) return res.status(404).json({ message: 'Invalid token' });

        if (signer.verification_otp !== otp || new Date() > signer.verification_otp_expires) {
            return res.status(400).json({ message: 'Invalid or expired verification code' });
        }

        signer.is_otp_verified = true;
        signer.verification_otp = null;
        signer.verification_otp_expires = null;
        await signer.save();

        res.json({ message: 'Identity verified successfully!' });
    } catch (error) {
        console.error('Signer OTP Verification Error:', error);
        res.status(500).json({ message: 'Error verifying code' });
    }
};

exports.getDocumentByToken = async (req, res) => {
    try {
        const { token } = req.params;
        const signer = await Signer.findOne({
            where: { access_token: token },
            include: [{
                model: Document,
                include: [
                    { model: User, attributes: ['username', 'email'] },
                    { model: Field }
                ]
            }]
        });

        if (!signer) {
            return res.status(404).json({ message: 'Invalid or expired token' });
        }

        // --- OTP Verification Check ---
        if (!signer.is_otp_verified) {
            return res.json({
                needsVerification: true,
                email: signer.email.replace(/(.{2})(.*)(?=@)/, (gp1, gp2, gp3) => {
                    for (let i = 0; i < gp3.length; i++) gp2 += "*"; return gp2;
                })
            });
        }

        const doc = signer.Document.toJSON();
        doc.my_status = signer.status;
        doc.signer_email = signer.email;
        doc.role = signer.role;

        res.json(doc);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Fetch by token failed' });
    }
};

exports.signDocumentByToken = async (req, res) => {
    try {
        const { token } = req.params;
        const bodySize = req.body ? JSON.stringify(req.body).length : 0;
        const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        console.log(`[${timestamp}] 🚀 Incoming Sign Request for token ${token}. Body size: ${bodySize} chars.`);
        const { signatureImage, x, y, width, height, signatureMethod } = req.body;

        const signerRecord = await Signer.findOne({
            where: { access_token: token },
            include: [Document]
        });

        if (!signerRecord) {
            return res.status(404).json({ message: 'Invalid or expired token' });
        }

        if (!signerRecord.is_otp_verified) {
            return res.status(403).json({ message: 'Please verify your identity via OTP before signing.' });
        }

        if (signerRecord.status === 'SIGNED') {
            return res.status(400).json({ message: 'This document has already been signed using this link.' });
        }

        const doc = signerRecord.Document;

        // Role Validation: Only SIGNER and SENDER can sign
        const allowedRoles = ['SIGNER', 'SENDER'];
        if (!allowedRoles.includes(signerRecord.role)) {
            return res.status(403).json({
                message: `Access denied: Your current role is ${signerRecord.role}. Only designated signers can sign this document.`
            });
        }

        // Expiry Check
        if (doc.expiry_date && new Date() > new Date(doc.expiry_date)) {
            return res.status(403).json({ message: 'Document has expired and can no longer be signed.' });
        }

        // --- Field Validation ---
        const fields = await Field.findAll({ where: { document_id: doc.id, signer_email: signerRecord.email } });

        // Signature method validation
        const assignedSigField = fields.find(f => (f.field_type === 'signature' || !f.field_type) && f.sign_method && f.sign_method !== 'ANY');
        if (assignedSigField && signatureMethod) {
            if (signatureMethod.toUpperCase() !== assignedSigField.sign_method.toUpperCase()) {
                return res.status(400).json({ message: `Signature method is restricted to ${assignedSigField.sign_method} by the sender.` });
            }
        }

        // Retrieve signature fields from request payload
        const incomingFields = req.body.fieldValues || [];
        // Support legacy payload where x/y is sent directly if no fieldValues
        const signatureInputs = incomingFields.length > 0
            ? incomingFields.filter(f => f.type === 'signature')
            : (req.body.x !== undefined ? [{ x, y, type: 'signature' }] : []);

        if (fields.length > 0 && signatureInputs.length > 0) {
            const assignedSigFields = fields.filter(f => f.field_type === 'signature');

            if (assignedSigFields.length > 0) {
                const margin = 10; // 10% tolerance

                for (const input of signatureInputs) {
                    if (input.x === undefined || input.y === undefined) continue;

                    const matchedField = assignedSigFields.find(f => {
                        return Math.abs(parseFloat(input.x) - f.x) < margin &&
                            Math.abs(parseFloat(input.y) - f.y) < margin;
                    });

                    if (!matchedField) {
                        return res.status(403).json({ message: 'Invalid placement: Please sign inside your assigned placeholder.' });
                    }
                }
            }
        }

        // --- PDF Processing (Same logic as signDocument) ---
        const existingPdfBytes = doc.file_data;
        if (!existingPdfBytes) {
            throw new Error('PDF data missing in database');
        }
        const pdfDoc = await PDFDocument.load(existingPdfBytes);

        // Apply document-level rotation saved during Prepare step
        const pages = pdfDoc.getPages();
        const docRotation = doc.rotation || 0;

        pages.forEach(p => {
            const currentRotation = p.getRotation()?.angle || 0;
            const newRotation = (currentRotation + docRotation) % 360;
            p.setRotation(degrees(newRotation));
        });

        const firstPage = pages[0];
        const { width: pdfPageWidth, height: pdfPageHeight } = firstPage.getSize();

        // Loop through all fields to draw
        const fieldValues = req.body.fieldValues || [];

        // Embed fonts
        const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

        // If legacy payload (no fieldValues), construct single signature field
        if (fieldValues.length === 0 && signatureImage) {
            fieldValues.push({
                type: 'signature',
                value: signatureImage,
                x: x !== undefined ? x : 50,
                y: y !== undefined ? y : 50,
                width: width || 20,
                height: height || 10
            });
        }

        console.log(`🎨 Drawing ${fieldValues.length} fields on PDF`);

        for (const field of fieldValues) {
            let fWidth = field.width !== undefined ? parseFloat(field.width) : 15;
            let fHeight = field.height !== undefined ? parseFloat(field.height) : 5;
            let fX = field.x !== undefined ? parseFloat(field.x) : 50;
            let fY = field.y !== undefined ? parseFloat(field.y) : 50;

            // Percentage conversion
            if (req.body.isRelative) {
                fWidth = (fWidth / 100) * pdfPageWidth;
                fHeight = (fHeight / 100) * pdfPageHeight;
                fX = (fX / 100) * pdfPageWidth;
                fY = (fY / 100) * pdfPageHeight;
            }

            const finalX = fX;
            const finalY = pdfPageHeight - fY - fHeight;

            console.log(`📍 Rendering ${field.type} (Token) - PDF Size: ${pdfPageWidth.toFixed(1)}x${pdfPageHeight.toFixed(1)} | Pct: ${field.x}% , ${field.y}% | Final: ${finalX.toFixed(1)}, ${finalY.toFixed(1)}`);

            if (field.type === 'signature') {
                if (!field.value || !field.value.includes(',')) continue;
                const sigBytes = Buffer.from(field.value.split(',')[1], 'base64');
                const sigImage = field.value.startsWith('data:image/jpeg') ? await pdfDoc.embedJpg(sigBytes) : await pdfDoc.embedPng(sigBytes);

                firstPage.drawImage(sigImage, {
                    x: finalX,
                    y: finalY,
                    width: fWidth,
                    height: fHeight,
                });
            } else {
                // Text, Date, Time
                firstPage.drawText(String(field.value), {
                    x: finalX + 2, // Slight padding
                    y: finalY + (fHeight / 2) - 4, // Center vertically roughly
                    size: 10,
                    font: helveticaFont,
                    color: rgb(0, 0, 0),
                });
            }
        }

        const pdfBytes = await pdfDoc.save({ useObjectStreams: false });

        doc.verification_hash = genBufferHash(pdfBytes);
        doc.file_data = Buffer.from(pdfBytes);
        await doc.save();


        let methodIcon = '✍️';
        let methodText = 'Token-based Signing';
        if (signatureMethod === 'type') { methodIcon = '📝'; methodText = 'Typed Signature (Token)'; }
        else if (signatureMethod === 'upload') { methodIcon = '📤'; methodText = 'Uploaded Image (Token)'; }

        // Format current time for audit log
        const completionTime = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });

        // Log Event (User ID may be null for guest token-based signing)
        await auditService.logEvent(
            doc.id,
            null, // No user ID if they are guest signers
            'SIGNED',
            `Signed by ${signerRecord.email} via secure token using ${methodIcon} ${methodText} at ${completionTime}`
        );

        signerRecord.status = 'SIGNED';
        signerRecord.signed_at = new Date();
        await signerRecord.save();

        // --- Orchestrator Decision ---
        const allSigners = await Signer.findAll({ where: { document_id: doc.id } });
        const decision = await orchestratorService.decideNextAction('SIGNER_COMPLETED', doc, allSigners);
        console.log("🧠 ORCHESTRATOR DECISION (TOKEN):", decision);
        await exports.handleOrchestratorAction(decision, doc, allSigners);

        res.json({ message: 'Document signed successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Token-based signing failed' });
    }
};

exports.getDocumentHistory = async (req, res) => {
    try {
        const { id } = req.params;
        const doc = await Document.findByPk(id);

        if (doc && doc.status === 'PENDING' && doc.expiry_date) {
            const now = new Date();
            const expiry = new Date(doc.expiry_date);

            if (now > expiry) {
                // Check if already logged
                const existingExpiredLog = await AuditLog.findOne({
                    where: { document_id: id, action: 'EXPIRED' }
                });

                if (!existingExpiredLog) {
                    const dateStr = expiry.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
                    const timeStr = expiry.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });

                    await auditService.logEvent(
                        id,
                        null,
                        'EXPIRED',
                        `DOCUMENT EXPIRED: The signing window closed on ${dateStr} at ${timeStr} before completion.`,
                        doc.expiry_date
                    );
                }
            }
        }

        const logs = await AuditLog.findAll({
            where: { document_id: id },
            order: [['created_at', 'ASC']],
            include: [{ model: User, attributes: ['username', 'email'] }]
        });
        console.log(`📜 Fetched ${logs.length} logs for doc ${id}`);
        res.json(logs);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Fetch logs failed' });
    }
};

exports.signDocument = async (req, res) => {
    try {
        const { id } = req.params;
        const bodySize = req.body ? JSON.stringify(req.body).length : 0;
        const timestamp = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        console.log(`[${timestamp}] 🚀 Incoming Sign Request (Auth) for doc ${id}. Body size: ${bodySize} chars.`);
        const { signatureImage, x, y, width, height, signatureMethod } = req.body;

        const doc = await Document.findByPk(id, { include: [Signer] });
        if (!doc) {
            console.error(`❌ Doc ${id} not found in database`);
            return res.status(404).json({ message: 'Document not found' });
        }

        // Expiry Check
        if (doc.expiry_date && new Date() > new Date(doc.expiry_date)) {
            console.error(`❌ Doc ${id} has expired: ${doc.expiry_date}`);
            return res.status(403).json({ message: 'Document has expired and can no longer be signed.' });
        }

        // Find the specific signer record with case-insensitive email check
        const signerRecord = doc.Signers.find(s => s.email.toLowerCase() === req.user.email.toLowerCase());

        if (!signerRecord) {
            console.error(`❌ Signer ${req.user.email} not found for doc ${id}. Available signers: ${doc.Signers.map(s => s.email).join(', ')}`);
            return res.status(403).json({ message: 'Only designated signers can sign this document.' });
        }

        // Role Validation: Only SIGNER and SENDER can sign
        const allowedRoles = ['SIGNER', 'SENDER'];
        if (!allowedRoles.includes(signerRecord.role)) {
            console.error(`❌ User role ${signerRecord.role} not allowed to sign doc ${id}`);
            return res.status(403).json({
                message: `Access denied: Your current role is ${signerRecord.role}. Only designated signers can sign this document.`
            });
        }

        if (signerRecord.status === 'SIGNED') {
            console.warn(`⚠️ User ${req.user.email} already signed doc ${id}`);
            return res.status(400).json({ message: 'You have already signed this document.' });
        }

        // --- Field Validation ---
        const fields = await Field.findAll({ where: { document_id: doc.id, signer_email: signerRecord.email } });

        // Signature method validation
        const assignedSigField = fields.find(f => (f.field_type === 'signature' || !f.field_type) && f.sign_method && f.sign_method !== 'ANY');
        if (assignedSigField && signatureMethod) {
            if (signatureMethod.toUpperCase() !== assignedSigField.sign_method.toUpperCase()) {
                return res.status(400).json({ message: `Signature method is restricted to ${assignedSigField.sign_method} by the sender.` });
            }
        }

        // Retrieve signature fields from request payload
        const incomingFields = req.body.fieldValues || [];
        // Support legacy payload where x/y is sent directly if no fieldValues
        const signatureInputs = incomingFields.length > 0
            ? incomingFields.filter(f => f.type === 'signature')
            : (req.body.x !== undefined ? [{ x, y, type: 'signature' }] : []);

        if (fields.length > 0 && signatureInputs.length > 0) {
            const assignedSigFields = fields.filter(f => f.field_type === 'signature');

            if (assignedSigFields.length > 0) {
                const margin = 10; // 10% tolerance

                for (const input of signatureInputs) {
                    if (input.x === undefined || input.y === undefined) continue;

                    const matchedField = assignedSigFields.find(f => {
                        return Math.abs(parseFloat(input.x) - f.x) < margin &&
                            Math.abs(parseFloat(input.y) - f.y) < margin;
                    });

                    if (!matchedField) {
                        return res.status(403).json({ message: 'Invalid placement: Please sign inside your assigned placeholder.' });
                    }
                }
            }
        }

        // Load existing PDF
        console.log(`📂 Reading PDF from DATABASE`);
        const existingPdfBytes = doc.file_data;
        if (!existingPdfBytes) {
            console.error(`❌ PDF data missing in database for doc ${id}`);
            throw new Error(`PDF data missing in database`);
        }
        console.log(`📄 PDF retrieved from DB (${existingPdfBytes.length} bytes)`);

        const pdfDoc = await PDFDocument.load(existingPdfBytes);
        console.log('✅ PDF loaded into pdf-lib');

        // Apply document-level rotation saved during Prepare step
        const pages = pdfDoc.getPages();
        const docRotation = doc.rotation || 0;
        pages.forEach(p => p.setRotation({ angle: (p.getRotation().angle + docRotation) % 360 }));

        const firstPage = pages[0];
        const { width: pdfPageWidth, height: pdfPageHeight } = firstPage.getSize();

        // Loop through all fields to draw
        const fieldValues = req.body.fieldValues || [];

        // Embed fonts
        const helveticaFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

        // If legacy payload (no fieldValues), construct single signature field
        if (fieldValues.length === 0 && signatureImage) {
            fieldValues.push({
                type: 'signature',
                value: signatureImage,
                x: x !== undefined ? x : 50,
                y: y !== undefined ? y : 50,
                width: width || 20,
                height: height || 10
            });
        }

        console.log(`🎨 Drawing ${fieldValues.length} fields on PDF`);

        for (const field of fieldValues) {
            let fWidth = field.width !== undefined ? parseFloat(field.width) : 15;
            let fHeight = field.height !== undefined ? parseFloat(field.height) : 5;
            let fX = field.x !== undefined ? parseFloat(field.x) : 50;
            let fY = field.y !== undefined ? parseFloat(field.y) : 50;

            // Percentage conversion
            if (req.body.isRelative) {
                fWidth = (fWidth / 100) * pdfPageWidth;
                fHeight = (fHeight / 100) * pdfPageHeight;
                fX = (fX / 100) * pdfPageWidth;
                fY = (fY / 100) * pdfPageHeight;
            }

            const finalX = fX;
            const finalY = pdfPageHeight - fY - fHeight;

            console.log(`📍 Rendering ${field.type} - PDF Size: ${pdfPageWidth.toFixed(1)}x${pdfPageHeight.toFixed(1)} | Pct: ${field.x}% , ${field.y}% | Final: ${finalX.toFixed(1)}, ${finalY.toFixed(1)}`);

            if (field.type === 'signature') {
                if (!field.value || !field.value.includes(',')) continue;
                const sigBytes = Buffer.from(field.value.split(',')[1], 'base64');
                const sigImage = field.value.startsWith('data:image/jpeg') ? await pdfDoc.embedJpg(sigBytes) : await pdfDoc.embedPng(sigBytes);

                firstPage.drawImage(sigImage, {
                    x: finalX,
                    y: finalY,
                    width: fWidth,
                    height: fHeight,
                });
            } else {
                // Text, Date, Time
                firstPage.drawText(String(field.value), {
                    x: finalX + 2, // Slight padding
                    y: finalY + (fHeight / 2) - 4, // Center vertically roughly
                    size: 10,
                    font: helveticaFont,
                    color: rgb(0, 0, 0),
                });
            }
        }

        // Save new PDF
        console.log('💾 Saving PDF to memory...');
        const pdfBytes = await pdfDoc.save({ useObjectStreams: false });

        // Update Document record directly in memory
        doc.verification_hash = genBufferHash(pdfBytes);
        doc.file_data = Buffer.from(pdfBytes);
        await doc.save();
        console.log('✅ Document record updated in DB with new signature');

        // Update Signer Status
        signerRecord.status = 'SIGNED';
        signerRecord.signed_at = new Date();
        await signerRecord.save();
        // 📧 Send signed PDF to signer + HR immediately
        try {
            const hrUser = await User.findByPk(doc.uploaded_by);

            const recipients = new Set();

            // Current signer
            recipients.add(signerRecord.email.toLowerCase().trim());

            // HR / uploader
            if (hrUser && hrUser.email) {
                recipients.add(hrUser.email.toLowerCase().trim());
            }

            console.log(`📧 Sending signed PDF (instant) to: ${Array.from(recipients).join(', ')}`);

            const pdfBuffer = getValidBuffer(doc.file_data);

            // Wait for emails to send to avoid dropping them on process exit
            const emailPromises = Array.from(recipients).map(email =>
                emailService.sendCompletionEmail(email, pdfBuffer, doc.filename)
            );
            await Promise.all(emailPromises);

        } catch (err) {
            console.error('❌ Error sending instant signed PDF:', err);
        }
        // Format completion time for audit log
        const completionTime = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });

        // Log the signing event
        let methodIcon = '✍️';
        let methodText = 'Manual Signing';
        if (signatureMethod === 'type') { methodIcon = '📝'; methodText = 'Typed Signature'; }
        else if (signatureMethod === 'upload') { methodIcon = '📤'; methodText = 'Uploaded Image'; }

        await auditService.logEvent(
            id,
            req.user.id,
            'SIGNED',
            `Signed by ${req.user.email} using ${methodIcon} ${methodText} at ${completionTime}`
        );

        console.log(`✅ Signer record for ${req.user.email} updated to SIGNED`);

        // --- Orchestrator Decision ---
        console.log('🤖 Invoking Orchestrator...');
        const allSigners = await Signer.findAll({ where: { document_id: id } });
        try {
            const decision = await orchestratorService.decideNextAction('SIGNER_COMPLETED', doc, allSigners);
            console.log('🧠 ORCHESTRATOR DECISION (AUTH):', decision);
            await exports.handleOrchestratorAction(decision, doc, allSigners);
            console.log('✅ Orchestrator action completed');
        } catch (orchestratorErr) {
            console.error('❌ Orchestrator Failure in signDocument:', orchestratorErr);
        }

        res.json({ message: 'Document signed' });
    } catch (error) {
        console.error('💥 CRITICAL SIGNING ERROR:', error);
        res.status(500).json({ message: 'Signing failed: ' + error.message });
    }
};

exports.deleteDocument = async (req, res) => {
    try {
        const { id } = req.params;
        const doc = await Document.findByPk(id);

        if (!doc) {
            return res.status(404).json({ message: 'Document not found' });
        }

        // If user is owner, delete the whole document and all records
        if (doc.uploaded_by === req.user.id) {
            console.log(`🗑️ Owner ${req.user.email} is deleting document ${id}`);

            // Explicitly delete dependents
            await Signer.destroy({ where: { document_id: id } });
            await AuditLog.destroy({ where: { document_id: id } });
            await doc.destroy();

            return res.json({ message: 'Document and all associated records deleted successfully from DB' });
        }

        // If user is NOT owner, check if they are a signer
        const signerEntry = await Signer.findOne({
            where: { document_id: id, email: req.user.email }
        });

        if (signerEntry) {
            // Log the removal
            await auditService.logEvent(id, req.user.id, 'REMOVED', `Signer ${req.user.email} removed the document from their inbox`);

            // Just delete the signer entry so it disappears from their inbox
            await signerEntry.destroy();
            return res.json({ message: 'Document removed from your inbox' });
        }

        return res.status(403).json({ message: 'Access denied: You are not authorized to delete or remove this document' });

    } catch (error) {
        console.error('CRITICAL ERROR DURING DELETION:', error);
        res.status(500).json({ message: 'Deletion failed: ' + error.message });
    }
};

exports.downloadDocument = async (req, res) => {
    try {
        const { id } = req.params;
        const doc = await Document.findByPk(id, {
            include: [Signer]
        });

        if (!doc) {
            return res.status(404).json({ message: 'Document not found' });
        }

        // Check if document is SIGNED (unless the user is the owner/uploader)
        const isOwner = doc.uploaded_by === req.user.id;
        if (doc.status !== 'SIGNED' && !isOwner) {
            return res.status(403).json({ message: 'Document can only be downloaded by recipients after it is fully signed.' });
        }

        // Check if user has access (Owner or Signer)
        const hasAccess = doc.uploaded_by === req.user.id ||
            doc.Signers.some(s => s.email === req.user.email);

        if (!hasAccess) {
            return res.status(403).json({ message: 'Access denied: You are not authorized to download this document' });
        }

        // Check if data exists
        if (!doc.file_data) {
            return res.status(404).json({ message: 'Document data not found in database' });
        }

        // Log the download
        await auditService.logEvent(doc.id, req.user.id, 'DOWNLOADED', `Document downloaded by ${req.user.email}`);

        // Robustly ensure we have a Buffer (handles both raw buffers and Sequelize BLOB objects)
        const pdfBuffer = Buffer.isBuffer(doc.file_data) ? doc.file_data :
            (doc.file_data && doc.file_data.data ? Buffer.from(doc.file_data.data) : Buffer.from(doc.file_data || ''));

        // Send the buffer as a file
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(doc.filename)}"`);
        res.setHeader('Content-Length', pdfBuffer.length);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(pdfBuffer);

    } catch (error) {
        console.error('Error during download:', error);
        res.status(500).json({ message: 'Download failed' });
    }
};

/**
 * Executes the actions decided by the Orchestrator Agent
 */
exports.handleOrchestratorAction = async (decision, doc, signers) => {
    try {
        const { action, target, message } = decision;
        console.log(`🤖 System Action: ${action} for Doc: ${doc.id}`);

        switch (action) {
            case 'SEND_INVITATION':
            case 'NOTIFY_NEXT_SIGNER':
                console.log(`🎯 System target for notification: ${target}`);

                let targets = [];
                if (target === 'ALL_PENDING') {
                    targets = signers.filter(s => s.status === 'PENDING');
                } else {
                    const single = signers.find(s => s.email.toLowerCase().trim() === target.toLowerCase().trim());
                    if (single) targets.push(single);
                }

                if (targets.length > 0) {
                    const appUrl = process.env.FRONTEND_URL || `http://localhost:5173`;

                    // Use Promise.all for truly parallel processing!
                    await Promise.all(targets.map(async (signer) => {
                        const signLink = `${appUrl}/signer?token=${signer.access_token}&id=${doc.id}`;
                        console.log(`📧 Attempting to send email to ${signer.email} | Link: ${signLink}`);

                        const emailResult = await emailService.sendInvitationEmail(signer.email, signLink);

                        if (emailResult.success) {
                            console.log(`✅ AI System: Notification sent to ${signer.email}`);
                            await auditService.logEvent(doc.id, null, 'NOTIFIED', `System sent invitation to ${signer.email} (${signer.role})`);
                        } else {
                            console.error(`❌ AI System: Notification failed for ${signer.email} - ${emailResult.error}`);
                            await auditService.logEvent(doc.id, null, 'AGENT_ERROR', `System failed to send email to ${signer.email}: ${emailResult.error}`);
                        }

                        await workflowService.triggerWorkflow('SIGNER_NOTIFIED', { docId: doc.id, email: signer.email, link: signLink });
                    }));
                } else {
                    console.warn(`⚠️ System target signer not found: ${target}. Avaialble: ${signers.map(s => s.email).join(', ')}`);
                    await auditService.logEvent(doc.id, null, 'AGENT_ERROR', `System targeted unknown signer: ${target}`);
                }
                break;

            case 'LOCK_DOCUMENT':
            case 'COMPLETE_WORKFLOW':
                doc.status = 'SIGNED';
                doc.automation_status = 'COMPLETED';
                await doc.save();
                await workflowService.triggerWorkflow('DOC_COMPLETED', { docId: doc.id });
                await auditService.logEvent(doc.id, null, 'COMPLETED', 'System locked the document as completed and sending final copies.');

                // --- SEND FINAL PDF TO ALL RECIPIENTS ---
                try {
                    const owner = await User.findByPk(doc.uploaded_by);
                    const allSigners = await Signer.findAll({ where: { document_id: doc.id } });
                    const recipients = new Set();
                    if (owner && owner.email) recipients.add(owner.email.toLowerCase().trim());
                    allSigners.forEach(s => recipients.add(s.email.toLowerCase().trim()));

                    console.log(`📧 Sending final signed PDF to ${recipients.size} recipients for Doc ${doc.id}`);

                    const pdfBuffer = getValidBuffer(doc.file_data);

                    // Await all emails to ensure they are sent before the process/request terminates
                    const emailPromises = Array.from(recipients).map(async (email) => {
                        console.log(`📡 Triggering final email for: ${email}`);
                        const res = await emailService.sendCompletionEmail(email, pdfBuffer, doc.filename);
                        console.log(`📨 Email to ${email} result:`, res);
                        return res;
                    });

                    await Promise.all(emailPromises);
                } catch (err) {
                    console.error(`❌ Error sending completion emails for Doc ${doc.id}:`, err);
                }
                break;

            case 'MARK_EXPIRED':
                doc.automation_status = 'EXPIRED';
                await doc.save();
                await auditService.logEvent(doc.id, null, 'AGENT_EXPIRED', 'System marked the document as expired.');
                break;

            case 'NO_ACTION':
                console.log('🤖 System decided no action is needed.');
                break;

            default:
                console.warn(`⚠️ Unknown Orchestrator action: ${action}`);
        }
    } catch (err) {
        console.error('Failed to execute Orchestrator action:', err);
    }
};

exports.resendNotification = async (req, res) => {
    try {
        const { id } = req.params;
        const doc = await Document.findByPk(id);
        if (!doc) return res.status(404).json({ message: 'Document not found' });

        const signers = await Signer.findAll({ where: { document_id: id } });

        const sortedSigners = signers.sort((a, b) => a.signing_order - b.signing_order);
        const nextSigner = sortedSigners.find(s => s.status === 'PENDING');

        if (!nextSigner) {
            return res.status(400).json({ message: 'No pending signers found for this document' });
        }

        const appUrl = process.env.FRONTEND_URL || `http://localhost:5173`;
        const signLink = `${appUrl}/signer?token=${nextSigner.access_token}&id=${id}`;

        console.log(`📡 Manual resend triggered for ${nextSigner.email}`);
        const result = await emailService.sendInvitationEmail(nextSigner.email, signLink);

        if (result.success) {
            await auditService.logEvent(id, req.user.id, 'RESENT_INVITATION', `Manually resent invitation to ${nextSigner.email}`);
            res.json({ message: 'Invitation resent successfully' });
        } else if (result.simulated) {
            console.warn(`⚠️ Invitation to ${nextSigner.email} was SIMULATED due to: ${result.error}`);
            res.status(200).json({
                message: 'Invitation SIMULATED (check server terminal). Real email failed.',
                error: result.error,
                simulated: true
            });
        } else {
            console.error('Email resend failed:', result.error);
            res.status(500).json({ message: 'Failed to send email', error: result.error });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.viewDocument = async (req, res) => {
    try {
        const { id } = req.params;
        const userEmail = req.user?.email;
        const userId = req.user?.id;

        console.log(`[VIEW_DOC] Request for ID: ${id} by User: ${userEmail} (ID: ${userId})`);

        const doc = await Document.findByPk(id, { include: [Signer] });
        if (!doc) {
            console.error(`[VIEW_DOC] Document ${id} not found in database`);
            return res.status(404).send('Document not found');
        }

        // Case-insensitive access check with robust ID comparison
        const userEmailLower = userEmail?.toLowerCase();
        const isOwner = String(doc.uploaded_by) === String(userId);
        const isSigner = doc.Signers && doc.Signers.some(s => s.email?.toLowerCase() === userEmailLower);

        console.log(`[VIEW_DOC] Access Check - isOwner: ${isOwner}, isSigner: ${isSigner}`);

        if (!isOwner && !isSigner) {
            console.error(`[VIEW_DOC] Access DENIED for User: ${userEmail} on Doc: ${id}`);
            return res.status(403).send('Forbidden: Access denied');
        }

        if (!doc.file_data) {
            console.error(`[VIEW_DOC] Document ${id} exists but binary data (file_data) is MISSING`);
            return res.status(404).send('Document data missing');
        }

        // Robustly ensure we have a Buffer
        let pdfBuffer;
        if (Buffer.isBuffer(doc.file_data)) {
            pdfBuffer = doc.file_data;
        } else if (doc.file_data && doc.file_data.data) {
            pdfBuffer = Buffer.from(doc.file_data.data);
        } else if (typeof doc.file_data === 'string' && doc.file_data.includes(',')) {
            // AUTO-RECOVERY: Handle "37,80,68..." string format
            console.log(`[VIEW_DOC] Auto-Recovering corrupted string-format PDF for ID: ${id}`);
            const numbers = doc.file_data.split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n));
            pdfBuffer = Buffer.from(numbers);
        } else {
            pdfBuffer = Buffer.from(doc.file_data || '');
        }

        // Sanity Check: Standard PDF header is %PDF-
        let header = pdfBuffer.slice(0, 5).toString();
        if (!header.startsWith('%PDF') && pdfBuffer.toString().includes(',')) {
            console.log(`[VIEW_DOC] Secondary Recovery attempt for ID: ${id}`);
            const numbers = pdfBuffer.toString().split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n));
            pdfBuffer = Buffer.from(numbers);
            header = pdfBuffer.slice(0, 5).toString();
        }

        const isActuallyPDF = header.startsWith('%PDF');
        console.log(`[VIEW_DOC] Data Summary - Size: ${pdfBuffer.length} bytes, Header: "${header}", Valid: ${isActuallyPDF}`);

        if (!isActuallyPDF && pdfBuffer.length > 0) {
            console.warn(`[VIEW_DOC] WARNING: Sending binary data that does not start with %PDF header`);
        }

        res.type('application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.filename)}"`);
        res.send(pdfBuffer);
    } catch (err) {
        console.error('[VIEW_DOC] CRITICAL ERROR:', err);
        res.status(500).send('Server error');
    }
};

exports.viewPublicDocument = async (req, res) => {
    try {
        const { token } = req.params;
        const signer = await Signer.findOne({
            where: { access_token: token },
            include: [Document]
        });

        if (!signer) {
            console.error(`[VIEW_PUBLIC] Invalid token: ${token}`);
            return res.status(404).send('Invalid token');
        }

        const doc = signer.Document;
        if (!doc || !doc.file_data) {
            console.error(`[VIEW_PUBLIC] Document data missing for token: ${token}`);
            return res.status(404).send('Document data missing');
        }

        // Robustly ensure we have a Buffer
        let pdfBuffer;
        if (Buffer.isBuffer(doc.file_data)) {
            pdfBuffer = doc.file_data;
        } else if (doc.file_data && doc.file_data.data) {
            pdfBuffer = Buffer.from(doc.file_data.data);
        } else if (typeof doc.file_data === 'string' && doc.file_data.includes(',')) {
            const numbers = doc.file_data.split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n));
            pdfBuffer = Buffer.from(numbers);
        } else {
            pdfBuffer = Buffer.from(doc.file_data || '');
        }

        // Secondary string check inside Buffer
        let header = pdfBuffer.slice(0, 5).toString();
        if (!header.startsWith('%PDF')) {
            const strValue = pdfBuffer.toString();
            if (strValue.includes(',')) {
                const numbers = strValue.split(',').map(n => parseInt(n.trim(), 10)).filter(n => !isNaN(n));
                pdfBuffer = Buffer.from(numbers);
                header = pdfBuffer.slice(0, 5).toString();
            }
        }

        const isActuallyPDF = header.startsWith('%PDF');
        console.log(`[VIEW_PUBLIC] Token: ${token}, Size: ${pdfBuffer.length} bytes, Header: "${header}", Valid: ${isActuallyPDF}`);

        res.type('application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.filename || 'document.pdf')}"`);
        res.send(pdfBuffer);
    } catch (err) {
        console.error('[VIEW_PUBLIC] CRITICAL ERROR:', err);
        res.status(500).send('Server error');
    }
};

exports.addSigner = async (req, res) => {
    try {
        const { id } = req.params;
        const { email } = req.body;

        const doc = await Document.findByPk(id);
        if (!doc) return res.status(404).json({ message: 'Document not found' });

        if (doc.uploaded_by !== req.user.id) {
            return res.status(403).json({ message: 'Only the document owner can add signers.' });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Check if signer already exists
        const existingSigner = await Signer.findOne({ where: { document_id: id, email: normalizedEmail } });
        if (existingSigner) {
            return res.status(400).json({ message: 'This signer is already added to the document.' });
        }

        // Get max signing order
        const maxOrder = await Signer.max('signing_order', { where: { document_id: id } }) || 0;

        const newSigner = await Signer.create({
            document_id: id,
            email: normalizedEmail,
            role: 'SIGNER',
            signing_order: maxOrder + 1,
            status: 'PENDING',
            access_token: crypto.randomBytes(32).toString('hex')
        });

        await auditService.logEvent(id, req.user.id, 'SIGNER_ADDED', `New signer added: ${normalizedEmail}`);

        res.status(201).json({ message: 'Signer added successfully!', signer: newSigner });
    } catch (error) {
        console.error('Add signer error:', error);
        res.status(500).json({ message: 'Failed to add signer: ' + error.message });
    }
};
exports.removeSigner = async (req, res) => {
    try {
        const { id, signerId } = req.params;

        const doc = await Document.findByPk(id);
        if (!doc) return res.status(404).json({ message: 'Document not found' });

        if (doc.uploaded_by !== req.user.id) {
            return res.status(403).json({ message: 'Only the document owner can remove signers.' });
        }

        const signer = await Signer.findByPk(signerId);
        if (!signer) return res.status(404).json({ message: 'Signer not found' });

        if (signer.document_id != id) {
            return res.status(400).json({ message: 'Signer does not belong to this document.' });
        }

        // Optional: Check if already signed
        if (signer.status === 'SIGNED') {
            return res.status(400).json({ message: 'Cannot remove a signer who has already signed.' });
        }

        const emailToRemove = signer.email;

        // Delete the signer
        await signer.destroy();

        // Also delete any fields assigned to this signer email for this document
        await Field.destroy({
            where: {
                document_id: id,
                signer_email: emailToRemove
            }
        });

        await auditService.logEvent(id, req.user.id, 'SIGNER_REMOVED', `Signer removed: ${emailToRemove}`);

        res.json({ message: 'Signer and associated fields removed successfully.' });
    } catch (error) {
        console.error('Remove signer error:', error);
        res.status(500).json({ message: 'Failed to remove signer: ' + error.message });
    }
};
