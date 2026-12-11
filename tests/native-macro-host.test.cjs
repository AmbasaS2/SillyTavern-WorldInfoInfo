const {test}=require('node:test'),assert=require('node:assert/strict');
const {registerHooks}=require('node:module');
const {resolve,join}=require('node:path'),{pathToFileURL}=require('node:url');
// Real, pinned ST parser, CST walker, macro registry, engine and core/variable
// definitions. Only unrelated browser services are stubbed. Never uses user data.
test('native ST 1.19.1 conditional preset and nested setvar outlet receipts', {skip:!process.env.STWII_NATIVE_HOST}, async()=>{
 const root=resolve(process.env.STWII_NATIVE_HOST,'public'), deps=resolve(process.env.STWII_NATIVE_DEPS);
 const url=p=>pathToFileURL(join(root,p)).href;
 const core=join(root,'scripts/macros');
 const data=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
 const utils=data("export const isFalseBoolean=x=>['off','false','0'].includes(x?.trim()?.toLowerCase());export const isTrueBoolean=x=>['on','true','1'].includes(x?.trim()?.toLowerCase());export const getStringHash=()=>1;");
 const lib=data("import * as chevrotain from 'chevrotain';export {chevrotain};export const seedrandom=()=>()=>0.5,droll={};");
 const script=data("export const extension_prompts=globalThis.__testNativeOutlets,chat_metadata={},main_api='openai';export const getMaxPromptTokens=()=>1000,getMaxContextTokens=()=>1000,getMaxResponseTokens=()=>100,getCurrentChatId=()=>1;");
 const diagnostics=data("export const createMacroRuntimeError=({message})=>new Error(message);export const logMacroRuntimeWarning=()=>{},logMacroInternalError=({error})=>{if(error)throw error;},logMacroRegisterWarning=()=>{},logMacroRegisterError=({message})=>{throw Error(message)},logMacroGeneralError=({error})=>{if(error instanceof Error)throw error;},logMacroSyntaxWarning=()=>{};");
 const map=new Map([[url('lib.js'),lib],[url('script.js'),script],[url('scripts/utils.js'),utils],['/scripts/utils.js',utils],[url('scripts/textgen-settings.js'),data('export const textgenerationwebui_banned_in_macros=[];')],[url('scripts/constants.js'),data("export const inject_ids={CUSTOM_WI_OUTLET:key=>'customWIOutlet_'+key};")],[url('scripts/macros/engine/MacroDiagnostics.js'),diagnostics]]);
 const hooks=registerHooks({resolve(specifier,ctx,next){
  if(specifier==='chevrotain')return next(specifier,{...ctx,parentURL:pathToFileURL(join(deps,'entry.mjs')).href});
  const full=specifier.startsWith('.')&&ctx.parentURL?.startsWith('file:')?new URL(specifier,ctx.parentURL).href:specifier;
  if(map.has(full))return {url:map.get(full),shortCircuit:true};
  return next(specifier,ctx);
 }});
 const variables=new Map([['scene','off']]);let writes=0;
 globalThis.__testNativeOutlets={customWIOutlet_flag:{value:'1'},customWIOutlet_per:{value:'Profile body.'},customWIOutlet_extra:{value:'Extra body.'}};
 globalThis.SillyTavern={getContext:()=>({variables:{local:{get:k=>variables.get(k)??'',set:(k,v)=>{writes++;variables.set(k,v)},has:k=>variables.has(k)},global:{}}})};
 try{
  const {MacroEngine:engine}=await import(pathToFileURL(join(core,'engine/MacroEngine.js')));
  const {MacroCstWalker:cstWalker}=await import(pathToFileURL(join(core,'engine/MacroCstWalker.js')));
  const {MacroRegistry:registry}=await import(pathToFileURL(join(core,'engine/MacroRegistry.js')));
  const {registerCoreMacros}=await import(pathToFileURL(join(core,'definitions/core-macros.js')));
  const {registerVariableMacros}=await import(pathToFileURL(join(core,'definitions/variable-macros.js')));
  registerCoreMacros();registerVariableMacros();
  const {observeOutletEvaluation,uniqueEvaluation}=await import('../outlet-observation.mjs');
  const rawFlag='{{// enable switch}}{{trim}}\n\n{{setvar::linked::{{outlet::flag}}}}{{trim}}\n{{setvar::active::1}}{{trim}}\n{{if {{.linked == 1}} }}\n{{setvar::active::0}}{{trim}}\n{{/if}}{{trim}}';
  const rawPer='{{// header comment}}\n{{// second comment}}{{trim}}\n\n{{if {{.scene == on}} }}\n\n{{external}}\n\n{{/if}}\n\n## Additional {{char}} Profile\n\nPrefix for {{user}}.\n\n{{outlet::per}}';
  const env={dynamicMacros:{char:'Bot',user:'User',external:'external data'},functions:{postProcess:x=>x},names:{char:'Bot',user:'User'}};
  const o=observeOutletEvaluation({engine,cstWalker});
  try{
   const flag=engine.evaluate(rawFlag,{...env,content:rawFlag});
   const per=engine.evaluate(rawPer,{...env,content:rawPer});
   assert.equal(variables.get('linked'),'1');
   assert.equal(String(variables.get('active')),'0');
   assert.equal(writes,3);
   assert.match(per,/Profile body\./);
   const receipts=o.since(0);
   assert.deepEqual(uniqueEvaluation(receipts,rawFlag,flag)?.controls,[{name:'flag',value:'1'}]);
   assert.deepEqual(uniqueEvaluation(receipts,rawPer,per)?.direct,[{name:'per',value:'Profile body.',direct:true}]);
   const preprocessed='Profile of <USER>:\n{{outlet::per}}';
   const pre=engine.evaluate(preprocessed,{...env,content:preprocessed});
   assert.equal(pre,'Profile of User:\nProfile body.');
   assert.deepEqual(uniqueEvaluation(o.since(0),preprocessed,pre)?.direct,[{name:'per',value:'Profile body.',direct:true}]);
   const post=s=>s+'!';
   engine.addPostProcessor(post,{priority:100,source:'test:unrelated'});
   try{
    const changed=engine.evaluate(rawFlag,{...env,content:rawFlag});
    const receipt=uniqueEvaluation(o.since(0),rawFlag,changed);
    assert.deepEqual(receipt?.controls,[{name:'flag',value:'1'}]);
    assert.deepEqual(receipt?.direct,[]);
   }finally{engine.removePostProcessor(post);}
   assert.equal(o.stats().macroPreprocessedCount,1);
   assert.equal(o.stats().macroChangedOutputCount,1);
  }finally{o.release();}
 }finally{hooks.deregister();delete globalThis.SillyTavern;delete globalThis.__testNativeOutlets;}
});
