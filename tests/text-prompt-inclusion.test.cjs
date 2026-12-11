const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=()=>import('../text-prompt-inclusion.mjs');
const positions={before:0,after:1,depth:4,anTop:2,anBottom:3};
const row=(uid,position,text,extra={})=>({entry:{world:'Book',uid,position,order:100,...extra},text,outlet:false});
const capture=rows=>({rows,observed:rows.length,truncated:false});
const config={api:'textgenerationwebui',template:'{{#if wiBefore}}{{wiBefore}}\n{{/if}}{{description}}\n',storyPosition:0,chatStart:'***',type:'normal',collapse:false,instruct:false};
function trace(overrides={}){
 const values={description:'Description',worldInfoBefore:'Real.',worldInfoAfter:'Absent.',storyString:'Real.\nDescription\n',mesExmString:'',generatedPromptCache:'',naiPreamble:'',main:'',personality:'',scenario:'',char:'Bot',user:'User',persona:'',beforeScenarioAnchor:'',afterScenarioAnchor:''};
 const messages=[{message:'User: Hello.\n',extra:'',injected:false}];
 const combined=values.storyString+'***\n'+messages[0].message;
 return {values,messages,ext:new Map(),config,combined,payload:combined,...overrides};
}
test('Text Completion verifies actual native story field and distinguishes unused field',async()=>{
 const {buildTextProof}=await load();
 const p=buildTextProof(capture([row(1,0,'Real.'),row(2,1,'Absent.')]),trace(),positions);
 assert.deepEqual([...p.proven],[['["Book",1]','Real.\n']]);
 assert.deepEqual([...p.excluded],[['["Book",2]','preset']]);
});
test('identical text in history is never native story provenance; unknown templates fail closed',async()=>{
 const {buildTextProof}=await load();
 const t=trace();t.values.storyString='Description\n';t.config={...config,template:'{{description}}\n'};
 t.messages[0].message='User: Real.\n';t.combined=t.payload=t.values.storyString+'***\n'+t.messages[0].message;
 let p=buildTextProof(capture([row(1,0,'Real.')]),t,positions);
 assert.equal(p.proven.size,0);assert.equal(p.excluded.size,0);
 t.config={...t.config,template:'{{customHelper description}}'};
 p=buildTextProof(capture([row(1,0,'Real.')]),t,positions);assert.equal(p.proven.size,0);
});
test('only a uniquely reconstructed native injected depth message counts',async()=>{
 const {buildTextProof}=await load();
 const t=trace();t.messages.unshift({message:'Depth.\n',extra:'',injected:true});
 t.ext.set('customDepthWI_2_0',{value:'Depth.',position:1,depth:2,role:0,dynamic:false});
 t.combined=t.payload=t.values.storyString+'***\n'+t.messages.map(x=>x.message).join('');
 const cap=capture([row(1,0,'Real.'),row(2,4,'Depth.',{depth:2,role:0})]);
 assert.equal(buildTextProof(cap,t,positions).proven.size,2);
 t.messages[0].injected=false;assert.equal(buildTextProof(cap,t,positions).proven.size,1);
 t.messages[0].injected=true;t.ext.set('other',{value:'Depth.',position:1,depth:3,role:0,dynamic:false});
 assert.equal(buildTextProof(cap,t,positions).proven.size,1);
});
test('different final assembly, truncated captures, duplicate IDs, and opaque templates fail closed',async()=>{
 const {buildTextProof}=await load();const t=trace();
 t.combined=t.payload='Different Real.';assert.equal(buildTextProof(capture([row(1,0,'Real.')]),t,positions).proven.size,0);
 assert.equal(buildTextProof({...capture([row(1,0,'Real.')]),truncated:true},trace(),positions).proven.size,0);
 assert.equal(buildTextProof(capture([row(1,0,'Real.'),row(1,0,'Real.')]),trace(),positions).proven.size,0);
});
function host(){
 const listeners=new Map();return {listeners,on:(k,fn)=>listeners.set(k,fn),removeListener:(k,fn)=>{if(listeners.get(k)===fn)listeners.delete(k);},emit:(k,v)=>listeners.get(k)?.(v)};
}
const types={GENERATE_BEFORE_COMBINE_PROMPTS:'before',GENERATE_AFTER_COMBINE_PROMPTS:'after'};
const data=()=>({api:config.api,combinedPrompt:null,storyString:'Real.\n',worldInfoBefore:'Real.',finalMesSend:[{message:'Hello',extensionPrompts:[],injected:false}]});
test('short-lived listeners correlate positive prompt, detach before CFG negative and reject modifications',async()=>{
 const {observeTextPromptAssembly}=await load();let h=host();
 let o=observeTextPromptAssembly(h,types,()=>config,()=>({}));assert.equal(h.listeners.size,2);
 h.emit('before',data());h.emit('after',{prompt:'Real.\nHello',dryRun:false});assert.equal(h.listeners.size,0);
 h.emit('before',data());assert.equal(o.take({prompt:'Real.\nHello'}).combined,'Real.\nHello');
 o=observeTextPromptAssembly(h,types,()=>config,()=>({}));h.emit('before',data());h.emit('after',{prompt:'Real.\nHello'});assert.equal(o.take({prompt:'changed'}),null);
 o=observeTextPromptAssembly(h,types,()=>config,()=>({}));h.emit('before',data());h.emit('after',{prompt:'Real.\nHello',dryRun:true});assert.equal(o.take({prompt:'Real.\nHello'}),null);assert.equal(h.listeners.size,0);
 o=observeTextPromptAssembly(h,types,()=>config,()=>({}));h.emit('before',data());h.emit('before',data());assert.equal(o.take({prompt:'Real.\nHello'}),null);assert.equal(h.listeners.size,0);
 o=observeTextPromptAssembly(h,types,()=>config,()=>({}));o.release();assert.equal(h.listeners.size,0);
});
test('NovelAI known Erato prefix is correlated with input, not negative prompt',async()=>{
 const {observeTextPromptAssembly}=await load();const h=host();const o=observeTextPromptAssembly(h,types,()=>({...config,api:'novel'}),()=>({}));
 h.emit('before',{...data(),api:'novel'});h.emit('after',{prompt:'Real.'});
 assert.equal(o.take({input:'<|startoftext|><|reserved_special_token81|>Real.'}).payload,'<|startoftext|><|reserved_special_token81|>Real.');
});

test('literal outlet in a used native story value is traced, but unused/duplicate-history and unknown macros never count',async()=>{
 const {buildTextProof}=await load();
 const outlet={...row(3,7,'Outlet fact.',{outletName:'memo'}),outlet:true};
 const t=trace();t.values.description='Description {{outlet::memo}}';
 t.values.storyString='Real.\nDescription Outlet fact.\n';
 t.ext.set('customWIOutlet_memo',{position:-1,value:'Outlet fact.',dynamic:false});
 t.combined=t.payload=t.values.storyString+'***\n'+t.messages[0].message;
 const cap=capture([row(1,0,'Real.'),outlet]);
 assert.equal(buildTextProof(cap,t,positions).proven.has('["Book",3]'),true);
 t.values.description='Description';t.values.storyString='Real.\nDescription\n';
 t.messages[0].message='User: Outlet fact.\n';t.combined=t.payload=t.values.storyString+'***\n'+t.messages[0].message;
 assert.equal(buildTextProof(cap,t,positions).proven.has('["Book",3]'),false);
 t.values.description='Description {{otherMacro}}';assert.equal(buildTextProof(cap,t,positions).proven.size,0);
});
test('static replay rejects mismatched closing tags and oversized repeated values',async()=>{
 const {buildTextProof}=await load();const t=trace();
 t.config={...config,template:'{{#if wiBefore}}{{wiBefore}}{{/unless}}'};
 assert.equal(buildTextProof(capture([row(1,0,'Real.')]),t,positions).proven.size,0);
 t.config={...config,template:'{{description}}'.repeat(1000)};
 t.values.description='a'.repeat(10000);
 assert.equal(buildTextProof(capture([row(1,0,'Real.')]),t,positions).proven.size,0);
});

test('empty macro and native-skipped entries do not erase verified Text Completion story or depth lore',async()=>{
 const {buildTextProof}=await load();
 const t=trace();t.messages.unshift({message:'Depth.\n',extra:'',injected:true});
 t.ext.set('customDepthWI_2_0',{value:'Depth.',position:1,depth:2,role:0,dynamic:false});
 t.combined=t.payload=t.values.storyString+'***\n'+t.messages.map(x=>x.message).join('');
 const cap=capture([
  {...row(1,0,'Real.',{world:'Global'}),native:true},
  {...row(1,0,'',{world:'External'}),native:true},
  {...row(2,4,'Depth.',{depth:2,role:0,world:'External'}),native:true},
  {...row(3,4,'Regex removed',{depth:2,role:0,world:'Global',stwiiNativeOmitted:true}),native:true}
 ]);
 assert.deepEqual([...buildTextProof(cap,t,positions).proven.keys()],['["Global",1]','["External",2]']);
 t.messages[0].injected=false;
 assert.deepEqual([...buildTextProof(cap,t,positions).proven.keys()],['["Global",1]']);
});

test('Text Completion native mixed books and literal name/outlet substitutions use actual correlated story',async()=>{
 const {buildTextProof}=await load(),t=trace();
 t.values.worldInfoBefore='Character.\nRendered global.';
 t.values.description='{{char}} and {{user}}: {{outlet::memo}}';
 t.values.storyString='Character.\nRendered global.\nBot and User: Outlet fact.\n';
 t.ext.set('customWIOutlet_memo',{value:'Outlet fact.',position:-1,dynamic:false});
 t.combined=t.payload=t.values.storyString+'***\n'+t.messages[0].message;
 const cap=capture([
  {...row(1,0,'Old global.',{world:'Global',stwiiNativeOrder:0}),native:true},
  {...row(1,0,'Character.',{world:'Character',stwiiNativeOrder:1}),native:true},
  {...row(2,7,'Outlet fact.',{world:'Global',outletName:'memo'}),outlet:true,native:true}
 ]);
 const proof=buildTextProof(cap,t,positions);
 assert.deepEqual([...proof.proven.keys()],['["Character",1]','["Global",1]','["Global",2]']);
 t.values.description='{{unknown}} and {{user}}: {{outlet::memo}}';
 assert.equal(buildTextProof(cap,t,positions).proven.size,0);
});

test('Text Completion validates outlet body name macros against the actual story',async()=>{
 const {buildTextProof}=await load(),t=trace();
 const raw='{{char}} remembers {{user}}.';
 t.values.description='{{outlet::memo}}';
 t.ext.set('customWIOutlet_memo',{value:raw,position:-1,dynamic:false});
 const cap=capture([row(1,0,'Real.'),{...row(2,7,raw,{outletName:'memo'}),outlet:true,native:true}]);
 const verify=body=>{
  t.values.storyString='Real.\n'+body+'\n';
  t.combined=t.payload=t.values.storyString+'***\n'+t.messages[0].message;
  return buildTextProof(cap,t,positions).proven.get('["Book",2]');
 };
 assert.equal(verify('Bot remembers User.'),'Bot remembers User.\n');
 assert.equal(verify(raw),raw+'\n');
 assert.equal(verify('Other remembers User.'),undefined);
});
