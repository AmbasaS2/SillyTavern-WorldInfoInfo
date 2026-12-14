const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const mod=()=>import('../lore-insight.mjs');
const entry=(uid,world='Book')=>({uid,world});
test('rendered activation evidence, repeated and overlapping text are distinct',async()=>{
 const {createInsightCapture,inspectInsight}=await mod();
 const cap=createInsightCapture(1,'chat',5);
 const prompt='Unique fact. Same repeated. Same repeated. Overlap fragment. Other.';
 cap.setPrompt([prompt],prompt);
 for(const [i,text] of ['Unique fact.','Same repeated.','Overlap fragment.','fragment.','Not in request'].entries())cap.add(entry(i),text);
 assert.deepEqual(inspectInsight(cap).map(r=>r.status),['matched','ambiguous','ambiguous','ambiguous','unmatched']);
});
test('missing prompt, duplicates and oversized prompt never create false matches',async()=>{
 const {createInsightCapture,inspectInsight}=await mod();
 const cap=createInsightCapture(1,'chat',null);
 cap.setPrompt(['x'.repeat(530000)],'x');
 cap.add(entry(1),'x');cap.add(entry(1),'x');cap.add(entry(1,'Other'),'x');
 assert.equal(cap.parts,null);
 assert.deepEqual(inspectInsight(cap).map(r=>r.status),['unknown','unknown']);
});
test('recorded activation reasons are not configured flags or double counted',async()=>{
 const {insightReason}=await mod();
 assert.equal(insightReason({constant:true},null),'unknown');
 assert.equal(insightReason({}, {primary:'key',vectorConfirmed:true}),'multiple');
 assert.equal(insightReason({stwiiJevRecall:true},{logic:'CONSTANT'}),'jev');
 assert.equal(insightReason({}, {logic:'CONSTANT'}),'constant');
});
test('hidden-book visibility',async()=>{
 const {canShowInsightWorld}=await mod();
 assert.equal(canShowInsightWorld('Z-alice-private',false,'bob'),false);
 assert.equal(canShowInsightWorld('Z-alice-private',false,'alice'),true);
 assert.equal(canShowInsightWorld('9Z-private',false,'alice'),false);
 assert.equal(canShowInsightWorld('9Z Universal Commands',false,'alice'),true);
 assert.equal(canShowInsightWorld('Z-alice-private',true,'bob'),true);
});
test('identical text coalesces, scope changes and failures invalidate',async()=>{
 const {createInsightTokenCache}=await mod();
 let scope='a',calls=0;
 const cache=createInsightTokenCache(async s=>{calls++;return s==='bad'?0:s.length},()=>scope);
 assert.deepEqual(await Promise.all([cache.countText('a'),cache.countText('a')]),[1,1]);
 assert.equal(calls,1);await cache.countText('a\n');assert.equal(calls,2);
 scope='b';await cache.countText('a');assert.equal(calls,3);
 assert.equal(await cache.countText('bad'),null);assert.equal(await cache.countText('bad'),null);assert.equal(calls,5);
 cache.clear();await cache.countText('a');assert.equal(calls,6);
});
test('only verified insertion estimates are counted; missing and cancelled values are not zero',async()=>{
 const {createInsightCapture,inspectInsight,estimateInsight}=await mod();
 const cap=createInsightCapture(1,'chat',3);
 cap.setPrompt(['First fact. Second fact.'],null,'request');
 cap.add(entry(1),'First fact.');cap.add(entry(2),'Second fact.');cap.add(entry(3),'Absent.');
 cap.proven=new Map([['["Book",1]','First fact.\n'],['["Book",2]','Second fact.\n']]);
 let rows=inspectInsight(cap),calls=[];
 const count=async s=>{calls.push(s);return s==='Second fact.\n'?null:s.length};
 assert.equal(calls.length,0);
 const result=await estimateInsight(rows,cap,count,()=>true,true);
 assert.equal(result.total,'First fact.\nSecond fact.'.length);
 assert.equal(rows[1].tokens,null);assert.equal(rows[2].tokens,null);
 assert.ok(!calls.some(s=>s.includes('Absent')));
 rows=inspectInsight(cap);calls=[];
 const cancelled=await estimateInsight(rows,cap,async s=>{calls.push(s);return 1},()=>calls.length===0,true);
 assert.equal(cancelled,null);assert.equal(calls.length,1);
});
test('capture/measurement caps do not invent complete totals',async()=>{
 const {createInsightCapture,inspectInsight,estimateInsight}=await mod();
 const cap=createInsightCapture(1,'chat',300);
 cap.setPrompt(['one'], 'one');
 for(let i=0;i<300;i++)cap.add(entry(i),'one');
 assert.equal(cap.rows.length,256);assert.equal(cap.truncated,true);
 const rows=inspectInsight(cap);
 const r=await estimateInsight(rows,cap,async()=>1,()=>true,false);
 assert.equal(r.total,null);assert.equal(r.prompt,null);assert.equal(r.limited,true);
});
test('actual menu button, preserved reset command and lifecycle cleanup',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
 const ko=JSON.parse(fs.readFileSync(path.join(__dirname,'../i18n/ko-kr.json'),'utf8'));
 assert.match(source,/const insightButton = document\.createElement\('button'\)/);
 assert.match(source,/STWII\.loreInsight\?\.open\(\)/);
 assert.doesNotMatch(source,/configPanel\.append\(resetRow\)/);
 assert.match(source,/name: 'wi-position-reset'/);
 assert.equal(ko['worldInfoInfo.settings.insight.label'],'로어 인사이트 보기');
 assert.match(source,/insight\.clear\(\);\s*insightTokens\.clear\(\)/);
});

test('request correlation excludes quiet, cloned and reordered requests',async()=>{
 const {createRequestMatcher,requestTextParts}=await mod();
 const a={role:'system',content:'A'},b={role:'user',content:'B'},c={role:'assistant',content:'C'};
 const match=createRequestMatcher([a,b,c],'normal');
 assert.equal(match({type:'quiet',messages:[a,b,c]}),false);
 assert.equal(match({type:'normal',messages:[{...a},{...b},{...c}]}),false);
 assert.equal(match({type:'normal',messages:[c,b,a]}),false);
 assert.equal(match({type:'normal',messages:[a,{...b,content:'Changed'},c]}),true);
 assert.equal(match({type:'normal',messages:[a]}),false);
 assert.deepEqual(requestTextParts([a,{content:[{type:'text',text:'D'},{type:'image_url',image_url:{url:'ignore'}}]}]),['A','D']);
});
test('message boundaries, duplicate IDs and changed request contents',async()=>{
 const {createInsightCapture,inspectInsight}=await mod();
 const cap=createInsightCapture(1,'chat',4);
 cap.setPrompt(['One','Two and Three'],null);
 cap.add(entry(1),'One Two');cap.add(entry(2),'One');
 cap.add(entry(3),'Three');cap.add(entry(3),'Different text');
 assert.deepEqual(inspectInsight(cap).map(r=>r.status),['unmatched','matched','ambiguous']);
 cap.setPrompt(['Other'],null,'request');
 assert.equal(cap.source,'request');
 assert.equal(inspectInsight(cap)[1].status,'unmatched');
});

test('same pre-send request retains native proof across immutable message copies',async()=>{
 const {createLoreInsight,verifiedInsightRows}=await mod();
 let observe,finalize,verified=[];
 const insight=createLoreInsight({getScope:()=> 'scope',getChatId:()=> 'chat',isVisible:()=>true,
  watchRequest:(after,before)=>{finalize=after;observe=before;return()=>{};}});
 const lore={role:'system',content:'Native lore.'},chat={role:'user',content:'Conversation.'};
 const cap=insight.beginCapture(1,'chat',1);cap.add({...entry(1),position:1,order:1},lore.content);
 const structure={getCollection:()=>[{identifier:'worldInfoAfter',getCollection:()=>[{...lore,identifier:'worldInfoAfter'}]},chat]};
 insight.finish(cap,true,{messages:[lore,chat],type:'normal',structure,afterPosition:1,formatWorldInfo:s=>s},
  captured=>{verified=verifiedInsightRows(captured).map(row=>row.entry.uid);});
 const unrelated={type:'normal',messages:[{...lore},{...chat}]};
 observe(unrelated);finalize(unrelated);assert.deepEqual(verified,[]);
 const request={type:'normal',messages:[lore,chat]};
 observe(request);request.messages=request.messages.map(message=>({...message}));finalize(request);
 assert.deepEqual(verified,[1]);
 insight.clear();
});
test('oversized request invalidates assembled text evidence rather than falling back silently',async()=>{
 const {createInsightCapture,inspectInsight,requestTextParts}=await mod();
 const cap=createInsightCapture(1,'chat',1);
 cap.add(entry(1),'Earlier');cap.setPrompt(['Earlier'],null);
 cap.setPrompt(requestTextParts([{content:'x'.repeat(524289)}]),null,'request');
 assert.equal(cap.promptLimited,true);assert.equal(cap.source,'request');
 assert.equal(inspectInsight(cap)[0].status,'unknown');
});
test('in-flight count is discarded on scope change or clear',async()=>{
 const {createInsightTokenCache}=await mod();
 let resolve,scope='a';
 const cache=createInsightTokenCache(()=>new Promise(r=>{resolve=r}),()=>scope);
 let pending=cache.countText('entry');cache.clear();resolve(3);assert.equal(await pending,null);
 pending=cache.countText('entry');scope='b';resolve(3);assert.equal(await pending,null);
});
test('retry only missing counts and preserve successful estimates',async()=>{
 const {createInsightCapture,inspectInsight,estimateInsight}=await mod();
 const cap=createInsightCapture(1,'chat',2);
 cap.setPrompt(['A text and B text'],null,'request');
 cap.add(entry(1),'A text');cap.add(entry(2),'B text');
 cap.proven=new Map([['["Book",1]','A text\n'],['["Book",2]','B text\n']]);
 const rows=inspectInsight(cap);let calls=[];
 const first=await estimateInsight(rows,cap,async s=>{calls.push(s);return s==='B text\n'?null:s.length},()=>true,true);
 assert.equal(first.failed,true);assert.equal(rows[0].tokens,7);
 calls=[];
 const second=await estimateInsight(rows,cap,async s=>{calls.push(s);return s.length},()=>true,true,first);
 assert.equal(second.failed,false);assert.deepEqual(calls,['B text\n']);
});

test('outlet text-only evidence never counts as an actual injection',async()=>{
 const {createInsightCapture,inspectInsight,estimateInsight}=await mod();
 const cap=createInsightCapture(1,'chat',3);
 cap.setPrompt(['Raw outlet fact. An ordinary fact.'],null,'request');
 cap.add({...entry(1),content:'Raw outlet fact.',outletName:'alpha'},'Transformed outlet fact.',true);
 cap.add({...entry(2),content:'alpha',outletName:'alpha'},'Missing outlet.',true);
 cap.add({...entry(3),content:'An ordinary fact.'},'Changed ordinary.',false);
 const rows=inspectInsight(cap);
 assert.deepEqual(rows.map(r=>r.status),['matched','unmatched','unmatched']);
 assert.equal(rows[0].text,'Raw outlet fact.');
 const calls=[];await estimateInsight(rows,cap,async s=>{calls.push(s);return s.length},()=>true,true);
 assert.ok(!calls.includes('Raw outlet fact.\n'));assert.ok(!calls.some(s=>s.includes('Transformed outlet fact.')));
});
test('outlet fallback retains ambiguity for repeated and overlapping text',async()=>{
 const {createInsightCapture,inspectInsight}=await mod();
 const cap=createInsightCapture(1,'chat',2);cap.setPrompt(['Raw outlet fact. Raw outlet fact.'],null);
 cap.add({...entry(1),content:'Raw outlet fact.'},'Changed',true);cap.add(entry(2),'outlet fact.');
 assert.deepEqual(inspectInsight(cap).map(r=>r.status),['ambiguous','ambiguous']);
});
function fakeDocument(){
 class El{
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.handlers={};this._text='';this.className='';this.open=false;this.isConnected=true;}
  set textContent(v){this._text=String(v);this.children=[];}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
  get childElementCount(){return this.children.length;}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);this.isConnected=false;}
  setAttribute(){}
  addEventListener(type,fn){this.handlers[type]=fn;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  focus(){}
  querySelectorAll(sel){const all=[];for(const c of this.children){if(sel==='details[open]'&&c.tagName==='details'&&c.open)all.push(c);all.push(...c.querySelectorAll(sel));}return all;}
  walk(){return [this,...this.children.flatMap(c=>c.walk())];}
 }
 const body=new El('body');return {body,activeElement:null,createElement:tag=>new El(tag)};
}
const tick=()=>new Promise(r=>setTimeout(r,15));
function expand(section){section.open=true;section.handlers.toggle?.();return section;}
test('live dialog publishes only verified request entries before completion and reuses counts',async()=>{
 const {createLoreInsight,verifiedInsightRows}=await mod();const old=global.document;global.document=fakeDocument();
 try{
  let listener=null,calls=[],chat='chat',finals=[];
  const insight=createLoreInsight({t:(k,n)=>k+(n===undefined?'':' '+n),countText:async s=>{calls.push(s);return s.length},getScope:()=> 'same',getChatId:()=>chat,getReason:()=> 'constant',titleFor:e=>e.comment,isVisible:()=>true,reasonLabel:r=>r,watchRequest:fn=>{listener=fn;return()=>{listener=null;}}});
  insight.start();insight.open();assert.match(document.body.textContent,/insight.waiting/);
  const first={role:'system',content:'Present.'},second={role:'system',content:'Absent.'},oldChat={role:'user',content:'Never present.'};
  const cap=insight.beginCapture(1,'chat',3);cap.setPrompt([first.content,second.content,oldChat.content],null);
  cap.add({...entry(1),position:0,order:1,comment:'Present entry'},'Present.');
  cap.add({...entry(2),position:1,order:2,comment:'Removed entry'},'Absent.');
  cap.add({...entry(3),position:7,comment:'Outlet entry',outletName:'outlet'},'Never present.',true);
  const structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{...first,identifier:'worldInfoBefore'}]},{identifier:'worldInfoAfter',getCollection:()=>[{...second,identifier:'worldInfoAfter'}]},{identifier:'chatHistory',getCollection:()=>[{...oldChat,identifier:'chatHistory-1'}]}]};
  insight.finish(cap,true,{messages:[first,second,oldChat],type:'normal',structure,beforePosition:0,afterPosition:1,formatWorldInfo:s=>s},c=>finals.push(verifiedInsightRows(c).map(r=>r.entry.uid)));
  assert.match(document.body.textContent,/insight.waiting/);assert.equal(finals.length,0);assert.equal(calls.length,0);
  second.content='Modified.';listener({type:'normal',messages:[first,second,oldChat]});assert.equal(listener,null);
  await tick();assert.deepEqual(finals,[[1]]);assert.ok(calls.includes('Present.\n'));assert.ok(!calls.includes('Absent.\n'));assert.ok(!calls.includes('Never present.\n'));
  const sections=document.body.walk().filter(x=>['matched','excluded','unresolved','nonactivated'].includes(x.dataset.insightSection));
  assert.deepEqual(sections.map(x=>x.dataset.insightSection),['matched','excluded','unresolved']);assert.ok(sections.every(s=>s.childElementCount===1));sections.forEach(expand);assert.match(sections[0].textContent,/Present entry/);assert.doesNotMatch(sections[0].textContent,/Removed entry|Outlet entry|Not activated/);
  assert.doesNotMatch(sections[1].textContent,/Removed entry|Outlet entry|Not activated/);assert.match(sections[2].textContent,/Removed entry/);assert.match(sections[2].textContent,/Outlet entry/);assert.match(sections[2].textContent,/insight.evidence.textOnly/);assert.match(document.body.textContent,/insight.source.request/);
  const count=calls.length;insight.ready();await tick();assert.equal(calls.length,count);
  insight.close();insight.open();await tick();assert.equal(calls.length,count);
  insight.close();insight.start();const next=insight.beginCapture(2,'chat',1);next.setPrompt(['Next.'],null);next.add(entry(9),'Next.');
  insight.finish(next,true,null);await tick();assert.equal(calls.length,count);insight.clear();
 }finally{global.document=old;}
});
test('closing the dialog or changing chat cancels scheduled automatic measurement',async()=>{
 const {createLoreInsight}=await mod();const old=global.document;global.document=fakeDocument();
 try{
  let calls=0,chat='chat';const insight=createLoreInsight({t:k=>k,countText:async s=>{calls++;return s.length},getScope:()=> 'scope',getChatId:()=>chat,getReason:()=> 'constant',titleFor:e=>e.comment,isVisible:()=>true,reasonLabel:r=>r});
  insight.start();const cap=insight.beginCapture(1,'chat',1);cap.setPrompt(['Text.'],null);cap.add(entry(1),'Text.');
  insight.finish(cap,true,null);insight.open();insight.close();await tick();assert.equal(calls,0);
  insight.open();chat='other';await tick();assert.equal(calls,0);insight.clear();
 }finally{global.document=old;}
});

test('STLO consumer publishes structural evidence when closed and counts only when opened',async()=>{
 const {createLoreInsight}=await mod();const old=global.document;global.document=fakeDocument();
 try{
  let listener=null,calls=[],publications=[],local=0;
  const generation={},context={generation,tokenizer:'st-1:test'};
  const ledger=new Map();
  const bridge={version:1,context:()=>context,
   selection:()=>({decision:'include',source:'adaptive-role',score:0.91,budget:'accepted',activated:true}),
   lookup:d=>ledger.get(d.text)??null,
   measure:async d=>{calls.push(d);ledger.set(d.text,17);return 17},
   publishInjection:d=>{publications.push(d);return true}};
  const insight=createLoreInsight({t:(k,v)=>k+(v===undefined?'':' '+v),countText:async s=>{local++;return s.length},getScope:()=> 'scope',getChatId:()=> 'chat',getReason:()=> 'jev',titleFor:e=>e.comment,isVisible:()=>true,reasonLabel:r=>r,getMetricsBridge:()=>bridge,watchRequest:fn=>{listener=fn;return()=>{listener=null}}});
  insight.start();const a={...entry(1),position:0,order:1,stwiiJevRecall:true,comment:'Jev scene'},b={...entry(2),position:4,order:2,stwiiJevRecall:true,comment:'Depth scene'};
  const cap=insight.beginCapture(1,'chat',2);cap.add(a,'A scene.');cap.add(b,'B scene.');cap.setPrompt(['A scene.','B scene.'],null);
  const first={role:'system',content:'A scene.'},second={role:'system',content:'B scene.'};
  const structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{...first,identifier:'worldInfoBefore'}]},{identifier:'chatHistory',getCollection:()=>[{...second,identifier:'chatHistory-1'}]}]};
  insight.finish(cap,true,{messages:[first,second],type:'normal',structure,beforePosition:0,afterPosition:1,formatWorldInfo:s=>s});
  listener({type:'normal',messages:[first,second]});
  assert.equal(publications.length,1);assert.equal(calls.length,0);assert.equal(local,0);
  assert.deepEqual(publications[0].records,[{key:'["Book",1]',status:'confirmed',text:'A scene.\n'},{key:'["Book",2]',status:'unknown'}]);
  assert.equal(publications[0].complete,true);
  insight.open();await tick();
  assert.equal(calls.length,1);assert.equal(local,2);assert.equal(publications.length,2);
  assert.match(insight.selectionFor(a),/adaptive-role/);
  assert.equal(insight.selectionScoreFor(a),0.91);
  assert.equal(insight.selectionScoreFor({...a}),null);
  for(const section of document.body.walk().filter(x=>['matched','excluded'].includes(x.dataset.insightSection)))expand(section);
  assert.match(document.body.textContent,/insight.jev.score/);
  assert.match(document.body.textContent,/insight.evidence.summary/);
  const entries=document.body.walk().filter(x=>x.className==='stwii--insight-entry');
  assert.match(entries.find(x=>x.textContent.includes('Jev scene')).textContent,/insight.evidence.verified/);
  assert.equal(entries.some(x=>x.textContent.includes('Depth scene')),false);
  assert.doesNotMatch(document.body.walk().find(x=>x.dataset.insightSection==='matched').textContent,/Depth scene/);
  const jevRow=entries.find(x=>x.textContent.includes('Jev scene'));
  const budget=jevRow.walk().find(x=>x.tagName==='button'&&x.textContent==='insight.jev.accepted');
  assert.ok(budget);const help=jevRow.walk().find(x=>x.className==='stwii--insight-term-help');
  budget.handlers.click();assert.equal(help.hidden,false);assert.equal(help.textContent,'insight.explain.jev.accepted');
  budget.handlers.click();assert.equal(help.hidden,true);
  const rowBefore=jevRow;const countBefore=calls.length;
  expand(document.body.walk().find(x=>x.dataset.insightSection==='matched'));
  assert.ok(document.body.walk().includes(rowBefore));assert.equal(calls.length,countBefore);
  assert.equal(publications[1].records[1].status,'unknown');insight.clear();
 }finally{global.document=old;}
});

test('structural source evidence stays distinct from text-only and changed text',async()=>{
 const {createInsightCapture,inspectInsight}=await mod();
 const cap=createInsightCapture(1,'chat',4);cap.setPrompt(['Twin. Twin. Depth. Altered original.'],null,'request');
 cap.add(entry(1),'Twin.');cap.add(entry(2),'Twin.');cap.add(entry(3),'Depth.');cap.add(entry(4),'Original.');
 cap.proven=new Map([['["Book",1]','Twin.\n'],['["Book",2]','Twin.\n']]);
 assert.deepEqual(inspectInsight(cap).map(r=>[r.status,r.sourceVerified]),[['matched',true],['matched',true],['matched',false],['unmatched',false]]);
 cap.proven.clear();
 assert.deepEqual(inspectInsight(cap).map(r=>[r.status,r.sourceVerified]),[['ambiguous',false],['ambiguous',false],['matched',false],['unmatched',false]]);
});

test('actual membership excludes text-only hits, inactive entries and prior assembled data',async()=>{
 const {createInsightCapture,verifiedInsightRows,inspectInsight,estimateInsight}=await mod();
 const cap=createInsightCapture(1,'chat',4);
 cap.add(entry(1),'Real.');cap.add(entry(2),'Same text.');cap.add(entry(3),'Disabled block.');cap.add(entry(4),'Missing.');
 cap.setPrompt(['Real. Same text. Disabled block.'],null);cap.proven.set('["Book",1]','Real.\n');
 assert.equal(verifiedInsightRows(cap).length,0);
 cap.setPrompt(['Real. Same text. Disabled block.'],null,'request');
 assert.equal(verifiedInsightRows(cap).length,0);
 cap.proven.set('["Book",1]','Real.\n');cap.inspection=null;
 cap.excluded.set('["Book",3]','preset');
 assert.deepEqual(verifiedInsightRows(cap).map(r=>r.entry.uid),[1]);
 assert.equal(inspectInsight(cap)[2].status,'excluded');
 const calls=[];await estimateInsight(inspectInsight(cap),cap,async s=>{calls.push(s);return s.length},()=>true,true);
 assert.ok(calls.includes('Real.\n'));assert.ok(!calls.includes('Same text.\n'));assert.ok(!calls.includes('Disabled block.\n'));
 cap.setPrompt(['Same text.'],null,'request');
 // Proof records are produced only by the correlated request confirmer.
 assert.equal(verifiedInsightRows(cap).length,0);
});

test('closed disclosure creates no rows, automatic token updates preserve expanded DOM and help',async()=>{
 const {createLoreInsight}=await mod();const old=global.document;global.document=fakeDocument();
 try{
  let listener,resolve;
  const insight=createLoreInsight({t:(k,v)=>k==='panel.tokens.value'?`~${v} tokens`:k,countText:()=>new Promise(r=>{resolve=r}),getScope:()=> 'scope',getChatId:()=> 'chat',getReason:()=> 'constant',titleFor:e=>e.comment,isVisible:()=>true,reasonLabel:r=>r,watchRequest:fn=>{listener=fn;return()=>{listener=null;}}});
  insight.start();
  const msg={role:'system',content:'Real.'},cap=insight.beginCapture(1,'chat',1);
  cap.setPrompt(['Real.'],null);cap.add({...entry(1),position:0,order:1,comment:'Real entry'},'Real.');
  const structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{...msg,identifier:'worldInfoBefore'}]}]};
  insight.finish(cap,true,{messages:[msg],type:'normal',structure,beforePosition:0,formatWorldInfo:s=>s});
  listener({type:'normal',messages:[msg]});insight.open();
  const matched=document.body.walk().find(x=>x.dataset.insightSection==='matched');
  const skipped=document.body.walk().find(x=>x.dataset.insightSection==='excluded');
  assert.equal(matched.childElementCount,1);assert.equal(skipped.childElementCount,1);
  expand(matched);const row=matched.children[1],term=row.walk().find(x=>x.tagName==='button'&&x.textContent==='insight.evidence.verified');
  term.handlers.click();await tick();
  for(let i=0;i<3;i++){resolve(5);await tick();}
  assert.equal(matched.children[1],row);assert.equal(skipped.childElementCount,1);
  assert.equal(row.walk().find(x=>x.className==='stwii--insight-entry-tokens').textContent,'~5 tokens');
  assert.equal(row.walk().find(x=>x.className==='stwii--insight-term-help').hidden,false);
  expand(skipped);assert.equal(skipped.childElementCount,1);
  insight.clear();
 }finally{global.document=old;}
});

test('long actual request retains exact independent dedicated proof even when native trace is incomplete',async()=>{
 const {createLoreInsight,verifiedInsightRows,inspectInsight}=await mod();
 let listener,final;
 const insight=createLoreInsight({t:k=>k,countText:async()=>1,getScope:()=> 'scope',getChatId:()=> 'chat',getReason:()=> 'constant',titleFor:e=>e.comment,isVisible:()=>true,reasonLabel:r=>r,watchRequest:fn=>{listener=fn;return()=>{listener=null}}});
 const real={role:'system',content:'Real'},old={role:'user',content:'x'.repeat(530000)+' Decoy'};
 const cap=insight.beginCapture(1,'chat',2);cap.add({...entry(1),position:0,order:100},'Real');cap.add({...entry(2),position:4,order:100},'Decoy');cap.setPrompt(null,null);
 const structure={getCollection:()=>[{identifier:'worldInfoBefore',getCollection:()=>[{...real,identifier:'worldInfoBefore'}]},{identifier:'chatHistory',getCollection:()=>[{...old,identifier:'chatHistory-1'}]}]};
 insight.finish(cap,true,{messages:[real,old],type:'normal',structure,beforePosition:0,formatWorldInfo:s=>s,trace:{nodes:[],squashed:false}},c=>{final=c;});
 listener({type:'normal',messages:[real,old]});
 assert.equal(final.promptLimited,true);assert.deepEqual(verifiedInsightRows(final).map(r=>r.entry.uid),[1]);
 assert.equal(inspectInsight(final)[1].sourceVerified,false);
 insight.clear();
});

test('correlated text request shares only structural evidence; unverified rows stay folded and unmeasured',async()=>{
 const {createLoreInsight,verifiedInsightRows}=await mod();const old=global.document;global.document=fakeDocument();
 try{
  let final,calls=[];
  const insight=createLoreInsight({t:k=>k,countText:async s=>{calls.push(s);return s.length},getScope:()=> 'scope',getChatId:()=> 'chat',getReason:()=> 'constant',titleFor:e=>e.comment,isVisible:w=>w!=='Hidden',reasonLabel:r=>r});
  insight.start();const cap=insight.beginCapture(1,'chat',3);
  cap.add({...entry(1),position:0,order:1,comment:'Verified'},'Real.');
  cap.add({...entry(2),position:7,order:1,comment:'Unverified'},'Decoy.',true);
  cap.add({...entry(3,'Hidden'),position:7,order:1,comment:'Secret'},'Secret.',true);
  const payload='Real.\nUser: Decoy.\n';
  const textTrace={payload,combined:payload,values:{description:'',worldInfoBefore:'Real.',worldInfoAfter:'',storyString:'Real.\n',mesExmString:'',generatedPromptCache:'',naiPreamble:'',main:'',personality:'',scenario:'',char:'Bot',user:'User',persona:'',beforeScenarioAnchor:'',afterScenarioAnchor:''},messages:[{message:'User: Decoy.\n',extra:'',injected:false}],ext:new Map(),config:{api:'textgenerationwebui',template:'{{wiBefore}}\n',storyPosition:0,chatStart:'',type:'normal'}};
  insight.finish(cap,true,{textTrace,positions:{before:0,after:1,depth:4}},c=>final=c);assert.equal(verifiedInsightRows(final).length,1);assert.equal(calls.length,0);
  insight.open();const unresolved=document.body.walk().find(x=>x.dataset.insightSection==='unresolved');assert.equal(unresolved.open,false);assert.equal(unresolved.childElementCount,1);assert.doesNotMatch(document.body.textContent,/Unverified|Secret/);
  expand(unresolved);assert.match(unresolved.textContent,/Unverified/);assert.match(unresolved.textContent,/insight.evidence.textOnly/);assert.doesNotMatch(unresolved.textContent,/Secret/);
  await tick();assert.ok(calls.includes('Real.\n'));assert.ok(!calls.includes('Decoy.\n'));insight.clear();
 }finally{global.document=old;}
});

test('overlap sweep retains nested and chained ambiguities but not touching or separate messages',async()=>{
 const {createInsightCapture,inspectInsight}=await mod();
 const cap=createInsightCapture(1,'chat',7);
 cap.setPrompt(['ABCDEFGHIJKLMN','XYZ'],null);
 for(const [i,body] of ['ABCDEFG','BCD','FGHI','IJK','LM','N','XYZ'].entries())cap.add(entry(i),body);
 assert.deepEqual(inspectInsight(cap).map(r=>r.status),['ambiguous','ambiguous','ambiguous','ambiguous','matched','matched','matched']);
});

test('confirmed variable references have a separate lazy section and no injection token count',async()=>{
 const {createLoreInsight}=await mod(),old=global.document;global.document=fakeDocument();
 try{
  const calls=[],insight=createLoreInsight({t:k=>k,countText:async s=>{calls.push(s);return s.length},getScope:()=> 'same',getChatId:()=> 'chat',getReason:()=> 'constant',titleFor:e=>e.comment,isVisible:()=>true,reasonLabel:r=>r});
  const cap=insight.beginCapture(1,'chat',3);
  cap.add({...entry(1),comment:'Variable flag',position:7,outletName:'flag'},'1',true,true);
  cap.add({...entry(2),comment:'Unknown profile',position:7,outletName:'per'},'Profile body.',true,true);
  cap.add({...entry(3),comment:'Injected lore'},'Visible body.');
  cap.setPrompt(['Profile body. Visible body. 1 1'],null,'request');
  cap.controls.add('["Book",1]');cap.proven.set('["Book",3]','Visible body.\n');
  insight.finish(cap,true,null);insight.open();
  const sections=document.body.walk().filter(x=>['matched','excluded','variables','unresolved'].includes(x.dataset.insightSection));
  assert.deepEqual(sections.map(x=>x.dataset.insightSection),['matched','excluded','variables','unresolved']);
  assert.ok(sections.every(s=>s.childElementCount===1));sections.forEach(expand);
  assert.match(sections[2].textContent,/Variable flag/);assert.doesNotMatch(sections[3].textContent,/Variable flag/);
  assert.match(sections[3].textContent,/Unknown profile/);await tick();
  assert.ok(!calls.includes('1\n'));insight.clear();
 }finally{global.document=old;}
});

test('WEAVE-shaped outlet survives correlated copied and edited groups, variable flag stays separate',async()=>{
 const {createLoreInsight,verifiedInsightRows,inspectInsight}=await mod();
 let observe,finalize,result;
 const insight=createLoreInsight({getScope:()=> 'scope',getChatId:()=> 'chat',isVisible:()=>true,
  watchRequest:(after,before)=>{finalize=after;observe=before;return()=>{};}});
 const per='Personality detail.\nSecond detail.';
 const source='Additional Bot Personality Settings\n\n'+per;
 const raw='{{// personality}}{{trim}}\n{{if {{.weave_sr == on}} }}{{scene-reader-character}}{{/if}}\nAdditional {{char}} Personality Settings\n{{outlet::per}}';
 const controlRaw='{{setvar::weave_ooc_linked::{{outlet::weave_ooc_link}}}}{{trim}}';
 const before={role:'user',content:'Previous chat.'},lore={role:'system',content:source+'\nSibling prompt'},after={role:'assistant',content:'Current chat.'};
 const messages=[before,lore,after],snapshots=messages.map(m=>({...m}));
 const node=(id,content,role)=>({id,parent:id,content,role,name:'',tools:false});
 const trace={nodes:[node('chat',before.content,before.role),node('personality',source,'system'),node('sibling','Sibling prompt','system'),node('last',after.content,after.role)],
  messages:snapshots,originals:messages,extensions:new Map([['customWIOutlet_per',{position:-1,value:per}],['customWIOutlet_weave_ooc_link',{position:-1,value:'1'}]]),
  prompts:[{id:'personality',role:'system',raw,content:source,evaluation:{raw,output:source,direct:[{name:'per',value:per,direct:true}],controls:[]}},
   {id:'control',role:'system',raw:controlRaw,content:'',evaluation:{raw:controlRaw,output:'',direct:[],controls:[{name:'weave_ooc_link',value:'1'}]}}],
  history:new Map(),squashed:true,type:'normal'};
 const cap=insight.beginCapture(1,'chat',2);
 cap.add({...entry(1),position:7,order:100,outletName:'per'},per,true,true);
 cap.add({...entry(2),position:7,order:100,outletName:'weave_ooc_link'},'1',true,true);
 insight.finish(cap,true,{messages,type:'normal',trace,squashed:true,beforePosition:0,afterPosition:1},c=>{result=c;});
 const req={type:'normal',messages};observe(req);
 // The containing system message is copied and rewritten, but its verified
 // outlet's own source survives in a single text part.
 req.messages=[before,{...lore,content:[{type:'text',text:source},{type:'text',text:'New sibling output'}]},after];
 finalize(req);
 assert.ok(result);assert.deepEqual(verifiedInsightRows(result).map(r=>r.entry.uid),[1]);
 assert.equal(result.controls.has('["Book",2]'),true);
 assert.equal(inspectInsight(result).find(r=>r.entry.uid===2).controlReferenced,true);
 assert.equal(result.diagnostics.sourceCopyProofCount,1);
 assert.equal(result.diagnostics.multipartProofCount,1);
 insight.clear();
});
