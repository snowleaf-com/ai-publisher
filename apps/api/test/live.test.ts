import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/auth',()=>({verifyAccess:vi.fn(async (token?:string)=>token==='integration-test')}));
import app from '../src/index';

// Opt-in only: creates one image and one draft in the dedicated test service.
const key=process.env.MICROCMS_TEST_KEY;
const service=process.env.MICROCMS_TEST_SERVICE;
const endpoint=process.env.MICROCMS_TEST_ENDPOINT;
// Explicitly select the dedicated test service and endpoint before writes.
const enabled=Boolean(key && service && endpoint && /^[a-zA-Z0-9_-]+$/.test(service) && /^[a-zA-Z0-9_-]+$/.test(endpoint));
describe.skipIf(!enabled)('test microCMS integration',()=>{
  it('uploads an image and saves a draft with the configured fields',async()=>{
    const env={ACCESS_ISSUER:'https://test.cloudflareaccess.com',ACCESS_AUDIENCE:'test',ACCESS_EMAIL:'test@example.invalid',MICROCMS_API_KEY:key!,MICROCMS_SERVICE:service!,CMS_ENDPOINT:endpoint!,CMS_CONTENT_FIELD:'body',CMS_TAGS_REQUIRED:'false'};
    const auth={'Cf-Access-Jwt-Assertion':'integration-test','Origin':'http://localhost'};
    const jpeg=await readFile(new URL('./fixtures/pixel.jpg',import.meta.url));
    const image=await app.request('http://localhost/api/images',{method:'POST',headers:{...auth,'Content-Type':'image/jpeg'},body:jpeg},env);
    expect(image.status).toBe(200);
    const {url}=await image.json() as {url:string};
    expect(url).toMatch(/^https:\/\/images\.microcms-assets\.io\//);
    const id=`p${randomUUID().replaceAll('-','')}`;
    const draft=await app.request('http://localhost/api/drafts',{method:'PUT',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({id,title:'アプリ結合テスト',content:'検証用の下書きです。',images:[url],tags:[]})},env);
    expect(draft.status).toBe(201);
    const response=await fetch(`https://${service}.microcms.io/api/v1/${endpoint}/${id}`,{headers:{'X-MICROCMS-API-KEY':key!,'User-Agent':'Mozilla/5.0'}});
    expect(response.status).toBe(200);
    const article=await response.json() as {title:string;eyecatch:{url:string}};
    expect(article.title).toBe('アプリ結合テスト');
    expect(article.eyecatch.url).toBe(url);
    console.log('テスト用下書きID:',id);
  },30000);
});
