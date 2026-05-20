import React, { useState, useEffect, useRef } from 'react';
import {
  Send, AlertTriangle, Loader2, Edit3, MessageSquare,
  MonitorPlay, ClipboardList, Scale, Zap, Brain, ChevronLeft,
  Info, Bug, Code2, Layers, Server, Building2
} from 'lucide-react';
import mermaid from 'mermaid';
import { CATEGORIES, QUESTIONS } from './data/questions';

const API_URL = 'http://localhost:5001/api/chat';

const ICON_MAP = {
  MonitorPlay, ClipboardList, AlertTriangle, Scale, Zap, Brain, Bug, Code2, Layers, Server, Building2,
};

const MODE_LABELS = {
  interview:  { badge: 'Mock Interview', color: '#38bdf8' },
  qa:         { badge: 'Concepts',       color: '#a78bfa' },
  qbank:      { badge: 'Practice',       color: '#94a3b8' },
  debugging:  { badge: 'Debugging',      color: '#f87171' },
  ai:         { badge: 'AI/LLM',         color: '#fbbf24' },
};

const OPENING_MESSAGES = {
  interview: (q) =>
    `Welcome to your mock interview! Today's problem: **${q.title}**.\n\n${q.scenario}\n\nBefore jumping in — what clarifying questions do you have about requirements or scale?`,

  qa: (q) =>
    `Here's your system design concept question:\n\n**${q.title}**\n\n${q.scenario}\n\nTake a moment and share your answer. I'll evaluate your understanding, fill in any gaps, and ask follow-up questions to test depth.`,

  qbank: (q) =>
    `Let's practice this question:\n\n**${q.title}**\n\n${q.scenario}\n\nGive me your best answer — approach it as if you're in a real interview. I'll then give you detailed feedback and the complete model answer.`,
};

const Mermaid = ({ chart }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && chart) {
      ref.current.removeAttribute('data-processed');
      mermaid.initialize({ startOnLoad: true, theme: 'dark' });
      mermaid.contentLoaded();
    }
  }, [chart]);
  return <div className="mermaid" ref={ref}>{chart}</div>;
};

function renderMessage(content) {
  // Bold **text**
  const parts = content.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function App() {
  const [activeCategory, setActiveCategory] = useState(null);
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeView, setActiveView] = useState('chat');
  const messagesEndRef = useRef(null);
  const iframeRef = useRef(null);
  const pendingExportRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const handleIframeMessage = (evt) => {
      if (evt.origin !== 'https://embed.diagrams.net') return;
      try {
        const data = JSON.parse(evt.data);
        if (data.event === 'export' && pendingExportRef.current) {
          pendingExportRef.current(data.data);
          pendingExportRef.current = null;
        }
      } catch (e) { /* not a diagrams.net message */ }
    };
    window.addEventListener('message', handleIframeMessage);
    return () => window.removeEventListener('message', handleIframeMessage);
  }, []);

  const startSession = (cat, q) => {
    setActiveCategory(cat);
    setActiveQuestion(q);
    setIsInterviewStarted(true);
    setActiveView('chat');
    setError(null);
    const openingFn = OPENING_MESSAGES[cat.mode] || OPENING_MESSAGES.interview;
    setMessages([{ role: 'ai', content: openingFn(q) }]);
  };

  const resetToHome = () => {
    setActiveCategory(null);
    setActiveQuestion(null);
    setIsInterviewStarted(false);
    setMessages([]);
    setInputValue('');
    setError(null);
  };

  const resetToCategory = () => {
    setActiveQuestion(null);
    setIsInterviewStarted(false);
    setMessages([]);
    setInputValue('');
    setError(null);
  };

  const getDiagramImage = () => new Promise((resolve) => {
    if (!iframeRef.current) return resolve(null);
    pendingExportRef.current = resolve;
    iframeRef.current.contentWindow.postMessage(JSON.stringify({ action: 'export', format: 'png', spin: 1 }), '*');
    setTimeout(() => {
      if (pendingExportRef.current === resolve) { pendingExportRef.current = null; resolve(null); }
    }, 2000);
  });

  const handleSend = async () => {
    if (!inputValue.trim() || isLoading) return;
    const currentInput = inputValue;
    const userMessage = { role: 'user', content: currentInput };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInputValue('');
    setIsLoading(true);
    setError(null);

    let diagramImage = null;
    if (isInterviewStarted) diagramImage = await getDiagramImage();

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages,
          current_question: activeQuestion.title,
          scenario: activeQuestion.scenario,
          image: diagramImage,
          mode: activeCategory.mode,
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to get response from AI');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let aiContent = '';
      setMessages(prev => [...prev, { role: 'ai', content: '' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        for (const line of chunk.split('\n')) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.text) {
                aiContent += data.text;
                setMessages(prev => {
                  const next = [...prev];
                  next[next.length - 1] = { role: 'ai', content: aiContent };
                  return next;
                });
              } else if (data.error) throw new Error(data.error);
            } catch (e) { /* ignore parse errors */ }
          }
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // ── Screens ────────────────────────────────────────────────────────────────

  // Home: category grid
  if (!activeCategory) {
    return (
      <div className="home-screen">
        <div className="home-hero">
          <h1 className="home-title">System Design <span className="gradient-text">Arena</span></h1>
          <p className="home-subtitle">Choose a mode to start practicing real-world system design</p>
        </div>
        <div className="category-grid">
          {CATEGORIES.map(cat => {
            const Icon = ICON_MAP[cat.icon] || Brain;
            return (
              <button
                key={cat.id}
                className="category-card"
                style={{ '--cat-color': cat.color }}
                onClick={() => setActiveCategory(cat)}
              >
                <div className="cat-icon-wrap" style={{ background: `${cat.color}20`, border: `1px solid ${cat.color}40` }}>
                  <Icon size={28} color={cat.color} />
                </div>
                <h3 className="cat-title">{cat.label}</h3>
                <p className="cat-desc">{cat.description}</p>
                <div className="cat-count">{QUESTIONS[cat.id]?.length || 0} questions</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Question picker for selected category
  if (activeCategory && !activeQuestion) {
    const Icon = ICON_MAP[activeCategory.icon] || Brain;
    const qs = QUESTIONS[activeCategory.id] || [];
    return (
      <div className="picker-screen">
        <div className="picker-header">
          <button className="back-btn" onClick={resetToHome}>
            <ChevronLeft size={18} /> All Modes
          </button>
          <div className="picker-title-row">
            <Icon size={24} color={activeCategory.color} />
            <h2 style={{ color: activeCategory.color }}>{activeCategory.label}</h2>
          </div>
          <p className="picker-subtitle">{activeCategory.description}</p>
        </div>
        <div className="question-grid">
          {qs.map((q, i) => (
            <button
              key={q.id}
              className="question-card"
              style={{ '--cat-color': activeCategory.color }}
              onClick={() => startSession(activeCategory, q)}
            >
              <span className="q-number" style={{ color: activeCategory.color }}>{String(i + 1).padStart(2, '0')}</span>
              <div className="q-body">
                <h4 className="q-title">{q.title}</h4>
                <p className="q-scenario">{q.scenario.slice(0, 100)}…</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Chat / Whiteboard session
  const modeInfo = MODE_LABELS[activeCategory.mode] || MODE_LABELS.interview;
  return (
    <div className="app-container">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-top">
          <button className="back-btn small" onClick={resetToCategory}>
            <ChevronLeft size={16} /> Back
          </button>
          <div className="sidebar-mode-badge" style={{ background: `${modeInfo.color}20`, color: modeInfo.color, border: `1px solid ${modeInfo.color}40` }}>
            {modeInfo.badge}
          </div>
        </div>
        <h3 className="sidebar-section-title">Questions</h3>
        <div className="question-list">
          {(QUESTIONS[activeCategory.id] || []).map(q => (
            <button
              key={q.id}
              className={`question-item ${activeQuestion?.id === q.id ? 'active' : ''}`}
              style={{ '--cat-color': activeCategory.color }}
              onClick={() => startSession(activeCategory, q)}
            >
              {q.title}
            </button>
          ))}
        </div>
        <div className="sidebar-tip">
          <Info size={12} /> Diagrams on the whiteboard are visible to the AI!
        </div>
      </aside>

      {/* Main */}
      <main className="chat-container">
        <header className="chat-header">
          <div className="header-left">
            <h1 className="header-title">{activeQuestion.title}</h1>
            <span className="header-badge" style={{ background: `${modeInfo.color}20`, color: modeInfo.color }}>
              {modeInfo.badge}
            </span>
          </div>
          {isInterviewStarted && (
            <div className="view-toggle">
              <button className={`toggle-btn ${activeView === 'chat' ? 'active' : ''}`} onClick={() => setActiveView('chat')}>
                <MessageSquare size={15} /> Chat
              </button>
              <button className={`toggle-btn ${activeView === 'whiteboard' ? 'active' : ''}`} onClick={() => setActiveView('whiteboard')}>
                <Edit3 size={15} /> Whiteboard
              </button>
            </div>
          )}
        </header>

        <div className="main-content-area">
          {activeView === 'chat' ? (
            <div className="messages-area">
              {messages.map((m, i) => (
                <div key={i} className={`message ${m.role}`}>
                  {m.content.split('\n').map((line, idx) => (
                    <p key={idx}>{renderMessage(line)}</p>
                  ))}
                  {m.content.includes('```mermaid') && (
                    <Mermaid chart={m.content.split('```mermaid')[1].split('```')[0]} />
                  )}
                </div>
              ))}
              {isLoading && (messages.length === 0 || messages[messages.length - 1].role !== 'ai' || !messages[messages.length - 1].content) && (
                <div className="message ai">
                  <div className="typing-dots">
                    <div className="typing-dot" /><div className="typing-dot" /><div className="typing-dot" />
                  </div>
                </div>
              )}
              {error && (
                <div className="message ai error-msg">
                  <div className="error-header"><AlertTriangle size={16} /><strong>Error</strong></div>
                  <p>{error}</p>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          ) : (
            <div className="whiteboard-area">
              <iframe
                ref={iframeRef}
                src="https://embed.diagrams.net/?embed=1&ui=min&spin=1&proto=json"
                style={{ width: '100%', height: '100%', border: 'none' }}
                title="Whiteboard"
              />
            </div>
          )}
        </div>

        {isInterviewStarted && activeView === 'chat' && (
          <div className="input-area">
            <textarea
              className="chat-input"
              placeholder={isLoading ? 'Please wait…' : 'Type your response… (Shift+Enter for newline)'}
              value={inputValue}
              disabled={isLoading}
              rows={1}
              onChange={(e) => {
                setInputValue(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
              }}
            />
            <button className="send-button" onClick={handleSend} disabled={isLoading || !inputValue.trim()}>
              {isLoading ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
