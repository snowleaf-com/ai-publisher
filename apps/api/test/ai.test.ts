import { describe, expect, it, vi } from 'vitest';
import { createOpenAIProvider } from '../src/ai';

function output(text: string, status = 'completed') {
  return new Response(JSON.stringify({status,output:[{type:'message',content:[{type:'output_text',text}]}]}),{status:200,headers:{'Content-Type':'application/json'}});
}
const valid=JSON.stringify({title:'海辺のカフェ',body:'海辺のカフェに行きました。',summary:'カフェの記録です。'});
describe('OpenAI provider',()=>{
  it('sends only the note with structured output and storage disabled',async()=>{
    const fetcher=vi.fn().mockResolvedValue(output(valid));
    const result=await createOpenAIProvider('test-secret','gpt-6.1-terra',fetcher as typeof fetch).generate('カフェに行った');
    expect(result.title).toBe('海辺のカフェ');
    const [url,options]=fetcher.mock.calls[0]; const request=JSON.parse(options.body);
    expect(url).toBe('https://api.openai.com/v1/responses'); expect(request.store).toBe(false);
    expect(request.input).toEqual([{role:'user',content:'カフェに行った'}]);
    expect(request.text.format.type).toBe('json_schema'); expect(request.text.format.strict).toBe(true);
    expect(options.headers.Authorization).toBe('Bearer test-secret');
  });
  it('rejects incomplete, refusal and malformed output',async()=>{
    const payloads=[output(valid,'incomplete'),new Response(JSON.stringify({status:'completed',output:[{content:[{type:'refusal',refusal:'no'}]}]})),output('{"title":"x"}'),output(JSON.stringify({title:'x'.repeat(201),body:'x',summary:'x'})),output('{invalid')];
    for(const value of payloads) await expect(createOpenAIProvider('secret','model',vi.fn().mockResolvedValue(value) as typeof fetch).generate('note')).rejects.toThrow();
  });
  it('does not forward API error content',async()=>{
    const response=new Response('SECRET error',{status:429});
    await expect(createOpenAIProvider('secret','model',vi.fn().mockResolvedValue(response) as typeof fetch).generate('note')).rejects.toThrow('generation_failed');
  });
});
