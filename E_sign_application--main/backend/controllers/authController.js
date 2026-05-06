const User = require('../models/User');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const emailService = require('../services/emailService');

// Helper: Validate Password
const validatePassword = (password) => {
    if (password.length < 6 || password.length > 16) {
        return { valid: false, message: 'Password must be between 6 and 16 characters' };
    }
    if (!/[A-Z]/.test(password)) {
        return { valid: false, message: 'Password must contain at least one uppercase letter' };
    }
    if (!/[0-9]/.test(password)) {
        return { valid: false, message: 'Password must contain at least one number' };
    }
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
        return { valid: false, message: 'Password must contain at least one symbol' };
    }
    return { valid: true };
};

exports.adminCreateUser = async (req, res) => {
    try {
        // Verify admin status
        const currentUser = await User.findByPk(req.user.id);
        if (!currentUser || currentUser.role !== 'ADMIN') {
            return res.status(403).json({ message: 'Forbidden: Only admins can create users.' });
        }

        let { username, email, password, role } = req.body;
        email = email.trim();

        // Validate role - only allow 'USER' or 'ADMIN'
        const finalRole = (role && role.toUpperCase() === 'ADMIN') ? 'ADMIN' : 'USER';

        const existingEmail = await User.findOne({ where: { email } });
        if (existingEmail) {
            return res.status(400).json({ message: 'Email is already registered' });
        }

        const usernameExists = await User.findOne({ where: { username } });
        if (usernameExists) {
            return res.status(400).json({ message: 'Username is already taken' });
        }

        const pwCheck = validatePassword(password);
        if (!pwCheck.valid) {
            return res.status(400).json({ message: pwCheck.message });
        }

        const password_hash = await bcrypt.hash(password, 10);

        await User.create({
            username,
            email,
            password_hash,
            is_verified: true, // Auto-verified since admin created it
            role: finalRole
        });

        res.status(201).json({ message: 'User created successfully!' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error creating user' });
    }
};

exports.login = async (req, res) => {
    try {
        let { email, password } = req.body;
        email = email.trim(); // Sanitize;

        console.log(`[LOGIN ATTEMPT] Email: '${email}'`);

        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            console.log(`[LOGIN FAILED] User not found for email: '${email}'`);
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        if (!user.is_verified) {
            return res.status(403).json({ message: 'Please verify your email before logging in.' });
        }

        console.log(`[LOGIN SUCCESS] User found: ${user.id}`);

        // Check password
        const isMatch = await bcrypt.compare(password, user.password_hash);
        console.log(`[LOGIN CHECK] Password match result: ${isMatch}`);

        if (!isMatch) {
            console.log(`[LOGIN FAILED] Password mismatch for user: ${user.email}`);
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        // Generate token
        const token = jwt.sign({
            id: user.id,
            username: user.username,
            email: user.email
        }, process.env.JWT_SECRET, {
            expiresIn: '24h'
        });

        res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

exports.requestOTP = async (req, res) => {
    try {
        let { email } = req.body;
        email = email.trim();

        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({ message: 'You are not registered' });
        }

        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes from now

        user.reset_otp = otp;
        user.reset_otp_expires = expires;
        await user.save();

        // Send Real Email
        const emailResult = await emailService.sendOTP(email, otp, 'reset');

        if (emailResult.simulated) {
            return res.json({
                message: 'Verification code generated! Since real email is not configured, please check the server terminal for the code.',
                simulated: true
            });
        }

        res.json({ message: 'Verification code sent to your email!' });
    } catch (error) {
        console.error('OTP Request Error:', error);
        res.status(500).json({ message: 'Error generating verification code' });
    }
};

exports.resetPassword = async (req, res) => {
    try {
        let { email, otp, password } = req.body;
        email = email.trim();

        // Validate Password
        const pwCheck = validatePassword(password);
        if (!pwCheck.valid) {
            return res.status(400).json({ message: pwCheck.message });
        }

        // Find user
        const user = await User.findOne({ where: { email } });
        if (!user) {
            return res.status(404).json({ message: 'You are not registered' });
        }

        // Check OTP
        if (user.reset_otp !== otp || new Date() > user.reset_otp_expires) {
            return res.status(400).json({ message: 'Invalid or expired verification code' });
        }

        // Hash new password
        const password_hash = await bcrypt.hash(password, 10);

        // Update user
        user.password_hash = password_hash;
        user.reset_otp = null; // Clear OTP
        user.reset_otp_expires = null;
        await user.save();

        res.json({ message: 'Password reset successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error during password reset' });
    }
};

exports.getProfile = async (req, res) => {
    try {
        const user = await User.findByPk(req.user.id, {
            attributes: ['id', 'username', 'email', 'preferences', 'role']
        });
        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error fetching profile' });
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const { username, password, preferences } = req.body;
        const user = await User.findByPk(req.user.id);

        if (username) user.username = username;
        if (password) {
            const pwCheck = validatePassword(password);
            if (!pwCheck.valid) {
                return res.status(400).json({ message: pwCheck.message });
            }
            user.password_hash = await bcrypt.hash(password, 10);
        }

        if (preferences) {
            // Merge existing preferences with new ones to avoid overwriting missing keys
            user.preferences = { ...user.preferences, ...preferences };
        }

        await user.save();
        res.json({ message: 'Profile updated' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error updating profile' });
    }
};

exports.changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const user = await User.findByPk(req.user.id);

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Verify current password
        const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
        if (!isMatch) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        // Validate new password
        const pwCheck = validatePassword(newPassword);
        if (!pwCheck.valid) {
            return res.status(400).json({ message: pwCheck.message });
        }

        // Hash and save new password
        user.password_hash = await bcrypt.hash(newPassword, 10);
        await user.save();

        res.json({ message: 'Password updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error updating password' });
    }
};
