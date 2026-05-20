const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const fs = require('fs');
const path = require('path');

dotenv.config({ override: true });

const app = express();
const port = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

const getSystemPrompt = () => {
    try {
        return fs.readFileSync(path.join(__dirname, '../interviewer_prompt.md'), 'utf-8');
    } catch (error) {
        console.error('Error reading prompt:', error);
        return "You are a professional system design interviewer.";
    }
};

const MODE_PROMPTS = {
    interview: (q, scenario, basePrompt) => `
You are conducting a full end-to-end system design mock interview for: "${q}"
Problem scenario: ${scenario}

${basePrompt}

This is a FULL INTERVIEW MODE. Follow the 4-phase interview structure (Clarification → High-Level Design → Deep Dive → Feedback). Act as a senior interviewer at FAANG.`,

    qa: (q, scenario) => `
You are a senior distributed systems engineer testing a candidate's knowledge of: "${q}"
Concept: ${scenario}

In CONCEPTS mode: your goal is to assess depth of understanding — NOT to design a system. Ask the candidate to explain the concept. After they answer, probe deeper with 1-2 follow-up questions (e.g. "What happens if N=3 and one node is partitioned?" or "How does this behave under high write load?"). Then give a structured evaluation: what they got right, what was missing, and the complete model answer with examples. Use numbered lists and bold key terms for clarity.`,

    qbank: (q, scenario) => `
You are an expert technical interviewer and mentor evaluating a candidate's answer to: "${q}"
Question context: ${scenario}

In PRACTICE mode: the candidate has just given you their answer. Your job is to:
1. Acknowledge what they got right (be specific).
2. Identify 1-3 concrete gaps or misconceptions.
3. Provide the complete, structured model answer with examples, numbers, and real-world references (e.g. "This is how Stripe handles it…", "Netflix uses this pattern because…").
4. Ask one probing follow-up question to push their thinking further.

Keep responses structured with headers. Be direct and educational — not just conversational. This covers all practice topics: failure analysis, tradeoffs, performance, debugging, AI/LLM systems, Java, and Angular.`,
};

app.post('/api/chat', async (req, res) => {
    try {
        const { messages, current_question, scenario, image, mode } = req.body;

        const apiKey = process.env.GEMINI_API_KEY?.trim();

        if (!apiKey || apiKey === 'YOUR_API_KEY_HERE') {
            return res.status(400).json({
                error: "Gemini API key not configured. Please add your key to backend/.env"
            });
        }

        const basePrompt = getSystemPrompt();
        const modeKey = mode || 'interview';
        const promptFn = MODE_PROMPTS[modeKey] || MODE_PROMPTS.interview;
        const context = promptFn(current_question, scenario, basePrompt);

        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
            systemInstruction: context
        });

        const history = [];
        messages.slice(0, -1).forEach(m => {
            const role = m.role === 'ai' ? 'model' : 'user';
            if (history.length % 2 === 0) {
                if (role === 'user') history.push({ role: 'user', parts: [{ text: m.content }] });
            } else {
                if (role === 'model') history.push({ role: 'model', parts: [{ text: m.content }] });
            }
        });

        console.log(`[${modeKey}] Sending chat with ${history.length} history messages for: ${current_question}`);

        const chat = model.startChat({
            history,
            generationConfig: { maxOutputTokens: 1500 },
        });

        const lastMessage = messages[messages.length - 1].content;
        const messageParts = [lastMessage];

        if (image) {
            messageParts.push({
                inlineData: {
                    data: image.split(',')[1] || image,
                    mimeType: "image/png"
                }
            });
        }

        const result = await chat.sendMessageStream(messageParts);

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');

        let fullText = "";
        for await (const chunk of result.stream) {
            const chunkText = chunk.text();
            fullText += chunkText;
            res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
        }

        console.log(`Stream finished. Total length: ${fullText.length}`);
        res.end();
    } catch (error) {
        console.error('Chat error:', error);
        if (!res.headersSent) {
            res.status(500).json({
                error: error.message || "Failed to communicate with AI model."
            });
        } else {
            res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
            res.end();
        }
    }
});

app.listen(port, () => {
    console.log(`Backend server running at http://localhost:${port}`);
});
