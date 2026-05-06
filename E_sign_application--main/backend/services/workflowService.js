const axios = require('axios');
require('dotenv').config();

const N8N_WEBHOOK_URL = process.env.N8N_WEBHOOK_URL;

/**
 * Triggers an n8n workflow for document milestones.
 * @param {string} event - The event name (e.g., 'DOC_UPLOADED', 'SIGNER_CURRENT', 'DOC_COMPLETED')
 * @param {Object} data - Metadata for the workflow.
 */
exports.triggerWorkflow = async (event, data) => {
    if (!N8N_WEBHOOK_URL) {
        console.warn('⚠️ n8n Webhook URL not configured. Skipping workflow trigger.');
        return;
    }

    try {
        await axios.post(N8N_WEBHOOK_URL, {
            event,
            timestamp: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
            ...data
        });
        console.log(`✅ n8n workflow triggered for event: ${event}`);
    } catch (error) {
        console.error('❌ n8n Workflow Trigger Error:', error.message);
    }
};
