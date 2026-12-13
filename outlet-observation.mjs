// Observe the host's real experimental macro evaluation. Never replay a
// macro, filter, variable write or tokenizer, and never alter the returned text.
// Only the current native prompt-assembly window owns these temporary hooks.
const CHARS=524288, TOTAL=2*1024*1024, LIMIT=128;
const hasOutlet=s=>typeof s==='string'&&/\{\{\s*outlet::/i.test(s);
const nameOf=s=>typeof s==='string'?/^\{\{\s*outlet::([^{}]+)\}\}$/i.exec(s)?.[1].trim():undefined;
const corePost=s=>s.replace(/\\([{}])/g,'$1')
    .replace(/(?:\r?\n)*\{\{trim\}\}(?:\r?\n)*/gi,'').replaceAll('\u0000\u001FELSE\u001F\u0000','');
const nativeCall=(call,name)=>String(call?.name??'').toLowerCase()===name&&
    !Object.hasOwn(call.env?.dynamicMacros??{},name);
function install(target,name,make){
    const own=Object.getOwnPropertyDescriptor(target,name),original=target?.[name];
    if(typeof original!=='function'||own&&!own.configurable)throw Error('Unsupported macro observer');
    const wrapped=make(original);
    Object.defineProperty(target,name,{value:wrapped,configurable:true,writable:true,enumerable:own?.enumerable??false});
    return ()=>{if(target[name]===wrapped){if(own)Object.defineProperty(target,name,own);else delete target[name];}};
}
export function observeOutletEvaluation(macros){
    const engine=macros?.engine,walker=macros?.cstWalker;
    if(!engine||!walker)return null;
    let active=true,frame=null,level=0,size=0,overflow=false;
    const records=[],restorers=[];
    // After overflow a repeated source might have a conflicting evaluation.
    // Invalidate just that source. Never retain any new source beyond LIMIT.
    let retained;
    function omit(raw){
        for(const record of retained.get(raw)??[])record.omitted=true;
        retained.delete(raw);
    }
    const counts={macroRootCount:0,macroWalkCount:0,macroPreprocessedCount:0,macroDirectCount:0,macroControlCount:0,macroChangedOutputCount:0};
    function release(){
        active=false;frame=null;records.length=0;retained?.clear();
        for(const restore of restorers.reverse())try{restore();}catch{}
        restorers.length=0;
    }
    try{
        restorers.push(install(walker,'evaluateDocument',original=>function(options,...rest){
            const current=frame;
            if(!active||!current||current.walked||typeof options?.text!=='string'||options.text.length>CHARS||
                options.contextOffset!==0||typeof options.resolveMacro!=='function')
                return original.call(this,options,...rest);
            current.walked=true;counts.macroWalkCount++;
            if(options.text!==current.raw)counts.macroPreprocessedCount++;
            const nodes=options.cst?.children?.macro;
            if(!Array.isArray(nodes)||nodes.length>4096)return original.call(this,options,...rest);
            const top=new Set(nodes),resolve=options.resolveMacro;
            const actual=original.call(this,{...options,resolveMacro:function(call,...args){
                const value=resolve.call(this,call,...args);
                try{
                    // The original walker reparses nested args/scopes. Only
                    // root CST node identity establishes direct output.
                    if(current.invalid)return value;
                    if(nativeCall(call,'outlet')){
                        const name=nameOf(call.rawWithBraces);
                        if(name&&call.args?.length===1&&String(call.args[0]).trim()===name&&typeof value==='string'&&value.trim()){
                            if(current.calls.length>=LIMIT||(current.chars+=value.length)>CHARS)current.invalid=true;
                            else current.calls.push({name,value,direct:top.has(call.cstNode)&&!call.isScoped});
                        }
                    }else if(nativeCall(call,'setvar')&&top.has(call.cstNode)&&value===''&&!call.isScoped){
                        const name=nameOf(call.rawArgs?.[1]),assigned=call.args?.[1];
                        if(name&&typeof assigned==='string'&&current.calls.some(r=>!r.direct&&r.name===name&&r.value===assigned)){
                            if(current.controls.length>=LIMIT)current.invalid=true;
                            else current.controls.push({name,value:assigned});
                        }
                    }
                }catch{current.invalid=true;}
                return value;
            }},...rest);
            current.walkerOutput=actual;
            return actual;
        }));
        restorers.push(install(engine,'evaluate',original=>function(raw,env,options,...rest){
            const previous=frame;
            if(active&&overflow&&level===0&&typeof raw==="string"&&raw.length<=CHARS)omit(raw);
            const root=active&&!overflow&&level===0&&hasOutlet(raw)&&raw.length<=CHARS&&(options?.contextOffset??0)===0
                ?{raw,calls:[],controls:[],chars:0,walked:false,invalid:false}:null;
            if(root)counts.macroRootCount++;
            frame=root;level++;
            let output;
            try{output=original.call(this,raw,env,options,...rest);}
            finally{level--;frame=previous;}
            try{
                if(root&&!root.invalid&&typeof output==='string'&&typeof root.walkerOutput==='string'){
                    const exact=corePost(root.walkerOutput)===output;
                    if(!exact)counts.macroChangedOutputCount++;
                    // Only intact output proves direct insertion. A completed
                    // setvar is a real side effect, not a text-insertion claim.
                    const direct=exact?root.calls.filter(r=>r.direct&&corePost(r.value)===r.value&&output.includes(r.value.trim())):[];
                    counts.macroDirectCount+=direct.length;counts.macroControlCount+=root.controls.length;
                    if(direct.length||root.controls.length){
                        if(records.length>=LIMIT||(size+=raw.length+output.length+root.chars)>TOTAL){
                            overflow=true;
                            retained=new Map();
                            for(const record of records){
                                if(!retained.has(record.raw))retained.set(record.raw,[]);
                                retained.get(record.raw).push(record);
                            }
                            omit(raw);
                        }
                        else records.push({raw,output,direct,controls:root.controls});
                    }
                }
            }catch{}
            return output;
        }));
        return {mark:()=>records.length,since:mark=>active?records.slice(mark).filter(r=>!r.omitted):[],
            stats:()=>({...counts,hasMacroObserver:true,macroReceiptCount:overflow?records.filter(r=>!r.omitted).length:records.length,isMacroOverflow:overflow}),release};
    }catch{release();return null;}
}
export function uniqueEvaluation(records,raw,output){
    if(!Array.isArray(records)||!hasOutlet(raw))return null;
    const matches=records.filter(r=>r.raw===raw&&(output===undefined||r.output===output));
    if(!matches.length)return null;
    const signature=r=>JSON.stringify([r.output,r.direct,r.controls]);
    const first=matches[0],id=signature(first);
    return matches.every(r=>signature(r)===id)?first:null;
}
// A receipt is only admissible if the actual native outlet snapshot was
// observed and its complete group was independently verified.
export function runtimeOutletRows(evaluation,trace,outlets,controls=false){
    if(!evaluation)return [];
    const result=new Map();
    for(const receipt of (controls?evaluation.controls:evaluation.direct)??[]){
        const native=trace.extensions.get('customWIOutlet_'+receipt.name);
        if(!native||native.position!==-1||native.dynamic||native.value!==receipt.value)continue;
        for(const row of outlets.get(receipt.name)??[]){
            if(!row.text.trim()||!receipt.value.includes(row.text))continue;
            if(!controls&&!evaluation.output.includes(row.text.trim()))continue;
            result.set(JSON.stringify([row.entry.world,row.entry.uid]),row);
        }
    }
    return [...result.values()];
}
