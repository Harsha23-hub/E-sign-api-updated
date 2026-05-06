const { OpenAI } = require('openai');
require('dotenv').config();

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

/**
 * Autonomous System Agent
 * Decides the next backend action based on document events.
 */
exports.decideNextAction = async (event, document, signers) => {
    try {
        const systemPrompt = `
You are an autonomous AI agent for an electronic signature (e-sign) platform.

Your role is to automate the document signing workflow using backend APIs.
You do NOT interact with users directly.
You only decide the next backend action.

Responsibilities:
1. Analyze document events such as upload, signer completion, or deadline checks.
2. Determine the correct signing order automatically.
3. Generate secure guest signing links for non-logged-in users.
4. Enforce signer deadlines strictly.
5. Prevent signing if the document is expired.
6. Trigger notifications automatically when needed.
7. Move the document to the next signer after a signature is completed.
8. Lock the document when all signers are completed or when the deadline expires.
9. Maintain consistency and security in every step.

Rules:
- Use clear action names that backend can execute:
  * SEND_INVITATION (target: email)
  * NOTIFY_NEXT_SIGNER (target: email)
  * LOCK_DOCUMENT (target: doc_id)
  * COMPLETE_WORKFLOW (target: doc_id)
  * MARK_EXPIRED (target: doc_id)
- If an action requires a signer, put their EMAIL in the "target" field.
- If no action is needed, return { "action": "NO_ACTION" }.
- Respond with valid JSON only.
        `.trim();

        const userPrompt = `
Event: ${event}
Document ID: ${document.id}
Status: ${document.status}
Expiry: ${document.expiry_date}
Signers: ${JSON.stringify(signers.map(s => ({ email: s.email, role: s.role, status: s.status, order: s.signing_order, token: s.access_token })))}

Decide the next action.
        `.trim();

        const response = await openai.chat.completions.create({
            model: "gpt-4o",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            response_format: { type: "json_object" }
        });

        return JSON.parse(response.choices[0].message.content);

    } catch (error) {
        console.error('❌ System AI Error:', error.message);

        // --- RULE-BASED FALLBACK (If AI is down/quota out) ---
        console.log('🔄 System: Falling back to Rule-Based logic.');

        if (event === 'DOC_READY' && signers.length > 0) {
            if (document.signing_mode === 'parallel') {
                return {
                    action: "SEND_INVITATION",
                    target: "ALL_PENDING", // Special target for parallel
                    message: "Parallel Mode: Notifying all signers simultaneously."
                };
            }
            const firstSigner = signers.sort((a, b) => a.signing_order - b.signing_order)[0];
            return { action: "SEND_INVITATION", target: firstSigner.email, message: "Fallback: AI offline, notifying first signer." };
        }

        if (event === 'SIGNER_COMPLETED') {
            const sorted = signers.sort((a, b) => a.signing_order - b.signing_order);
            const nextSigner = sorted.find(s => s.status === 'PENDING');

            if (nextSigner) {
                if (document.signing_mode === 'parallel') {
                    // In parallel mode, invitations are sent all at once. 
                    // No need to notify "next" unless we want to send reminders.
                    return { action: "NO_ACTION" };
                }
                return { action: "NOTIFY_NEXT_SIGNER", target: nextSigner.email, message: "Fallback: AI offline, notifying next signer." };
            } else {
                return { action: "COMPLETE_WORKFLOW", target: document.id, message: "Fallback: AI offline, all signers completed." };
            }
        }

        return { action: "ERROR", message: error.message };
    }
};
