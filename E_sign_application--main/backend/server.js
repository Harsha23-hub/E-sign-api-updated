const express = require('express');
require('dotenv').config();
process.env.TZ = 'Asia/Kolkata';
const sequelize = require('./config/database');
const cors = require('cors');
const path = require('path');
const jwt = require("jsonwebtoken");
const app = express();
const PORT = process.env.PORT || 3000;
const bcrypt = require("bcrypt");
const User = require("./models/User");
const { Op } = require("sequelize");

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(path.join(__dirname, '../frontend/dist'))); // Serve React build
app.use('/public', express.static('public')); // Keep legacy public available

// Database Connection and Sync
// Using alter: false to prevent 'Too many keys' error during dev restarts
sequelize.sync({ alter: true })
    .then(() => {
        console.log('Database connected and tables synced.');
    })
    .catch(err => {
        console.error('Error connecting to database:', err);
    });

// Basic Route (Redirected to React)
// Using static middleware for React build handles this now

// Import Routes
const authRoutes = require('./routes/authRoutes');
const documentRoutes = require('./routes/documentRoutes');
const signatureRoutes = require('./routes/signatureRoutes');
const hrRoutes = require('./routes/hrRoutes');
const externalRoutes = require('./routes/externalRoutes');

// Ensure models are loaded
require('./models/User');
require('./models/Document');
require('./models/Signer');
require('./models/AuditLog');
require('./models/UserSignature');

app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/signatures', signatureRoutes);
app.use('/api/v1', hrRoutes);
app.use('/api/external', externalRoutes);

app.post("/api/external-login", async (req, res) => {
    try {
        const { secret_key, user_id, name, email } = req.body;
        console.log("Postman secret_key =", secret_key);
        console.log("Loaded HR_SECRET =", process.env.HR_SECRET);
        // Validate HR Portal secret key
        if (secret_key !== process.env.HR_SECRET) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized"
            });
        }

        // Validate required fields
        if (!user_id || !name || !email) {
            return res.status(400).json({
                success: false,
                message: "Missing fields"
            });
        }

        const { Op } = require("sequelize");

        let user = await User.findOne({
            where: {
                [Op.or]: [
                    { email: email },
                    { username: user_id }
                ]
            }
        });

        // JIT Provisioning
        if (!user) {

            const hashedPassword = await bcrypt.hash("ExternalLogin123", 10);

            user = await User.create({
                username: user_id,
                email: email,
                password_hash: hashedPassword,
                is_verified: true,
                role: "USER"
            });
        }
        // Generate token
        const token = jwt.sign(
            {
                id: user.id,
                email: user.email
            },
            process.env.JWT_SECRET,
            { expiresIn: "10m" }
        );

        res.json({
            success: true,
            redirect_url: `${process.env.FRONTEND_URL}/autologin?jwt=${token}`
        });

    } catch (error) {
        console.error("External Login Error:", error);
        res.status(500).json({
            success: false,
            message: "Server Error"
        });
    }
});
// SPA Catch-all (must be after API routes)
app.use((req, res, next) => {
    // If it's an API route, let it pass through to the next handlers
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
        return next();
    }
    // For all other GET requests, serve the React index.html
    res.sendFile(path.join(__dirname, '../frontend/dist/index.html'), (err) => {
        if (err) {
            res.status(404).send("Frontend build not found. If you are running in development mode, please access the frontend via http://localhost:5173");
        }
    });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`# Server Configuration
TZ=Asia/Kolkata
PORT=5000 http://localhost:${PORT}`);

    // Start automated scheduler
    const { startScheduler } = require('./services/schedulerService');
    startScheduler(); // Checks every minute by default
    console.log(`Also accessible via your IP address on port ${PORT}`);
    console.log(`Example: http://192.168.1.x:${PORT}`);
    console.log(`✅ SERVER RESTARTED AT ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} - INCLUDES FIXES`);
});
