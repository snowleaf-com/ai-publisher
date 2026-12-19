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
  it('requires an OpenAI key and validates notes without calling the provider',async()=>{
    const fetcher=vi.fn(); vi.stubGlobal('fetch',fetcher);
    const missing=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:'test'})},env);
    expect(missing.status).toBe(503);
    const invalid=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:' '})},{...env,OPENAI_API_KEY:'test-secret'});
    expect(invalid.status).toBe(400); expect(fetcher).not.toHaveBeenCalled();
  });
  it('keeps upstream error details and secrets out of AI responses',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('test-secret private text',{status:429})));
    const res=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:'メモ'})},{...env,OPENAI_API_KEY:'test-secret'});
    expect(res.status).toBe(502); const text=await res.text();expect(text).not.toContain('test-secret');expect(text).not.toContain('private text');
  });
  it('returns a validated suggestion without publishing or saving it',async()=>{
    const text=JSON.stringify({title:'題名',body:'本文',summary:'概要'});
    const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({status:'completed',output:[{content:[{type:'output_text',text}]}]}),{status:200}));
    vi.stubGlobal('fetch',fetcher);
    const res=await app.request('http://localhost/api/generate',{method:'POST',headers,body:JSON.stringify({note:'メモ'})},{...env,OPENAI_API_KEY:'test-secret'});
    expect(res.status).toBe(200);expect(await res.json()).toEqual({title:'題名',body:'本文',summary:'概要'});
    expect(fetcher).toHaveBeenCalledTimes(1);expect(fetcher.mock.calls[0][0]).toBe('https://api.openai.com/v1/responses');
  });
  it('rejects non-JPEG bytes before upload',async()=>{
    const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
    const res=await app.request('http://localhost/api/images',{method:'POST',headers:{...headers,'Content-Type':'image/jpeg'},body:'not a photo'},env);
    expect(res.status).toBe(400);expect(fetcher).not.toHaveBeenCalled();
  });
});
