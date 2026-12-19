export type ArticleSuggestion = { title: string; body: string; summary: string };

// Provider output is untrusted, including when a new implementation is added.
export type ArticleSuggestionProvider = { generate(note: string): Promise<unknown> };

export async function generateArticleSuggestion(provider: ArticleSuggestionProvider, note: string): Promise<ArticleSuggestion> {
  const value = await provider.generate(note);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('invalid_response');
  const article = value as Record<string, unknown>;
  if (typeof article.title !== 'string' || !article.title.trim() || article.title.length > 200 ||
      typeof article.body !== 'string' || !article.body.trim() || article.body.length > 20000 ||
      typeof article.summary !== 'string' || !article.summary.trim() || article.summary.length > 500) throw new Error('invalid_response');
  return {title:article.title.trim(),body:article.body.trim(),summary:article.summary.trim()};
}
