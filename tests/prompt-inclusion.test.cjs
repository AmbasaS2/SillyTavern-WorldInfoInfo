const {test}=require('node:test'),assert=require('node:assert/strict');
const mod=()=>import('../prompt-inclusion.mjs');
const entry=(uid,position,order=100,extra={})=>({world:'Book',uid,position,order,...extra});
const row=(uid,position,text,extra={})=>({entry:entry(uid,position,100,extra),text,outlet:position===7});
const node=(id,content,parent=id,role='system')=>({id,parent,role,content,name:'',tools:false});
const req=(content,role='system')=>({content,role});
function fixture(rows,nodes,messages,extra={}){
 const capture={rows,observed:rows.length};
 const info={messages,beforePosition:0,afterPosition:1,depthPosition:4,anTopPosition:2,anBottomPosition:3,formatWorldInfo:s=>s,squashed:false,...extra.info};
 const trace={nodes,extensions:new Map(),prompts:[],history:new Map(),squashed:false,type:'normal',...extra.trace};
 return {capture,info,trace};
}
test('native before/after and squash are proven from actual dedicated message, disabled duplicate is excluded',async()=>{
 const {buildTraceEvidence}=await mod();
 const first=req('intro\nA\nB'),{capture,info,trace}=fixture([row(1,0,'A'),row(2,1,'B'),row(3,0,'unused')],[node('main','intro'),node('worldInfoAfter','B'),node('chatHistory-1','A','chatHistory')],[req('intro\nB\nA')],{info:{squashed:true},trace:{squashed:true,disabledBefore:true}});
 const result=buildTraceEvidence(capture,info,trace);
 assert.deepEqual(result.blocks.flatMap(x=>x.entries.map(e=>e.key)),['["Book",2]']);
 assert.deepEqual([...result.excluded],[['["Book",1]','preset'],['["Book",3]','preset']]);
 info.messages=[first];assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('depth proof uses native slot and exact actual prepared history; a similar old chat never substitutes',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,4,'depth memory',{depth:1,role:0}),row(2,4,'too deep',{depth:3,role:0})];
 // reverse pool: original, depth1, original, depth3, original.
 const {capture,info,trace}=fixture(rows,[node('chatHistory-4','depth memory','chatHistory'),node('chatHistory-5','old chat','chatHistory','user')],[req('depth memory'),req('old chat','user')],{trace:{
 extensions:new Map([['customDepthWI_1_0',{value:'depth memory',position:1,depth:1,role:0}],['customDepthWI_3_0',{value:'too deep',position:1,depth:3,role:0}]]),
 history:new Map([['chatHistory-5',{raw:'old chat',content:'old chat',role:'user'}],['chatHistory-4',{raw:'depth memory',content:'depth memory',role:'system'}],['chatHistory-3',{raw:'other',content:'other',role:'assistant'}]])
 }});
 const result=buildTraceEvidence(capture,info,trace);
 assert.deepEqual(result.blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
 assert.equal(result.excluded.get('["Book",2]'),'context');
 trace.history.get('chatHistory-4').raw='not injection';
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('direct outlet macro in an actual preset is proof; matching user history without macro is not',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,7,'Outlet text',{outletName:'memory'})];
 const {capture,info,trace}=fixture(rows,[node('main','Before\nOutlet text')],[req('Before\nOutlet text')],{trace:{
 extensions:new Map([['customWIOutlet_memory',{value:'Outlet text',position:-1}]]),prompts:[{id:'main',role:'system',raw:'Before\n{{outlet::memory}}',content:'Before\nOutlet text'}]
 }});
 assert.equal(buildTraceEvidence(capture,info,trace).blocks[0].entries[0].key,'["Book",1]');
 trace.prompts[0].raw='Before\nOutlet text';assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
 trace.prompts[0].raw='Before\n{{outlet::memory}}';info.messages[0].content='changed';assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('observing native assembly preserves returns and restores inherited methods',async()=>{
 const {observePromptAssembly,buildTraceEvidence}=await mod();
 const original={
 getPromptCollection(){return {collection:[this.preparePrompt({identifier:'main',role:'system',content:'{{outlet::memory}}'})]};},
 preparePrompt(p){return {...p,content:p.content.replace('{{outlet::memory}}','value')};},
 setChatCompletion(c){this.messages=c.getMessages();return 42;},
 isPromptDisabledForActiveCharacter(){return false;}
 };
 const manager=Object.create(original);manager.serviceSettings={squash_system_messages:false};
 const observer=observePromptAssembly(manager,()=>({customWIOutlet_memory:{position:-1,value:'value'}}),'normal');
 const prompts=manager.getPromptCollection('normal');
 const root={getCollection:()=>[{identifier:'main',getCollection:()=>[{identifier:'main',role:'system',content:prompts.collection[0].content}]}]};
 assert.equal(manager.setChatCompletion({getMessages:()=>root}),42);
 const trace=observer.take();
 assert.equal(manager.preparePrompt,original.preparePrompt);assert.equal(Object.hasOwn(manager,'preparePrompt'),false);
 const {capture,info}=fixture([row(1,7,'value',{outletName:'memory'})],[],[req('value')]);
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,1);
});
test('unrelated opaque macro or conditional group cannot erase exact depth proof',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,4,'depth memory',{depth:1,role:0})];
 const nodes=[node('chatHistory-3','depth memory','chatHistory'),node('chatHistory-4','old chat','chatHistory','user'),node('chatHistory-1','expanded value','chatHistory','assistant'),node('chatHistory-2','older','chatHistory','user')];
 const ordered=[nodes[2],nodes[3],nodes[0],nodes[1]];
 const {capture,info,trace}=fixture(rows,ordered,ordered.map(n=>req(n.content,n.role)),{trace:{
  extensions:new Map([['customDepthWI_1_0',{value:'depth memory',position:1,depth:1,role:0}],['other',{value:'{{getvar::example}}',position:1,depth:3,role:2,dynamic:true}]]),
  history:new Map([['chatHistory-4',{raw:'old chat',content:'old chat',role:'user'}],['chatHistory-3',{raw:'depth memory',content:'depth memory',role:'system'}],['chatHistory-2',{raw:'older',content:'older',role:'user'}],['chatHistory-1',{raw:'expanded value',content:'expanded value',role:'assistant'}]])
 }});
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
 trace.history.get('chatHistory-3').raw='different';
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('uncertain earlier slot and identical chat text do not become proof',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,4,'depth memory',{depth:1,role:0})];
 const nodes=[node('chatHistory-1','older','chatHistory','user'),node('chatHistory-2','depth memory','chatHistory'),node('chatHistory-3','depth memory','chatHistory'),node('chatHistory-4','maybe macro','chatHistory')];
 const {capture,info,trace}=fixture(rows,nodes,nodes.map(n=>req(n.content,n.role)),{trace:{
  extensions:new Map([['unknown',{value:'{{getvar::example}}',position:1,depth:0,role:0}],['customDepthWI_1_0',{value:'depth memory',position:1,depth:1,role:0}]]),
  history:new Map(nodes.map(n=>[n.id,{raw:n.content,content:n.content,role:n.role}]))
 }});
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('absolute main and relative prompt moved into its native bucket preserve separate depth lore',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,4,'memory',{depth:1,role:0})];
 const nodes=[node('chatHistory-1','older','chatHistory','user'),node('chatHistory-2','memory','chatHistory'),node('chatHistory-3','recent','chatHistory','user'),node('chatHistory-4','main\nnote','chatHistory')];
 const {capture,info,trace}=fixture(rows,nodes,nodes.map(n=>req(n.content,n.role)),{trace:{
  prompts:[{id:'main',position:1,depth:0,role:'system',order:100,content:'main'},{id:'authorsNote',position:0,relativePosition:'end',role:'system',content:'note'}],
  extensions:new Map([['customDepthWI_1_0',{value:'memory',position:1,depth:1,role:0}]]),
  history:new Map(nodes.map(n=>[n.id,{raw:n.content,content:n.content,role:n.role}]))
 }});
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
});
test('whole-prompt diagnostic limit does not erase actual dedicated source proof',async()=>{
 const {buildTraceEvidence}=await mod();
 const nodes=[node('worldInfoAfter','Real'),node('chatHistory-1','x'.repeat(530000),'chatHistory','user')];
 const {capture,info,trace}=fixture([row(1,1,'Real')],nodes,nodes.map(n=>req(n.content,n.role)));
 capture.promptLimited=true;
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,1);
});

test('concurrent native assemblies reuse history IDs without stealing the live request trace',async()=>{
 const {observePromptAssembly,buildTraceEvidence}=await mod();
 class NativeMessage{
  static fromPromptAsync(p){return Promise.resolve({identifier:p.identifier,role:p.role,content:p.content});}
 }
 const originalFrom=NativeMessage.fromPromptAsync;
 const manager={
  serviceSettings:{squash_system_messages:true},
  getPromptCollection(){return {collection:[this.preparePrompt({identifier:'main',role:'system',content:'main'})]};},
  preparePrompt(p){return {...p};},
  setChatCompletion(c){this.messages=c.getMessages();}
 };
 const original=manager.preparePrompt,ext={customDepthWI_0_0:{value:'live memory',position:1,depth:0,role:0}};
 const obs=observePromptAssembly(manager,()=>ext,'normal',null,NativeMessage);
 const live=manager.getPromptCollection('normal'),dry=manager.getPromptCollection('normal');
 const dryPrompt=manager.preparePrompt({identifier:'chatHistory-2',role:'user',content:'dry old text'});
 const livePrompt=manager.preparePrompt({identifier:'chatHistory-2',role:'system',content:'live memory'});
 const [dryMain,liveMain,dryMessage,liveMessage,liveOld]=await Promise.all([
  NativeMessage.fromPromptAsync(dry.collection[0]),NativeMessage.fromPromptAsync(live.collection[0]),
  NativeMessage.fromPromptAsync(dryPrompt),NativeMessage.fromPromptAsync(livePrompt),
  NativeMessage.fromPromptAsync(manager.preparePrompt({identifier:'chatHistory-1',role:'user',content:'old'}))
 ]);
 const make=(main,history)=>({getMessages:()=>({getCollection:()=>[
  {identifier:'main',getCollection:()=>[main]},{identifier:'chatHistory',getCollection:()=>history}
 ]}),getChat:()=>[req(main.content),...history.map(n=>req(n.content,n.role))]});
 const dryCompletion=make(dryMain,[dryMessage]),liveCompletion=make(liveMain,[liveOld,liveMessage]);
 manager.setChatCompletion(dryCompletion);const dryArray=dryCompletion.getChat();
 manager.setChatCompletion(liveCompletion);const liveArray=liveCompletion.getChat();
 assert.equal(dryArray[1].content,'dry old text');
 const trace=obs.take(liveArray);
 assert.equal(trace.history.get('chatHistory-2').raw,'live memory');
 assert.equal(trace.collectionKnown,true);
 assert.equal(trace.structure.getCollection()[1].getCollection()[1],liveMessage);
 assert.equal(manager.preparePrompt,original);assert.equal(NativeMessage.fromPromptAsync,originalFrom);
 const {capture,info}=fixture([row(1,4,'live memory',{depth:0,role:0})],[],liveArray,{info:{squashed:true}});
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
});

test('a copied request array retains native proof when its ordered message objects are unchanged',async()=>{
 const {observePromptAssembly,buildTraceEvidence}=await mod();
 const manager={getPromptCollection:()=>({collection:[]}),preparePrompt:p=>p,setChatCompletion(){}};
 const observer=observePromptAssembly(manager,()=>({}),'normal');
 const other=req('Earlier history','user');
 const wire=[req('Real'),other];
 const completion={getMessages:()=>({getCollection:()=>[
  {identifier:'worldInfoAfter',getCollection:()=>[{identifier:'worldInfoAfter',role:'system',content:'Real'}]},
  {identifier:'chatHistory',getCollection:()=>[{identifier:'chatHistory-1',role:'user',content:'Earlier history'}]}
 ]}),getChat:()=>wire};
 manager.getPromptCollection('normal');manager.setChatCompletion(completion);completion.getChat();
 other.content='Updated history';
 const messages=wire.slice();
 const trace=observer.take(messages);
 assert.equal(trace.originals[1],other);
 assert.equal(trace.messages[1].content,'Earlier history');
 const {capture,info}=fixture([row(1,1,'Real')],[],messages);
 assert.deepEqual(buildTraceEvidence(capture,{...info,messages:trace.messages},trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
});

test('squashing preserves the native break caused by an empty non-system message',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,1,'Real')],nodes=[node('main','main'),node('chatHistory-1','','chatHistory','assistant'),node('worldInfoAfter','Real')];
 const {capture,info,trace}=fixture(rows,nodes,[req('main'),req('Real')],{info:{squashed:true},trace:{squashed:true}});
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
});

test('sparse native preset indices do not erase verified evidence for other prompts',async()=>{
 const {observePromptAssembly,buildTraceEvidence}=await mod();
 const manager={serviceSettings:{squash_system_messages:false},getPromptCollection(){return {collection:[]}},preparePrompt(p){return p},setChatCompletion(c){this.messages=c.getMessages();}};
 const observer=observePromptAssembly(manager,()=>({}),'normal');
 manager.getPromptCollection('normal');
 const items=[];
 items[2]={identifier:'worldInfoAfter',getCollection:()=>[{identifier:'worldInfoAfter',role:'system',content:'Real'}]};
 const c={getMessages:()=>({getCollection:()=>items}),getChat:()=>[req('Real')]};
 manager.setChatCompletion(c);
 const messages=c.getChat(),trace=observer.take(messages);
 const {capture,info}=fixture([row(1,1,'Real')],[],messages);
 assert.equal(trace.nodes.length,1);
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
});

test('native empty macro and host-skipped Regex entries cannot hide actual lore in a shared slot or outlet',async()=>{
 const {buildTraceEvidence}=await mod();
 const {buildStructuredProof,confirmStructuredProof,buildInjectionRecords}=await import('../stlo-metrics-link.mjs');
 const {createInsightCapture,verifiedInsightRows,hasCompleteEvidence,inspectInsight}=await import('../lore-insight.mjs');
 const r=(uid,position,text,extra={})=>({...row(uid,position,text,extra),native:true});
 const rows=[
  r(1,0,'',{world:'Global'}),
  r(1,0,'Actual global lore',{world:'Personal extension'}),
  r(2,0,'Erased by Regex',{world:'Global',stwiiNativeOmitted:true}),
  r(3,7,'',{world:'Global',outletName:'memory'}),
  r(4,7,'Actual outlet lore',{world:'Extension',outletName:'memory'}),
 ];
 const {info,trace}=fixture(rows,[node('worldInfoBefore','Actual global lore'),node('main','Actual outlet lore')],[req('Actual global lore'),req('Actual outlet lore')],{trace:{
  extensions:new Map([['customWIOutlet_memory',{position:-1,value:'Actual outlet lore'}]]),
  prompts:[{id:'main',role:'system',raw:'{{outlet::memory}}',content:'Actual outlet lore'}]
 }});
 const cap=createInsightCapture(1,'test',rows.length);
 for(const rr of rows)cap.add(rr.entry,rr.text,rr.outlet,true);
 cap.seal(rows.map(rr=>rr.entry));
 const proof=buildTraceEvidence(cap,info,trace);
 const expected=['["Personal extension",1]','["Extension",4]'];
 assert.deepEqual(proof.blocks.flatMap(b=>b.entries.map(e=>e.key)),expected);
 const structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{identifier:'worldInfoBefore',role:'system',content:'Actual global lore'}]}]};
 assert.deepEqual(buildStructuredProof(cap,{...info,structure}).flatMap(b=>b.entries.map(e=>e.key)),expected.slice(0,1));
 cap.setPrompt(info.messages.map(m=>m.content),null,'request');
 cap.proven=confirmStructuredProof(proof.blocks,info.messages);
 assert.deepEqual(verifiedInsightRows(cap).map(x=>JSON.stringify([x.entry.world,x.entry.uid])),expected);
 assert.equal(hasCompleteEvidence(cap),true);
 assert.deepEqual(buildInjectionRecords(cap,()=>true,true).records.map(x=>x.status),['excluded','confirmed','excluded','excluded','confirmed']);
 assert.deepEqual(inspectInsight(cap).filter(x=>x.sourceVerified).map(x=>JSON.stringify([x.entry.world,x.entry.uid])),expected);
 // The identical body in ordinary history is NOT a native insertion.
 trace.nodes[0]=node('chatHistory-1','Actual global lore','chatHistory');
 trace.prompts[0].raw='Actual outlet lore';
 assert.equal(buildTraceEvidence(cap,info,trace).blocks.length,0);
});
test('empty macro in the same native depth slot does not suppress nonempty lore',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[{...row(1,4,'depth memory',{depth:1,role:0,world:'Global'}),native:true},
  {...row(1,4,'',{depth:1,role:0,world:'Extension'}),native:true}];
 const {capture,info,trace}=fixture(rows,[node('chatHistory-4','depth memory','chatHistory'),node('chatHistory-5','old chat','chatHistory','user')],[req('depth memory'),req('old chat','user')],{trace:{
  extensions:new Map([['customDepthWI_1_0',{value:'depth memory',position:1,depth:1,role:0}]]),
  history:new Map([['chatHistory-5',{raw:'old chat',content:'old chat',role:'user'}],['chatHistory-4',{raw:'depth memory',content:'depth memory',role:'system'}],['chatHistory-3',{raw:'other',content:'other',role:'assistant'}]])
 }});
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Global",1]']);
});

test('mixed literal name macros and outlet require exact native prepared output, not a matching chat phrase',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,7,'Outlet text',{outletName:'memo'})],names={char:'Bot',user:'User'};
 const prompt={id:'main',role:'system',raw:'{{char}} and {{user}}\n{{outlet::memo}}',content:'Bot and User\nOutlet text',names};
 const {capture,info,trace}=fixture(rows,[node('main',prompt.content)],[req(prompt.content)],{trace:{
  extensions:new Map([['customWIOutlet_memo',{value:'Outlet text',position:-1}]]),prompts:[prompt]
 }});
 assert.equal(buildTraceEvidence(capture,info,trace).blocks[0].entries[0].key,'["Book",1]');
 prompt.raw='{{other}} and {{user}}\n{{outlet::memo}}';
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
 prompt.raw='{{char}} and {{user}}\nOutlet text';
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
 prompt.raw='{{char}} and {{user}}\n{{outlet::memo}}';prompt.names={char:'Wrong',user:'User'};
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('global and character entries with the same UID survive one native Regex change, even after listener reordering',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[
  {...row(1,0,'global raw',{world:'Global',stwiiNativeOrder:0}),native:true},
  {...row(1,0,'character text',{world:'Character',stwiiNativeOrder:1}),native:true}
 ];
 const body='character text\nglobal rendered';
 const prompt={id:'worldInfoBefore',role:'system',raw:body,content:body};
 const {capture,info,trace}=fixture(rows.slice().reverse(),[node('worldInfoBefore',body)],[req(body)],{trace:{prompts:[prompt]}});
 const result=buildTraceEvidence(capture,info,trace);
 assert.deepEqual(result.blocks[0].entries.map(e=>[e.key,e.text]),[['["Character",1]','character text\n'],['["Global",1]','global rendered\n']]);
 delete prompt.raw;
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
 prompt.raw=body;trace.nodes[0].parent='chatHistory';
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('native before/after with a name macro in its format is proven from exact raw preparation',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[{...row(1,0,'first',{world:'Global'}),native:true},{...row(2,0,'second'),native:true}];
 const raw='{{char}}: second\nfirst',body='Bot: second\nfirst';
 const prompt={id:'worldInfoBefore',role:'system',raw,content:body,names:{char:'Bot',user:'User'}};
 const {capture,info,trace}=fixture(rows,[node('worldInfoBefore',body)],[req(body)],{info:{formatWorldInfo:s=>'{{char}}: '+s},trace:{prompts:[prompt]}});
 assert.equal(buildTraceEvidence(capture,info,trace).blocks[0].entries.length,2);
 prompt.names.char='Other';assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});
test('host observer retains raw native before/after slots and observed name context',async()=>{
 const {observePromptAssembly}=await mod();
 const manager={
  getPromptCollection(){return {collection:[this.preparePrompt({identifier:'worldInfoBefore',role:'system',content:'{{char}}: A'})]};},
  preparePrompt(p){return {...p,content:p.content.replace('{{char}}','Bot')};},
  setChatCompletion(c){this.messages=c.getMessages();}
 };
 const observer=observePromptAssembly(manager,()=>({}),'normal',null,null,()=>({char:'Bot',user:'User'}));
 const prompts=manager.getPromptCollection('normal');
 const root={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[prompts.collection[0]]}]};
 manager.setChatCompletion({getMessages:()=>root});
 const trace=observer.take();
 assert.equal(trace.prompts[0].raw,'{{char}}: A');assert.deepEqual(trace.prompts[0].names,{char:'Bot',user:'User'});
});

test('WEAVE-style outlet body with a name macro is verified only against the actual prompt',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,7,'{{char}} remembers {{user}}.',{world:'Global',outletName:'memo'})];
 const names={char:'Bot',user:'User'};
 const prompt={id:'main',role:'system',raw:'{{char}}:\n{{outlet::memo}}',content:'Bot:\nBot remembers User.',names};
 const {capture,info,trace}=fixture(rows,[node('main',prompt.content)],[req(prompt.content)],{trace:{
  extensions:new Map([['customWIOutlet_memo',{value:rows[0].text,position:-1}]]),prompts:[prompt]
 }});
 const verify=body=>{
  prompt.content=body;trace.nodes[0].content=body;info.messages[0].content=body;
  return buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries);
 };
 assert.deepEqual(verify('Bot:\nBot remembers User.'),[{key:'["Global",1]',text:'Bot remembers User.\n',outlet:true}]);
 assert.deepEqual(verify('Bot:\n{{char}} remembers {{user}}.'),[{key:'["Global",1]',text:'{{char}} remembers {{user}}.\n',outlet:true}]);
 assert.deepEqual(verify('Bot:\nOther remembers User.'),[]);
 prompt.raw='{{char}}:\n{{unknown::memo}}';
 assert.deepEqual(verify('Bot:\nBot remembers User.'),[]);
});

test('actual runtime receipts prove distinct outlets in a conditional-rich absolute prompt and a matching extension group',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,7,'Persona details.',{outletName:'per'}),row(2,7,'Extra details.',{outletName:'extra'}),row(3,7,'1',{outletName:'flag'})];
 const raw='{{// comment}}{{trim}}\n{{if {{.scene == on}}}} {{external}} {{/if}}\nProfile:\n{{outlet::per}}';
 const extRaw='{{external}}: {{outlet::extra}}{{trim}}';
 const prepared='Profile:\nPersona details.',external='Other: Extra details.';
 const direct=(raw,output,name,value)=>({raw,output,direct:[{name,value,direct:true}],controls:[]});
 const controlRaw='{{setvar::link::{{outlet::flag}}}}';
 const control={raw:controlRaw,output:'',direct:[],controls:[{name:'flag',value:'1'}]};
 const nodes=[node('chatHistory-1','chat 1','chatHistory','user'),node('chatHistory-2',prepared,'chatHistory','user'),node('chatHistory-3',external,'chatHistory','system')];
 const {capture,info,trace}=fixture(rows,nodes,nodes.map(n=>req(n.content,n.role)),{trace:{
  extensions:new Map([['customWIOutlet_per',{position:-1,value:rows[0].text}],['customWIOutlet_extra',{position:-1,value:rows[1].text}],['customWIOutlet_flag',{position:-1,value:'1'}],['other',{position:1,depth:0,role:0,value:extRaw}]]),
  prompts:[{id:'absolute',role:'user',position:1,depth:0,order:7,raw,content:prepared,evaluation:direct(raw,prepared,'per',rows[0].text)},{id:'flag',role:'system',raw:controlRaw,content:'',evaluation:control}],
  macroEvaluations:[direct(extRaw,external,'extra',rows[1].text)],
  history:new Map(nodes.map(n=>[n.id,{raw:n.content,content:n.content,role:n.role}]))
 }});
 const keys=result=>result.blocks.flatMap(b=>b.entries.map(e=>e.key));
 assert.deepEqual(keys(buildTraceEvidence(capture,info,trace)).sort(),['["Book",1]','["Book",2]']);
 assert.deepEqual([...buildTraceEvidence(capture,info,trace).controls],['["Book",3]']);
 // No receipt means no proof for a complex macro, even if text matches.
 delete trace.prompts[0].evaluation;assert.deepEqual(keys(buildTraceEvidence(capture,info,trace)),['["Book",2]']);
 // Runtime ambiguity in the same group cannot be resolved by a text hit.
 trace.macroEvaluations.push(direct(extRaw,'A different output','extra',rows[1].text));
 assert.deepEqual(keys(buildTraceEvidence(capture,info,trace)),[]);
});
test('legacy inline comment and trim with an exact outlet output, but not unknown macros',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,7,'Body',{outletName:'memo'})],p={id:'main',role:'system',raw:'{{// comment}}{{trim}}\n{{outlet::memo}}{{trim}}',content:'Body'};
 const {capture,info,trace}=fixture(rows,[node('main','Body')],[req('Body')],{trace:{prompts:[p],extensions:new Map([['customWIOutlet_memo',{position:-1,value:'Body'}]])}});
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,1);
 p.raw='{{unknown}}{{trim}}\n{{outlet::memo}}';
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});

test('opaque extension group retains exact prepared-role prefix proof, not history-only hits',async()=>{
 const {buildTraceEvidence}=await mod();
 const rows=[row(1,7,'Profile body.',{outletName:'per'})];
 const raw='Profile:\n{{outlet::per}}',prepared='Profile:\nProfile body.',group=prepared+'\nexternal result';
 const nodes=[node('chatHistory-1','chat','chatHistory','user'),node('chatHistory-2',group,'chatHistory','user')];
 const {capture,info,trace}=fixture(rows,nodes,nodes.map(n=>req(n.content,n.role)),{trace:{
  extensions:new Map([['customWIOutlet_per',{position:-1,value:rows[0].text}],['other',{position:1,depth:0,role:1,value:'{{unknown}}'}]]),
  prompts:[{id:'absolute',role:'user',position:1,depth:0,order:100,raw,content:prepared}],
  history:new Map(nodes.map(n=>[n.id,{raw:n.content,content:n.content,role:n.role}]))
 }});
 assert.deepEqual(buildTraceEvidence(capture,info,trace).blocks.flatMap(b=>b.entries.map(e=>e.key)),['["Book",1]']);
 trace.history.get('chatHistory-2').raw='unrelated\n'+prepared;
 assert.equal(buildTraceEvidence(capture,info,trace).blocks.length,0);
});

test('prepared outlet source is retained separately from an opaque in-chat group for final request proof',async()=>{
 const {buildTraceEvidence}=await mod();
 const {confirmStructuredProof}=await import('../stlo-metrics-link.mjs');
 const rows=[row(1,7,'Full personality body.\nSecond line.',{outletName:'per'})];
 const raw='{{// setup}}{{trim}}\n{{if {{.scene == on}} }}{{external}}{{/if}}\nAdditional {{char}} Personality Settings\n{{outlet::per}}';
 const prepared='Additional Bot Personality Settings\nFull personality body.\nSecond line.';
 const group=prepared+'\nSibling external output';
 const nodes=[node('chatHistory-1','chat','chatHistory','user'),node('chatHistory-2',group,'chatHistory','user')];
 const {capture,info,trace}=fixture(rows,nodes,nodes.map(n=>req(n.content,n.role)),{trace:{
  extensions:new Map([['customWIOutlet_per',{position:-1,value:rows[0].text}],['other',{position:1,depth:0,role:1,value:'{{unknown}}'}]]),
  prompts:[{id:'absolute',role:'user',position:1,depth:0,order:100,raw,content:prepared,evaluation:{raw,output:prepared,direct:[{name:'per',value:rows[0].text,direct:true}],controls:[]}}],
  history:new Map(nodes.map(n=>[n.id,{raw:n.content,content:n.content,role:n.role}]))
 }});
 const {blocks}=buildTraceEvidence(capture,info,trace);
 assert.equal(blocks.length,1);assert.equal(blocks[0].outletSources.get('["Book",1]'),prepared);
 const original=info.messages.map(message=>({...message,origin:message}));
 const copy={...info.messages[1],content:prepared+'\nChanged sibling'};
 const diagnostics={};
 assert.equal(confirmStructuredProof(blocks,[info.messages[0],copy],original,diagnostics).size,1);
 assert.equal(diagnostics.sourceCopyProofCount,1);
 assert.equal(confirmStructuredProof(blocks.map(({outletSources,...b})=>b),[info.messages[0],copy],original).size,0);
 assert.equal(confirmStructuredProof(blocks,[info.messages[0],copy]).size,0);
 assert.equal(confirmStructuredProof(blocks,[info.messages[0],{...copy},copy],original).size,0);
 assert.equal(confirmStructuredProof(blocks,[info.messages[0],{...copy,role:'assistant'}],original).size,0);
 assert.equal(confirmStructuredProof(blocks,[info.messages[0],{...copy,content:copy.content.replace('Second line.','Changed line.')}],original).size,0);
});
