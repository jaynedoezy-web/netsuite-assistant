/**
 * Content Script for NetSuite Assistant
 * Injects sidebar into NetSuite pages and handles sidebar toggle
 */

import type { PageContext } from '../lib/types';

const SIDEBAR_ID = 'ns-assistant-sidebar';
const RESIZE_HANDLE_ID = 'ns-assistant-resize';
const MIN_WIDTH = 320;
const MAX_WIDTH = 800;
const DEFAULT_WIDTH = 400;

let sidebarVisible = false;
let sidebarWidth = DEFAULT_WIDTH;
let isResizing = false;

// NetSuite URL patterns for record type extraction
const RECORD_TYPE_PATTERNS: { [key: string]: string } = {
  'custjob': 'customer',
  'customer': 'customer',
  'vendor': 'vendor',
  'employee': 'employee',
  'partner': 'partner',
  'contact': 'contact',
  'lead': 'lead',
  'prospect': 'prospect',
  'salesord': 'salesorder',
  'purchord': 'purchaseorder',
  'invoice': 'invoice',
  'creditmemo': 'creditmemo',
  'estimate': 'estimate',
  'opportunity': 'opportunity',
  'case': 'supportcase',
  'task': 'task',
  'event': 'calendarevent',
  'phonecall': 'phonecall',
  'item': 'item',
  'inventoryitem': 'inventoryitem',
  'assemblyitem': 'assemblyitem',
  'kititem': 'kititem',
  'noninventoryitem': 'noninventoryitem',
  'serviceitem': 'serviceitem',
  'script': 'script',
  'scriptrecord': 'script',
  'usereventscript': 'usereventscript',
  'clientscript': 'clientscript',
  'suitelet': 'suitelet',
  'restlet': 'restlet',
  'scheduledscript': 'scheduledscript',
  'mapreduce': 'mapreducescript',
  'workflow': 'workflow',
  'workflowaction': 'workflowaction',
  'customrecord': 'customrecord',
  'account': 'account',
  'subsidiary': 'subsidiary',
  'department': 'department',
  'class': 'classification',
  'location': 'location',
};

/**
 * Extract record type from URL
 */
function extractRecordType(url: string): string | null {
  // Try common URL patterns
  // Pattern: /app/common/entity/custjob.nl or /app/accounting/transactions/salesord.nl
  const nlMatch = url.match(/\/([a-z]+)\.nl/i);
  if (nlMatch) {
    const key = nlMatch[1].toLowerCase();
    return RECORD_TYPE_PATTERNS[key] || key;
  }

  // Pattern: /app/common/scripting/script.nl?scripttype=USEREVENT
  const scriptTypeMatch = url.match(/scripttype=([A-Z_]+)/i);
  if (scriptTypeMatch) {
    return scriptTypeMatch[1].toLowerCase().replace('_', '') + 'script';
  }

  // Pattern: rectype= parameter
  const rectypeMatch = url.match(/rectype=([a-z_]+)/i);
  if (rectypeMatch) {
    return rectypeMatch[1].toLowerCase();
  }

  // Pattern: /app/common/custom/custrecord.nl
  if (url.includes('custrecord')) {
    return 'customrecord';
  }

  return null;
}

/**
 * Extract record ID from URL
 */
function extractRecordId(url: string): string | null {
  const idMatch = url.match(/[?&]id=(\d+)/);
  return idMatch ? idMatch[1] : null;
}

/**
 * Determine page type from URL
 */
function getPageType(url: string): PageContext['pageType'] {
  if (url.includes('/scripting/') || url.includes('scripttype=')) return 'script';
  if (url.includes('/workflow/')) return 'workflow';
  if (url.includes('/sdf/') || url.includes('suitecloud')) return 'sdf';
  if (url.includes('searchtype=') || url.includes('/search/')) return 'search';
  if (url.includes('List') || url.includes('/list/')) return 'list';
  if (url.includes('.nl?id=') || url.includes('rectype=')) return 'record';
  return 'other';
}

/**
 * Determine page mode (view/edit/create)
 */
function getPageMode(url: string): PageContext['mode'] {
  if (url.includes('e=T') || url.includes('edit=T')) return 'edit';
  if (url.includes('id=') && !url.includes('e=T')) return 'view';
  if (!url.includes('id=') && (url.includes('.nl') || url.includes('rectype='))) return 'create';
  return null;
}

/**
 * Extract visible error messages from the page
 */
function extractErrorMessages(): string[] {
  const errors: string[] = [];

  // Common NetSuite error selectors
  const errorSelectors = [
    '.error',
    '.uir-error-message',
    '.uir-inline-tag-error',
    '[data-type="error"]',
    '.alert-error',
    '.machine-alert-error',
  ];

  for (const selector of errorSelectors) {
    document.querySelectorAll(selector).forEach((el) => {
      const text = el.textContent?.trim();
      if (text && text.length > 0 && text.length < 500) {
        errors.push(text);
      }
    });
  }

  return errors.slice(0, 5); // Limit to 5 errors
}

/**
 * Extract page title
 */
function extractPageTitle(): string | null {
  // Try various NetSuite title selectors
  const selectors = [
    '.uir-page-title-secondline',
    '.uir-page-title',
    '.uir-record-name',
    'h1.uir-page-title',
    '.pt_container .pt_title',
  ];

  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el?.textContent?.trim()) {
      return el.textContent.trim();
    }
  }

  return document.title?.replace(' | NetSuite', '').trim() || null;
}

/**
 * Extract current active tab
 */
function extractCurrentTab(): string | null {
  // Try to find active tab
  const activeTab = document.querySelector('.uir-tab.uir-active, .uirtab_active, .machineTab.active');
  return activeTab?.textContent?.trim() || null;
}

/**
 * Extract script type if on a script page
 */
function extractScriptType(): string | null {
  const url = window.location.href;

  // From URL parameter
  const scriptTypeMatch = url.match(/scripttype=([A-Z_]+)/i);
  if (scriptTypeMatch) {
    return scriptTypeMatch[1];
  }

  // From page content
  const scriptTypeLabel = document.querySelector('[data-label="Script Type"], .uir-label:contains("Script Type")');
  if (scriptTypeLabel) {
    const value = scriptTypeLabel.parentElement?.querySelector('.uir-field')?.textContent?.trim();
    if (value) return value;
  }

  return null;
}

/**
 * Extract visible field labels (limited set)
 */
function extractFieldContext(): string[] {
  const fields: string[] = [];

  // Get field labels from the page
  document.querySelectorAll('.uir-label, .smalltextnolink, [data-label]').forEach((el) => {
    const text = el.textContent?.trim();
    if (text && text.length > 1 && text.length < 50 && !text.includes(':')) {
      fields.push(text);
    }
  });

  // Return unique fields, limited to 20
  return [...new Set(fields)].slice(0, 20);
}

/**
 * Get full page context
 */
function getPageContext(): PageContext {
  const url = window.location.href;

  return {
    url,
    recordType: extractRecordType(url),
    recordId: extractRecordId(url),
    pageType: getPageType(url),
    mode: getPageMode(url),
    pageTitle: extractPageTitle(),
    currentTab: extractCurrentTab(),
    errorMessages: extractErrorMessages(),
    scriptType: extractScriptType(),
    fieldContext: extractFieldContext(),
  };
}

/**
 * Load saved width from storage
 */
async function loadSavedWidth(): Promise<void> {
  try {
    const result = await chrome.storage.local.get('sidebarWidth');
    if (result.sidebarWidth && result.sidebarWidth >= MIN_WIDTH && result.sidebarWidth <= MAX_WIDTH) {
      sidebarWidth = result.sidebarWidth;
    }
  } catch (e) {
    // Use default width
  }
}

/**
 * Save width to storage
 */
async function saveWidth(width: number): Promise<void> {
  try {
    await chrome.storage.local.set({ sidebarWidth: width });
  } catch (e) {
    // Ignore save errors
  }
}

/**
 * Create resize handle
 */
function createResizeHandle(): HTMLDivElement {
  const existing = document.getElementById(RESIZE_HANDLE_ID);
  if (existing) {
    existing.remove();
  }

  const handle = document.createElement('div');
  handle.id = RESIZE_HANDLE_ID;
  handle.style.cssText = `
    position: fixed;
    top: 0;
    right: ${sidebarWidth - 4}px;
    width: 8px;
    height: 100vh;
    cursor: ew-resize;
    z-index: 2147483648;
    background: transparent;
    display: none;
  `;

  handle.addEventListener('mousedown', startResize);
  document.body.appendChild(handle);
  return handle;
}

/**
 * Start resize operation
 */
function startResize(e: MouseEvent): void {
  e.preventDefault();
  isResizing = true;
  document.body.style.cursor = 'ew-resize';
  document.body.style.userSelect = 'none';

  document.addEventListener('mousemove', doResize);
  document.addEventListener('mouseup', stopResize);
}

/**
 * Handle resize drag
 */
function doResize(e: MouseEvent): void {
  if (!isResizing) return;

  const newWidth = window.innerWidth - e.clientX;
  if (newWidth >= MIN_WIDTH && newWidth <= MAX_WIDTH) {
    sidebarWidth = newWidth;

    const sidebar = document.getElementById(SIDEBAR_ID) as HTMLIFrameElement;
    const handle = document.getElementById(RESIZE_HANDLE_ID);

    if (sidebar) {
      sidebar.style.width = `${sidebarWidth}px`;
      if (sidebarVisible) {
        document.body.style.marginRight = `${sidebarWidth}px`;
      }
    }
    if (handle) {
      handle.style.right = `${sidebarWidth - 4}px`;
    }

    const toggleBtn = document.getElementById('ns-assistant-toggle');
    if (toggleBtn && sidebarVisible) {
      toggleBtn.style.right = `${sidebarWidth}px`;
    }
  }
}

/**
 * Stop resize operation
 */
function stopResize(): void {
  if (isResizing) {
    isResizing = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    document.removeEventListener('mousemove', doResize);
    document.removeEventListener('mouseup', stopResize);
    saveWidth(sidebarWidth);
  }
}

/**
 * Create and inject the sidebar iframe
 */
function createSidebar(): HTMLIFrameElement {
  // Remove existing sidebar if present
  const existing = document.getElementById(SIDEBAR_ID);
  if (existing) {
    existing.remove();
  }

  // Create iframe for sidebar
  const iframe = document.createElement('iframe');
  iframe.id = SIDEBAR_ID;
  iframe.src = chrome.runtime.getURL('sidebar/sidebar.html');

  // Apply styles
  iframe.style.cssText = `
    position: fixed;
    top: 0;
    right: -${sidebarWidth}px;
    width: ${sidebarWidth}px;
    height: 100vh;
    border: none;
    z-index: 2147483647;
    transition: right 0.3s ease-in-out;
    box-shadow: -2px 0 12px rgba(0, 0, 0, 0.15);
    background: #ffffff;
  `;

  document.body.appendChild(iframe);
  createResizeHandle();
  return iframe;
}

/**
 * Create toggle button that appears on the right edge
 */
function createToggleButton(): HTMLButtonElement {
  const existingBtn = document.getElementById('ns-assistant-toggle');
  if (existingBtn) {
    return existingBtn as HTMLButtonElement;
  }

  const button = document.createElement('button');
  button.id = 'ns-assistant-toggle';
  button.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="10"/>
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
      <line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  `;

  button.style.cssText = `
    position: fixed;
    right: 0;
    top: 50%;
    transform: translateY(-50%);
    width: 36px;
    height: 72px;
    background: linear-gradient(135deg, #4f46e5, #7c3aed);
    color: white;
    border: none;
    border-radius: 8px 0 0 8px;
    cursor: pointer;
    z-index: 2147483646;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    box-shadow: -2px 0 8px rgba(0, 0, 0, 0.1);
  `;

  button.addEventListener('mouseenter', () => {
    button.style.width = '42px';
    button.style.background = 'linear-gradient(135deg, #4338ca, #6d28d9)';
  });

  button.addEventListener('mouseleave', () => {
    if (!sidebarVisible) {
      button.style.width = '36px';
      button.style.background = 'linear-gradient(135deg, #4f46e5, #7c3aed)';
    }
  });

  button.addEventListener('click', toggleSidebar);

  document.body.appendChild(button);
  return button;
}

/**
 * Toggle sidebar visibility
 */
function toggleSidebar(): void {
  let sidebar = document.getElementById(SIDEBAR_ID) as HTMLIFrameElement | null;
  let handle = document.getElementById(RESIZE_HANDLE_ID);

  if (!sidebar) {
    sidebar = createSidebar();
    handle = document.getElementById(RESIZE_HANDLE_ID);
  }

  sidebarVisible = !sidebarVisible;

  if (sidebarVisible) {
    sidebar.style.right = '0';
    sidebar.style.width = `${sidebarWidth}px`;
    document.body.style.marginRight = `${sidebarWidth}px`;
    document.body.style.transition = 'margin-right 0.3s ease-in-out';
    if (handle) {
      handle.style.display = 'block';
      handle.style.right = `${sidebarWidth - 4}px`;
    }
  } else {
    sidebar.style.right = `-${sidebarWidth}px`;
    document.body.style.marginRight = '0';
    if (handle) {
      handle.style.display = 'none';
    }
  }

  // Update toggle button
  const toggleBtn = document.getElementById('ns-assistant-toggle');
  if (toggleBtn) {
    toggleBtn.style.right = sidebarVisible ? `${sidebarWidth}px` : '0';
  }
}

/**
 * Listen for messages from background script and sidebar
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'TOGGLE_SIDEBAR') {
    toggleSidebar();
    sendResponse({ success: true });
  } else if (message.type === 'GET_PAGE_CONTEXT') {
    const context = getPageContext();
    sendResponse({ context });
  }
  return false;
});

/**
 * Listen for keyboard shortcut
 */
document.addEventListener('keydown', (event) => {
  // Ctrl+Shift+N or Cmd+Shift+N
  if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'n') {
    event.preventDefault();
    toggleSidebar();
  }
});

/**
 * Initialize on page load
 */
async function init(): Promise<void> {
  // Only inject on NetSuite pages
  if (!window.location.hostname.includes('netsuite.com')) {
    return;
  }

  // Load saved width preference
  await loadSavedWidth();

  // Create toggle button
  createToggleButton();

  console.log('NetSuite Assistant: Content script initialized');
}

// Run initialization
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
