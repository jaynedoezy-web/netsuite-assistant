/**
 * Shared TypeScript type definitions for NetSuite Assistant
 */

// Message types for communication between components
export interface ExtensionMessage {
  type: 'SEARCH_QUERY' | 'SAVE_CONVERSATION' | 'GET_HISTORY' | 'CLEAR_HISTORY' | 'GET_API_KEY' | 'SAVE_API_KEY' | 'GET_PAGE_CONTEXT';
  payload: any;
}

// NetSuite page context extracted from the current page
export interface PageContext {
  url: string;
  recordType: string | null;       // e.g., "customer", "salesorder", "script"
  recordId: string | null;         // e.g., "123"
  pageType: 'record' | 'list' | 'search' | 'script' | 'workflow' | 'sdf' | 'other';
  mode: 'view' | 'edit' | 'create' | null;
  pageTitle: string | null;        // From page header
  currentTab: string | null;       // Active tab/subtab
  errorMessages: string[];         // Any visible errors
  scriptType: string | null;       // If on a script page: "UserEventScript", "Suitelet", etc.
  fieldContext: string[];          // Visible field labels (limited to avoid bloat)
}

// Chat message structure
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  timestamp: number;
}

// Documentation chunk from JSONL files
export interface DocumentChunk {
  id: string;
  article_id: string;
  title: string;
  section: string;
  tags: string[];
  source_url: string;
  lastmod: string;
  chunk_index: number;
  text: string;
  token_count: number;
}

// Q&A pair from JSONL files
export interface QAPair {
  q: string;
  a: string;
  article_id: string;
  title: string;
  section: string;
  source_url: string;
}

// Search result
export interface SearchResult {
  answer: string;
  sources: string[];
  chunks: DocumentChunk[];
}

// Keyword index structure
export interface KeywordIndex {
  [keyword: string]: string[]; // keyword -> chunk IDs
}

// Storage schema
export interface StorageSchema {
  apiKey?: string;
  conversations: {
    [tabId: string]: ChatMessage[];
  };
  settings: {
    model: string;
    maxHistory: number;
    keyboardShortcut: string;
  };
}

// API error types
export interface APIError {
  type: 'INVALID_API_KEY' | 'RATE_LIMIT' | 'NETWORK_ERROR' | 'TOKEN_LIMIT_EXCEEDED' | 'UNKNOWN';
  message: string;
  originalError?: any;
}
