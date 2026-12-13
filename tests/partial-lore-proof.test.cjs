const {test}=require('node:test');
const assert=require('node:assert/strict');

async function verify(entries){
    const {createInsightCapture,verifiedInsightRows}=await import('../lore-insight.mjs');
    const {buildStructuredProof,confirmStructuredProof,buildInjectionRecords}=await import('../stlo-metrics-link.mjs');
    const cap=createInsightCapture(1,'chat',entries.length);
    for(const entry of entries){
        if(cap.full)break;
        cap.add(entry,entry.content,false,true);
    }
    cap.seal(entries);
    const message=id=>{
        const rows=entries.filter(e=>e.position===(id==='worldInfoBefore'?0:1)).reverse();
        return {role:'system',content:rows.map(e=>e.content).join('\n')};
    };
    const names=['worldInfoBefore','worldInfoAfter'];
    const messages=names.map(message);
    const structure={getCollection:()=>names.map((identifier,i)=>({identifier,
        getCollection:()=>[{identifier,...messages[i]}]}))};
    cap.setPrompt(messages.map(m=>m.content),null,'request');
    const blocks=buildStructuredProof(cap,{structure,messages,beforePosition:0,afterPosition:1,formatWorldInfo:text=>text});
    cap.proven=confirmStructuredProof(blocks,messages);
    cap.requestProofChecked=true;
    return {cap,verified:verifiedInsightRows(cap),records:buildInjectionRecords(cap,()=>true,true)};
}

const lore=(uid,position,content='Row '+uid)=>({world:'fixture',uid,position,content,order:100});
test('255 and 256 verify completely; a 257th candidate only invalidates its own route',async()=>{
    for(const count of [255,256,257]){
        const entries=[lore(0,0),...Array.from({length:count-1},(_,i)=>lore(i+1,1))];
        const {cap,verified,records}=await verify(entries);
        assert.equal(cap.rows.length,Math.min(256,count));
        assert.equal(cap.truncated,count>256);
        assert.equal(records.complete,count<=256);
        assert.equal(verified.length,count<=256?count:1);
        assert.equal(verified[0].entry.uid,0);
    }
});

test('a 524,289 character body leaves the later independent route verified',async()=>{
    const {cap,verified,records}=await verify([lore(0,0,'x'.repeat(524289)),lore(1,1)]);
    assert.ok(cap.truncated&&cap.promptLimited);
    assert.deepEqual(verified.map(r=>r.entry.uid),[1]);
    assert.equal(records.complete,false);
});

test('an independent late route survives a full unprovable prefix without increasing the cap', async()=>{
    const {createInsightCapture,createRequestMatcher}=await import('../lore-insight.mjs');
    const {captureNativeOrder,readNativeOrder}=await import('../stlo-metrics-link.mjs');
    const rows=[...Array.from({length:257},(_,i)=>lore(i,1)),lore(257,0)];
    const cap=createInsightCapture(1,'chat',rows.length);
    const order=captureNativeOrder(rows,rows.length);
    for(const entry of cap.boundedEntries(rows))cap.add(entry,entry.content,false,true);
    cap.seal(rows);
    assert.deepEqual(cap.rows.map(r=>r.entry.uid),[257]);
    assert.ok(cap.truncated);
    assert.equal(cap.incompleteRoutes.has('position:0'),false);
    assert.ok(Number.isInteger(readNativeOrder(order,rows[257])));
    assert.equal(readNativeOrder(order,rows[0]),undefined);
    const m=['one','two','three'].map(content=>({role:'system',content}));
    const match=createRequestMatcher(m,'normal');
    const copy=[{...m[0]},m[1],{...m[2]}];
    assert.ok(match({type:'normal',messages:copy}));
    assert.ok(!match({type:'normal',messages:structuredClone(m)}));
    copy[2].role='user';
    assert.ok(!match({type:'normal',messages:copy}));
});

test('interleaved overflow keeps whole independent routes under the same cap',async()=>{
    const {boundedNativeEntries}=await import('../stlo-metrics-link.mjs');
    const entries=Array.from({length:400},(_,i)=>lore(i,i%20===1||i%20===2?7:i%2));
    for(const e of entries)if(e.position===7)e.outletName='slot'+(e.uid%40);
    const kept=boundedNativeEntries(entries);
    assert.equal(kept.length,220);
    assert.equal(kept.filter(e=>e.position===7).length,40);
    assert.deepEqual(kept,entries.filter(e=>e.position===7||e.position===kept[0].position));
});
test('native Outlet proof uses complete unshift order for odd and even groups',async()=>{
    const {resolveNativeLoreGroup}=await import('../stlo-metrics-link.mjs');
    for(const n of [6,7]){
        const rows=Array.from({length:n},(_,i)=>({entry:{...lore(i,7),order:100-i,stwiiNativeOrder:i},text:'line '+i,native:true,outlet:true}));
        const native=rows.slice().reverse().map(r=>r.text).join('\n');
        const result=resolveNativeLoreGroup(rows,native,s=>s,{outlet:true,nativeSlot:true});
        assert.equal(result.length,n);
        for(const r of result)assert.equal(r.text,'line '+r.entry.uid);
        assert.deepEqual(resolveNativeLoreGroup(rows,native.split('\n').slice(1).join('\n'),s=>s,{outlet:true,nativeSlot:true}),[]);
    }
});
