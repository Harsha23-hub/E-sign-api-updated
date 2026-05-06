const Document = require("../models/Document");
const Signer = require("../models/Signer");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const genBufferHash = (buffer) => {
    return crypto.createHash("sha256").update(buffer).digest("hex");
};

exports.createRequest = async (req, res) => {
    try {
        const { document, fileName, signers } = req.body;

        // 🔐 Security check
        const secret_key = req.headers["x-api-key"];
        if (secret_key !== process.env.HR_SECRET) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }

        if (!document || !fileName || !signers || signers.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields"
            });
        }

        // 📄 Convert base64 → buffer
        const buffer = Buffer.from(document, "base64");

        // 🧾 Create Document (same as your upload logic)
        const newDoc = await Document.create({
            filename: fileName,
            filepath: "DATABASE_STORED",
            uploaded_by: null, // ❗ no user (external system)
            status: "PENDING",
            automation_status: "ACTIVE",
            verification_hash: genBufferHash(buffer),
            file_data: buffer,
            source: "HR_PORTAL" // 🔥 important
        });

        // 👥 Create Signers
        await Promise.all(signers.map(async (signer, index) => {
            await Signer.create({
                document_id: newDoc.id,
                email: signer.email.toLowerCase(),
                role: "SIGNER",
                signing_order: index + 1,
                status: "PENDING",
                access_token: crypto.randomBytes(32).toString("hex")
            });
        }));

        const User = require("../models/User");
        let adminUser = await User.findOne({ where: { role: 'ADMIN' } });
        if (!adminUser) {
            adminUser = await User.findOne(); // Fallback
        }

        // Update the document to belong to the admin user so Prepare.jsx works
        newDoc.uploaded_by = adminUser ? adminUser.id : null;
        await newDoc.save();

        // 🔐 Generate secure user token
        const token = jwt.sign(
            { id: adminUser.id, email: adminUser.email },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );

        const redirectUrl = `${process.env.FRONTEND_URL}/autologin?jwt=${token}&docId=${newDoc.id}`;

        return res.json({
            success: true,
            requestId: newDoc.id,
            redirectUrl
        });

    } catch (error) {
        console.error("External Create Request Error:", error);
        res.status(500).json({
            success: false,
            message: "Server Error"
        });
    }
};