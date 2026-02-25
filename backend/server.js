const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');
const path = require('path');

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(useExpressJson = express.json());

// Initialize Gemini API
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Helper to read the interviewer prompt
const getSystemPrompt = () => {
    try {
        return fs.readFileSync(path.join(__dirname, '../interviewer_prompt.md'), 'utf-8');
    } catch (error) {
        console.error('Error reading prompt:', error);
        return "You are a professional system design interviewer.";
    }
};

app.post('/api/chat', async (req, res) => {
    try {
        const { messages, current_question, scenario } = req.body;

        if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'YOUR_API_KEY_HERE') {
            return res.status(400).json({
                error: "Gemini API key not configured. Please add your key to backend/.env"
            });
        }

        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        const systemPrompt = getSystemPrompt();
        const context = `
The user is currently being interviewed for: ${current_question}
Scenario: ${scenario}

Interviewer Guidelines:
${systemPrompt}
`;

        const chat = model.startChat({
            history: messages.slice(0, -1).map(msg => ({
                role: msg.role === 'ai' ? 'model' : 'user',
                parts: [{ text: msg.content }],
            })),
            generationConfig: {
                maxOutputTokens: 1000,
            },
        });

        // Add the system context to the user's latest message if it's the first message
        // or keep it as invisible context for the model.
        // For simplicity, we'll prefix the first message with context or use a system-like instruction.
        const lastMessage = messages[messages.length - 1].content;
        const result = await chat.sendMessage([
            { text: messages.length === 1 ? `${context}\n\nStart the interview now: ${lastMessage}` : lastMessage }
        ]);
        const response = await result.response;
        const text = response.text();

        res.json({ content: text });
    } catch (error) {
        console.error('Chat error:', error);
        res.status(500).json({ error: "Failed to communicate with AI model. Check your API key and connection." });
    }
});

app.listen(port, () => {
    console.log(`Backend server running at http://localhost:${port}`);
});
