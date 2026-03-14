/**
 * Options Page for NetSuite Assistant
 * Allows users to configure API key and settings
 */

import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './options.css';

interface Settings {
  model: string;
  maxHistory: number;
}

const MODELS = [
  {
    id: 'claude-3-haiku-20240307',
    name: 'Claude 3 Haiku',
    description: 'Fast and cost-effective (~$0.0018/query)',
  },
  {
    id: 'claude-3-5-sonnet-20241022',
    name: 'Claude 3.5 Sonnet',
    description: 'More capable, higher cost (~$0.015/query)',
  },
];

function Options() {
  const [apiKey, setApiKey] = useState('');
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [settings, setSettings] = useState<Settings>({
    model: 'claude-3-haiku-20240307',
    maxHistory: 50,
  });
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      // Get API key status
      const keyResponse = await chrome.runtime.sendMessage({ type: 'GET_API_KEY' });
      setHasKey(keyResponse.hasKey);
      setMaskedKey(keyResponse.maskedKey || null);

      // Get settings from storage
      const result = await chrome.storage.local.get('settings');
      if (result.settings) {
        setSettings(result.settings);
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  }

  async function handleSaveApiKey() {
    if (!apiKey.trim()) {
      setStatus({ type: 'error', message: 'Please enter an API key' });
      return;
    }

    setIsSaving(true);
    setStatus(null);

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'SAVE_API_KEY',
        payload: { apiKey: apiKey.trim() },
      });

      if (response.success) {
        setStatus({ type: 'success', message: 'API key saved successfully!' });
        setHasKey(true);
        setMaskedKey(apiKey.trim().slice(0, 8) + '...' + apiKey.trim().slice(-4));
        setApiKey('');
      } else {
        setStatus({ type: 'error', message: response.error || 'Failed to save API key' });
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to save API key' });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleTestApiKey() {
    if (!apiKey.trim()) {
      setStatus({ type: 'error', message: 'Please enter an API key to test' });
      return;
    }

    setIsTesting(true);
    setStatus(null);

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'SAVE_API_KEY',
        payload: { apiKey: apiKey.trim() },
      });

      if (response.success) {
        setStatus({ type: 'success', message: 'API key is valid!' });
      } else {
        setStatus({ type: 'error', message: 'API key is invalid' });
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to test API key' });
    } finally {
      setIsTesting(false);
    }
  }

  async function handleRemoveApiKey() {
    try {
      await chrome.storage.local.remove('apiKey');
      setHasKey(false);
      setMaskedKey(null);
      setApiKey('');
      setStatus({ type: 'success', message: 'API key removed' });
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to remove API key' });
    }
  }

  async function handleSaveSettings() {
    try {
      await chrome.storage.local.set({ settings });
      setStatus({ type: 'success', message: 'Settings saved!' });
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to save settings' });
    }
  }

  async function handleClearAllData() {
    if (!confirm('Are you sure you want to clear all data? This will remove your API key, settings, and conversation history.')) {
      return;
    }

    try {
      await chrome.storage.local.clear();
      setHasKey(false);
      setMaskedKey(null);
      setApiKey('');
      setSettings({ model: 'claude-3-haiku-20240307', maxHistory: 50 });
      setStatus({ type: 'success', message: 'All data cleared' });
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to clear data' });
    }
  }

  return (
    <div className="options-container">
      <header className="options-header">
        <h1>
          <span className="header-icon">🔮</span>
          NetSuite Assistant Settings
        </h1>
      </header>

      {status && (
        <div className={`status-message status-${status.type}`}>
          {status.type === 'success' ? '✓' : '⚠'} {status.message}
        </div>
      )}

      <section className="settings-section">
        <h2>API Key</h2>
        <p className="section-description">
          Enter your Claude API key from{' '}
          <a href="https://console.anthropic.com/" target="_blank" rel="noopener noreferrer">
            Anthropic Console
          </a>
        </p>

        {hasKey && maskedKey && (
          <div className="current-key">
            <span className="key-label">Current key:</span>
            <code>{maskedKey}</code>
            <button className="btn-text btn-danger" onClick={handleRemoveApiKey}>
              Remove
            </button>
          </div>
        )}

        <div className="api-key-input">
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={hasKey ? 'Enter new API key to replace' : 'sk-ant-api...'}
          />
          <button
            className="btn-secondary"
            onClick={handleTestApiKey}
            disabled={isTesting || !apiKey.trim()}
          >
            {isTesting ? 'Testing...' : 'Test'}
          </button>
          <button
            className="btn-primary"
            onClick={handleSaveApiKey}
            disabled={isSaving || !apiKey.trim()}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </section>

      <section className="settings-section">
        <h2>Model</h2>
        <p className="section-description">
          Choose the Claude model to use for responses
        </p>

        <div className="model-options">
          {MODELS.map((model) => (
            <label
              key={model.id}
              className={`model-option ${settings.model === model.id ? 'selected' : ''}`}
            >
              <input
                type="radio"
                name="model"
                value={model.id}
                checked={settings.model === model.id}
                onChange={(e) => setSettings({ ...settings, model: e.target.value })}
              />
              <div className="model-info">
                <span className="model-name">{model.name}</span>
                <span className="model-description">{model.description}</span>
              </div>
            </label>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <h2>Conversation History</h2>
        <p className="section-description">
          Maximum number of messages to store per tab
        </p>

        <div className="history-setting">
          <input
            type="number"
            min="10"
            max="200"
            value={settings.maxHistory}
            onChange={(e) => setSettings({ ...settings, maxHistory: parseInt(e.target.value) || 50 })}
          />
          <span className="input-suffix">messages</span>
        </div>
      </section>

      <div className="settings-actions">
        <button className="btn-primary" onClick={handleSaveSettings}>
          Save Settings
        </button>
      </div>

      <section className="settings-section danger-zone">
        <h2>Danger Zone</h2>
        <p className="section-description">
          Clear all extension data including API key and conversation history
        </p>
        <button className="btn-danger" onClick={handleClearAllData}>
          Clear All Data
        </button>
      </section>

      <footer className="options-footer">
        <p>
          NetSuite Assistant v1.0.0 •{' '}
          <a href="https://github.com" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}

// Mount the app
const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(<Options />);
}
