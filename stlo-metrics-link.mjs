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
// Retain complete routes, never a prefix of a route. Bound the route
// inventory too, including for books with thousands of unique Outlet names.
// General-purpose diagnostics still have 256 slots. Compact native blocks
// share the existing text budget with a fixed charge for each row, including
// empty rows. Only whole, small route sets can take the all-rows path.
export const nativeRowLimit=256;
export const captureCharLimit=524288;
const nativeRowCharge=1024;
function fitsNativeBlock(entries){
    let cost=entries.length*nativeRowCharge;
    if(cost>captureCharLimit)return false;
    const routes=new Set();
    for(const entry of entries){
        if(typeof entry.content!=='string'||(cost+=entry.content.length)>captureCharLimit)return false;
        routes.add(loreRoute(entry));
        if(routes.size>nativeRowLimit)return false;
    }
    return true;
}
export function boundedNativeEntries(entries){
    if(entries.length<=nativeRowLimit||fitsNativeBlock(entries))return entries;
    const groups=new Map();
    for(let i=0;i<entries.length;i++){
        const route=loreRoute(entries[i]);
        let group=groups.get(route);
        if(!group){
            if(groups.size>=nativeRowLimit)continue;
            group={count:0,first:i,last:i};
            groups.set(route,group);
        }
        group.count++;group.last=i;
    }
    const keep=new Set();
    let room=nativeRowLimit;
    // Protect complete routes in the original window first. Then prefer
    // independent small groups to dropping every route spanning the cut.
    for(const [route,g] of groups){
        if(g.last<nativeRowLimit){keep.add(route);room-=g.count;}
    }
    const pending=[...groups].filter(([,g])=>g.last>=nativeRowLimit&&g.count<=room);
    pending.sort((a,b)=>a[1].count-b[1].count||a[1].first-b[1].first);
    for(const [route,g] of pending){
        if(g.count<=room){keep.add(route);room-=g.count;}
    }
    return entries.filter(entry=>keep.has(loreRoute(entry)));
}
export function captureNativeOrder(entries,count){
    if(!Array.isArray(entries)||entries.length!==count)return null;
    const selected=boundedNativeEntries(entries);
    const keep=selected===entries?null:new Set(selected);
    const receipts=new WeakMap();
    for(let i=0;i<entries.length;i++){
        const entry=entries[i];
        if(keep&&!keep.has(entry))continue;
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
    // Hosts with #6165 use unshift for native Outlet rows too. Preserve
    // the forward order of non-native, already assembled Outlet data.
    if(!outlet||rows.every(row=>row.native===true&&row.entry.position===7))ordered.reverse();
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
    // Before #6165 the host appended Outlet entries. Only accept the
    // complete, unchanged legacy block, never guess a different UID order.
    if(outlet&&ordered.every(row=>row.entry.position===7)&&ordered.map(row=>row.text).join('\n')===body)return rows;
    if(!outlet||rows.every(row=>row.native===true&&row.entry.position===7))ordered.reverse();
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

// Retain proof only from the native, correlated message, not arbitrary
// body matches in chat history. Normalize line endings / outer whitespace,
// never interior content. An intact full block may survive a unique copy.
const PROOF_CHARS=524288;
const exactLines=s=>typeof s==='string'&&s.length<=PROOF_CHARS?s.replace(/\r\n/g,'\n').trim():null;
function uniqueLineBlock(text,block){
    if(!text||!block)return -1;
    const at=text.indexOf(block);
    if(at<0||text.indexOf(block,at+1)>=0)return -1;
    const end=at+block.length;
    return (at===0||text[at-1]==='\n')&&(end===text.length||text[end]==='\n')?at:-1;
}
function sameRoute(message,block){
    return message?.role===block.role&&(message.name||'')===block.name;
}
// A backend may wrap a message in text/image parts. Never concatenate
// disjoint parts or inspect binary/image payloads.
function proofTextParts(message,snapshot=false){
    const content=(snapshot?message?.proofContent:undefined)??message?.content;
    if(typeof content==='string')return [content];
    if(!Array.isArray(content)||content.length>4096)return null;
    const parts=[];let chars=0;
    for(const part of content){
        if(part?.type!=='text'&&part?.type!=='input_text')continue;
        if(typeof part.text!=='string'||(chars+=part.text.length)>PROOF_CHARS)return null;
        parts.push(part.text);
    }
    return parts;
}
// Only the slow fallback for a previously proven outlet builds this
// request-local index. Bound both the inspected bytes and repeated searches.
const OUTLET_SCAN_CHARS=4*1024*1024,OUTLET_SEARCH_CHARS=32*1024*1024;
function sourceCatalog(messages,snapshot=false){
    if(!Array.isArray(messages)||messages.length>4096)return null;
    const parts=[];let chars=0;
    for(let index=0;index<messages.length;index++){
        const message=messages[index],texts=proofTextParts(message,snapshot);
        if(texts===null){
            if(message?.content!=null&&message.content!=='')return null;
            continue;
        }
        for(const text of texts){
            if(text.length>PROOF_CHARS||(chars+=text.length+1)>OUTLET_SCAN_CHARS||parts.length>=4096)return null;
            const lines=exactLines(text);
            if(lines)parts.push({message,index,lines});
        }
    }
    return {parts,chars,searches:new Map()};
}
function findUniqueSource(catalog,needle,budget){
    if(!catalog||!needle)return null;
    // The catalog is immutable during this synchronous proof. Reuse both
    // unique hits and proven misses, never a search skipped by the budget.
    if(catalog.searches.has(needle))return catalog.searches.get(needle);
    if(budget.left<catalog.chars){budget.limited=true;return null;}
    budget.left-=catalog.chars;
    let hit=null;
    for(const part of catalog.parts){
        if(!part.lines.includes(needle))continue;
        if(hit||uniqueLineBlock(part.lines,needle)<0){hit=null;break;}
        hit=part;
    }
    catalog.searches.set(needle,hit);
    return hit;
}
// A final copy can also be tied to the exact original slot by retained
// immediate neighbors. At an end of the array the boundary itself is an
// anchor, but at least one real neighboring identity is required.
function retainsOriginalSlot(originals,messages,oldIndex,newIndex,identities){
    const left=originals[oldIndex-1]?.origin,right=originals[oldIndex+1]?.origin;
    if(!left&&!right)return false;
    if(oldIndex===0?newIndex!==0:!left||identities.get(left)!==1||messages[newIndex-1]!==left)return false;
    if(oldIndex===originals.length-1?newIndex!==messages.length-1:!right||identities.get(right)!==1||messages[newIndex+1]!==right)return false;
    return true;
}
// A merged native message may have an unrelated sibling edited by a later
// handler. For already proven outlet entries only, require the whole body
// at unique line boundaries in both versions of the SAME native object and
// at least one intact adjacent nonempty source line. A bare text hit,
// repeated body, clone with partial content, or role/name change stays unknown.
function retainsNativeOutletSpan(before,after,entry){
    if(entry.outlet!==true)return false;
    const body=exactLines(entry.text);
    const at=uniqueLineBlock(before,body);
    if(at<0||uniqueLineBlock(after,body)<0)return false;
    const end=at+body.length;
    // Find the nearest complete nonempty neighboring line (up to 2 KiB
    // around the boundary). Preserve all intervening whitespace exactly.
    const left=before.slice(Math.max(0,at-2048),at).match(/(?:^|\n)([^\n]*\S[^\n]*\n[ \t\n]*)$/);
    const right=before.slice(end,end+2048).match(/^([ \t]*\n(?:[ \t]*\n)*[^\n]*\S[^\n]*)(?=\n|$)/);
    const witnesses=[];
    if(left&&left[1].trim()&&left[1].trim()!==body)witnesses.push(left[1]+body);
    if(right&&right[1].trim()&&right[1].trim()!==body)witnesses.push(body+right[1]);
    return witnesses.some(w=>uniqueLineBlock(before,w)>=0&&uniqueLineBlock(after,w)>=0);
}
export function confirmStructuredProof(blocks,messages,correlatedOriginals=null,diagnostics=null){
    const proven=new Map();
    if(!Array.isArray(messages)||messages.length>4096)return proven;
    let spanProofCount=0,copyProofCount=0,changedNativeCount=0,missingNativeCount=0,changedRouteCount=0,spanAttempts=0;
    let sourceSpanProofCount=0,sourceCopyProofCount=0,sourceSlotProofCount=0,multipartProofCount=0,sourceAttemptCount=0;
    const searchBudget={left:OUTLET_SEARCH_CHARS,limited:false};
    let beforeCatalog,afterCatalog,originalIdentities;
    // Actual source receipts are emitted only after the native macro and
    // placement were independently proven. A body hit elsewhere is not proof.
    function retainOutletSource(block,entry,originalLines,identical){
        if(!correlatedOriginals||sourceAttemptCount>=128||identical>1||!block.outletSources?.has(entry.key))return false;
        const source=exactLines(block.outletSources.get(entry.key)),body=exactLines(entry.text);
        if(!source||!body||source===body||uniqueLineBlock(source,body)<0||
            uniqueLineBlock(originalLines,source)<0||uniqueLineBlock(originalLines,body)<0)return false;
        sourceAttemptCount++;
        beforeCatalog??=sourceCatalog(correlatedOriginals,true)??false;
        afterCatalog??=sourceCatalog(messages)??false;
        if(!beforeCatalog||!afterCatalog){searchBudget.limited=true;return false;}
        originalIdentities??=new Set(correlatedOriginals.map(item=>item?.origin).filter(Boolean));
        const matchesOriginal=hit=>hit&&sameRoute(hit.message,block)&&
            (hit.message.origin?hit.message.origin===block.message:hit.message.content===block.text);
        const matchesFinal=hit=>hit&&sameRoute(hit.message,block)&&
            (identical===1?hit.message===block.message:!originalIdentities.has(hit.message));
        let previous=findUniqueSource(beforeCatalog,source,searchBudget);
        let current=findUniqueSource(afterCatalog,source,searchBudget);
        // Full prepared source is stronger than an unrelated sibling's
        // changed text, even when the containing message is a new object.
        if(matchesOriginal(previous)&&matchesFinal(current)&&uniqueLineBlock(current.lines,body)>=0){
            if(identical===1)sourceSpanProofCount++;else sourceCopyProofCount++;
        }else{
            // If the source wrapper itself changed, require a unique complete
            // body in both requests, and identity, an intact contextual
            // witness, or the exact slot between retained original neighbors.
            previous=findUniqueSource(beforeCatalog,body,searchBudget);
            current=findUniqueSource(afterCatalog,body,searchBudget);
            if(!matchesOriginal(previous)||!matchesFinal(current))return false;
            if(identical===1)sourceSpanProofCount++;
            else if(retainsNativeOutletSpan(source,current.lines,entry))sourceCopyProofCount++;
            else if(retainsOriginalSlot(correlatedOriginals,messages,previous.index,current.index,identities))sourceSlotProofCount++;
            else return false;
        }
        if(Array.isArray(current.message.content))multipartProofCount++;
        return true;
    }
    // All caches are local to this synchronous confirmation. Count identities
    // once; normalize a message only when the corresponding proof needs it.
    const identities=new Map(),lineCache=new Map(),normalizedCache=new Map();
    for(const message of messages)identities.set(message,(identities.get(message)??0)+1);
    const linesFor=message=>{
        if(!lineCache.has(message)){
            const parts=proofTextParts(message);
            lineCache.set(message,parts?.length===1?exactLines(parts[0]):null);
        }
        return lineCache.get(message);
    };
    let routes;
    const routeKey=(role,name)=>JSON.stringify([role,name]);
    function routeMessages(block){
        if(!routes){
            routes=new Map();
            for(const message of messages){
                if(!message)continue;
                const key=routeKey(message.role,message.name||'');
                if(!routes.has(key))routes.set(key,[]);
                routes.get(key).push(message);
            }
        }
        return routes.get(routeKey(block.role,block.name))??[];
    }
    for(const block of blocks){
        const exact=m=>m?.content===block.text&&sameRoute(m,block);
        const identical=identities.get(block.message)??0;
        let blockLines;
        const originalLines=()=>blockLines===undefined?(blockLines=exactLines(block.text)):blockLines;
        const retains=m=>sameRoute(m,block)&&uniqueLineBlock(linesFor(m),originalLines())>=0;
        let m=identical===1&&(exact(block.message)||retains(block.message))?block.message:null;
        // Keep the same uniqueness requirement for correlated immutable copies,
        // including duplicate array occurrences of the same message object.
        if(!m&&identical===0&&correlatedOriginals?.filter(exact).length===1){
            let copy=null,ambiguous=false;
            for(const candidate of routeMessages(block)){
                if(!exact(candidate)&&!retains(candidate))continue;
                if(copy){ambiguous=true;break;}
                copy=candidate;
            }
            if(copy&&!ambiguous){m=copy;copyProofCount++;}
        }
        if(!m){
            if(identical!==1)missingNativeCount++;
            else if(!sameRoute(block.message,block)){changedRouteCount++;continue;}
            else changedNativeCount++;
            for(const entry of block.entries){
                if(entry.outlet!==true||spanAttempts>=128)continue;
                spanAttempts++;
                if(identical===1&&retainsNativeOutletSpan(originalLines(),linesFor(block.message),entry)){
                    proven.set(entry.key,entry.text);spanProofCount++;
                }else if(retainOutletSource(block,entry,originalLines(),identical)){
                    proven.set(entry.key,entry.text);
                }
            }
            continue;
        }
        if(!normalizedCache.has(m)){
            const text=typeof m.content==='string'?m.content:linesFor(m);
            normalizedCache.set(m,typeof text==='string'?text.replace(/\s+/g,' ').trim():null);
        }
        const normalized=normalizedCache.get(m);
        if(normalized===null)continue;
        for(const entry of block.entries){
            const text=entry.text.replace(/\s+/g,' ').trim();
            if(text&&normalized.includes(text))proven.set(entry.key,entry.text);
        }
    }
    if(diagnostics)Object.assign(diagnostics,{spanProofCount,copyProofCount,changedNativeCount,missingNativeCount,changedRouteCount,
        sourceSpanProofCount,sourceCopyProofCount,sourceSlotProofCount,multipartProofCount,sourceAttemptCount,isOutletSearchLimited:searchBudget.limited});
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
