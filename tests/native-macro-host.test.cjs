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

   // Reproduce the reporter's control flow with synthetic lore. Real parser,
   // registry and macro execution; no replay of any actual user conversation.
   Object.assign(globalThis.__testNativeOutlets,{
    customWIOutlet_weave_ooc_link:{value:'1'},
    customWIOutlet_weave_ooc_trigger:{value:'1'},
    customWIOutlet_per:{value:'Synthetic personality fact.\nSecond detail.'},
   });
   variables.set('weave_sr','on');
   const weaveFlag='{{// control setup}}{{trim}}\n{{setvar::weave_ooc_linked::{{outlet::weave_ooc_link}}}}{{trim}}\n{{setvar::weave_ooc_triggered::{{outlet::weave_ooc_trigger}}}}{{trim}}\n{{setvar::weave_ooc_active::1}}{{trim}}\n{{if {{.weave_ooc_linked == 1}} }}\n{{setvar::weave_ooc_active::0}}{{trim}}\n{{if {{.weave_ooc_triggered == 1}} }}\n{{setvar::weave_ooc_active::1}}{{trim}}\n{{/if}}{{trim}}\n{{/if}}{{trim}}';
   const weaveFormat='{{if {{.weave_ooc_active == 1}} }}\nOOC output format\n{{/if}}{{trim}}';
   const weavePersona='{{if {{.weave_ooc_active == 1}} }}\nOOC conversational persona\n{{/if}}{{trim}}';
   const weavePer='{{// character settings}}{{trim}}\n{{if {{.weave_sr == on}} }}\nActive Character Context\n{{scene-reader-character}}\n{{/if}}\n\nAdditional {{char}} Personality Settings\n\nPrefix for {{user}}.\n\n{{outlet::per}}';
   const weaveEnv={...env,dynamicMacros:{...env.dynamicMacros,'scene-reader-character':'Synthetic scene analysis.'}};
   const evaluate=raw=>engine.evaluate(raw,{...weaveEnv,content:raw});
   const mark=o.mark(),control=evaluate(weaveFlag),format=evaluate(weaveFormat),persona=evaluate(weavePersona),personality=evaluate(weavePer);
   assert.equal(String(variables.get('weave_ooc_active')),'1');
   assert.match(format,/OOC output format/);assert.match(persona,/OOC conversational persona/);
   assert.match(personality,/Synthetic scene analysis\./);assert.match(personality,/Synthetic personality fact\./);
   const observed=o.since(mark);
   const flags=uniqueEvaluation(observed,weaveFlag,control);
   const perReceipt=uniqueEvaluation(observed,weavePer,personality);
   assert.deepEqual(flags?.controls,[{name:'weave_ooc_link',value:'1'},{name:'weave_ooc_trigger',value:'1'}]);
   assert.deepEqual(perReceipt?.direct,[{name:'per',value:'Synthetic personality fact.\nSecond detail.',direct:true}]);
   const {buildTraceEvidence}=await import('../prompt-inclusion.mjs');
   const {confirmStructuredProof}=await import('../stlo-metrics-link.mjs');
   const names=['weave_ooc_link','weave_ooc_trigger','per'];
   const rows=names.map((name,i)=>({entry:{world:'Synthetic',uid:i+1,position:7,order:100,outletName:name},text:globalThis.__testNativeOutlets['customWIOutlet_'+name].value,outlet:true,native:true}));
   const capture={rows,observed:3};
   const head={role:'user',content:'Previous message.'},tail={role:'assistant',content:'Recent message.'};
   const native={role:'system',content:[format,persona,personality].join('\n')};
   const messages=[head,native,tail];
   const node=(id,role,content)=>({id,parent:id,role,content,name:'',tools:false});
   const trace={nodes:[node('head','user',head.content),node('format','system',format),node('persona','system',persona),node('per','system',personality),node('tail','assistant',tail.content)],
    prompts:[{id:'control',role:'system',raw:weaveFlag,content:control,evaluation:flags},{id:'per',role:'system',raw:weavePer,content:personality,evaluation:perReceipt}],
    extensions:new Map(rows.map(r=>['customWIOutlet_'+r.entry.outletName,{position:-1,value:r.text}])),history:new Map(),squashed:true,type:'normal'};
   const proof=buildTraceEvidence(capture,{messages,squashed:true,beforePosition:0,afterPosition:1},trace);
   assert.deepEqual([...proof.controls],['["Synthetic",1]','["Synthetic",2]']);
   assert.deepEqual(proof.blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Synthetic",3]']);
   const original=messages.map(message=>({...message,origin:message}));
   const final=[head,{...native,content:['Altered format and persona',personality].join('\n')},tail];
   const diagnostics={};
   assert.deepEqual([...confirmStructuredProof(proof.blocks,final,original,diagnostics).keys()],['["Synthetic",3]']);
   assert.equal(diagnostics.sourceCopyProofCount,1);
   // Turning off the trigger must not change the independently injected per.
   globalThis.__testNativeOutlets.customWIOutlet_weave_ooc_trigger.value='0';
   evaluate(weaveFlag);
   assert.equal(String(variables.get('weave_ooc_active')),'0');
   assert.doesNotMatch(evaluate(weaveFormat),/OOC output format/);
   assert.doesNotMatch(evaluate(weavePersona),/OOC conversational persona/);
   assert.match(evaluate(weavePer),/Synthetic personality fact\./);
  }finally{o.release();}
 }finally{hooks.deregister();delete globalThis.SillyTavern;delete globalThis.__testNativeOutlets;}
});
