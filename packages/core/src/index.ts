export type Tag = { id: string; label: string };
export type DraftInput = { id: string; title: string; content: string; tags: string[]; images: string[] };
export function validateDraft(value: unknown, tagsRequired: boolean): value is DraftInput {
  if (!value || typeof value !== 'object') return false;
  const d = value as Record<string, unknown>;
  return typeof d.id === 'string' && /^[a-z0-9]{12,40}$/.test(d.id) && typeof d.title === 'string' && d.title.trim().length > 0 && d.title.length <= 200 && typeof d.content === 'string' && d.content.trim().length > 0 && d.content.length <= 100000 && Array.isArray(d.tags) && (!tagsRequired || d.tags.length > 0) && d.tags.length <= 50 && d.tags.every(x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(x)) && Array.isArray(d.images) && d.images.length <= 10 && d.images.every(x => typeof x === 'string' && x.length <= 2048);
}
