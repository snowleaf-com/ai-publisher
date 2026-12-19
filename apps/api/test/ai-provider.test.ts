import { describe, expect, it, vi } from 'vitest';
import { generateArticleSuggestion } from '../src/ai';

describe('article suggestion provider contract', () => {
  it('accepts another provider and validates its output', async () => {
    const generate = vi.fn().mockResolvedValue({title:' 題名 ',body:' 本文 ',summary:' 要約 '});
    await expect(generateArticleSuggestion({generate}, 'メモ')).resolves.toEqual({title:'題名',body:'本文',summary:'要約'});
    expect(generate).toHaveBeenCalledWith('メモ');
    generate.mockResolvedValue({title:'題名',body:'本文'});
    await expect(generateArticleSuggestion({generate}, 'メモ')).rejects.toThrow();
  });
});
