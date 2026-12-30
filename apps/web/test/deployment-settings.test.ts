import { describe, expect, it } from 'vitest';
import { resolveDeploymentSettings } from '../deployment-settings';
describe('deployment settings', () => {
  const env = {
    PUBLISHER_TEST_WORKER_NAME: 'my-test',
    PUBLISHER_TEST_DOMAIN: 'test.example.com',
    PUBLISHER_TEST_CMS_ENDPOINT: 'test-articles',
    PUBLISHER_LIVE_WORKER_NAME: 'my-live',
    PUBLISHER_LIVE_DOMAIN: 'live.example.com',
    PUBLISHER_LIVE_CMS_ENDPOINT: 'blogs',
    PUBLISHER_LIVE_CMS_CONTENT_FIELD: 'content',
    PUBLISHER_LIVE_CMS_TAGS_ENDPOINT: 'tags',
    PUBLISHER_LIVE_CMS_TAGS_REQUIRED: 'true',
  };
  it('defaults to local configuration without a custom domain', () => {
    expect(resolveDeploymentSettings('development', {})).toMatchObject({
      name: 'ai-publisher-local', domains: [], cms: { CMS_ENDPOINT: 'articles', CMS_TAGS_REQUIRED: 'false' },
    });
  });
  it('selects test and live targets independently', () => {
    expect(resolveDeploymentSettings('production', env)).toMatchObject({
      name: 'my-test', domains: ['test.example.com'], cms: { CMS_ENDPOINT: 'test-articles' },
    });
    expect(resolveDeploymentSettings('live', env)).toMatchObject({
      name: 'my-live', domains: ['live.example.com'], cms: { CMS_ENDPOINT: 'blogs', CMS_CONTENT_FIELD: 'content', CMS_TAGS_REQUIRED: 'true' },
    });
    expect(resolveDeploymentSettings('live-setup', env).domains).toEqual([]);
  });
  it('rejects incomplete or invalid deployment configuration', () => {
    expect(() => resolveDeploymentSettings('live', {})).toThrow('WORKER_NAME');
    expect(() => resolveDeploymentSettings('live', { ...env, PUBLISHER_LIVE_DOMAIN: '' })).toThrow('DOMAIN');
    expect(() => resolveDeploymentSettings('live', { ...env, PUBLISHER_LIVE_CMS_TAGS_ENDPOINT: '' })).toThrow('CMS_TAGS_ENDPOINT');
    expect(() => resolveDeploymentSettings('production', { PUBLISHER_TEST_DOMAIN: 'test.example.com' })).toThrow('WORKER_NAME');
    expect(() => resolveDeploymentSettings('live', { ...env, PUBLISHER_LIVE_DOMAIN: 'https://live.example.com' })).toThrow('DOMAIN');
  });
});
