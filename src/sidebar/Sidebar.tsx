/**
 * Sidebar React Component for NetSuite Assistant
 */

import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import type { ChatMessage, ExtensionMessage, PageContext } from '../lib/types';
import './sidebar.css';

// Generate unique ID
function generateId(): string {
  return Math.random().toString(36).substring(2, 15);
}

// Message component
function Message({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';

  return (
    <div className={`message ${isUser ? 'message-user' : 'message-assistant'}`}>
      <div className="message-avatar">
        {isUser ? '👤' : '🤖'}
      </div>
      <div className="message-content">
        <div className="message-text" dangerouslySetInnerHTML={{
          __html: formatMessage(message.content)
        }} />
        {message.sources && message.sources.length > 0 && (
          <div className="message-sources">
            <span className="sources-label">Sources:</span>
            {message.sources.slice(0, 3).map((url, i) => (
              <a
                key={i}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="source-link"
              >
                [{i + 1}]
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Format message with basic markdown
function formatMessage(text: string): string {
  return text
    // Code blocks
    .replace(/```(\w+)?\n([\s\S]*?)```/g, '<pre><code class="language-$1">$2</code></pre>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Bold
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    // Italic
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    // Line breaks
    .replace(/\n/g, '<br>');
}

// Loading indicator
function LoadingIndicator() {
  return (
    <div className="message message-assistant">
      <div className="message-avatar">🤖</div>
      <div className="message-content">
        <div className="loading-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  );
}

// Main Sidebar component
function Sidebar() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Check API key status on mount
  useEffect(() => {
    checkApiKey();
    loadHistory();
    fetchPageContext();

    // Refresh context periodically (every 5 seconds) to catch page changes
    const interval = setInterval(fetchPageContext, 5000);
    return () => clearInterval(interval);
  }, []);

  async function fetchPageContext() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_PAGE_CONTEXT' });
      if (response?.context) {
        setPageContext(response.context);
      }
    } catch (err) {
      console.error('Failed to fetch page context:', err);
    }
  }

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 120) + 'px';
    }
  }, [input]);

  async function checkApiKey() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_API_KEY' });
      setHasApiKey(response.hasKey);
    } catch (err) {
      console.error('Failed to check API key:', err);
    }
  }

  async function loadHistory() {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_HISTORY' });
      if (response.messages && response.messages.length > 0) {
        setMessages(response.messages);
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    }
  }

  async function saveHistory(newMessages: ChatMessage[]) {
    try {
      await chrome.runtime.sendMessage({
        type: 'SAVE_CONVERSATION',
        payload: { messages: newMessages }
      });
    } catch (err) {
      console.error('Failed to save history:', err);
    }
  }

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();

    const query = input.trim();
    if (!query || isLoading) return;

    setError(null);

    // Add user message
    const userMessage: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: query,
      timestamp: Date.now(),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      // Fetch fresh context right before the query
      await fetchPageContext();

      const response = await chrome.runtime.sendMessage({
        type: 'SEARCH_QUERY',
        payload: {
          query,
          conversationHistory: messages.slice(-6), // Last 3 exchanges for context
          pageContext, // Include page context
        },
      } as ExtensionMessage);

      if (response.error) {
        setError(response.error);
        setIsLoading(false);
        return;
      }

      // Add assistant message
      const assistantMessage: ChatMessage = {
        id: generateId(),
        role: 'assistant',
        content: response.answer,
        sources: response.sources,
        timestamp: Date.now(),
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);
      saveHistory(updatedMessages);

    } catch (err) {
      setError('Failed to get response. Please try again.');
      console.error('Search error:', err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleClear() {
    setMessages([]);
    setError(null);
    try {
      await chrome.runtime.sendMessage({ type: 'CLEAR_HISTORY' });
    } catch (err) {
      console.error('Failed to clear history:', err);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  // Show API key prompt if not configured
  if (hasApiKey === false) {
    return (
      <div className="sidebar">
        <Header onClear={handleClear} />
        <div className="api-key-prompt">
          <div className="prompt-icon">🔑</div>
          <h2>API Key Required</h2>
          <p>
            To use NetSuite Assistant, you need to configure your Claude API key.
          </p>
          <button
            className="btn-primary"
            onClick={() => chrome.runtime.openOptionsPage()}
          >
            Open Settings
          </button>
          <p className="prompt-help">
            Don't have a key? <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer">Get one from Anthropic</a>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="sidebar">
      <Header onClear={handleClear} />

      {pageContext && (pageContext.recordType || pageContext.pageTitle) && (
        <div className="context-indicator">
          <span className="context-icon">📍</span>
          <span className="context-text">
            {pageContext.recordType && (
              <span className="context-record">{pageContext.recordType}</span>
            )}
            {pageContext.pageTitle && (
              <span className="context-title">{pageContext.pageTitle}</span>
            )}
            {pageContext.mode && (
              <span className="context-mode">({pageContext.mode})</span>
            )}
          </span>
        </div>
      )}

      <div className="messages-container">
        {messages.length === 0 ? (
          <div className="welcome-message">
            <div className="welcome-icon">📚</div>
            <h2>NetSuite Assistant</h2>
            <p>Ask me anything about NetSuite! I can help with:</p>
            <ul>
              <li>SuiteScript development</li>
              <li>SDF deployment</li>
              <li>Workflows and automation</li>
              <li>Record types and fields</li>
              <li>Best practices</li>
            </ul>
          </div>
        ) : (
          messages.map((msg) => <Message key={msg.id} message={msg} />)
        )}

        {isLoading && <LoadingIndicator />}

        {error && (
          <div className="error-message">
            <span className="error-icon">⚠️</span>
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form className="input-container" onSubmit={handleSubmit}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about NetSuite..."
          disabled={isLoading}
          rows={1}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="btn-send"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
          </svg>
        </button>
      </form>
    </div>
  );
}

// Open options page (works from iframe)
function openSettings() {
  // Open options page in new tab since openOptionsPage doesn't work in iframes
  const optionsUrl = chrome.runtime.getURL('options/options.html');
  window.open(optionsUrl, '_blank');
}

// Header component
function Header({ onClear }: { onClear: () => void }) {
  return (
    <header className="header">
      <div className="header-title">
        <span className="header-icon">🔮</span>
        <h1>NetSuite Assistant</h1>
      </div>
      <div className="header-actions">
        <button
          className="btn-icon"
          onClick={onClear}
          title="Clear conversation"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
        <button
          className="btn-icon"
          onClick={openSettings}
          title="Settings"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </button>
      </div>
    </header>
  );
}

// Mount the app
const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<Sidebar />);
}
