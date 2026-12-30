import process from 'node:process';
import { resolveDeploymentSettings } from './deployment-settings.ts';
import { bindings, defineConfig, defineWorker } from 'cf/config';

// Deployment targets are supplied by the operator.
export default defineConfig(({mode}) => {
  const target = resolveDeploymentSettings(mode ?? 'development', process.env);
  return {worker: defineWorker({
    name: target.name,
    domains: target.domains,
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
      CMS_ENDPOINT: bindings.text(target.cms.CMS_ENDPOINT),
      CMS_TITLE_FIELD: bindings.text(target.cms.CMS_TITLE_FIELD),
      CMS_CONTENT_FIELD: bindings.text(target.cms.CMS_CONTENT_FIELD),
      CMS_IMAGE_FIELD: bindings.text(target.cms.CMS_IMAGE_FIELD),
      CMS_TAGS_FIELD: bindings.text(target.cms.CMS_TAGS_FIELD),
      CMS_TAG_LABEL_FIELD: bindings.text(target.cms.CMS_TAG_LABEL_FIELD),
      CMS_TAGS_REQUIRED: bindings.text(target.cms.CMS_TAGS_REQUIRED),
      ...(target.cms.CMS_TAGS_ENDPOINT ? {CMS_TAGS_ENDPOINT: bindings.text(target.cms.CMS_TAGS_ENDPOINT)} : {}),
    },
  })};
});
