const {test}=require('node:test');
const assert=require('node:assert/strict');
const mod=()=>import('../stlo-metrics-link.mjs');
const entry=(uid,position=0,order=0)=>({world:'Book',uid,position,order,stwiiJevRecall:true});
test('companion lookup, measure, exact key type, unpadded count and independent fallback',async()=>{
 const {connectStloMetrics}=await mod();const handle={},ctx={generation:handle,tokenizer:'tok'};let lookup,measure,fallback=0;
 const bridge={version:1,context:()=>ctx,lookup:d=>{lookup=d;return d.text==='same\n'?13:null},measure:async d=>{measure=d;return 17}};
 const link=connectStloMetrics(()=>bridge),local=async()=>{fallback++;return 23};
 assert.equal(await link.count(entry('1'),'same\n',local,()=>true),13);
 assert.equal(await link.count(entry(1),'excerpt\n',local,()=>true),17);
 assert.equal(lookup.target,'["Book",1]');assert.equal(measure.target,'["Book",1]');assert.equal(measure.text,'excerpt\n');assert.equal(measure.padding,undefined);assert.equal(fallback,0);
 bridge.measure=async()=>null;
 assert.equal(await link.count(entry(1),'other\n',local,()=>true),23);
 assert.equal(connectStloMetrics(()=>null),null);assert.equal(connectStloMetrics(()=>({version:2})),null);
});
test('stale companion handles never revive, selection data remains positive observed and bounded',async()=>{
 const {connectStloMetrics}=await mod();const handle={},ctx={generation:handle,tokenizer:'tok'};let current=ctx,resolve,called=0;
 const bridge={version:1,context:()=>current,selection:()=>({decision:'include',source:'adaptive-role',score:0.7,budget:'accepted',activated:true,body:'private'}),measure:()=>new Promise(r=>{resolve=r}),publishInjection:()=>{called++;return true}};
 const link=connectStloMetrics(()=>bridge);
 assert.deepEqual(link.selection(entry(1)),{source:'adaptive-role',score:0.7,accepted:true});
 assert.equal(link.selection({...entry(1),stwiiJevRecall:false}),null);
 const pending=link.count(entry(1),'text\n',async()=>99,()=>true);
 current={generation:{},tokenizer:'tok'};assert.equal(link.live(),false);current=ctx;
 resolve(17);assert.equal(await pending,99);assert.equal(link.live(),false);assert.equal(link.publish([],true),false);assert.equal(called,0);
});
function fixture(){
 const rows=[{entry:entry(1,0,100),text:'first'},{entry:entry(2,0,10),text:'second'},{entry:entry(3,4,10),text:'third'}];
 const first={role:'system',content:'<wi>second\nfirst</wi>'},second={role:'system',content:'third'};
 const structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{...first,identifier:'worldInfoBefore'}]},{identifier:'chatHistory',getCollection:()=>[{...second,identifier:'chatHistory-1'}]}]};
 return {capture:{rows,observed:3},info:{messages:[first,second],structure,beforePosition:0,afterPosition:1,formatWorldInfo:s=>'<wi>'+s+'</wi>'},first,second};
}
test('exact structured group confirms ordered full and partial text, not arbitrary substring or depth',async()=>{
 const {buildStructuredProof,confirmStructuredProof,buildInjectionRecords}=await mod();const {capture,info,first,second}=fixture();
 const blocks=buildStructuredProof(capture,info);
 assert.equal(blocks.length,1);
 capture.proven=confirmStructuredProof(blocks,[first,second]);
 assert.deepEqual([...capture.proven],[['["Book",2]','second\n'],['["Book",1]','first\n']]);
 assert.deepEqual(buildInjectionRecords(capture,()=>true,true),{records:[{key:'["Book",1]',status:'confirmed',text:'first\n'},{key:'["Book",2]',status:'confirmed',text:'second\n'},{key:'["Book",3]',status:'unknown'}],complete:true});
 assert.equal(confirmStructuredProof(blocks,[{...first},second]).size,0);
 first.content='changed';assert.equal(confirmStructuredProof(blocks,[first,second]).size,0);
});
test('mismatched or squashed prompt, duplicate keys, truncation, hidden entries stay unverified',async()=>{
 const {buildStructuredProof,buildInjectionRecords}=await mod();const {capture,info}=fixture();
 assert.equal(buildStructuredProof(capture,{...info,squashed:true}).length,0);
 assert.equal(buildStructuredProof(capture,{...info,messages:[{...info.messages[0],content:'unrelated'},info.messages[1]]}).length,0);
 assert.equal(buildStructuredProof(capture,{...info,messages:[...info.messages,{...info.messages[0]}]}).length,0);
 capture.rows[1].entry.uid=1;assert.equal(buildStructuredProof(capture,info).length,0);
 assert.equal(buildInjectionRecords(capture,()=>true,true).complete,false);
 capture.rows[1].entry.uid=2;capture.rows[2].entry.world='Hidden';
 assert.equal(buildInjectionRecords(capture,w=>w!=='Hidden',true).complete,false);
 capture.truncated=true;assert.equal(buildStructuredProof(capture,info).length,0);
});

test('a dedicated lore block survives unrelated message changes and tied activation order',async()=>{
 const {buildStructuredProof,confirmStructuredProof}=await mod();const {capture,info,first,second}=fixture();
 capture.rows[0].entry.order=capture.rows[1].entry.order;
 first.content='<wi>first\nsecond</wi>';
 const outbound=[{...second,content:'changed unrelated history'},first];
 const proof=buildStructuredProof(capture,{...info,messages:outbound});
 assert.equal(proof.length,1);
 assert.deepEqual([...confirmStructuredProof(proof,outbound).keys()].sort(),['["Book",1]','["Book",2]']);
 const duplicate=[...outbound,{...first}];
 assert.equal(buildStructuredProof(capture,{...info,messages:duplicate}).length,0);
 capture.rows[1].entry.order=1;
 assert.equal(buildStructuredProof(capture,{...info,messages:outbound}).length,0);
});

test('format without lore content and altered request cannot prove insertion',async()=>{
 const {buildStructuredProof,confirmStructuredProof}=await mod();
 const {capture,info,first,second}=fixture();
 first.content='static wrapper';
 info.structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{...first,identifier:'worldInfoBefore'}]},{identifier:'chatHistory',getCollection:()=>[{...second,identifier:'chatHistory-1'}]}]};
 info.formatWorldInfo=()=> 'static wrapper';
 assert.equal(buildStructuredProof(capture,info).length,0);
 assert.equal(confirmStructuredProof([{message:first,role:first.role,name:'',text:first.content,entries:[{key:'["Book",1]',text:'missing\n'}]}],[first,second]).size,0);
});

test('later same-object wrapper retains a complete native block; duplicates, embedded text, clones and altered body do not',async()=>{
 const {buildStructuredProof,confirmStructuredProof}=await mod();
 const {capture,info,first,second}=fixture(),blocks=buildStructuredProof(capture,info),original=first.content;
 first.content='prefix\n'+original+'\nsuffix';
 assert.equal(confirmStructuredProof(blocks,[first,second]).size,2);
 assert.equal(confirmStructuredProof(blocks,[{...first},second]).size,0);
 first.content=original+'\n'+original;assert.equal(confirmStructuredProof(blocks,[first,second]).size,0);
 first.content='prefix'+original;assert.equal(confirmStructuredProof(blocks,[first,second]).size,0);
 first.content='prefix\n'+original.replace('first','changed')+'\nsuffix';assert.equal(confirmStructuredProof(blocks,[first,second]).size,0);
 first.content=original;first.role='user';assert.equal(confirmStructuredProof(blocks,[first,second]).size,0);
});

test('native order receipts are transient, identity-bound, and invalidated by an entry edit',async()=>{
 const {captureNativeOrder,readNativeOrder}=await mod();
 const a={...entry(1,0,100),world:'Global',content:'one'},b={...entry(1,0,100),world:'Character',content:'two'};
 const receipts=captureNativeOrder([a,b],2);
 assert.equal(readNativeOrder(receipts,a),0);assert.equal(readNativeOrder(receipts,b),1);
 assert.equal(readNativeOrder(receipts,{...a}),undefined);
 b.content='edited';assert.equal(readNativeOrder(receipts,b),undefined);
 assert.equal(captureNativeOrder([a,a],2),null);
 assert.equal(captureNativeOrder([a,b],3),null);
});
test('changed native single-line group uses captured source order and rejects missing or ambiguous boundaries',async()=>{
 const {resolveNativeLoreGroup}=await mod();
 const a={entry:{...entry(1,0,100),world:'Global',stwiiNativeOrder:0},text:'old global',native:true};
 const b={entry:{...entry(1,0,100),world:'Character',stwiiNativeOrder:1},text:'character line',native:true};
 const format=s=>'<wi>'+s+'</wi>',body=format('character line\nnew global');
 const resolve=(rows,text,options={nativeSlot:true})=>resolveNativeLoreGroup(rows,text,format,options);
 assert.deepEqual(resolve([b,a],body).map(r=>[r.entry.world,r.text]),[['Character','character line'],['Global','new global']]);
 assert.equal(resolve([a,b],body,{}).length,0);
 assert.equal(resolve([a,b],format('character line\nnew global\nextra')).length,0);
 assert.equal(resolve([a,b],format('other\nchanged')).length,0);
 assert.equal(resolve([a,{...b,entry:{...b.entry,stwiiNativeOrder:0}}],body).length,0);
 assert.equal(resolve([a,{...b,native:false}],body).length,0);
 assert.deepEqual(resolve([b,a],format('new global\ncharacter line'),{outlet:true,nativeSlot:true}).map(r=>r.text),['new global','character line']);
});
test('outlet sorting uses native forward priority, including tied order changes',async()=>{
 const {resolveNativeLoreGroup}=await mod();
 const rows=[{entry:entry(1,7,100),text:'first'},{entry:entry(2,7,100),text:'second'},{entry:entry(3,7,10),text:'last'}];
 assert.equal(resolveNativeLoreGroup(rows,'second\nfirst\nlast',s=>s,{outlet:true}).length,3);
 assert.equal(resolveNativeLoreGroup(rows,'last\nfirst\nsecond',s=>s,{outlet:true}).length,0);
});

test('a proven outlet survives an unrelated edit to the same native message only with an intact unique line witness',async()=>{
 const {confirmStructuredProof}=await mod();
 const original='Unrelated instructions\n\nProfile Settings\nFull profile body.\nSecond line.\n\nOther suffix';
 const message={role:'user',content:original};
 const entry={key:'["Book",1]',text:'Full profile body.\nSecond line.\n',outlet:true};
 const block={message,text:original,role:'user',name:'',entries:[entry,{key:'["Book",2]',text:'Other suffix\n'}]};
 const confirm=()=>confirmStructuredProof([block],[message]);
 message.content=original.replace('Unrelated instructions','Changed unrelated instructions').replace('Other suffix','Changed suffix');
 assert.deepEqual([...confirm().keys()],[entry.key]);
 message.content='Unrelated\nFull profile body.\nSecond line.\nUnrelated';assert.equal(confirm().size,0);
 message.content='Profile Settings\nFull profile body.\nSecond line.\nFull profile body.\nSecond line.';assert.equal(confirm().size,0);
 message.content='Profile Settings\nFull profile body.\nChanged line.';assert.equal(confirm().size,0);
 message.content='Profile Settings\nFull profile body.\nSecond line.';assert.equal(confirmStructuredProof([block],[{...message}],[{role:'user',content:original}]).size,0);
 message.role='assistant';assert.equal(confirm().size,0);
});
test('correlated immutable wrapper retains a unique full original block, never a repeated or unrelated copy',async()=>{
 const {confirmStructuredProof}=await mod();
 const original={role:'user',content:'Profile\nFull body.'};
 const block={message:original,text:original.content,role:'user',name:'',entries:[{key:'["Book",1]',text:'Full body.\n',outlet:true}]};
 const copy={role:'user',content:'Header\nProfile\nFull body.\nFooter'};
 assert.equal(confirmStructuredProof([block],[copy],[{...original}]).size,1);
 assert.equal(confirmStructuredProof([block],[copy]).size,0);
 assert.equal(confirmStructuredProof([block],[copy,{...copy}],[{...original}]).size,0);
 assert.equal(confirmStructuredProof([block],[copy],[{...original},{...original}]).size,0);
});

test('actual outlet source fallback accepts only the same native object, unique context or anchored single copied slot',async()=>{
 const {confirmStructuredProof}=await mod();
 const body='Personality fact.\nSecond line.';
 const source='Profile header\n'+body;
 const native={role:'user',content:source+'\nOriginal sibling'};
 const left={role:'assistant',content:'Previous turn.'},right={role:'assistant',content:'Next turn.'};
 const before=[left,native,right],original=before.map(message=>({...message,origin:message}));
 const key='["Book",1]',block={message:native,text:native.content,role:'user',name:'',entries:[{key,text:body+'\n',outlet:true}],outletSources:new Map([[key,source]])};
 const transformed='New header\n'+body+'\nNew sibling';
 const copy={role:'user',content:transformed},d={};
 assert.deepEqual([...confirmStructuredProof([block],[left,copy,right],original,d).keys()],[key]);
 assert.equal(d.sourceSlotProofCount,1);
 assert.equal(confirmStructuredProof([block],[{...left},copy,{...right}],original).size,0);
 assert.equal(confirmStructuredProof([block],[left,copy,{role:'user',content:body},right],original).size,0);
 assert.equal(confirmStructuredProof([block],[left,{...copy,content:'New header\nPersonality fact.'},right],original).size,0);
 assert.equal(confirmStructuredProof([block],[left,{...copy,name:'different'},right],original).size,0);
 assert.equal(confirmStructuredProof([block],[right,copy,left],original).size,0);
 const changed={...copy,content:[{type:'text',text:'Profile header\nPersonality fact.'},{type:'text',text:'Second line.\nNew sibling'}]};
 assert.equal(confirmStructuredProof([block],[left,changed,right],original).size,0);
 native.content=transformed;
 assert.deepEqual([...confirmStructuredProof([block],[left,native,right],original).keys()],[key]);
 const decoy={role:'user',content:body},duplicateOriginal=[...original,{...decoy,origin:decoy}];
 assert.equal(confirmStructuredProof([block],[left,native,right,decoy],duplicateOriginal).size,0);
});

test('shared prepared outlet source consumes the scan budget once per request catalog without weakening proof',async()=>{
 const {confirmStructuredProof}=await mod();
 const bodies=Array.from({length:20},(_,i)=>'Unique outlet body '+String(i).padStart(2,'0')+'.');
 const source='Shared prepared source\n'+bodies.join('\n');
 const native={role:'user',content:source+'\nOriginal sibling'};
 const entries=bodies.map((body,i)=>({key:'book:'+i,text:body+'\n',outlet:true}));
 const block={message:native,text:native.content,role:'user',name:'',entries,
  outletSources:new Map(entries.map(e=>[e.key,source]))};
 const padding=Array.from({length:5},(_,i)=>({role:'assistant',content:'padding '+i+' '+('x'.repeat(400000))}));
 const before=[...padding,native],snapshot=before.map(message=>({...message,origin:message}));
 const copy={role:'user',content:source+'\nNew sibling'};
 const diagnostics={};
 assert.deepEqual([...confirmStructuredProof([block],[...padding,copy],snapshot,diagnostics).keys()],entries.map(e=>e.key));
 assert.equal(diagnostics.sourceCopyProofCount,entries.length);
 assert.equal(diagnostics.isOutletSearchLimited,false);
 // A fresh confirmation must not reuse a hit from a different request.
 const duplicate={role:'user',content:source+'\nDuplicate'};
 assert.equal(confirmStructuredProof([block],[...padding,copy,duplicate],snapshot).size,0);
 assert.equal(confirmStructuredProof([block],[...padding,{...copy,name:'different'}],snapshot).size,0);
});
