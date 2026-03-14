/**
 * Background Service Worker for NetSuite Assistant
 * Handles API calls, search queries, and conversation management
 */

import { claudeClient } from './claude-client';
import { searchEngine } from '../lib/search-engine';
import { storage } from '../lib/storage';
import type { ExtensionMessage, ChatMessage, SearchResult, PageContext } from '../lib/types';

// Initialize on startup
async function initialize(): Promise<void> {
  console.log('NetSuite Assistant: Initializing background service worker...');

  try {
    // Load API key from storage
    const apiKey = await storage.getApiKey();
    if (apiKey) {
      claudeClient.initialize(apiKey);
      console.log('NetSuite Assistant: API key loaded');
    }

    // Load search engine data
    await searchEngine.load();
    console.log('NetSuite Assistant: Search engine loaded');

    // Load settings
    const settings = await storage.getSettings();
    claudeClient.setModel(settings.model);

  } catch (error) {
    console.error('NetSuite Assistant: Initialization failed:', error);
  }
}

// Handle messages from content script and sidebar
chrome.runtime.onMessage.addListener((
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: any) => void
) => {
  handleMessage(message, sender).then(sendResponse);
  return true; // Keep channel open for async response
});

async function handleMessage(
  message: ExtensionMessage,
  sender: chrome.runtime.MessageSender
): Promise<any> {
  switch (message.type) {
    case 'SEARCH_QUERY':
      return handleSearchQuery(message.payload, sender);

    case 'SAVE_CONVERSATION':
      return handleSaveConversation(message.payload, sender);

    case 'GET_HISTORY':
      return handleGetHistory(sender);

    case 'CLEAR_HISTORY':
      return handleClearHistory(sender);

    case 'GET_API_KEY':
      return handleGetApiKey();

    case 'SAVE_API_KEY':
      return handleSaveApiKey(message.payload);

    case 'GET_PAGE_CONTEXT':
      return handleGetPageContext();

    default:
      return { error: 'Unknown message type' };
  }
}

/**
 * Get page context from the active tab's content script
 */
async function handleGetPageContext(): Promise<{ context: PageContext | null }> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      return { context: null };
    }

    const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_CONTEXT' });
    return { context: response?.context || null };
  } catch (error) {
    console.error('Failed to get page context:', error);
    return { context: null };
  }
}

/**
 * Handle search query from sidebar
 */
async function handleSearchQuery(
  payload: { query: string; conversationHistory?: ChatMessage[]; pageContext?: PageContext },
  sender: chrome.runtime.MessageSender
): Promise<SearchResult | { error: string }> {
  try {
    // Check if API key is configured
    if (!claudeClient.isInitialized()) {
      return { error: 'API key not configured. Please add your Claude API key in settings.' };
    }

    // Ensure search engine is loaded
    if (!searchEngine.isLoaded()) {
      await searchEngine.load();
    }

    // Step 1: Keyword search to find relevant chunks
    // Include record type in search if available for better results
    let searchQuery = payload.query;
    if (payload.pageContext?.recordType) {
      searchQuery = `${payload.pageContext.recordType} ${payload.query}`;
    }
    const chunks = searchEngine.searchKeywords(searchQuery, 30);

    if (chunks.length === 0) {
      return {
        answer: "I couldn't find any relevant documentation for your question. Please try rephrasing or ask about a different NetSuite topic.",
        sources: [],
        chunks: [],
      };
    }

    // Step 2: Build conversation history for context
    const historyStrings = payload.conversationHistory?.map(msg =>
      `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`
    );

    // Step 3: Build prompt with search results and page context
    const prompt = searchEngine.buildPrompt(payload.query, chunks, historyStrings, payload.pageContext);

    // Step 4: Send to Claude
    const answer = await claudeClient.sendMessage(prompt);

    // Step 5: Get unique source URLs
    const sources = searchEngine.getSourceUrls(chunks);

    return {
      answer,
      sources,
      chunks,
    };

  } catch (error: any) {
    console.error('Search query failed:', error);

    // Return user-friendly error message
    if (error.type) {
      return { error: error.message };
    }
    return { error: 'An unexpected error occurred. Please try again.' };
  }
}

/**
 * Save conversation to storage
 */
async function handleSaveConversation(
  payload: { messages: ChatMessage[] },
  sender: chrome.runtime.MessageSender
): Promise<{ success: boolean }> {
  try {
    const tabId = sender.tab?.id;
    if (tabId) {
      await storage.saveConversation(tabId, payload.messages);
    }
    return { success: true };
  } catch (error) {
    console.error('Failed to save conversation:', error);
    return { success: false };
  }
}

/**
 * Get conversation history from storage
 */
async function handleGetHistory(
  sender: chrome.runtime.MessageSender
): Promise<{ messages: ChatMessage[] }> {
  try {
    const tabId = sender.tab?.id;
    if (tabId) {
      const messages = await storage.getConversation(tabId);
      return { messages };
    }
    return { messages: [] };
  } catch (error) {
    console.error('Failed to get history:', error);
    return { messages: [] };
  }
}

/**
 * Clear conversation history
 */
async function handleClearHistory(
  sender: chrome.runtime.MessageSender
): Promise<{ success: boolean }> {
  try {
    const tabId = sender.tab?.id;
    if (tabId) {
      await storage.clearConversation(tabId);
    }
    return { success: true };
  } catch (error) {
    console.error('Failed to clear history:', error);
    return { success: false };
  }
}

/**
 * Get API key status (masked)
 */
async function handleGetApiKey(): Promise<{ hasKey: boolean; maskedKey?: string }> {
  const apiKey = await storage.getApiKey();
  if (apiKey) {
    const masked = apiKey.slice(0, 8) + '...' + apiKey.slice(-4);
    return { hasKey: true, maskedKey: masked };
  }
  return { hasKey: false };
}

/**
 * Save API key and reinitialize client
 */
async function handleSaveApiKey(
  payload: { apiKey: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    // Test the API key first
    const isValid = await claudeClient.testApiKey(payload.apiKey);
    if (!isValid) {
      return { success: false, error: 'Invalid API key. Please check and try again.' };
    }

    // Save and initialize
    await storage.saveApiKey(payload.apiKey);
    claudeClient.initialize(payload.apiKey);

    return { success: true };
  } catch (error) {
    console.error('Failed to save API key:', error);
    return { success: false, error: 'Failed to save API key.' };
  }
}

// Handle keyboard shortcut
chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-sidebar') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'TOGGLE_SIDEBAR' });
      }
    });
  }
});

// Initialize on install/update
chrome.runtime.onInstalled.addListener(() => {
  initialize();
});

// Initialize on startup
initialize();
