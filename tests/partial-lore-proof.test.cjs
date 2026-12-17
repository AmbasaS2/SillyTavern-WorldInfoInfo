const {test}=require('node:test');
const assert=require('node:assert/strict');

async function verify(entries){
    const {createInsightCapture,verifiedInsightRows}=await import('../lore-insight.mjs');
    const {buildStructuredProof,confirmStructuredProof,buildInjectionRecords}=await import('../stlo-metrics-link.mjs');
    const cap=createInsightCapture(1,'chat',entries.length);
    for(const entry of cap.boundedEntries(entries)){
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
test('compact native blocks verify across the old 256 boundary',async()=>{
    for(const count of [255,256,257,400]){
        const entries=[lore(0,0),...Array.from({length:count-1},(_,i)=>lore(i+1,1))];
        const {cap,verified,records}=await verify(entries);
        assert.equal(cap.rows.length,count);
        assert.equal(cap.truncated,false);
        assert.equal(records.complete,true);
        assert.equal(verified.length,count);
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
    const rows=[...Array.from({length:257},(_,i)=>lore(i,1,'x'.repeat(1100))),lore(257,0)];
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
    assert.equal(boundedNativeEntries(entries),entries);
    for(const e of entries)e.content='x'.repeat(400);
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

test('compact native path charges empty rows and never indexes unbounded distinct routes',async()=>{
    const {boundedNativeEntries,captureNativeOrder,readNativeOrder}=await import('../stlo-metrics-link.mjs');
    const rows=Array.from({length:10000},(_,i)=>lore(i,1,''));
    assert.equal(boundedNativeEntries(rows).length,0);
    const distinct=rows.slice(0,400).map(e=>({...e,position:7,outletName:'k'+e.uid}));
    assert.equal(boundedNativeEntries(distinct).length,256);
    const sample=rows.slice(0,400);
    const order=captureNativeOrder(sample,400);
    assert.equal(readNativeOrder(order,sample[399]),399);
    sample[399].content='changed';
    assert.equal(readNativeOrder(order,sample[399]),undefined);
});

test('a duplicate identity beyond 256 makes its route unprovable, other routes remain independent',async()=>{
    const all=[lore(0,0),...Array.from({length:399},(_,i)=>lore(i+1,1))];
    all.at(-1).uid=1;
    const {cap,verified,records}=await verify(all);
    assert.equal(cap.rows.length,400);
    assert.deepEqual(verified.map(r=>r.entry.uid),[0]);
    assert.equal(records.complete,false);
});

test('native Outlet slot accepts both complete host orders without reassigning UIDs',async()=>{
    const {resolveNativeLoreGroup}=await import('../stlo-metrics-link.mjs');
    for(const count of [3,4]){
        const rows=Array.from({length:count},(_,i)=>({native:true,text:'proof'+i,
            entry:{uid:i,position:7,order:100-i,stwiiNativeOrder:i}}));
        const prove=body=>resolveNativeLoreGroup(rows,body,s=>s,{outlet:true,nativeSlot:true});
        const texts=rows.map(row=>row.text);
        assert.deepEqual(prove(texts.join('\n')),rows);
        assert.deepEqual(prove(texts.slice().reverse().join('\n')),rows);
        assert.deepEqual(prove(texts.slice(1).join('\n')),[]);
        assert.deepEqual(prove('unrelated\n'+texts.join('\n')),[]);
    }
});
