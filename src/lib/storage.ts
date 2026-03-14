/**
 * Storage wrapper for chrome.storage.local with TypeScript types
 * Pattern adapted from halfred-mcp-server/src/history-store.ts
 */

import type { ChatMessage, StorageSchema } from './types';

export class Storage {
  private static readonly KEYS = {
    API_KEY: 'apiKey',
    CONVERSATIONS: 'conversations',
    SETTINGS: 'settings',
  };

  private static readonly DEFAULT_SETTINGS = {
    model: 'claude-3-haiku-20240307',
    maxHistory: 50,
    keyboardShortcut: 'Ctrl+Shift+N',
  };

  /**
   * Get stored API key
   */
  async getApiKey(): Promise<string | null> {
    const result = await chrome.storage.local.get(Storage.KEYS.API_KEY);
    return result[Storage.KEYS.API_KEY] || null;
  }

  /**
   * Save API key
   */
  async saveApiKey(key: string): Promise<void> {
    await chrome.storage.local.set({ [Storage.KEYS.API_KEY]: key });
  }

  /**
   * Remove API key
   */
  async removeApiKey(): Promise<void> {
    await chrome.storage.local.remove(Storage.KEYS.API_KEY);
  }

  /**
   * Get conversation history for a specific tab
   */
  async getConversation(tabId: number): Promise<ChatMessage[]> {
    const result = await chrome.storage.local.get(Storage.KEYS.CONVERSATIONS);
    const conversations = result[Storage.KEYS.CONVERSATIONS] || {};
    return conversations[tabId] || [];
  }

  /**
   * Save conversation history for a specific tab
   */
  async saveConversation(tabId: number, messages: ChatMessage[]): Promise<void> {
    const result = await chrome.storage.local.get(Storage.KEYS.CONVERSATIONS);
    const conversations = result[Storage.KEYS.CONVERSATIONS] || {};

    // Trim to max history
    const settings = await this.getSettings();
    const trimmedMessages = messages.slice(-settings.maxHistory);

    conversations[tabId] = trimmedMessages;
    await chrome.storage.local.set({ [Storage.KEYS.CONVERSATIONS]: conversations });
  }

  /**
   * Clear conversation for a specific tab
   */
  async clearConversation(tabId: number): Promise<void> {
    const result = await chrome.storage.local.get(Storage.KEYS.CONVERSATIONS);
    const conversations = result[Storage.KEYS.CONVERSATIONS] || {};
    delete conversations[tabId];
    await chrome.storage.local.set({ [Storage.KEYS.CONVERSATIONS]: conversations });
  }

  /**
   * Clear all conversations
   */
  async clearAllConversations(): Promise<void> {
    await chrome.storage.local.set({ [Storage.KEYS.CONVERSATIONS]: {} });
  }

  /**
   * Get user settings
   */
  async getSettings(): Promise<StorageSchema['settings']> {
    const result = await chrome.storage.local.get(Storage.KEYS.SETTINGS);
    return result[Storage.KEYS.SETTINGS] || Storage.DEFAULT_SETTINGS;
  }

  /**
   * Save user settings
   */
  async saveSettings(settings: Partial<StorageSchema['settings']>): Promise<void> {
    const current = await this.getSettings();
    const updated = { ...current, ...settings };
    await chrome.storage.local.set({ [Storage.KEYS.SETTINGS]: updated });
  }

  /**
   * Reset all settings to defaults
   */
  async resetSettings(): Promise<void> {
    await chrome.storage.local.set({ [Storage.KEYS.SETTINGS]: Storage.DEFAULT_SETTINGS });
  }

  /**
   * Get all stored data (for export)
   */
  async exportAll(): Promise<Partial<StorageSchema>> {
    const result = await chrome.storage.local.get(null);
    return result as Partial<StorageSchema>;
  }

  /**
   * Import data (for restore)
   */
  async importAll(data: Partial<StorageSchema>): Promise<void> {
    await chrome.storage.local.set(data);
  }

  /**
   * Clear all data
   */
  async clearAll(): Promise<void> {
    await chrome.storage.local.clear();
  }
}

// Singleton instance
export const storage = new Storage();
