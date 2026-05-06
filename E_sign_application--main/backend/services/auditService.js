exports.logEvent = async (documentId, userId, action, details = null, createdAt = null) => {
    try {
        const AuditLog = require('../models/AuditLog');
        const logData = {
            document_id: documentId,
            user_id: userId,
            action: action,
            details: details
        };
        if (createdAt) logData.createdAt = createdAt;

        await AuditLog.create(logData);
    } catch (error) {
        console.error('Failed to create audit log:', error);
    }
};
