const nodemailer = require('nodemailer');
const path = require('path');
require('dotenv').config();

// Use explicit SMTP settings for cloud server compatibility
// Falls back to Gmail service shortcut if HOST is not set
const transporterConfig = process.env.EMAIL_HOST
    ? {
        host: process.env.EMAIL_HOST,
        port: parseInt(process.env.EMAIL_PORT) || 465,
        secure: process.env.EMAIL_SECURE === 'true',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        },
        tls: {
            rejectUnauthorized: false // Allow self-signed certs on some servers
        }
    }
    : {
        service: process.env.EMAIL_SERVICE || 'gmail',
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS
        }
    };

console.log(`📧 Email config: ${process.env.EMAIL_HOST ? 'SMTP (' + process.env.EMAIL_HOST + ':' + process.env.EMAIL_PORT + ')' : 'Service (' + (process.env.EMAIL_SERVICE || 'gmail') + ')'} | User: ${process.env.EMAIL_USER || 'NOT SET'}`);

const transporter = nodemailer.createTransport(transporterConfig);

// Verify SMTP connection on startup
transporter.verify()
    .then(() => console.log('✅ SMTP connection verified successfully'))
    .catch(err => console.error('❌ SMTP connection failed:', err.message));

exports.sendOTP = async (to, otp, purpose = 'reset') => {
    // Check if configuration is set
    if (!process.env.EMAIL_USER ||
        process.env.EMAIL_USER.includes('your-email') ||
        !process.env.EMAIL_PASS ||
        process.env.EMAIL_PASS.includes('your-16-digit')) {
        console.log('\n📧 [SIMULATION] EMAIL SENT TO:', to);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`🔑 YOUR VERIFICATION CODE IS: ${otp}`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        return { success: true, simulated: true };
    }

    const subject = purpose === 'signing' ? 'Document Signing Verification' : 
                    purpose === 'registration' ? 'Account Verification Code' : 'Your Verification Code';
    
    const message = purpose === 'signing' 
        ? 'This is your OTP for document signing. Please use the verification code below to verify your identity:'
        : purpose === 'registration'
        ? 'Thank you for joining our E-Sign Tool. Please use the verification code below to complete your registration:'
        : 'You requested a password reset. Please use the verification code below to proceed:';

    const mailOptions = {
        from: `"E-Sign Tool" <${process.env.EMAIL_USER}>`,
        to: to,
        subject: subject,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <img src="cid:logo" alt="E-Sign Tool Logo" style="max-height: 60px;">
                </div>
                <p>Hello,</p>
                <p>${message}</p>
                <div style="background: #f4f4f4; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; color: #333; margin: 20px 0;">
                    ${otp}
                </div>
                <p>This code will expire in 10 minutes.</p>
                <p>If you didn't request this, please ignore this email.</p>
                <hr style="border: none; border-top: 1px solid #eee;">
                <p style="font-size: 12px; color: #888; text-align: center;">Secure E-Signature Tool Portfolio</p>
            </div>
        `
    };

    mailOptions.attachments = [
        {
            filename: 'logo.png',
            path: path.join(__dirname, '../public/images/logo.png'),
            cid: 'logo'
        }
    ];

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Real email sent to: ${to}`);
        return { success: true, simulated: false };
    } catch (error) {
        console.error('❌ Nodemailer Error:', error.message);
        console.log('\n⚠️ FALLBACK: COULD NOT SEND REAL EMAIL');
        console.log('📧 [SIMULATION] EMAIL SENT TO:', to);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`🔑 YOUR VERIFICATION CODE IS: ${otp}`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        return { success: false, simulated: true, error: error.message };
    }
};

exports.sendInvitationEmail = async (to, signLink) => {
    // Check if configuration is set
    if (!process.env.EMAIL_USER ||
        process.env.EMAIL_USER.includes('your-email') ||
        !process.env.EMAIL_PASS ||
        process.env.EMAIL_PASS.includes('your-16-digit')) {
        console.log('\n📧 [SIMULATION] INVITATION SENT TO:', to);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`🔗 SIGNING LINK: ${signLink}`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        return { success: true, simulated: true };
    }

    const mailOptions = {
        from: `"E-Sign Tool" <${process.env.EMAIL_USER}>`,
        to: to,
        subject: 'Signature Request: You have a document to sign',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <img src="cid:logo" alt="E-Sign Tool Logo" style="max-height: 60px;">
                </div>
                <p>Hello,</p>
                <p>You have been requested to sign a document.</p>
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${signLink}" style="background-color: #007bff; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">View and Sign Document</a>
                </div>
                <p>Or copy and paste this link: <br> ${signLink}</p>
                <hr style="border: none; border-top: 1px solid #eee;">
                <p style="font-size: 12px; color: #888; text-align: center;">Secure E-Signature Tool Portfolio</p>
            </div>
        `
    };

    mailOptions.attachments = [
        {
            filename: 'logo.png',
            path: path.join(__dirname, '../public/images/logo.png'),
            cid: 'logo'
        }
    ];

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Real invitation email sent to: ${to}`);
        return { success: true, simulated: false };
    } catch (error) {
        console.error('❌ Nodemailer Error for', to, ':', error.message);
        console.log('\n⚠️ FALLBACK: COULD NOT SEND REAL INVITATION EMAIL');
        console.log('📧 [SIMULATION] INVITATION SENT TO:', to);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`🔗 SIGNING LINK: ${signLink}`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        // Return success: false but flag it as simulated so the caller knows
        return { success: false, simulated: true, error: error.message };
    }
};

exports.sendCompletionEmail = async (to, fileContent, filename) => {
    // Check if configuration is set
    if (!process.env.EMAIL_USER ||
        process.env.EMAIL_USER.includes('your-email') ||
        !process.env.EMAIL_PASS ||
        process.env.EMAIL_PASS.includes('your-16-digit')) {
        console.log('\n📧 [SIMULATION] COMPLETION EMAIL SENT TO:', to);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`📎 ATTACHED FILE: ${filename} (DATABASE_STORED)`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        return { success: true, simulated: true };
    }

    const mailOptions = {
        from: `"E-Sign Tool" <${process.env.EMAIL_USER}>`,
        to: to,
        subject: `Completed: ${filename} is fully signed`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <img src="cid:logo" alt="E-Sign Tool Logo" style="max-height: 60px;">
                </div>
                <p>Hello,</p>
                <p>Great news! The document <strong>${filename}</strong> has been signed successfully.</p>
                <p>A copy of the completed document is attached to this email for your records.</p>
                <hr style="border: none; border-top: 1px solid #eee;">
                <p style="font-size: 12px; color: #888; text-align: center;">Secure E-Signature Tool Portfolio</p>
            </div>
        `,
        attachments: [
            {
                filename: filename,
                content: fileContent // Buffer from database
            },
            {
                filename: 'logo.png',
                path: path.join(__dirname, '../public/images/logo.png'),
                cid: 'logo'
            }
        ]
    };

    try {
        await transporter.sendMail(mailOptions);
        console.log(`✅ Real completion email sent to: ${to}`);
        return { success: true, simulated: false };
    } catch (error) {
        console.error('❌ Nodemailer Error for', to, ':', error.message);
        console.log('\n⚠️ FALLBACK: COULD NOT SEND REAL COMPLETION EMAIL');
        console.log('📧 [SIMULATION] COMPLETION EMAIL SENT TO:', to);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`📎 ATTACHED FILE: ${filename} (DATABASE_STORED)`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
        return { success: false, simulated: true, error: error.message };
    }
};
