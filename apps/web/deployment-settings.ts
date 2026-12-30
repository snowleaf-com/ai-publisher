export function resolveDeploymentSettings(mode: string, env: Record<string, string | undefined>) {
  const live = mode === 'live' || mode === 'live-setup';
  const prefix = live ? 'PUBLISHER_LIVE_' : 'PUBLISHER_TEST_';
  const get = (key: string) => env[prefix + key]?.trim() || undefined;
  const name = get('WORKER_NAME');
  const domain = get('DOMAIN');
  if (live && !name) throw new Error(prefix + 'WORKER_NAME is required');
  if (mode === 'live' && !domain) throw new Error(prefix + 'DOMAIN is required');
  if (domain && !name) throw new Error(prefix + 'WORKER_NAME is required when DOMAIN is set');
  if (name && !/^[a-z0-9][a-z0-9-]*$/.test(name)) throw new Error('Invalid ' + prefix + 'WORKER_NAME');
  if (domain && !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(domain)) throw new Error('Invalid ' + prefix + 'DOMAIN');
  const tagsEndpoint = get('CMS_TAGS_ENDPOINT');
  const tagsRequired = get('CMS_TAGS_REQUIRED') || 'false';
  if (tagsRequired !== 'true' && tagsRequired !== 'false') throw new Error('Invalid ' + prefix + 'CMS_TAGS_REQUIRED');
  if (tagsRequired === 'true' && !tagsEndpoint) throw new Error(prefix + 'CMS_TAGS_ENDPOINT is required');
  const cms = {
    CMS_ENDPOINT: get('CMS_ENDPOINT') || 'articles',
    CMS_TITLE_FIELD: get('CMS_TITLE_FIELD') || 'title',
    CMS_CONTENT_FIELD: get('CMS_CONTENT_FIELD') || 'body',
    CMS_IMAGE_FIELD: get('CMS_IMAGE_FIELD') || 'eyecatch',
    CMS_TAGS_FIELD: get('CMS_TAGS_FIELD') || 'tags',
    CMS_TAG_LABEL_FIELD: get('CMS_TAG_LABEL_FIELD') || 'name',
    CMS_TAGS_REQUIRED: tagsRequired,
    ...(tagsEndpoint ? { CMS_TAGS_ENDPOINT: tagsEndpoint } : {}),
  };
  for (const value of Object.values(cms)) {
    if (!/^[a-zA-Z0-9_-]+$/.test(value)) throw new Error('Invalid ' + prefix + 'CMS field or endpoint');
  }
  return { name: name || 'ai-publisher-local', domains: mode === 'live-setup' || !domain ? [] : [domain], cms };
}
