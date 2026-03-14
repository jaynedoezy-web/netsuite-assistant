/**
 * Hybrid search engine for NetSuite documentation
 * Uses keyword search to pre-filter, then Claude to analyze and answer
 */

import type { DocumentChunk, KeywordIndex, SearchResult, PageContext } from './types';

// Stop words (same as build-index.ts)
const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'will', 'with',
  'this', 'but', 'they', 'have', 'had', 'what', 'when', 'where', 'who', 'which',
  'why', 'how', 'can', 'do', 'does', 'did', 'been', 'being', 'would', 'could',
  'should', 'may', 'might', 'must', 'shall', 'not', 'no', 'yes', 'or', 'if',
  'then', 'else', 'so', 'such', 'than', 'too', 'very', 'just', 'only', 'also',
  'more', 'most', 'some', 'any', 'all', 'each', 'every', 'both', 'few', 'many'
]);

/**
 * Simple Porter Stemmer (same as build-index.ts)
 */
function stem(word: string): string {
  let w = word.toLowerCase();
  if (w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.endsWith('ly')) w = w.slice(0, -2);
  else if (w.endsWith('ies')) w = w.slice(0, -3) + 'y';
  else if (w.endsWith('es')) w = w.slice(0, -2);
  else if (w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  return w;
}

/**
 * Tokenize query text
 */
function tokenizeQuery(query: string): string[] {
  return query.toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 2 && !STOP_WORDS.has(t))
    .map(t => stem(t));
}

export class SearchEngine {
  private chunks: DocumentChunk[] = [];
  private chunkMap: Map<string, DocumentChunk> = new Map();
  private keywordIndex: KeywordIndex = {};
  private tfidfScores: { [chunkId: string]: { [keyword: string]: number } } = {};
  private loaded = false;

  /**
   * Load search data from JSON files
   */
  async load(): Promise<void> {
    if (this.loaded) return;

    try {
      // Load data from extension's bundled files
      const [chunksData, keywordData, tfidfData] = await Promise.all([
        fetch(chrome.runtime.getURL('data/chunks-index.json')).then(r => r.json()),
        fetch(chrome.runtime.getURL('data/keyword-index.json')).then(r => r.json()),
        fetch(chrome.runtime.getURL('data/tfidf-scores.json')).then(r => r.json()),
      ]);

      this.chunks = chunksData;
      this.keywordIndex = keywordData;
      this.tfidfScores = tfidfData;

      // Build chunk map for quick lookups
      for (const chunk of this.chunks) {
        this.chunkMap.set(chunk.id, chunk);
      }

      this.loaded = true;
      console.log(`SearchEngine loaded: ${this.chunks.length} chunks, ${Object.keys(this.keywordIndex).length} keywords`);
    } catch (error) {
      console.error('Failed to load search data:', error);
      throw error;
    }
  }

  /**
   * Search for relevant chunks using keyword matching
   */
  searchKeywords(query: string, limit: number = 30): DocumentChunk[] {
    const queryTokens = tokenizeQuery(query);
    if (queryTokens.length === 0) return [];

    // Score each chunk based on keyword matches and TF-IDF
    const scores: Map<string, number> = new Map();

    for (const token of queryTokens) {
      const matchingChunkIds = this.keywordIndex[token] || [];

      for (const chunkId of matchingChunkIds) {
        const currentScore = scores.get(chunkId) || 0;
        const tfidfScore = this.tfidfScores[chunkId]?.[token] || 1;
        scores.set(chunkId, currentScore + tfidfScore);
      }
    }

    // Sort by score and return top chunks
    const sortedChunkIds = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => id);

    return sortedChunkIds
      .map(id => this.chunkMap.get(id))
      .filter((c): c is DocumentChunk => c !== undefined);
  }

  /**
   * Build prompt for Claude with search results
   */
  buildPrompt(query: string, chunks: DocumentChunk[], conversationHistory?: string[], pageContext?: PageContext): string {
    const chunksText = chunks.map((chunk, i) => {
      return `[${i + 1}] ${chunk.title}
${chunk.text}
Source: ${chunk.source_url}
`;
    }).join('\n---\n');

    let prompt = `You are a friendly NetSuite documentation assistant. Answer questions based on the documentation excerpts below.

GUIDELINES:
- Be direct, concise, and helpful
- Cite sources using [1], [2], etc.
- Use markdown code blocks for code examples
- For non-NetSuite questions (weather, general chat, unrelated topics): politely decline in 1-2 sentences and redirect to NetSuite topics. Example: "I'm here to help with NetSuite questions! Feel free to ask about workflows, scripts, records, or any NetSuite feature."
- Don't over-explain or pad responses

`;

    // Add page context if available
    if (pageContext && (pageContext.recordType || pageContext.pageTitle || pageContext.errorMessages.length > 0)) {
      prompt += `CURRENT PAGE CONTEXT:
`;
      if (pageContext.recordType) {
        prompt += `- Record Type: ${pageContext.recordType}`;
        if (pageContext.recordId) prompt += ` (ID: ${pageContext.recordId})`;
        prompt += '\n';
      }
      if (pageContext.pageTitle) {
        prompt += `- Page: ${pageContext.pageTitle}\n`;
      }
      if (pageContext.mode) {
        prompt += `- Mode: ${pageContext.mode}\n`;
      }
      if (pageContext.scriptType) {
        prompt += `- Script Type: ${pageContext.scriptType}\n`;
      }
      if (pageContext.currentTab) {
        prompt += `- Current Tab: ${pageContext.currentTab}\n`;
      }
      if (pageContext.errorMessages.length > 0) {
        prompt += `- Visible Errors: ${pageContext.errorMessages.join('; ')}\n`;
      }
      prompt += '\nUse this context to provide more relevant answers. If the user asks about "this record" or "this page", refer to the context above.\n\n';
    }

    if (conversationHistory && conversationHistory.length > 0) {
      prompt += `PREVIOUS CONVERSATION:
${conversationHistory.join('\n')}

`;
    }

    prompt += `USER QUESTION: ${query}

DOCUMENTATION EXCERPTS:
${chunksText}

Please provide a helpful answer to the user's question.`;

    return prompt;
  }

  /**
   * Get unique source URLs from chunks
   */
  getSourceUrls(chunks: DocumentChunk[]): string[] {
    const urls = new Set(chunks.map(c => c.source_url));
    return Array.from(urls);
  }

  /**
   * Check if search engine is loaded
   */
  isLoaded(): boolean {
    return this.loaded;
  }

  /**
   * Get total chunk count
   */
  getChunkCount(): number {
    return this.chunks.length;
  }
}

// Singleton instance
export const searchEngine = new SearchEngine();
