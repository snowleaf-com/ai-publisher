import { describe, expect, it, vi } from 'vitest';
import { createWorkersAiProvider, WORKERS_AI_MODEL } from '../src/workers-ai';
import { generateArticleSuggestion } from '../src/ai';

const valid=JSON.stringify({title:'海辺のカフェ',body:'海辺のカフェに行きました。',summary:'カフェの記録です。'});
function result(content: string,finish_reason='stop',refusal: string | null=null) {return {choices:[{finish_reason,message:{content,refusal}}]};}
describe('Workers AI provider',()=>{
  it('sends only the note using a free-tier eligible model and JSON schema',async()=>{
    const run=vi.fn().mockResolvedValue(result(valid));
    const suggestion=await generateArticleSuggestion(createWorkersAiProvider({run} as unknown as Ai),'カフェに行った');
    expect(suggestion.title).toBe('海辺のカフェ');
    const [model,input]=run.mock.calls[0];
    expect(model).toBe(WORKERS_AI_MODEL);expect(input.messages[1]).toEqual({role:'user',content:'カフェに行った'});
    expect(input.response_format.type).toBe('json_schema');expect(input.chat_template_kwargs.enable_thinking).toBe(false);
  });
  it('rejects truncated, refused, malformed or oversized responses',async()=>{
    const payloads=[result(valid,'length'),result(valid,'stop','refused'),result('{"title":"x"}'),result(JSON.stringify({title:'x'.repeat(201),body:'x',summary:'x'})),result('{invalid'),{choices:[]}];
    for(const payload of payloads) await expect(generateArticleSuggestion(createWorkersAiProvider({run:vi.fn().mockResolvedValue(payload)} as unknown as Ai),'note')).rejects.toThrow();
  });
});
