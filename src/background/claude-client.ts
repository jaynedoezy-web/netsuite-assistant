/**
 * Claude API Client for NetSuite Assistant
 * Handles communication with Claude API using user-provided API key
 */

import type { APIError } from '../lib/types';

interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ClaudeResponse {
  id: string;
  type: string;
  role: string;
  content: Array<{
    type: string;
    text: string;
  }>;
  model: string;
  stop_reason: string;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

interface ClaudeErrorResponse {
  type: string;
  error: {
    type: string;
    message: string;
  };
}

export class ClaudeClient {
  private apiKey: string | null = null;
  private model: string = 'claude-3-haiku-20240307';
  private maxTokens: number = 4096;

  /**
   * Initialize client with API key
   */
  initialize(apiKey: string, model?: string): void {
    this.apiKey = apiKey;
    if (model) {
      this.model = model;
    }
  }

  /**
   * Check if client is initialized
   */
  isInitialized(): boolean {
    return this.apiKey !== null;
  }

  /**
   * Set the model to use
   */
  setModel(model: string): void {
    this.model = model;
  }

  /**
   * Set max tokens for responses
   */
  setMaxTokens(tokens: number): void {
    this.maxTokens = tokens;
  }

  /**
   * Send a message to Claude and get a response
   */
  async sendMessage(prompt: string, conversationHistory?: ClaudeMessage[]): Promise<string> {
    if (!this.apiKey) {
      throw this.createError('INVALID_API_KEY', 'API key not configured');
    }

    const messages: ClaudeMessage[] = [];

    // Add conversation history if provided
    if (conversationHistory && conversationHistory.length > 0) {
      messages.push(...conversationHistory);
    }

    // Add current prompt
    messages.push({
      role: 'user',
      content: prompt,
    });

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: this.maxTokens,
          temperature: 0,
          messages,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json() as ClaudeErrorResponse;
        throw this.handleApiError(response.status, errorData);
      }

      const data = await response.json() as ClaudeResponse;

      if (data.content && data.content.length > 0 && data.content[0].type === 'text') {
        return data.content[0].text;
      }

      throw this.createError('UNKNOWN', 'Unexpected response format from Claude API');
    } catch (error) {
      if ((error as APIError).type) {
        throw error; // Re-throw API errors
      }
      throw this.createError('NETWORK_ERROR', `Network error: ${(error as Error).message}`);
    }
  }

  /**
   * Test API key validity
   */
  async testApiKey(apiKey: string): Promise<boolean> {
    const originalKey = this.apiKey;
    this.apiKey = apiKey;

    try {
      await this.sendMessage('Hello, please respond with just "ok".');
      return true;
    } catch (error) {
      return false;
    } finally {
      this.apiKey = originalKey;
    }
  }

  /**
   * Handle API errors and convert to typed errors
   */
  private handleApiError(status: number, errorData: ClaudeErrorResponse): APIError {
    const errorType = errorData.error?.type || 'unknown';
    const message = errorData.error?.message || 'Unknown error';

    switch (status) {
      case 401:
        return this.createError('INVALID_API_KEY', 'Invalid API key. Please check your API key in settings.');
      case 429:
        return this.createError('RATE_LIMIT', 'Rate limit exceeded. Please wait a moment and try again.');
      case 400:
        if (errorType === 'invalid_request_error' && message.includes('token')) {
          return this.createError('TOKEN_LIMIT_EXCEEDED', 'Request too large. Please try a shorter question.');
        }
        return this.createError('UNKNOWN', message);
      default:
        return this.createError('UNKNOWN', message);
    }
  }

  /**
   * Create typed API error
   */
  private createError(type: APIError['type'], message: string): APIError {
    return { type, message };
  }

  /**
   * Get current model
   */
  getModel(): string {
    return this.model;
  }

  /**
   * Get available models
   */
  static getAvailableModels(): { id: string; name: string; description: string }[] {
    return [
      {
        id: 'claude-3-haiku-20240307',
        name: 'Claude 3 Haiku',
        description: 'Fast and cost-effective. Best for most documentation queries.',
      },
      {
        id: 'claude-3-5-sonnet-20241022',
        name: 'Claude 3.5 Sonnet',
        description: 'More capable for complex technical questions. Higher cost.',
      },
    ];
  }
}

// Singleton instance
export const claudeClient = new ClaudeClient();
