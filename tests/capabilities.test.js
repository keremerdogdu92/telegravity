// tests/capabilities.test.js
// Verifies that capability detection returns the sanitized renderer capability contract.

import { describe, it, expect } from 'vitest';
import { detectCapabilities } from '../src/engine/capabilities.js';

describe('Antigravity capability detection', () => {
  it('returns the page evaluation result without project content', async () => {
    const page = { evaluate: async () => ({ connected: true, composer: true, conversationIds: 2, toolUi: false, fileEditUi: false }) };
    const result = await detectCapabilities(page);
    expect(result.connected).toBe(true);
    expect(result).toHaveProperty('fileEditUi');
    expect(result.composer).toBe(true);
    expect(result.conversationIds).toBe(2);
  });
});
