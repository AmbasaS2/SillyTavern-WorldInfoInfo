const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const root = join(__dirname, '..');
const source = readFileSync(join(root, 'index.js'), 'utf8');
const api = () => import(pathToFileURL(join(root, 'lore-manager-translations.js')).href);
const visibility = async () => (await import(pathToFileURL(join(root, 'lore-insight.mjs')).href)).canShowInsightWorld;
const tick = () => new Promise(resolve => setImmediate(resolve));

function extract(start, end) {
    const a = source.indexOf(start), b = source.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
}
const entry = (world, uid, comment, jev = false) => ({type:'wi',world,uid,comment,position:0,order:uid,stwiiJevRecall:jev});
function record(item, text, language='Korean') {
    return {language, fields:{comment:{source:item.comment,text}}};
}
function file(book, items) {
    const records = {}, pairs = {};
    for (const [item, text, language] of items) {
        const key = book+'\u241f'+item.uid;
        records[key] = record(item,text,language);
        pairs[key] = {translationLanguage:language || 'Korean'};
    }
    return {format:'lore-manager-translations-v1',book,revision:1,records,pairs};
}
async function harness({original=false, manager=true, legacy=null, order=true, group=true, fetchBook, admin=true, handle='me'}={}) {
    const lib = await api(), canShowInsightWorld = await visibility();
    let active = false, placements=0, renders=0;
    const calls=[], writes=[];
    function node() {
        const classes = new Set();
        let content = '';
        return {
            children:[], style:{visibility:''}, title:'',
            classList:{add(...names){names.forEach(n=>classes.add(n));},contains(n){return classes.has(n);}},
            append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}},
            replaceChildren(){this.children=[];content='';},
            get nextSibling(){const s=this.parentElement.children;return s[s.indexOf(this)+1];},
            insertBefore(node,ref){const s=this.children;s.splice(s.indexOf(node),1);s.splice(s.indexOf(ref),0,node);},
            setAttribute(){},addEventListener(){},
            get textContent(){return content;},
            set textContent(value){content=value;if(classes.has('stwii--title'))writes.push(value);},
            set innerHTML(value){this.children=[];renders++;},
        };
    }
    const panel=node();
    panel.classList.contains=()=>active;
    const settings={worldInfoInfo:{showOriginalLore:original,order,group,mes:false}};
    if(legacy) settings['simple-lorebook']=legacy;
    const env={
        ...lib, canShowInsightWorld, panel, extension_settings:settings, window:{__slbLoreManagerActive:manager},
        getContext:()=>({getRequestHeaders:()=>({'X-Test':'1'})}),
        document:{createElement:node},
        wiT:key=>key, schedulePositionRepair(){placements++;},
        fetch:async(url,options)=>{
            calls.push({url,options});
            const snapshot=await fetchBook?.(url,options);
            return snapshot?{ok:true,json:async()=>snapshot}:{ok:false,status:404};
        },
        isAdmin:()=>admin,getCurrentUserHandle:()=>handle,
        world_info_position:{before:0,after:1,ANBottom:2,ANTop:3,atDepth:4,EMTop:5,EMBottom:6},
        chat_metadata:{},metadata_keys:{},getStrategy:()=> 'normal',strategy:{normal:'green'},syncTokenFooter(){},
        showInjectedLore(){},
    };
    const build = new Function('env', 'const {'+Object.keys(env).join(',')+'}=env;\n'+
        'let currentEntryList=[],currentDepths=new Map(),currentChat=[],currentChatNote="",currentChatNoteDepth;'+
        'let panelNeedsRender=false,listTitleView=null,listTitleSession=null,listTitleRequest=null;\n'+
        extract('function showOriginalLore() {','// Cherry&Solti RT')+
        extract('    function releaseListTitleSession() {','    // Raw console lines are transient')+
        '\nreturn {set(items){currentEntryList=items;updatePanel(items);},replaceSnapshot(items){currentEntryList=items;},open(){if(panelNeedsRender)updatePanel(currentEntryList);else refreshListTitles();},refresh:refreshListTitles,close:releaseListTitleSession,clear(){clearListTitles();currentEntryList=[];panelNeedsRender=false;}};');
    const runtime=build(env);
    return {
        lib,calls,writes,panel,settings,
        set:runtime.set,refresh:runtime.refresh,replaceSnapshot:runtime.replaceSnapshot,
        close(){active=false;runtime.close();},
        open(){active=true;runtime.open();},
        clear(){runtime.clear();panel.children=[];},
        labels(){return panel.children.filter(n=>n.classList.contains('stwii--entry')).map(n=>n.children.find(c=>c.classList.contains('stwii--title')).textContent);},
        rows(){return panel.children.filter(n=>n.classList.contains('stwii--entry'));},
        placements:()=>placements,renders:()=>renders,
    };
}
test('cold list displays known titles immediately; warm refresh and unchanged reopen reuse rows',async()=>{
    const a=entry('A',1,'First',true), b=entry('A',2,'Second'), c=entry('B',1,'First'), known=entry('Loaded',1,'Loaded');
    const legacy={translations:{['Loaded\u241f1']:record(known,'이미 로드됨')}};
    const lib=await api();
    const files=new Map([[lib.managerTranslationBookPath('A'),file('A',[[a,'첫째'],[b,'둘째']])],
        [lib.managerTranslationBookPath('B'),file('B',[[c,'다른 책']])]]);
    const h=await harness({legacy,fetchBook:url=>files.get(url)});
    h.set([a,b,c,known]);assert.equal(h.calls.length,0);h.open();h.refresh();
    assert.equal(h.renders(),1);assert.equal(h.panel.style.visibility,'');assert.deepEqual(h.writes,['First','Second','First','이미 로드됨']);
    await tick();
    assert.equal(h.calls.length,2);assert.equal(h.renders(),1);
    assert.deepEqual(h.labels(),['첫째','둘째','다른 책','이미 로드됨']);
    assert.deepEqual(h.writes.slice(4),['첫째','둘째','다른 책']);
    assert.equal(h.rows()[0].title,'[A] 첫째\nreader.reason.jev');assert.equal(a.comment,'First');
    assert.equal(h.panel.style.visibility,'');assert.equal(h.placements(),2);
    for(const {options} of h.calls){assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');assert.equal(options.headers['X-Test'],'1');}
    h.refresh();await tick();assert.equal(h.calls.length,2);assert.equal(h.renders(),1);
    h.close();h.replaceSnapshot([a,b,c,known].map(item=>({...item})));h.open();assert.equal(h.panel.style.visibility,'');assert.deepEqual(h.labels(),['첫째','둘째','다른 책','이미 로드됨']);await tick();
    assert.equal(h.calls.length,4);assert.equal(h.renders(),1);assert.equal(h.writes.length,7);
});
test('one stalled book cannot hide ready rows, block another book or trigger a redraw',async()=>{
    const slow=entry('Slow',1,'Original'),fast=entry('Fast',2,'Quick');
    const lib=await api();
    let rejectSlow;
    const h=await harness({fetchBook:url=>url===lib.managerTranslationBookPath('Slow')
        ?new Promise((_,reject)=>{rejectSlow=reject;}):file('Fast',[[fast,'바로 표시']])});
    h.set([slow,fast]);h.open();
    const originalRows=h.rows();
    assert.deepEqual(h.labels(),['Original','Quick']);
    assert.equal(originalRows[0].title,'[Slow] Original');
    await tick();
    assert.deepEqual(h.labels(),['Original','바로 표시']);
    assert.equal(h.panel.style.visibility,'');
    h.refresh();await tick();assert.equal(h.calls.length,2);
    rejectSlow(new Error('offline'));await tick();
    assert.deepEqual(h.labels(),['Original','바로 표시']);
    assert.equal(h.renders(),1);
    h.rows().forEach((row,i)=>assert.equal(row,originalRows[i]));
    assert.deepEqual(h.writes,['Original','Quick','바로 표시']);
});
test('a second chat with identical book and UID never reuses the first title',async()=>{
    const a=entry('A',1,'Same');let next;
    const h=await harness({fetchBook:()=>next||file('A',[[a,'첫 채팅']])});
    h.set([a]);h.open();await tick();assert.deepEqual(h.labels(),['첫 채팅']);
    h.clear();
    let done;next=new Promise(resolve=>{done=resolve;});
    h.set([{...a}]);await tick();assert.deepEqual(h.labels(),['Same']);
    done(file('A',[[a,'다음 채팅']]));await tick();assert.deepEqual(h.labels(),['다음 채팅']);
});
test('original mode, missing manager, empty or closed list do no translation reads',async()=>{
    const a=entry('A',1,'First');
    for(const options of [{original:true},{manager:false},{}]){
        const h=await harness(options);h.set(options.original||options.manager===false?[a]:[]);h.open();await tick();
        assert.equal(h.calls.length,0);
        if(options.original||options.manager===false){assert.deepEqual(h.labels(),['First']);assert.equal(h.renders(),1);}
    }
    const h=await harness();h.set([a]);h.refresh();await tick();
    assert.equal(h.calls.length,0);assert.equal(h.renders(),0);
});
test('stale source, missing file and mismatched language keep the visible original; reopen revalidates',async()=>{
    const a=entry('A',1,'Current'), b=entry('A',2,'Other');
    let snapshot=file('A',[[{...a,comment:'Old'},'오래된 제목'],[b,'다른 제목']]);
    snapshot.pairs['A\u241f2'].translationLanguage='Japanese';
    const h=await harness({fetchBook:()=>snapshot});h.set([a,b]);h.open();
    assert.deepEqual(h.writes,['Current','Other']);await tick();assert.deepEqual(h.labels(),['Current','Other']);
    assert.deepEqual(h.writes,['Current','Other']);
    h.close();snapshot=file('A',[[a,'최신 제목'],[b,'정상 제목']]);h.open();
    assert.equal(h.panel.style.visibility,'');await tick();
    assert.deepEqual(h.labels(),['최신 제목','정상 제목']);assert.equal(h.renders(),1);
    h.close();snapshot=null;h.open();await tick();
    assert.deepEqual(h.labels(),['Current','Other']);assert.equal(h.calls.length,3);assert.equal(h.renders(),1);
});
test('close and chat replacement abort outstanding reads and reject late replies',async()=>{
    const a=entry('A',1,'First'), b=entry('B',1,'Second');
    const lib=await api(), pending=new Map();
    const h=await harness({fetchBook:url=>new Promise(resolve=>pending.set(url,resolve))});
    h.set([a]);h.open();await tick();h.clear();
    assert.equal(h.calls[0].options.signal.aborted,true);
    h.set([b]);await tick();pending.get(lib.managerTranslationBookPath('A'))(file('A',[[a,'이전 채팅']]));
    pending.get(lib.managerTranslationBookPath('B'))(file('B',[[b,'현재 채팅']]));await tick();
    assert.deepEqual(h.writes,['First','Second','현재 채팅']);assert.equal(h.renders(),2);
    h.close();assert.equal(h.calls[1].options.signal.aborted,true);
    const next=await harness({fetchBook:()=>new Promise(resolve=>pending.set('closed',resolve))});
    next.set([a]);next.open();await tick();next.close();pending.get('closed')(file('A',[[a,'닫힌 목록']]));await tick();
    assert.equal(next.renders(),1);assert.deepEqual(next.writes,['First']);assert.equal(next.panel.style.visibility,'');
});
test('visible list replacement reuses its pending book read and only renders the latest rows',async()=>{
    const a=entry('A',1,'First'), b=entry('A',2,'Second');let resolve;
    const h=await harness({fetchBook:()=>new Promise(r=>resolve=r)});
    h.set([a]);h.open();await tick();h.set([a,b]);await tick();
    assert.equal(h.calls.length,1);assert.equal(h.renders(),2);
    resolve(file('A',[[a,'첫째'],[b,'둘째']]));await tick();
    assert.deepEqual(h.labels(),['첫째','둘째']);assert.equal(h.renders(),2);
    h.set([a]);assert.deepEqual(h.labels(),['첫째']);assert.equal(h.calls.length,1);assert.equal(h.renders(),3);
});
test('alphabetical mode sorts final translated titles by moving existing rows; hidden books are not read',async()=>{
    const a=entry('A',1,'Alpha'), b=entry('A',2,'Beta'), hidden=entry('Z-other-private',3,'Secret');
    for(const group of [true,false]){
        const h=await harness({order:false,group,admin:false,fetchBook:()=>file('A',[[a,'Z'],[b,'A']])});
        h.set([a,b,hidden]);h.open();const first=h.rows()[0];await tick();
        assert.deepEqual(h.labels(),['A','Z','panel.hidden']);assert.equal(h.rows()[1],first);assert.deepEqual(h.writes,['Alpha','Beta','panel.hidden','Z','A']);
        assert.equal(h.calls.length,1);assert.equal(h.renders(),1);
    }
});
test('injection order preserves the existing tie breaker rather than reordering on file translations',async()=>{
    const a=entry('A',1,'Alpha'), b=entry('A',2,'Beta');
    b.order=a.order;
    const h=await harness({fetchBook:()=>file('A',[[a,'Z'],[b,'A']])});
    h.set([b,a]);h.open();await tick();
    assert.deepEqual(h.labels(),['Z','A']);assert.equal(h.renders(),1);
});
test('switching to original mode aborts pending translation reads and rejects late titles',async()=>{
    const a=entry('A',1,'First');let resolve;
    const h=await harness({fetchBook:()=>new Promise(r=>resolve=r)});
    h.set([a]);h.open();await tick();h.settings.worldInfoInfo.showOriginalLore=true;h.set([a]);
    assert.equal(h.calls[0].options.signal.aborted,true);assert.deepEqual(h.writes,['First','First']);
    resolve(file('A',[[a,'번역']]));await tick();assert.equal(h.renders(),2);
    assert.deepEqual(h.labels(),['First']);assert.equal(h.panel.style.visibility,'');
});
test('reader suppresses provisional original title when Manager is active; lifecycle clears list session',()=>{
    assert.match(source,/if \(showOriginalLore\(\) \|\| !\(extension_settings\['simple-lorebook'\] \|\| window\.__slbLoreManagerActive\)\) \{\s*title\.textContent=displayWiTitle\(entry\);/);
    assert.match(source,/if \(!opened\) releaseListTitleSession\(\)/);
    assert.match(source,/function renderGenerationEntries\(list\)[\s\S]*else \{ clearListTitles\(\);/);
    assert.match(source,/const onChatChanged = \(\) => \{[\s\S]*clearListTitles\(\);/);
    assert.match(source,/window\.STWII\.destroy = function\(\) \{\s*clearListTitles\(\);/);
    assert.ok(!source.includes('listTitleRows.push'));
});
