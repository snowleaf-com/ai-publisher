import { describe, it, expect, vi } from 'vitest';
import { generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import app from '../src/index';
import { verifyAccess } from '../src/auth';
import { createMicroCms, isMediaUrl, type CmsConfig } from '../src/cms';
import { validateDraft } from '@publisher/core';

const config: CmsConfig = {service:'test',apiKey:'secret',endpoint:'articles',titleField:'title',contentField:'content',imageField:'eyecatch',tagsField:'tags',tagsEndpoint:'tags',tagLabelField:'name'};
const draft={id:'p123456789012',title:'Test',content:'Text',tags:['tag1'],images:[]};
describe('Access',()=>{
  it('rejects missing, expired, wrong audience, wrong issuer, wrong signature and another user',async()=>{
    const {publicKey,privateKey}=await generateKeyPair('RS256'); const other=await generateKeyPair('RS256');
    const verifier=(async()=>publicKey) as JWTVerifyGetKey; const settings={issuer:'https://team.cloudflareaccess.com',audience:'app',email:'owner@example.com'};
    const make=async (options:{exp?:string;aud?:string;iss?:string;email?:string;wrongKey?:boolean}={})=>new SignJWT({email:options.email??settings.email}).setProtectedHeader({alg:'RS256'}).setSubject('person').setIssuedAt().setIssuer(options.iss??settings.issuer).setAudience(options.aud??settings.audience).setExpirationTime(options.exp??'5m').sign(options.wrongKey?other.privateKey:privateKey);
    expect(await verifyAccess(await make(),settings,verifier)).toBe(true);
    expect(await verifyAccess(undefined,settings,verifier)).toBe(false);
    for(const option of [{exp:'-1m'},{aud:'different'},{iss:'https://other.cloudflareaccess.com'},{email:'other@example.com'},{wrongKey:true}]) expect(await verifyAccess(await make(option),settings,verifier)).toBe(false);
  });
  it('rejects unauthenticated API requests before accessing CMS',async()=>{
    const response=await app.request('/api/tags',{}, {ACCESS_ISSUER:'https://team.cloudflareaccess.com',ACCESS_AUDIENCE:'app',ACCESS_EMAIL:'owner@example.com'});
    expect(response.status).toBe(401);
  });
});
describe('draft submission',()=>{
  it('sends a draft with configured field names and tags, never a published POST',async()=>{
    const mock=vi.fn().mockResolvedValue(new Response('{}',{status:201}));
    expect(await createMicroCms(config,mock as typeof fetch).createDraft(draft)).toBe('created');
    const [url,options]=mock.mock.calls[0];
    expect(url).toBe('https://test.microcms.io/api/v1/articles/p123456789012?status=draft');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({title:'Test',content:'Text',tags:['tag1']});
  });
  it('treats failed or uncertain writes as non-success',async()=>{
    const rejected=vi.fn().mockResolvedValue(new Response('',{status:400}));
    const offline=vi.fn().mockRejectedValue(new Error('network'));
    expect(await createMicroCms(config,rejected as typeof fetch).createDraft(draft)).toBe('exists');
    expect(await createMicroCms(config,offline as typeof fetch).createDraft(draft)).toBe('unknown');
  });
  it('enforces required tags and allows only microCMS HTTPS image URLs',()=>{
    expect(validateDraft({...draft,tags:[]},true)).toBe(false);
    expect(validateDraft({...draft,tags:[]},false)).toBe(true);
    expect(isMediaUrl('https://images.microcms-assets.io/assets/x.jpg')).toBe(true);
    expect(isMediaUrl('https://images.microcms-assets.io.evil.invalid/x')).toBe(false);
  });
});
