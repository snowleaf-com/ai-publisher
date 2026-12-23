import { bindings, defineConfig, defineWorker } from 'cf/config';

// 通常はテスト用。live-setup は非公開の本番準備用、live は公開用。
export default defineConfig(({mode}) => {
  const live = mode === 'live' || mode === 'live-setup';
  return {worker: defineWorker({
    name: live ? 'ai-publisher-live' : 'ai-publisher-test',
    domains: mode === 'live-setup' ? [] : [live ? 'publisher.snow-leaf.com' : 'publisher-test.snow-leaf.com'],
    compatibilityDate: '2026-12-19',
    entrypoint: '../api/src/index.ts',
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
    env: {
      ...(mode === 'live-setup' ? {} : {
        ACCESS_ISSUER: bindings.secret(),
        ACCESS_AUDIENCE: bindings.secret(),
        ACCESS_EMAIL: bindings.secret(),
        MICROCMS_API_KEY: bindings.secret(),
        MICROCMS_SERVICE: bindings.secret(),
      }),
      AI: bindings.ai(),
      CMS_ENDPOINT: bindings.text(live ? 'blogs' : 'test-articles'),
      CMS_CONTENT_FIELD: bindings.text(live ? 'content' : 'body'),
      CMS_TAGS_REQUIRED: bindings.text(live ? 'true' : 'false'),
      ...(live ? {CMS_TAGS_ENDPOINT: bindings.text('tags')} : {}),
    },
  })};
});
