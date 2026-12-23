import { Hono } from 'hono';
import { validateDraft } from '@publisher/core';
import { verifyAccess } from './auth';
import { createMicroCms, isMediaUrl, type CmsConfig } from './cms';
import { createWorkersAiProvider } from './workers-ai';
import { generateArticleSuggestion } from './ai';

type Env = { AI?:Ai; ACCESS_ISSUER:string; ACCESS_AUDIENCE:string; ACCESS_EMAIL:string; MICROCMS_API_KEY:string; MICROCMS_SERVICE:string; CMS_ENDPOINT:string; CMS_TITLE_FIELD?:string; CMS_CONTENT_FIELD?:string; CMS_IMAGE_FIELD?:string; CMS_TAGS_FIELD?:string; CMS_TAGS_ENDPOINT?:string; CMS_TAG_LABEL_FIELD?:string; CMS_TAGS_REQUIRED?:string };
const app = new Hono<{Bindings:Env}>();
function config(env: Env): CmsConfig | null {
  const names = [env.MICROCMS_SERVICE,env.CMS_ENDPOINT,env.CMS_TITLE_FIELD || 'title',env.CMS_CONTENT_FIELD || 'body',env.CMS_IMAGE_FIELD || 'eyecatch',env.CMS_TAGS_FIELD || 'tags',env.CMS_TAG_LABEL_FIELD || 'name'];
  if (!env.MICROCMS_API_KEY || names.some(x => !x || !/^[a-zA-Z0-9_-]+$/.test(x)) || (env.CMS_TAGS_ENDPOINT && !/^[a-zA-Z0-9_-]+$/.test(env.CMS_TAGS_ENDPOINT))) return null;
  if (env.CMS_TAGS_REQUIRED === 'true' && !env.CMS_TAGS_ENDPOINT) return null;
  return {service:env.MICROCMS_SERVICE,apiKey:env.MICROCMS_API_KEY,endpoint:env.CMS_ENDPOINT,titleField:names[2],contentField:names[3],imageField:names[4],tagsField:names[5],tagLabelField:names[6],tagsEndpoint:env.CMS_TAGS_ENDPOINT};
}
async function limitedBody(request: Request, max: number): Promise<Uint8Array | null> {
  const length = request.headers.get('content-length'); if (length && (!/^\d+$/.test(length) || Number(length)>max)) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  while (true) { const {done,value} = await reader.read(); if (done) break; size += value.length; if (size>max) { await reader.cancel(); return null; } chunks.push(value); }
  const bytes = new Uint8Array(size); let offset=0; for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.length; } return bytes;
}
app.use('/api/*', async (c,next) => {
  c.header('Cache-Control','no-store');
  const env=c.env;
  if (!await verifyAccess(c.req.header('Cf-Access-Jwt-Assertion'),{issuer:env.ACCESS_ISSUER,audience:env.ACCESS_AUDIENCE,email:env.ACCESS_EMAIL})) return c.json({error:'認証が必要です。'},401);
  if (c.req.method !== 'GET' && c.req.header('Origin') !== new URL(c.req.url).origin) return c.json({error:'リクエストを確認できません。'},403);
  await next();
});
app.post('/api/generate',async c => {
  if (!c.env.AI) return c.json({error:'AI機能の設定がまだありません。'},503);
  const bytes = await limitedBody(c.req.raw, 40000);
  if (!bytes) return c.json({error:'メモが長すぎます。'},413);
  let data: unknown;
  try { data=JSON.parse(new TextDecoder().decode(bytes)); } catch { return c.json({error:'メモを確認してください。'},400); }
  const note = data && typeof data === 'object' ? (data as {note?:unknown}).note : undefined;
  if (typeof note !== 'string' || !note.trim() || note.length > 8000) return c.json({error:'メモを入力してください（8000文字以内）。'},400);
  try { return c.json(await generateArticleSuggestion(createWorkersAiProvider(c.env.AI),note.trim())); }
  catch (error) {
    const code = error instanceof Error && ['provider_unavailable','ai_shape','ai_length','ai_filter','ai_no_finish','ai_other_finish','ai_content','ai_json'].includes(error.message) ? error.message : 'ai_fields';
    return c.json({error:`記事案を生成できませんでした。（${code}）`},502);
  }
});
app.get('/api/tags',async c => { const cfg=config(c.env); if(!cfg) return c.json({error:'投稿先の設定が必要です。'},503); try { return c.json({tags:await createMicroCms(cfg).tags(),required:c.env.CMS_TAGS_REQUIRED==='true'}); } catch {return c.json({error:'タグを取得できません。'},502);} });
app.get('/api/drafts/:id',async c => {
  const id = c.req.param('id');
  if (!/^[a-z0-9]{12,40}$/.test(id)) return c.json({error:'記事IDを確認してください。'},400);
  const cfg=config(c.env); if(!cfg) return c.json({error:'投稿先の設定が必要です。'},503);
  return c.json({status:await createMicroCms(cfg).findDraft(id)});
});
app.post('/api/images',async c => {
  const cfg=config(c.env); if(!cfg) return c.json({error:'投稿先の設定が必要です。'},503);
  if (c.req.header('Content-Type') !== 'image/jpeg') return c.json({error:'JPEG画像を選択してください。'},400);
  const bytes=await limitedBody(c.req.raw,4_500_000); if(!bytes) return c.json({error:'画像が大きすぎます。'},413);
  if(bytes.length<4 || bytes[0]!==255 || bytes[1]!==216 || bytes[2]!==255 || bytes[bytes.length-2]!==255 || bytes[bytes.length-1]!==217) return c.json({error:'画像形式を確認してください。'},400);
  try {return c.json({url:await createMicroCms(cfg).upload(bytes)});} catch {return c.json({error:'画像の登録結果を確認できません。CMSのメディア一覧を確認してください。'},502);}
});
app.put('/api/drafts',async c => {
  const cfg=config(c.env); if(!cfg) return c.json({error:'投稿先の設定が必要です。'},503);
  const bytes=await limitedBody(c.req.raw,150_000); if(!bytes) return c.json({error:'記事が大きすぎます。'},413);
  let data: unknown; try {data=JSON.parse(new TextDecoder().decode(bytes));} catch {return c.json({error:'入力を確認してください。'},400);}
  if(!validateDraft(data,c.env.CMS_TAGS_REQUIRED==='true') || !data.images.every(isMediaUrl)) return c.json({error:'タイトル、本文、タグ、画像を確認してください。'},400);
  // Plain text is escaped before building the CMS rich-text representation.
  const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const content=data.content.split(/\n\s*\n/).map(p=>`<p>${escape(p).replaceAll('\n','<br>')}</p>`).join('')+data.images.map(url=>`<p><img src="${escape(url)}" alt=""></p>`).join('');
  const result=await createMicroCms(cfg).createDraft({...data,content});
  if(result==='created') return c.json({id:data.id},201);
  return c.json({error:result==='exists'?'保存できませんでした。既存の記事IDまたは入力内容をCMSで確認してください。':'保存結果を確認できません。同じIDの記事がCMSにあるか確認してください。',id:data.id},409);
});
export default app;
