import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default tseslint.config({ignores:['**/dist/**','**/.cloudflare/**','**/node_modules/**']},js.configs.recommended,...tseslint.configs.recommended,{files:['**/*.ts','**/*.tsx'],languageOptions:{globals:{console:'readonly',URL:'readonly',Request:'readonly',Response:'readonly',Headers:'readonly',FormData:'readonly',File:'readonly',Blob:'readonly',fetch:'readonly',crypto:'readonly',document:'readonly',window:'readonly',HTMLCanvasElement:'readonly',Image:'readonly',ImageData:'readonly',FileReader:'readonly'}}});
