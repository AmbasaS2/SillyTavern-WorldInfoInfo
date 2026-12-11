// Optional STLOMemoryMetrics v1 consumer. All data stays generation-local.
// A missing or obsolete companion is never a dependency of RP or the reader.
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
export const metricsKey=entry=>JSON.stringify([entry.world,entry.uid]);
export function loreRoute(entry,outlet=entry.position===7){
    if(outlet)return 'outlet:'+entry.outletName;
    if(entry.position===4)return 'depth:'+(entry.depth??4)+':'+(entry.role??0);
    return 'position:'+entry.position;
}

// The host substitutes macros before WORLD_INFO_ACTIVATED. Its Regex engine
// returns an empty string unchanged and its assembler skips empty output.
// For a nonempty input, only a host-observed skip of the exact entry is proof.
// Keep these rows in the capture for completeness, but not in native blocks.
export function isNativeOmitted(row){
    return row.native===true&&(row.text===''||row.entry.stwiiNativeOmitted===true);
}
export function nativeProofRows(capture){
    return capture.rows.filter(row=>!isNativeOmitted(row));
}

export function completeLoreGroup(capture,rows,additionalRoutes=[]){
    if(!capture.incompleteRoutes)return !capture.truncated&&capture.observed===capture.rows.length;
    return additionalRoutes.every(route=>!capture.incompleteRoutes.has(route))&&
        rows.every(row=>!capture.incompleteRoutes.has(loreRoute(row.entry,row.outlet)));
}
const sources=new Set(['all','native','adaptive-durable','adaptive-concise','adaptive-role','adaptive-anchors','adaptive-recent']);

export function connectStloMetrics(getBridge=()=>globalThis.STLOMemoryMetrics){
    let bridge,context;
    try{
        bridge=getBridge();
        if(bridge?.version!==1||typeof bridge.context!=='function')return null;
        context=bridge.context();
        if(!context?.generation||typeof context.generation!=='object'||typeof context.tokenizer!=='string'||!context.tokenizer)return null;
    }catch{return null;}
    const {generation,tokenizer}=context;
    let expired=false;
    function live(){
        if(expired)return false;
        try{
            if(getBridge()===bridge){
                const current=bridge.context();
                if(current?.generation===generation&&current.tokenizer===tokenizer)return true;
            }
        }catch{}
        expired=true;return false;
    }
    function selection(entry){
        if(!entry?.stwiiJevRecall||!live()||typeof bridge.selection!=='function')return null;
        try{
            const value=bridge.selection({generation,key:metricsKey(entry)});
            if(!live()||value?.decision!=='include'||value.activated!==true)return null;
            return {source:sources.has(value.source)?value.source:null,
                score:typeof value.score==='number'&&Number.isFinite(value.score)?value.score:null,
                accepted:value.budget==='accepted'};
        }catch{return null;}
    }
    async function count(entry,text,fallback,stillCurrent){
        if(!stillCurrent())return null;
        const descriptor={generation,tokenizer,target:metricsKey(entry),text};
        if(live()){
            try{
                const known=bridge.lookup?.(descriptor);
                if(stillCurrent()&&live()&&validCount(known)&&!(known===0&&text.trim()))return known;
                if(stillCurrent()&&live()&&typeof bridge.measure==='function'){
                    const n=await bridge.measure(descriptor);
                    if(!stillCurrent())return null;
                    if(live()&&validCount(n)&&!(n===0&&text.trim()))return n;
                }
            }catch{/* optional sharing, same local fallback as standalone */}
        }
        return stillCurrent()?fallback(text):null;
    }
    function publish(records,complete){
        if(!live()||typeof bridge.publishInjection!=='function')return false;
        try{return bridge.publishInjection({generation,tokenizer,records,complete})===true;}catch{return false;}
    }
    return {live,selection,count,publish};
}

// A receipt comes from the host's final real scan log, before activation
// listeners can reorder or edit entries. Keep only transient object identity
// and the fields used by the native assembler; never trust a saved flag.
const nativeReceiptFields=['world','uid','position','order','depth','role','outletName','content','disable'];
export function captureNativeOrder(entries,count){
    if(!Array.isArray(entries)||entries.length!==count||count>256)return null;
    const receipts=new WeakMap();
    for(let i=0;i<entries.length;i++){
        const entry=entries[i];
        if(!entry||typeof entry!=='object'||receipts.has(entry))return null;
        receipts.set(entry,{index:i,fields:nativeReceiptFields.map(field=>entry[field])});
    }
    return receipts;
}
export function readNativeOrder(receipts,entry){
    const receipt=receipts?.get(entry);
    return receipt&&nativeReceiptFields.every((field,i)=>entry[field]===receipt.fields[i])?receipt.index:undefined;
}

// Only deterministic name substitutions are reconstructed from the observed
// generation context. No host macro evaluation, filters or Regex replay.
export function expandKnownNames(value,names){
    if(typeof value!=='string'||value.length>524288)return null;
    let size=value.length,invalid=false;
    const result=value.replace(/\{\{\s*(char|user)\s*\}\}/gi,(match,key)=>{
        const name=names?.[key.toLowerCase()];
        if(typeof name!=='string'||name.includes('{{')||name.includes('}}'))return match;
        if((size+=name.length-match.length)>524288){invalid=true;return '';}
        return name;
    });
    return invalid?null:result;
}

// A native outlet's body may still contain a name placeholder after Regex
// inserted it. Depending on macro engine/order, it can be expanded or sent
// literally. Both are admissible only against the observed entire prompt.
export function renderOutletNames(value,names,keepLiteral=false){
    const rendered=keepLiteral?value:expandKnownNames(value,names);
    if(typeof rendered!=='string'||rendered.length>524288)return null;
    const remainder=keepLiteral?rendered.replace(/\{\{\s*(?:char|user)\s*\}\}/gi,''):rendered;
    return remainder.includes('{{')||remainder.includes('}}')?null:rendered;
}

// Match the complete formatted native block. ST reverses equal-priority
// entries when inserting them. An activation listener can reorder those
// entries after ST has already produced the block, so verify exact boundaries
// and multiplicity rather than relying on the event's tie order.
export function matchesNativeLoreGroup(rows,content,format,{outlet=false}={}){
    if(typeof content!=='string'||!rows.length||
        rows.some(row=>!row.text.trim()||!Number.isFinite(row.entry.order)))return false;
    const ordered=rows.slice().sort((a,b)=>b.entry.order-a.entry.order);
    if(!outlet)ordered.reverse();
    const joined=ordered.map(row=>row.text).join('\n');
    if(content===format(joined)&&content.includes(joined))return true;

    const marker='\u0000stwii-native-lore\u0000';
    const wrapped=format(marker);
    if(typeof wrapped!=='string'||wrapped.indexOf(marker)<0||wrapped.indexOf(marker)!==wrapped.lastIndexOf(marker))return false;
    const split=wrapped.indexOf(marker),prefix=wrapped.slice(0,split),suffix=wrapped.slice(split+marker.length);
    if(content.length!==prefix.length+joined.length+suffix.length||
        !content.startsWith(prefix)||!content.endsWith(suffix))return false;
    const body=content.slice(prefix.length,prefix.length+joined.length);
    if(format(body)!==content)return false;

    let offset=0;
    for(let start=0;start<ordered.length;){
        let end=start+1;
        const order=ordered[start].entry.order,counts=new Map([[ordered[start].text,1]]);
        while(end<ordered.length&&ordered[end].entry.order===order){
            const text=ordered[end++].text;
            counts.set(text,(counts.get(text)??0)+1);
        }
        for(let i=start;i<end;i++){
            let match=null;
            for(const text of counts.keys()){
                if(!body.startsWith(text,offset)||body[offset+text.length]!==(i===ordered.length-1?undefined:'\n'))continue;
                if(match!==null)return false;
                match=text;
            }
            if(match===null)return false;
            const left=counts.get(match)-1;
            if(left)counts.set(match,left);else counts.delete(match);
            offset+=match.length+(i===ordered.length-1?0:1);
        }
        start=end;
    }
    return offset===body.length;
}

// A dedicated native slot containing one eligible entry establishes its
// rendered body. Multiple changed entries can be mapped only in an observed
// pre-macro native slot with complete source-order receipts and exactly one
// nonempty physical line per emitted entry. Multiline ambiguity stays unknown.
export function resolveNativeLoreGroup(rows,content,format=s=>s,{outlet=false,nativeSlot=false}={}){
    if(typeof content!=='string'||content.length>524288||!content.trim()||!rows.length)return [];
    if(matchesNativeLoreGroup(rows,content,format,{outlet}))return rows;
    if(rows.some(row=>!row.native||!row.text.trim()))return [];
    if(rows.length!==1&&(!nativeSlot||rows.some(row=>!Number.isSafeInteger(row.entry.stwiiNativeOrder)||row.entry.stwiiNativeOrder<0||
        !Number.isFinite(row.entry.order))))return [];
    const marker='\u0000stwii-native-slot\u0000';
    const wrapped=format(marker);
    if(typeof wrapped!=='string')return [];
    const at=wrapped.indexOf(marker);
    if(at<0||at!==wrapped.lastIndexOf(marker))return [];
    const prefix=wrapped.slice(0,at),suffix=wrapped.slice(at+marker.length);
    if(!content.startsWith(prefix)||!content.endsWith(suffix)||content.length<=prefix.length+suffix.length)return [];
    const body=content.slice(prefix.length,content.length-suffix.length);
    if(!body.trim()||format(body)!==content)return [];
    if(rows.length===1)return [{...rows[0],text:body}];
    const indices=new Set(rows.map(row=>row.entry.stwiiNativeOrder));
    if(indices.size!==rows.length)return [];
    const ordered=rows.slice().sort((a,b)=>b.entry.order-a.entry.order||a.entry.stwiiNativeOrder-b.entry.stwiiNativeOrder);
    if(!outlet)ordered.reverse();
    const lines=body.split('\n');
    if(lines.length!==ordered.length||lines.some(line=>!line.trim())||
        !ordered.some((row,i)=>row.text===lines[i]))return [];
    return ordered.map((row,i)=>({...row,text:lines[i]}));
}

// The dedicated PromptManager collection establishes source. Bind its
// complete block to a unique exact message from this assembly; unrelated
// collections need not be byte-for-byte equal.
export function buildStructuredProof(capture,info){
    const result=[];
    if(!Array.isArray(info?.messages)||
        info.messages.length>4096||typeof info.formatWorldInfo!=='function'||
        !info.structure||info.squashed===true)return result;
    try{
        const root=info.structure.getCollection?.();
        if(!Array.isArray(root)||root.length>4096)return result;
        const keys=new Set();
        for(const row of capture.rows){
            const key=metricsKey(row.entry);
            if(keys.has(key)&&!capture.incompleteRoutes)return [];
            keys.add(key);
        }
        for(const [position,identifier] of [[info.beforePosition,'worldInfoBefore'],[info.afterPosition,'worldInfoAfter']]){
            if(!Number.isInteger(position))continue;
            const group=nativeProofRows(capture).filter(row=>row.entry.position===position&&!row.outlet&&row.text.length>0);
            if(!completeLoreGroup(capture,group))continue;
            const collections=root.filter(item=>item?.identifier===identifier);
            if(collections.length!==1)continue;
            const children=collections[0].getCollection?.();
            if(!Array.isArray(children)||children.length!==1||children[0]?.identifier!==identifier)continue;
            const source=children[0],text=source.content,role=source.role,name=source.name||'';
            const resolved=resolveNativeLoreGroup(group,text,info.formatWorldInfo);
            if(!resolved.length)continue;
            const matches=info.messages.filter(message=>message?.content===text&&message.role===role&&(message.name||'')===name);
            if(matches.length!==1)continue;
            const ordered=resolved.slice().sort((a,b)=>b.entry.order-a.entry.order).reverse();
            result.push({message:matches[0],text,role,name,entries:ordered.map(row=>({key:metricsKey(row.entry),text:row.text+'\n'}))});
        }
    }catch{return [];}
    return result;
}

// A later extension may wrap an already proven native message in extra text.
// Only the same request message object, unchanged role/name and a unique,
// intact full block at line boundaries qualify. A body-only hit never does.
function retainsNativeBlock(message,block){
    if(typeof message?.content!=='string'||typeof block.text!=='string'||!block.text.trim()||
        message.role!==block.role||(message.name||'')!==block.name)return false;
    const at=message.content.indexOf(block.text);
    if(at<0||message.content.indexOf(block.text,at+1)>=0)return false;
    const end=at+block.text.length;
    return (at===0||message.content[at-1]==='\n'||block.text.startsWith('\n'))&&
        (end===message.content.length||message.content[end]==='\n'||block.text.endsWith('\n'));
}
export function confirmStructuredProof(blocks,messages,correlatedOriginals=null){
    const proven=new Map();
    if(!Array.isArray(messages)||messages.length>4096)return proven;
    for(const block of blocks){
        const exact=m=>m?.content===block.text&&m.role===block.role&&(m.name||'')===block.name;
        const identical=messages.filter(m=>m===block.message);
        let m=identical.length===1&&(exact(block.message)||retainsNativeBlock(block.message,block))?block.message:null;
        // A native block may survive as a unique exact copy in the same
        // request, even when another handler copies every message object.
        if(!m&&identical.length===0&&correlatedOriginals?.filter(exact).length===1){
            const copies=messages.filter(exact);
            if(copies.length===1)m=copies[0];
        }
        if(!m)continue;
        if(typeof m.content!=='string')continue;
        const normalized=m.content.replace(/\s+/g,' ').trim();
        for(const entry of block.entries){
            const text=entry.text.replace(/\s+/g,' ').trim();
            if(text&&normalized.includes(text))proven.set(entry.key,entry.text);
        }
    }
    return proven;
}

export function buildInjectionRecords(capture,isVisible,scanComplete){
    const records=[],seen=new Set();
    let complete=!capture.truncated&&(!capture.incompleteRoutes||capture.incompleteRoutes.size===0)&&
        (!capture.promptLimited||capture.requestProofChecked===true)&&
        (capture.observed===capture.rows.length||(capture.observed===null&&scanComplete&&capture.rows.length===0));
    for(const row of capture.rows){
        const key=metricsKey(row.entry);
        if(seen.has(key)){complete=false;continue;}seen.add(key);
        if(!isVisible(row.entry.world)){complete=false;continue;}
        const text=capture.proven?.get(key);
        // Unknown is not exclusion. A missing substring is not proof of
        // non-injection after macros, regex, squashing, or backend transforms.
        records.push(isNativeOmitted(row)?{key,status:'excluded'}:typeof text==='string'&&text.trim()?{key,status:'confirmed',text}:
            capture.excluded?.has(key)?{key,status:'excluded'}:{key,status:'unknown'});
    }
    return {records,complete};
}
