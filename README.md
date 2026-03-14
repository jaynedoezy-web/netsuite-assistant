# NetSuite Assistant

AI-powered NetSuite documentation assistant browser extension. Uses Claude Haiku for cost-effective, accurate answers to your NetSuite questions directly in your browser.

## Features

- **Sidebar Panel**: Ask questions without leaving NetSuite
- **Page Context Awareness**: Automatically detects record type, page title, and mode - ask "what fields are available here?" and get relevant answers
- **Hybrid Search**: Keyword search + Claude AI for accurate answers
- **Source Citations**: Links to official NetSuite documentation
- **Conversation History**: Persistent chat that survives page reloads
- **Resizable Sidebar**: Drag to adjust width (320-800px), preference saved
- **Cross-Browser**: Chrome, Firefox, and Safari support

## Installation

### Chrome / Edge / Brave

1. Build the extension:
   ```bash
   npm install
   npm run build:data
   npm run build:chrome
   ```

2. Open `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked"
5. Select the `dist/chrome` folder

### Firefox

1. Build the extension:
   ```bash
   npm install
   npm run build:data
   npm run build:firefox
   ```

2. Open `about:debugging#/runtime/this-firefox`
3. Click "Load Temporary Add-on"
4. Select any file in the `dist/firefox` folder

### Safari

Requires macOS and Xcode:

```bash
npm run build:safari
```

Follow the prompts to complete Safari conversion.

## Configuration

1. Click the extension icon or press `Ctrl+Shift+N` (Mac: `Cmd+Shift+N`)
2. Open Settings (gear icon) and enter your Claude API key
3. Get a key from [Anthropic Console](https://console.anthropic.com/)

## Usage

1. Navigate to any NetSuite page
2. Click the toggle button on the right edge or press `Ctrl+Shift+N`
3. The green context bar shows the current page/record type detected
4. Ask your question in the sidebar
5. View the AI response with source citations

### Context-Aware Questions

The assistant automatically detects:
- **Record Type**: Customer, Sales Order, Script, etc.
- **Record ID**: When viewing a specific record
- **Page Mode**: View, Edit, or Create
- **Current Tab**: Active subtab
- **Errors**: Any visible error messages on the page

This means you can ask contextual questions like:
- "What fields are available on this record?"
- "How do I create a workflow for this?"
- "What's causing this error?"

## Cost

Using Claude 3 Haiku (default):
- ~$0.002 per query
- ~$6/month for 100 queries/day

## Development

```bash
# Install dependencies
npm install

# Build search index from JSONL files
npm run build:data

# Development build with watch
npm run dev

# Production builds
npm run build:chrome
npm run build:firefox
npm run build:all
```

## Project Structure

```
netsuite-assistant/
├── src/
│   ├── background/     # Service worker, Claude API client
│   ├── content/        # Content script, sidebar injection, context extraction
│   ├── sidebar/        # React sidebar UI
│   ├── options/        # Settings page
│   ├── lib/            # Shared utilities, search engine, types
│   └── data/           # Index build script
├── dist/
│   ├── chrome/         # Chrome build output
│   └── firefox/        # Firefox build output
└── data/               # Source JSONL files
```

## Tech Stack

- **TypeScript** - Type-safe development
- **React 18** - Sidebar UI
- **Webpack 5** - Build tooling
- **Claude API** - AI responses via @anthropic-ai/sdk
- **Manifest V3** - Modern extension APIs

## License

MIT
