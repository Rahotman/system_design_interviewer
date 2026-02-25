import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Layout, Send, ClipboardList, Info, AlertTriangle, Loader2, Edit3, Monitor } from 'lucide-react';
import mermaid from 'mermaid';

const QUESTIONS = [
  { id: 1, title: 'Design WhatsApp', scenario: 'Build a real-time messaging system that handles millions of users, supports status updates, and ensures message delivery.' },
  { id: 2, title: 'Design TinyURL', scenario: 'Create a URL shortening service like bit.ly. Needs to be highly available and handle massive read traffic.' },
  { id: 3, title: 'Design Uber', scenario: 'Design a ride-sharing system that matches riders with drivers in real-time based on location.' },
  { id: 4, title: 'Design Netflix', scenario: 'Build a video streaming platform that handles huge data volume and ensures smooth playback across different network speeds.' }
];

const API_URL = 'http://localhost:5000/api/chat';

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

function App() {
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeView, setActiveView] = useState('chat'); // 'chat' or 'whiteboard'
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const startInterview = (q) => {
    setActiveQuestion(q);
    setIsInterviewStarted(true);
    setMessages([
      {
        role: 'ai',
        content: `Hello! I'm your interviewer today. I'd like you to ${q.title.toLowerCase()}. \n\n${q.scenario}\n\nHow would you like to start? Any clarifying questions?`
      }
    ]);
    setError(null);
  };

  const handleSend = async () => {
    if (!inputValue.trim() || isLoading) return;

    const userMessage = { role: 'user', content: inputValue };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInputValue('');
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages,
          current_question: activeQuestion.title,
          scenario: activeQuestion.scenario
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to get response from AI');
      }

      setMessages(prev => [...prev, { role: 'ai', content: data.content }]);
    } catch (err) {
      console.error('API Error:', err);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-container">
      <aside className="sidebar">
        <h2><ClipboardList size={24} /> Question Bank</h2>
        <div className="question-list">
          {QUESTIONS.map(q => (
            <button
              key={q.id}
              className={`question-item ${activeQuestion?.id === q.id ? 'active' : ''}`}
              onClick={() => startInterview(q)}
            >
              {q.title}
            </button>
          ))}
        </div>

        <div style={{ marginTop: 'auto', color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
          <p><Info size={12} /> Tip: Use Mermaid syntax to draw diagrams!</p>
        </div>
      </aside>

      <main className="chat-container">
        <header className="chat-header">
          <h1>{activeQuestion ? `Mock Interview: ${activeQuestion.title}` : 'Select a Problem to Start'}</h1>

          {isInterviewStarted && (
            <div className="view-toggle">
              <button
                className={`toggle-btn ${activeView === 'chat' ? 'active' : ''}`}
                onClick={() => setActiveView('chat')}
              >
                <MessageSquare size={16} /> Chat
              </button>
              <button
                className={`toggle-btn ${activeView === 'whiteboard' ? 'active' : ''}`}
                onClick={() => setActiveView('whiteboard')}
              >
                <Edit3 size={16} /> Whiteboard
              </button>
            </div>
          )}
        </header>

        <div className="main-content-area">
          {activeView === 'chat' ? (
            <div className="messages-area">
              {!isInterviewStarted && (
                <div style={{ textAlign: 'center', marginTop: '4rem' }}>
                  <Layout size={64} color="var(--border)" />
                  <p style={{ marginTop: '1rem', color: 'var(--text-secondary)' }}>
                    Select a question from the sidebar to begin your mock interview.
                  </p>
                </div>
              )}

              {messages.map((m, i) => (
                <div key={i} className={`message ${m.role}`}>
                  {m.content.split('\n').map((line, idx) => (
                    <p key={idx}>{line}</p>
                  ))}

                  {m.content.includes('```mermaid') && (
                    <Mermaid chart={m.content.split('```mermaid')[1].split('```')[0]} />
                  )}
                  {m.role === 'user' && (m.content.includes('graph ') || m.content.includes('sequenceDiagram')) && (
                    <Mermaid chart={m.content} />
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="message ai" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Loader2 className="animate-spin" size={16} />
                  <span>Interviewer is thinking...</span>
                </div>
              )}

              {error && (
                <div className="message ai" style={{ borderColor: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--danger)' }}>
                    <AlertTriangle size={18} />
                    <strong>Error:</strong>
                  </div>
                  <p style={{ marginTop: '0.5rem' }}>{error}</p>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          ) : (
            <div className="whiteboard-area" style={{ flex: 1, height: '100%', border: 'none' }}>
              <iframe
                src="https://embed.diagrams.net/?embed=1&ui=min&spin=1&proto=json"
                style={{ width: '100%', height: '100%', border: 'none' }}
                title="Whiteboard"
              />
            </div>
          )}
        </div>

        {isInterviewStarted && activeView === 'chat' && (
          <div className="input-area">
            <input
              type="text"
              className="chat-input"
              placeholder={isLoading ? "Please wait..." : "Ask clarifying questions or describe your design..."}
              value={inputValue}
              disabled={isLoading}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleSend()}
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
