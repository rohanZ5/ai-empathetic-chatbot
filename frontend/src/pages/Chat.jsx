import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/useAuth';
import {
  Send,
  Plus,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import api from '../api/axios';
import EmotionTags from '../components/EmotionTags';
import CrisisBanner from '../components/CrisisBanner';
import './Chat.css';

const Chat = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [crisisActive, setCrisisActive] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    fetchSessions();
  }, [user]);

  useEffect(() => {
    fetchHistory(currentSessionId);
  }, [currentSessionId]);

  const fetchSessions = async () => {
    try {
      const response = await api.get('/chats/sessions');
      setSessions(response.data);

      if (!currentSessionId && response.data.length > 0) {
        setCurrentSessionId(response.data[0]._id);
      } else if (!currentSessionId && response.data.length === 0) {
        startNewChat();
      }
    } catch (error) {
      console.error('Failed to load chat sessions', error);
    } finally {
      setLoadingSessions(false);
    }
  };

  const fetchHistory = async (sessionId) => {
    if (!sessionId) return;

    try {
      const response = await api.get(`/chats?sessionId=${sessionId}`);
      if (response.data && response.data.length > 0) {
        const formattedHistory = response.data.map((msg) => ({
          ...msg,
          emotions: msg.emotions || [],
          secondaryEmotions: [], // not stored server-side; only shown on live replies
        }));
        setMessages(formattedHistory);
        // Re-show the support banner if this session contains a stored crisis reply.
        setCrisisActive(formattedHistory.some((msg) => msg.crisis));
      } else {
        setCrisisActive(false);
        setMessages([
          {
            id: Date.now(),
            sender: 'bot',
            text: `Hello ${user?.name?.split(' ')[0] || 'there'}. I am here and listening. What's on your mind today?`,
            emotions: [],
          },
        ]);
      }
    } catch (error) {
      console.error('Failed to load chat history', error);
    }
  };

  const deleteSession = async (sessionId, e) => {
    e.stopPropagation();
    if (!window.confirm('Delete this conversation?')) return;

    try {
      await api.delete(`/chats/sessions/${sessionId}`);
      setSessions((prev) => prev.filter((s) => s._id !== sessionId));

      if (currentSessionId === sessionId) {
        const remaining = sessions.filter((s) => s._id !== sessionId);
        if (remaining.length > 0) {
          setCurrentSessionId(remaining[0]._id);
        } else {
          startNewChat();
        }
      }
    } catch (error) {
      console.error('Failed to delete chat session', error);
    }
  };

  const startNewChat = () => {
    const newSessionId = Date.now().toString();
    setCurrentSessionId(newSessionId);
    setCrisisActive(false);
    setMessages([
      {
        id: Date.now(),
        sender: 'bot',
        text: `Hello ${user?.name?.split(' ')[0] || 'there'}. I am here and listening. What's on your mind today?`,
        emotions: [],
      },
    ]);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, crisisActive]);

  const handleSend = async (e) => {
    if (e) e.preventDefault();
    if (!input.trim()) return;

    const userText = input.trim();
    setInput('');

    const activeSession = currentSessionId || Date.now().toString();
    if (!currentSessionId) setCurrentSessionId(activeSession);

    setMessages((prev) => [
      ...prev,
      { id: Date.now(), sender: 'user', text: userText },
    ]);
    setLoading(true);

    try {
      const response = await api.post('/chat', {
        text: userText,
        sessionId: activeSession,
        history: messages.slice(-6).map((m) => ({
          role: m.sender === 'bot' ? 'assistant' : 'user',
          content: m.text,
        })),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'bot',
          text: response.data.bot_response || 'I understand. Please tell me more.',
          emotions: response.data.emotions || [],
          secondaryEmotions: response.data.secondary_emotions || [],
        },
      ]);
      // Crisis detection is server-side only (backend/safety_config.py).
      if (response.data.crisis) setCrisisActive(true);
      fetchSessionsSilently();
    } catch (error) {
      console.error('Chat error:', error);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'bot',
          text: "I'm having a little trouble connecting right now, but I'm still here. If you're struggling right now, tap Need help now.",
          emotions: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const fetchSessionsSilently = async () => {
    try {
      const response = await api.get('/chats/sessions');
      setSessions(response.data);
    } catch {
      // silent
    }
  };

  return (
    <div className="chat-layout-wrapper page-enter-active">
      <aside className="chat-history-sidebar soft-panel">
        <button type="button" className="new-chat-btn" onClick={startNewChat}>
          <Plus size={16} /> New chat
        </button>

        <div className="sessions-list">
          <h3 className="sessions-header">Recent conversations</h3>

          {loadingSessions ? (
            <div className="sessions-loading">
              <span className="spinner small" />
            </div>
          ) : sessions.length === 0 ? (
            <p className="no-sessions">No previous chats yet.</p>
          ) : (
            sessions.map((session) => (
              <button
                key={session._id}
                type="button"
                className={`session-item ${currentSessionId === session._id ? 'active' : ''}`}
                onClick={() => setCurrentSessionId(session._id)}
              >
                <MessageSquare size={15} className="session-icon" />
                <div className="session-info">
                  <span className="session-title">{session.title || 'New chat'}</span>
                  <span className="session-date">
                    {new Date(session.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
                <span
                  className="delete-session-btn"
                  onClick={(e) => deleteSession(session._id, e)}
                  title="Delete chat"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') deleteSession(session._id, e);
                  }}
                >
                  <Trash2 size={13} />
                </span>
              </button>
            ))
          )}
        </div>
      </aside>

      <div className="chat-container">
        <header className="chat-header soft-panel">
          <div className="chat-header-info">
            <h2>Conversation</h2>
            <div className="status-indicator">
              <span className="pulse-dot" />
              <span className="status-text">Listening</span>
            </div>
          </div>
        </header>

        {crisisActive && <CrisisBanner onDismiss={() => setCrisisActive(false)} dismissLabel="Continue chatting" />}

        <div className="messages-area">
          {messages.map((msg) => (
            <div key={msg.id || msg._id} className={`message-wrapper ${msg.sender}`}>
              <div className="message-content">
                <div className="message-bubble">
                  <p>{msg.text}</p>
                </div>
                {msg.sender === 'bot' && (
                  <EmotionTags
                    emotions={msg.emotions}
                    secondary={msg.secondaryEmotions}
                    className="chat-emotion-tags animate-fade-in"
                  />
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="message-wrapper bot">
              <div className="message-content">
                <div className="typing-indicator soft-panel">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="chat-input-area">
          <form onSubmit={handleSend} className="chat-input-form soft-panel">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Share whatever is on your mind..."
              disabled={loading}
              aria-label="Message"
            />
            <button type="submit" disabled={loading || !input.trim()} className="send-btn" aria-label="Send">
              <Send size={18} />
            </button>
          </form>
          <p className="chat-footnote">
            Mood insights and self-care live on your Dashboard — chat stays a clean conversation.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Chat;
