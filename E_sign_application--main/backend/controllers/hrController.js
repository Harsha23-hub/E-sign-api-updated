const Document = require('../models/Document');
const Signer = require('../models/Signer');
const User = require('../models/User');
const crypto = require('crypto');
const emailService = require('../services/emailService');
const auditService = require('../services/auditService');
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

exports.sendForSignature = async (req, res) => {
    try {
        const { employee_email, employee_id, document_type } = req.body;

        // 1. Validation
        if (!employee_email || !employee_id || !document_type) {
            return res.status(400).json({
                error: 'Missing required data',
                message: 'employee_email, employee_id, and document_type are required.'
            });
        }

        console.log(`📑 HR Request: Sending ${document_type} to ${employee_email}`);

        // 2. Find or Create User
        let user = await User.findOne({ where: { email: employee_email } });

        if (!user) {
            const hashedPassword = await bcrypt.hash("ExternalLogin123", 10);

            user = await User.create({
                username: employee_id,
                email: employee_email,
                password_hash: hashedPassword,
                is_verified: true,
                role: "USER"
            });
        }

        const uploaderId = user.id;

        // 3. Create Document
        const newDoc = await Document.create({
            filename: `${document_type}.pdf`,
            filepath: 'HR_PORTAL_TRIGGERED',
            uploaded_by: uploaderId,
            status: 'PENDING',
            automation_status: 'ACTIVE',
            verification_hash: crypto.randomBytes(32).toString('hex'),
            file_data: Buffer.from('%PDF-1.4\n%...')
        });

        // 4. Create Signer (for signing page)
        const accessToken = crypto.randomBytes(32).toString('hex');

        await Signer.create({
            document_id: newDoc.id,
            email: employee_email.toLowerCase(),
            role: 'SIGNER',
            signing_order: 1,
            status: 'PENDING',
            access_token: accessToken
        });

        // 5. Create JWT (for login)
        const jwtToken = jwt.sign(
            { id: user.id, email: user.email },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );

        // 6. Audit
        await auditService.logEvent(
            newDoc.id,
            uploaderId,
            'HR_TRIGGERED',
            `Triggered by HR for ${employee_email}`
        );

        // ✅ 7. FINAL RESPONSE (FIXED)
        res.status(200).json({
            status: 'success',
            tracking_id: newDoc.id,
            redirect_url: `${process.env.FRONTEND_URL}/autologin?jwt=${jwtToken}&accessToken=${accessToken}&docId=${newDoc.id}&email=${employee_email}`
        });

    } catch (error) {
        console.error('❌ HR API Error:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
};