import { bindings, defineConfig, defineWorker } from 'cf/config';

// 本番とは分離したテスト用サービス専用の設定。
export default defineConfig({
  worker: defineWorker({
    name: 'ai-publisher-test',
    domains: ['publisher-test.snow-leaf.com'],
    compatibilityDate: '2026-12-19',
    entrypoint: '../api/src/index.ts',
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: 'single-page-application', runWorkerFirst: ['/api/*'] },
    env: {
      ACCESS_ISSUER: bindings.secret(),
      ACCESS_AUDIENCE: bindings.secret(),
      ACCESS_EMAIL: bindings.secret(),
      MICROCMS_API_KEY: bindings.secret(),
      MICROCMS_SERVICE: bindings.secret(),
      OPENAI_API_KEY: bindings.secret(),
      OPENAI_MODEL: bindings.text('gpt-6.1-terra'),
      CMS_ENDPOINT: bindings.text('test-articles'),
      CMS_CONTENT_FIELD: bindings.text('body'),
      CMS_TAGS_REQUIRED: bindings.text('false'),
    },
  }),
});
