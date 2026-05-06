const { Op } = require('sequelize');
const Document = require('../models/Document');
const Signer = require('../models/Signer');
const documentController = require('../controllers/documentController');
const auditService = require('./auditService');

async function checkScheduledDocuments() {
    try {
        const now = new Date();

        // Find documents that are SCHEDULED and whose time has come
        const docs = await Document.findAll({
            where: {
                status: 'SCHEDULED',
                scheduled_at: {
                    [Op.lte]: now
                }
            },
            include: [Signer]
        });

        if (docs.length > 0) {
            console.log(`⏰ Scheduler: Found ${docs.length} documents to activate.`);
        }

        for (const doc of docs) {
            try {
                console.log(`Processing scheduled document ID: ${doc.id}`);

                // Update status to PENDING
                doc.status = 'PENDING';
                await doc.save();

                await auditService.logEvent(doc.id, doc.uploaded_by, 'ACTIVATED', 'Scheduled document is now active');

                // Extract signers emails for runAutomation
                const signersList = doc.Signers.map(s => s.email);

                // We need the user object for runAutomation. 
                // Since this is background, we might need a mock or just the id.
                // However, runAutomation in documentController uses user.id and user.email.
                // Let's create a minimal user object.
                const mockUser = { id: doc.uploaded_by, email: 'system@scheduler.local' };

                // Run automation
                await documentController.runAutomation(doc.id, signersList, mockUser);

                console.log(`✅ Document ${doc.id} activated successfully.`);
            } catch (err) {
                console.error(`❌ Failed to activate document ${doc.id}:`, err.message);
            }
        }
    } catch (error) {
        console.error('❌ Scheduler Error:', error.message);
    }
}

// Start the scheduler
function startScheduler(intervalMs = 60000) { // Default 1 minute
    console.log(`🚀 Scheduler service started (Interval: ${intervalMs}ms)`);
    setInterval(checkScheduledDocuments, intervalMs);
}

module.exports = { startScheduler };
