import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../src/auth',()=>({verifyAccess:vi.fn(async (token?:string)=>token==='valid')}));
import app from '../src/index';
const env={ ACCESS_ISSUER:'https://team.cloudflareaccess.com', ACCESS_AUDIENCE:'aud', ACCESS_EMAIL:'owner@example.com', MICROCMS_API_KEY:'server-secret',MICROCMS_SERVICE:'test',CMS_ENDPOINT:'articles',CMS_CONTENT_FIELD:'content',CMS_TAGS_ENDPOINT:'tags',CMS_TAGS_REQUIRED:'true' };
const headers={'Cf-Access-Jwt-Assertion':'valid','Origin':'http://localhost','Content-Type':'application/json'};
const request=(method:string,body?:string,extra:Record<string,string>={})=>app.request('http://localhost/api/drafts',{method,headers:{...headers,...extra},body},env);
afterEach(()=>vi.unstubAllGlobals());
beforeEach(()=>vi.restoreAllMocks());
describe('API routes',()=>{
  it('blocks writes with no or foreign Origin before CMS',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    expect((await request('PUT','{}',{Origin:'https://other.example'})).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('rejects missing mandatory tags without reaching CMS',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    const response=await request('PUT',JSON.stringify({id:'p123456789012',title:'Title',content:'Body',tags:[],images:[]}));
    expect(response.status).toBe(400);expect(fetcher).not.toHaveBeenCalled();
  });
  it('escapes article text and only creates a draft',async()=>{
    const fetcher=vi.fn().mockResolvedValue(new Response('{}',{status:201}));vi.stubGlobal('fetch',fetcher);
    const response=await request('PUT',JSON.stringify({id:'p123456789012',title:'Title',content:'<script>hi</script>',tags:['tag1'],images:[]}));
    expect(response.status).toBe(201);
    const [url,options]=fetcher.mock.calls[0];expect(url).toContain('?status=draft');expect(JSON.parse(options.body).content).toBe('<p>&lt;script&gt;hi&lt;/script&gt;</p>');
    expect(await response.text()).not.toContain('server-secret');
  });
  it('rejects too-large article input before CMS',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    expect((await request('PUT','x'.repeat(150001))).status).toBe(413);expect(fetcher).not.toHaveBeenCalled();
  });
  it('looks up an article by its recorded ID without treating a missing or failed read as failure to save',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({id:'p123456789012'}))).mockResolvedValueOnce(new Response('',{status:404}));
    vi.stubGlobal('fetch',fetcher);
    const found=await app.request('http://localhost/api/drafts/p123456789012',{headers},env);
    expect(await found.json()).toEqual({status:'found'});
    expect(fetcher.mock.calls[0][0]).toContain('/articles/p123456789012?fields=id');
    const unknown=await app.request('http://localhost/api/drafts/p123456789012',{headers},env);
    expect(await unknown.json()).toEqual({status:'unknown'});
    expect((await app.request('http://localhost/api/drafts/not-valid!',{headers},env)).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('requires an AI binding and validates notes before inference',async()=>{
    const runner=vi.fn();
    const missing=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:'test'})},env);
    expect(missing.status).toBe(503);
    const invalid=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:' '})},{...env,AI:{run:runner}});
    expect(invalid.status).toBe(400); expect(runner).not.toHaveBeenCalled();
  });
  it('returns a validated suggestion without publishing or saving it',async()=>{
    const content=JSON.stringify({title:'題名',body:'本文',summary:'概要'});
    const runner=vi.fn().mockResolvedValue({choices:[{finish_reason:'stop',message:{content,refusal:null}}]});
    const res=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:'メモ'})},{...env,AI:{run:runner}});
    expect(res.status).toBe(200);expect(await res.json()).toEqual({title:'題名',body:'本文',summary:'概要'});
    expect(runner).toHaveBeenCalledTimes(1);
  });
  it('hides provider errors and does not echo notes',async()=>{
    const runner=vi.fn().mockRejectedValue(new Error('private detail'));
    const res=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:'private note'})},{...env,AI:{run:runner}});
    expect(res.status).toBe(502);const text=await res.text();expect(text).not.toContain('private detail');expect(text).not.toContain('private note');
  });
  it('rejects non-JPEG bytes before upload',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    const res=await app.request('http://localhost/api/images',{method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:'not a photo'},env);
    expect(res.status).toBe(400);expect(fetcher).not.toHaveBeenCalled();
  });
});
