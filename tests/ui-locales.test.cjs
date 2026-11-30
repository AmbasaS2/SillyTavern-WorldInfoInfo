const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const index=fs.readFileSync(path.join(root,'index.js'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const start=index.indexOf('const WI_UI_EN = {');
const end=index.indexOf('STWII.MAX_BUILD_LOGS',start);
const en=JSON.parse(index.match(/const WI_UI_EN = (\{[\s\S]*?\n\});/)[1]);
const files=[...new Set(Object.values(manifest.i18n))];
const dicts=Object.fromEntries(files.map(file=>[file,JSON.parse(fs.readFileSync(path.join(root,file),'utf8'))]));
const locales=['en-us',...Object.keys(manifest.i18n),'de-de'];
const dictionary=locale=>dicts[manifest.i18n[locale]]||{};
const logicKeys=['AND_ANY','AND_ALL','NOT_ANY','NOT_ALL'];

test('every supported UI locale covers all English keys, with the same placeholders',()=>{
    for(const [file,dict] of Object.entries(dicts)){
        assert.deepEqual(Object.keys(dict).sort(),Object.keys(en).map(k=>'worldInfoInfo.'+k).sort(),file);
        for(const [key,value] of Object.entries(en)){
            const translated=dict['worldInfoInfo.'+key];
            assert.ok(typeof translated==='string'&&translated.trim(),file+': '+key);
            assert.deepEqual((translated.match(/\{\d+\}/g)||[]).sort(),(value.match(/\{\d+\}/g)||[]).sort(),file+': '+key);
        }
    }
});

function harness(locale){
    const dict=dictionary(locale);
    const toasts=[],logs=[];
    const ctx=vm.createContext({
        window:{},world_names:['Book'],loadWorldInfo:async()=>({entries:{}}),
        stTranslate:(fallback,key)=>dict[key]||fallback,
        toastr:{warning:(message,title)=>toasts.push({message,title})},
        console:{warn:(...args)=>logs.push(args)},
        chat_metadata:{stwiiLastReport:{added:[]}},strategy:{normal:'🟢',vectorized:'🔎',constant:'🔵'},
    });
    assert.ok(start>=0&&end>start);
    vm.runInContext(index.slice(start,end),ctx);
    const a=index.indexOf('const confirmedOutletEntries = new WeakSet();');
    const b=index.indexOf('// Evaluate the option and the bridge',a);
    assert.ok(a>=0&&b>a);
    vm.runInContext(index.slice(a,b),ctx);
    const map=index.match(/const logicMap = (\{[\s\S]*?\n\s*\});/);
    assert.ok(map);
    return {ctx,toasts,logs,logicMap:vm.runInContext('('+map[1]+')',ctx)};
}

test('known and unexpected navigation failures follow the host UI locale; raw errors stay in diagnostics',async()=>{
    for(const locale of locales){
        const {ctx,toasts,logs}=harness(locale);
        const dict=dictionary(locale),expected=key=>dict['worldInfoInfo.'+key]||en[key];
        const title='🦥 '+expected('toast.title');
        await ctx.openActiveEntry('missing',1);
        assert.deepEqual(toasts.pop(),{message:expected('nav.bookMissing'),title},locale);
        await ctx.openActiveEntry('Book',1);
        assert.deepEqual(toasts.pop(),{message:expected('nav.entryMissing'),title},locale);
        assert.equal(logs.length,0,locale);
        ctx.loadWorldInfo=async()=>{throw new Error('RAW INTERNAL FAILURE');};
        await ctx.openActiveEntry('Book',1);
        assert.deepEqual(toasts.pop(),{message:expected('nav.unexpected'),title},locale);
        assert.equal(logs.length,1,locale);
        assert.equal(logs[0][1].message,'RAW INTERNAL FAILURE',locale);
        assert.equal(toasts.length,0,locale);
    }
});

test('reader and report preserve English condition labels and user keywords',()=>{
    for(const locale of locales){
        const {ctx,logicMap}=harness(locale);
        const dict=dictionary(locale),expected=key=>dict['worldInfoInfo.'+key]||en[key];
        for(const logic of logicKeys)assert.equal(logicMap[logic],logic.replace('_',' '),locale+' '+logic);
        for(const logic of ['NOT_ANY','NOT_ALL']){
            ctx.chat_metadata.stwiiLastReport.added=[{world:'Book',uid:1,primary:'MY_USER_KEYWORD',logic}];
            assert.equal(ctx.describeLoreActivation({world:'Book',uid:1}),
                '🟢 '+expected('reader.reason.keyword')+' · MY_USER_KEYWORD · '+logic.replace('_',' '),locale);
        }
    }
});

test('Korean token footer retains the original Total label',()=>{
    for(const locale of ['ko','ko-kr']){
        const {ctx}=harness(locale);
        assert.equal(ctx.wiT('panel.tokens.total','1,248'),'Total 1,248',locale);
    }
});
