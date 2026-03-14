/**
 * Build search index from JSONL files
 * Processes chunks.jsonl and qa.jsonl into optimized search-ready formats
 *
 * Run with: npx ts-node --esm src/data/build-index.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import type { DocumentChunk, QAPair, KeywordIndex } from '../lib/types.js';

// Stop words to filter out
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
 * Simple Porter Stemmer implementation
 */
function stem(word: string): string {
  // Basic suffix stripping for common English suffixes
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
 * Tokenize and normalize text for indexing
 */
function tokenizeText(text: string): string[] {
  // Split on non-word characters, filter and stem
  const tokens = text.toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(t => t.length > 2 && !STOP_WORDS.has(t))
    .map(t => stem(t));
  return tokens;
}

/**
 * Read and parse JSONL file
 */
function readJSONL<T>(filePath: string): T[] {
  const content = fs.readFileSync(filePath, 'utf-8');
  return content
    .split('\n')
    .filter(line => line.trim().length > 0)
    .map(line => JSON.parse(line));
}

/**
 * Build inverted keyword index
 */
function buildKeywordIndex(chunks: DocumentChunk[]): KeywordIndex {
  const index: KeywordIndex = {};

  for (const chunk of chunks) {
    const keywords = tokenizeText(`${chunk.title} ${chunk.text}`);
    const uniqueKeywords = new Set(keywords);

    for (const keyword of uniqueKeywords) {
      if (!index[keyword]) {
        index[keyword] = [];
      }
      index[keyword].push(chunk.id);
    }
  }

  return index;
}

/**
 * Calculate basic TF-IDF scores
 */
function calculateTFIDF(chunks: DocumentChunk[]): { [chunkId: string]: { [keyword: string]: number } } {
  const scores: { [chunkId: string]: { [keyword: string]: number } } = {};

  // Count document frequency for each term
  const docFreq: { [term: string]: number } = {};
  const totalDocs = chunks.length;

  for (const chunk of chunks) {
    const keywords = new Set(tokenizeText(`${chunk.title} ${chunk.text}`));
    for (const kw of keywords) {
      docFreq[kw] = (docFreq[kw] || 0) + 1;
    }
  }

  // Calculate TF-IDF for each chunk
  for (const chunk of chunks) {
    scores[chunk.id] = {};
    const text = `${chunk.title} ${chunk.text}`;
    const tokens = tokenizeText(text);
    const termFreq: { [term: string]: number } = {};

    // Count term frequency
    for (const token of tokens) {
      termFreq[token] = (termFreq[token] || 0) + 1;
    }

    // Calculate TF-IDF
    for (const [term, tf] of Object.entries(termFreq)) {
      const idf = Math.log(totalDocs / (docFreq[term] || 1));
      const tfidf = tf * idf;
      if (tfidf > 0) {
        scores[chunk.id][term] = Math.round(tfidf * 1000) / 1000; // Round for smaller JSON
      }
    }
  }

  return scores;
}

/**
 * Main build function
 */
async function buildIndex(): Promise<void> {
  console.log('Building NetSuite Assistant search index...\n');

  const rootDir = path.resolve(process.cwd());
  const sourceDir = '/Users/ryanhill/Library/Mobile Documents/com~apple~CloudDocs/Acquaintance/NS_AI_HelpExpert_Docs';
  const outputDir = path.join(rootDir, 'dist/data');

  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Read source files
  console.log('Reading JSONL files...');
  const chunksPath = path.join(sourceDir, 'chunks.jsonl');
  const qaPath = path.join(sourceDir, 'qa.jsonl');

  const chunks: DocumentChunk[] = readJSONL(chunksPath);
  const qaPairs: QAPair[] = readJSONL(qaPath);

  console.log(`  Loaded ${chunks.length} documentation chunks`);
  console.log(`  Loaded ${qaPairs.length} Q&A pairs\n`);

  // Build keyword index
  console.log('Building keyword index...');
  const keywordIndex = buildKeywordIndex(chunks);
  const keywordCount = Object.keys(keywordIndex).length;
  console.log(`  Indexed ${keywordCount} unique keywords\n`);

  // Calculate TF-IDF scores
  console.log('Calculating TF-IDF scores...');
  const tfidfScores = calculateTFIDF(chunks);
  console.log(`  Calculated scores for ${chunks.length} chunks\n`);

  // Write output files
  console.log('Writing output files...');

  // 1. Chunks index (full data)
  const chunksOutput = path.join(outputDir, 'chunks-index.json');
  fs.writeFileSync(chunksOutput, JSON.stringify(chunks));
  console.log(`  ${chunksOutput}`);

  // 2. Q&A pairs
  const qaOutput = path.join(outputDir, 'qa-index.json');
  fs.writeFileSync(qaOutput, JSON.stringify(qaPairs));
  console.log(`  ${qaOutput}`);

  // 3. Keyword index (inverted index)
  const keywordOutput = path.join(outputDir, 'keyword-index.json');
  fs.writeFileSync(keywordOutput, JSON.stringify(keywordIndex));
  console.log(`  ${keywordOutput}`);

  // 4. TF-IDF scores
  const tfidfOutput = path.join(outputDir, 'tfidf-scores.json');
  fs.writeFileSync(tfidfOutput, JSON.stringify(tfidfScores));
  console.log(`  ${tfidfOutput}\n`);

  // Stats
  const chunksSize = fs.statSync(chunksOutput).size;
  const indexSize = fs.statSync(keywordOutput).size;
  const tfidfSize = fs.statSync(tfidfOutput).size;

  console.log('Index Statistics:');
  console.log(`  Chunks: ${chunks.length}`);
  console.log(`  Q&A Pairs: ${qaPairs.length}`);
  console.log(`  Keywords: ${keywordCount}`);
  console.log(`  Chunks file: ${(chunksSize / 1024).toFixed(1)} KB`);
  console.log(`  Keyword index: ${(indexSize / 1024).toFixed(1)} KB`);
  console.log(`  TF-IDF scores: ${(tfidfSize / 1024).toFixed(1)} KB`);
  console.log('\nIndex build complete!\n');
}

// Run the build
buildIndex().catch(error => {
  console.error('Build failed:', error);
  process.exit(1);
});
