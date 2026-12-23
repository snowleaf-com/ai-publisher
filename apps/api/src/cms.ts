import type { DraftInput, Tag } from '@publisher/core';

export type CmsConfig = { service: string; apiKey: string; endpoint: string; titleField: string; contentField: string; imageField: string; tagsField: string; tagsEndpoint?: string; tagLabelField: string };
export function createMicroCms(config: CmsConfig, fetcher: typeof fetch = fetch) {
  const headers = { 'X-MICROCMS-API-KEY': config.apiKey };
  const origin = `https://${config.service}.microcms.io`;
  return {
    async findDraft(id: string): Promise<'found' | 'unknown'> {
      try {
        const res = await fetcher(`${origin}/api/v1/${config.endpoint}/${id}?fields=id`, {headers:{...headers,'Cache-Control':'no-cache'}});
        if (!res.ok) return 'unknown';
        const value: unknown = await res.json();
        return value && typeof value === 'object' && (value as {id?:unknown}).id === id ? 'found' : 'unknown';
      } catch { return 'unknown'; }
    },
    async tags(): Promise<Tag[]> {
      if (!config.tagsEndpoint) return [];
      const res = await fetcher(`${origin}/api/v1/${config.tagsEndpoint}?limit=100`, { headers });
      if (!res.ok) throw new Error('tags_failed');
      const json: unknown = await res.json();
      const items = (json as {contents?: unknown[]}).contents;
      if (!Array.isArray(items)) throw new Error('tags_failed');
      return items.map(item => { const row = item as Record<string, unknown>; return {id: row.id, label: row[config.tagLabelField]}; }).filter((x): x is Tag => typeof x.id === 'string' && typeof x.label === 'string');
    },
    async upload(bytes: Uint8Array): Promise<string> {
      const form = new FormData(); form.append('file', new Blob([new Uint8Array(bytes)], {type:'image/jpeg'}), 'photo.jpg');
      const res = await fetcher(`https://${config.service}.microcms-management.io/api/v1/media`, {method:'POST', headers, body: form});
      if (!res.ok) throw new Error('upload_failed');
      const json: unknown = await res.json();
      const url = (json as {url?: unknown}).url;
      if (typeof url !== 'string' || !isMediaUrl(url)) throw new Error('upload_failed');
      return url;
    },
    async createDraft(d: DraftInput): Promise<'created' | 'exists' | 'unknown'> {
      const body: Record<string, unknown> = { [config.titleField]:d.title.trim(), [config.contentField]:d.content };
      if (config.tagsEndpoint && d.tags.length) body[config.tagsField] = d.tags;
      if (d.images.length) body[config.imageField] = d.images[0];
      try {
        const res = await fetcher(`${origin}/api/v1/${config.endpoint}/${d.id}?status=draft`, {method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
        if (res.status === 201) return 'created';
        // A 400 can indicate a duplicate ID or a schema error; never assume which.
        if (res.status === 400) return 'exists';
        return 'unknown';
      } catch { return 'unknown'; }
    }
  };
}
export function isMediaUrl(value: string): boolean { try { const u = new URL(value); return u.protocol === 'https:' && u.hostname === 'images.microcms-assets.io' && !u.username && !u.password; } catch { return false; } }
