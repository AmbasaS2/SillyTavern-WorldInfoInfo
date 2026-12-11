import { completeLoreGroup, resolveNativeLoreGroup, metricsKey, nativeProofRows, expandKnownNames, renderOutletNames } from './stlo-metrics-link.mjs';

// ST 1.19.1 text transports. Observe only the positive RP assembly and the
// resulting host request, never re-run Handlebars, macros, filters or regex.
const LIMIT=4096, CHARS=524288;
const APIS=new Set(['textgenerationwebui','kobold','koboldhorde','novel']);
const text=v=>typeof v==='string';
const literal=v=>text(v)&&!v.includes('{{')&&!v.includes('}}');
const norm=v=>v.replace(/\s+/g,' ').trim();
const fields=['description','personality','scenario','char','user','main','beforeScenarioAnchor','afterScenarioAnchor','worldInfoBefore','worldInfoAfter','persona','storyString','mesExmString','generatedPromptCache','naiPreamble'];
const empty=()=>({proven:new Map(),excluded:new Map()});
function snapshot(data,config,extensions){
    if(!data||data.api!==config.api||!APIS.has(config.api)||data.combinedPrompt!=null||
        !Array.isArray(data.finalMesSend)||data.finalMesSend.length>LIMIT)return null;
    let size=0;
    const take=v=>{if(!text(v)||(size+=v.length)>CHARS)throw Error('capture limit');return v;};
    try{
        const values={};
        for(const key of fields)values[key]=take(data[key]??'');
        const messages=data.finalMesSend.map(m=>{
            if(!Array.isArray(m.extensionPrompts)||m.extensionPrompts.length>LIMIT)throw Error('shape');
            return {message:take(m.message),extra:m.extensionPrompts.map(take).join(''),injected:m.injected===true};
        });
        const ext=new Map(),keys=Object.keys(extensions??{});
        if(keys.length>LIMIT)return null;
        for(const id of keys.sort()){
            const p=extensions[id];
            if(!p?.value||![0,1,2,-1].includes(p.position))continue;
            ext.set(id,{value:take(p.value),position:p.position,depth:p.depth,role:p.role,dynamic:typeof p.filter==='function'});
        }
        return {values,messages,ext,config:{...config}};
    }catch{return null;}
}

// Two short-lived host listeners, only for nonempty Text Completion scans.
// The second BEFORE (CFG negative) is never consumed. A dry run, duplicate
// BEFORE, missing pairing or mismatched final payload cannot claim proof.
export function observeTextPromptAssembly(events,types,readConfig,readExtensions){
    const beforeType=types.GENERATE_BEFORE_COMBINE_PROMPTS,afterType=types.GENERATE_AFTER_COMBINE_PROMPTS;
    if(!beforeType||!afterType||typeof events.removeListener!=='function')return null;
    let active=true,first=null,combined=null,seenBefore=false,paired=false,invalid=false;
    const detach=()=>{events.removeListener(beforeType,before);events.removeListener(afterType,after);};
    const release=()=>{if(active){active=false;detach();}first=null;combined=null;};
    function before(data){
        if(!active)return;
        if(seenBefore){invalid=true;release();return;}
        seenBefore=true;
        try{first=snapshot(data,readConfig(),readExtensions());}catch{first=null;}
    }
    function after(data){
        if(!active)return;
        if(data?.dryRun||!seenBefore||!first||!text(data?.prompt)||data.prompt.length>CHARS){invalid=true;release();return;}
        combined=data.prompt;paired=true;active=false;detach();
    }
    try{
        const listen=typeof events.makeFirst==='function'?events.makeFirst.bind(events):events.on.bind(events);
        listen(beforeType,before);listen(afterType,after);
    }catch{release();return null;}
    return {release,take(data){
        try{
            const payload=first?.config.api==='novel'?data?.input:data?.prompt;
            const erato='<|startoftext|><|reserved_special_token81|>';
            const same=paired&&!invalid&&text(payload)&&(payload===combined||
                first.config.api==='novel'&&payload===erato+combined);
            return same?{...first,combined,payload}:null;
        }finally{release();}
    }};
}

function nativeRows(capture,rows,value){
    return completeLoreGroup(capture,rows)&&literal(value)?resolveNativeLoreGroup(rows,value,s=>s,{nativeSlot:true}):[];
}
function confirmRows(proven,rows,normalizedPayload){
    for(const row of rows){
        const body=norm(row.text);
        if(body&&normalizedPayload.includes(body))proven.set(metricsKey(row.entry),row.text+'\n');
    }
}
function groupBy(rows,fn){
    const groups=new Map();
    for(const row of rows){
        const key=fn(row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);
    }
    return groups;
}

// Replay only the deterministic subset of Handlebars used by common context
// templates. Every field and branch is explicit. Unknown helpers/macros fail
// closed. This is a bounded provenance check, not another host rendering.
function staticStory(template,vars){
    if(!text(template)||template.length>32768)return null;
    const tokens=template.split(/(\{\{[^{}]*\}\})/);
    if(tokens.length>LIMIT)return null;
    const used=new Set(),stack=[],parts=[];
    let enabled=true,size=0;
    const append=value=>{if((size+=value.length)>CHARS)return false;parts.push(value);return true;};
    for(const token of tokens){
        if(!token.startsWith('{{')){
            if(!literal(token))return null;
            if(enabled&&!append(token))return null;
            continue;
        }
        const name=token.slice(2,-2).trim(),condition=/^#(if|unless) ([a-zA-Z]+)$/.exec(name);
        if(condition){
            const v=vars[condition[2]];
            if(!text(v)||stack.length>=32)return null;
            const pass=condition[1]==='if'?Boolean(v):!v;
            stack.push({parent:enabled,pass,kind:condition[1],elseSeen:false});enabled=enabled&&pass;
        }else if(name==='else'){
            const frame=stack.at(-1);if(!frame||frame.elseSeen)return null;
            frame.elseSeen=true;enabled=frame.parent&&!frame.pass;
        }else if(name==='/if'||name==='/unless'){
            const frame=stack.pop();if(!frame||name!=='/'+frame.kind)return null;enabled=frame.parent;
        }else{
            if(!Object.hasOwn(vars,name)||!text(vars[name]))return null;
            if(enabled){if(!append(vars[name]))return null;used.add(name);}
        }
    }
    if(stack.length)return null;
    const output=parts.join('').replace(/^\n+/,'');
    if(output.length>CHARS)return null;
    return {output,used};
}

function nativeOutlets(capture,rows,ext){
    const groups=groupBy(rows.filter(r=>r.outlet&&text(r.entry.outletName)&&r.entry.outletName),r=>r.entry.outletName);
    const outlets=new Map();
    for(const [name,group] of groups){
        const p=ext.get('customWIOutlet_'+name);
        if(!p||p.position!==-1||p.dynamic||!completeLoreGroup(capture,group)||
            !group.every(r=>r.text.trim()&&Number.isFinite(r.entry.order)))continue;
        const resolved=resolveNativeLoreGroup(group,p.value,s=>s,{outlet:true,nativeSlot:true});
        if(resolved.length)outlets.set(name,{value:p.value,rows:resolved});
    }
    return outlets;
}
function expandOutlets(raw,outlets,names,keepLiteral=false){
    raw=expandKnownNames(raw,names);
    if(raw===null)return null;
    let size=0,last=0,parts=[],used=[];
    for(const m of raw.matchAll(/\{\{outlet::([^{}]+)\}\}/gi)){
        const outlet=outlets.get(m[1].trim());
        if(!outlet)return null;
        const prefix=raw.slice(last,m.index),value=renderOutletNames(outlet.value,names,keepLiteral);
        if(!literal(prefix)||value===null||(size+=prefix.length+value.length)>CHARS)return null;
        parts.push(prefix,value);
        for(const row of outlet.rows){
            const rendered=renderOutletNames(row.text,names,keepLiteral);
            if(rendered===null||!rendered.trim())return null;
            used.push({...row,text:rendered});
        }
        last=m.index+m[0].length;
    }
    const tail=raw.slice(last);
    if(!literal(tail)||size+tail.length>CHARS)return null;
    parts.push(tail);
    const output=parts.join('');
    return renderOutletNames(output,names,keepLiteral)!==null?{output,rows:[...new Map(used.map(r=>[metricsKey(r.entry),r])).values()]}:null;
}

export function buildTextProof(capture,trace,positions){
    const result=empty();
    if(!trace||!capture)return result;
    const {values:v,messages,ext,config:c,combined,payload}=trace;
    const rows=nativeProofRows(capture),keys=new Set(capture.rows.map(r=>metricsKey(r.entry)));
    if(keys.size!==capture.rows.length&&!capture.incompleteRoutes)return result;
    try{
        const normalize=s=>{let out=s.replace(/\r/g,'');if(c.collapse)out=out.replace(/\n+/g,'\n');return out;};
        const chatStart=c.chatStart??'',preamble=c.api==='novel'?v.naiPreamble:'';
        const prefix=c.instruct?(c.prefix??''):'',suffix=c.instruct?(c.suffix??''):'';
        if(![chatStart,preamble,prefix,suffix].every(literal))return result;
        const storyInChat=c.storyPosition===1;
        const story=v.storyString&&c.instruct&&!storyInChat?
            (prefix?prefix+(c.wrap?'\n':''):'')+v.storyString+suffix:v.storyString;
        const chatText=messages.map(m=>m.extra+m.message).join('');
        const nativeCombined=normalize((storyInChat?'':story)+v.mesExmString+
            (c.api==='novel'?preamble+'\n':'')+(chatStart?chatStart+'\n':'')+chatText+v.generatedPromptCache);
        if(nativeCombined!==combined)return result;
        const normalizedPayload=norm(payload);
        const outlets=c.skipWIAN?new Map():nativeOutlets(capture,rows,ext);
        // The actual native lore blocks have exact entry order and boundaries.
        const before=rows.filter(r=>r.entry.position===positions.before&&!r.outlet);
        const after=rows.filter(r=>r.entry.position===positions.after&&!r.outlet);
        const vars={description:v.description,personality:v.personality,scenario:v.scenario,
            char:v.char,user:v.user,system:v.main,persona:c.personaInPrompt?v.persona:'',
            anchorBefore:v.beforeScenarioAnchor.trim(),anchorAfter:v.afterScenarioAnchor.trim(),
            wiBefore:v.worldInfoBefore,loreBefore:v.worldInfoBefore,wiAfter:v.worldInfoAfter,loreAfter:v.worldInfoAfter};
        const rendered=staticStory(c.template,vars);
        const names={char:v.char,user:v.user};
        const matchesStory=expanded=>expanded&&(v.storyString===expanded.output||
            v.storyString===expanded.output+'\n'&&expanded.output&&!expanded.output.endsWith('\n'));
        let expanded=rendered&&expandOutlets(rendered.output,outlets,names);
        if(rendered&&!matchesStory(expanded))expanded=expandOutlets(rendered.output,outlets,names,true);
        const storyRows=[];
        const storyValid=matchesStory(expanded);
        const storyUnused=[];
        if(storyValid){
            for(const [group,value,names] of [[before,v.worldInfoBefore,['wiBefore','loreBefore']],[after,v.worldInfoAfter,['wiAfter','loreAfter']]]){
                const resolved=nativeRows(capture,group,value);
                if(names.some(n=>rendered.used.has(n)))storyRows.push(...resolved);
                else storyUnused.push(...resolved);
            }
            storyRows.push(...expanded.rows);
            if(!storyInChat)confirmRows(result.proven,storyRows,normalizedPayload);
            // Omission is established only for an unused native template
            // field whose text is also absent from the correlated request.
            for(const row of storyUnused)if(!normalizedPayload.includes(norm(row.text)))result.excluded.set(metricsKey(row.entry),'preset');
        }

        // Native depth messages carry an injected flag before flattening.
        // Only reconstruct unambiguous non-instruct, non-continue groups.
        // Do not guess from a chat message or from a filtered/macro value.
        if(c.instruct||c.type==='continue'||c.skipWIAN)return result;
        const depthRows=groupBy(rows.filter(r=>!r.outlet&&r.entry.position===positions.depth),r=>
            'customDepthWI_'+(r.entry.depth??4)+'_'+(r.entry.role??0));
        const noteTop=rows.filter(r=>r.entry.position===positions.anTop&&!r.outlet);
        const noteBottom=rows.filter(r=>r.entry.position===positions.anBottom&&!r.outlet);
        const note=ext.get('2_floating_prompt');
        let noteRows=[];
        if(text(c.noteBase)&&note&&(noteTop.length||noteBottom.length)){
            const order=group=>group.slice().sort((a,b)=>b.entry.order-a.entry.order).reverse().map(r=>r.text).join('\n');
            if(completeLoreGroup(capture,[...noteTop,...noteBottom],['position:2','position:3'])&&
                [...noteTop,...noteBottom].every(r=>literal(r.text)&&Number.isFinite(r.entry.order))&&
                (order(noteTop)+'\n'+c.noteBase+'\n'+order(noteBottom)).replace(/(^\n)|(\n$)/g,'')===note.value)noteRows=[...noteTop,...noteBottom];
        }
        const depthGroups=new Map();
        for(const [id,p] of ext){
            if(p.position!==1)continue;
            if(!Number.isInteger(p.depth)||![0,1,2].includes(p.role)||p.dynamic||!text(p.value))return result;
            const slot=p.depth+':'+p.role;
            if(!depthGroups.has(slot))depthGroups.set(slot,{role:p.role,parts:[],rows:[]});
            const group=depthGroups.get(slot);group.parts.push(p.value.trim());
            const native=depthRows.get(id);
            if(native)group.rows.push(...nativeRows(capture,native,p.value));
            if(id==='2_floating_prompt'){group.note=true;group.rows.push(...noteRows);}
            if(id==='__STORY_STRING__'&&storyInChat&&storyValid&&p.value===story)group.rows.push(...storyRows);
        }
        const candidates=[];
        for(const g of depthGroups.values()){
            const expandedGroup=expandOutlets(g.parts.join('\n').trimStart(),outlets,names);
            if(!expandedGroup)continue;
            const name=g.role===1?v.user:g.role===2?v.char:'';
            candidates.push({...g,rows:[...g.rows,...expandedGroup.rows],formatted:(name?name+': ':'')+expandedGroup.output+'\n'});
        }
        const multiplicity=new Map(),actual=new Map();
        const location={records:[],depths:new Map(),noteDepth:undefined};
        for(const g of candidates)multiplicity.set(g.formatted,(multiplicity.get(g.formatted)??0)+1);
        for(let index=messages.length-1;index>=0;index--){
            const message=messages[index];
            if(!message.injected){
                location.records.push({text:message.message,formatted:true});
                continue;
            }
            actual.set(message.message,actual.has(message.message)?null:location.records.length);
        }
        location.records.reverse();
        for(const group of candidates){
            const depth=actual.get(group.formatted);
            if(!Number.isInteger(depth)||multiplicity.get(group.formatted)!==1)continue;
            if(group.note)location.noteDepth=depth;
            confirmRows(result.proven,group.rows,normalizedPayload);
            for(const row of group.rows){
                const id=metricsKey(row.entry);
                if(!result.proven.has(id))continue;
                location.depths.set(id,location.depths.has(id)?null:depth);
            }
        }
        if(location.records.length)result.location=location;
        for(const id of result.proven.keys())result.excluded.delete(id);
    }catch{return result;}
    return result;
}
