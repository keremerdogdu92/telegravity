// src/engine/selectors.js
// Centralizes Antigravity DOM selectors with stable semantic/test attributes first and generic fallbacks last.

module.exports = {
  CHAT_INPUT: '[aria-label="Message input"][contenteditable="true"], #antigravity\\.agentSidePanelInputBox [contenteditable="true"], [role="combobox"][contenteditable="true"], textarea, input[type="text"]',
  SEND_BUTTON: '[data-testid="send-button"], button[aria-label="Send message"], button[aria-label*="Send"]',
  USER_MESSAGE: '[data-testid="user-message"], [aria-label="User message"]',
  AGENT_RESPONSE: '[data-testid="agent-response"], [aria-label="Agent response"]',
  STOP_BUTTON: '[data-testid="input-cancel-button"], button[aria-label="Stop execution"]',
  MODEL_SELECTOR: '[data-testid="model-selector-trigger"]',
  NEW_CONVERSATION: '[data-testid="new-conversation-button"]',
  PROJECT_SELECTOR: '[data-testid="project-selector-trigger"]',
  AGENT_INPUT_BOX: '#antigravity\\.agentSidePanelInputBox',
  ALL_BUTTONS: 'button, vscode-button, [role="button"], .monaco-button, a.action-label, div.button',
  SIDEBAR: 'aside, nav, [role="navigation"]',
  APPROVAL_KEYWORDS: ['allow', 'yes', 'proceed', 'approve', 'deny', 'reject', 'always'],
  SIDEBAR_EXCLUDE: ['New Conversation', 'Conversation History', 'Scheduled Tasks', 'Projects', 'See less', 'Settings', 'Skills']
};
