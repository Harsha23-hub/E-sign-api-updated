const { OpenAI } = require('openai');
const fs = require('fs');
const { PDFParse } = require('pdf-parse');
require('dotenv').config();

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

/**
 * Analyzes a PDF document buffer to extract signer details.
 * @param {Buffer} dataBuffer - Buffer of the PDF file.
 * @returns {Promise<Object>} - Extracted signer info and document metadata.
 */
exports.analyzeDocument = async (dataBuffer) => {
    try {
        const parser = new PDFParse({ data: dataBuffer });
        const textResult = await parser.getText();
        const text = textResult.text;

        if (!text || text.trim().length === 0) {
            throw new Error('Could not extract text from PDF');
        }

        const prompt = `
            Analyze the following text from a PDF document and extract the list of signers.
            For each signer, identify their:
            1. Full Name (if available)
            2. Email Address
            3. Role (SENDER, SIGNER, or REVIEWER)
            4. Signing Order (1, 2, 3...)

            Document Text:
            """
            ${text.substring(0, 5000)}
            """

            Format the response as a valid JSON object with a key "signers" containing an array of signer objects.
            Example:
            {
                "signers": [
                    { "name": "John Doe", "email": "john@example.com", "role": "SIGNER", "order": 1 },
                    { "name": "Jane Smith", "email": "jane@example.com", "role": "REVIEWER", "order": 2 }
                ]
            }
        `;

        const response = await openai.chat.completions.create({
            model: "gpt-4o",
            messages: [
                { role: "system", content: "You are an expert legal document analyst." },
                { role: "user", content: prompt }
            ],
            response_format: { type: "json_object" }
        });

        const result = JSON.parse(response.choices[0].message.content);
        return result;

    } catch (error) {
        console.error('AI Analysis Error:', error);
        return { signers: [], error: error.message };
    }
};
