require('dotenv').config();

const apiKeyAuth = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    const validApiKey = process.env.HR_PORTAL_API_KEY;

    if (!apiKey || apiKey !== validApiKey) {
        return res.status(401).json({ message: 'Unauthorized: Invalid or missing API Key' });
    }

    next();
};

module.exports = apiKeyAuth;
