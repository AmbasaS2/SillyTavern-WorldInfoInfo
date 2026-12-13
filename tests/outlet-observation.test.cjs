const {test}=require('node:test'),assert=require('node:assert/strict');
const mod=()=>import('../outlet-observation.mjs');
function host({post=s=>s.replace(/(?:\r?\n)*\{\{trim\}\}(?:\r?\n)*/gi,''),override=false}={}){
 const direct={},parent={},nested={},opaque={};let calls=0,writes=0;
 const raw='{{setvar::flag::{{outlet::flag}}}}{{trim}}\n{{if {{.x}}}}hidden{{/if}}\n{{outlet::per}}{{trim}}';
 const call=(name,rawWithBraces,args,cstNode,rawArgs=args)=>({name,rawWithBraces,args,cstNode,rawArgs,env:{dynamicMacros:override?{outlet:'x'}:{}}});
 const resolve=c=>{
  calls++;
  if(c.name==='setvar'){writes++;return '';}
  if(c.name==='outlet')return c.args[0]==='flag'?'1':'Profile body.';
  return '';
 };
 const walker={evaluateDocument(opts){
  const assigned=opts.resolveMacro(call('outlet','{{outlet::flag}}',['flag'],nested));
  const set=opts.resolveMacro(call('setvar','{{setvar::flag::{{outlet::flag}}}}',['flag',assigned],parent,['flag','{{outlet::flag}}']));
  const other=opts.resolveMacro(call('if','{{if {{.x}}}}',['false'],opaque));
  const body=opts.resolveMacro(call('outlet','{{outlet::per}}',['per'],direct));
  return set+'{{trim}}\n'+other+'\n'+body+'{{trim}}';
 }};
 const engine={evaluate(input,env,options){return post(walker.evaluateDocument({text:input,cst:{children:{macro:[parent,opaque,direct]}},contextOffset:options?.contextOffset??0,resolveMacro:resolve}));}};
 return {macros:{engine, cstWalker:walker},raw,stats:()=>({calls,writes})};
}
test('captures real direct outlet and variable consumption, preserves output and single host execution, restores methods',async()=>{
 const {observeOutletEvaluation,uniqueEvaluation,runtimeOutletRows}=await mod(),h=host();
 const {engine,cstWalker}=h.macros,old=engine.evaluate,oldWalker=cstWalker.evaluateDocument;
 const o=observeOutletEvaluation(h.macros),mark=o.mark();
 const output=engine.evaluate(h.raw,{});
 assert.equal(output,'Profile body.');
 const r=uniqueEvaluation(o.since(mark),h.raw,output);
 assert.deepEqual(r.direct,[{name:'per',value:'Profile body.',direct:true}]);
 assert.deepEqual(r.controls,[{name:'flag',value:'1'}]);
 assert.deepEqual(h.stats(),{calls:4,writes:1});
 const rows=new Map([['per',[{entry:{world:'Book',uid:1},text:'Profile body.'}]],['flag',[{entry:{world:'Book',uid:2},text:'1'}]]]);
 const trace={extensions:new Map([['customWIOutlet_per',{position:-1,value:'Profile body.'}],['customWIOutlet_flag',{position:-1,value:'1'}]])};
 assert.equal(runtimeOutletRows(r,trace,rows).length,1);
 assert.equal(runtimeOutletRows(r,trace,rows,true)[0].entry.uid,2);
 trace.extensions.get('customWIOutlet_per').value='changed';assert.equal(runtimeOutletRows(r,trace,rows).length,0);
 o.release();assert.equal(engine.evaluate,old);assert.equal(cstWalker.evaluateDocument,oldWalker);
 assert.deepEqual(o.since(mark),[]);
});
test('modified postprocessor and dynamic outlet overrides cannot create receipts',async()=>{
 const {observeOutletEvaluation}=await mod();
 const changed=host({post:s=>s+' changed'}),overridden=host({override:true});
 for(const [h,expected] of [[changed,[{name:'flag',value:'1'}]],[overridden,[]]]){
  const o=observeOutletEvaluation(h.macros);
  h.macros.engine.evaluate(h.raw,{});
  const receipts=o.since(0);
  assert.deepEqual(receipts.flatMap(r=>r.direct),[]);
  assert.deepEqual(receipts.flatMap(r=>r.controls),expected);
  o.release();
 }
});

test('overflow retains independent earlier sources but not an ambiguous repeated evaluation',async()=>{
 const {observeOutletEvaluation}=await mod(),h=host();
 const o=observeOutletEvaluation(h.macros),mark=o.mark();
 for(let i=0;i<129;i++)h.macros.engine.evaluate(h.raw+' '+i,{});
 assert.ok(o.stats().isMacroOverflow);
 assert.equal(o.since(mark).length,128);
 h.macros.engine.evaluate(h.raw+' 0',{});
 assert.equal(o.since(mark).length,127);
 assert.equal(o.since(o.mark()).length,0);
 o.release();
});
