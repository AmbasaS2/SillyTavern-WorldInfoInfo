const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');
const root = join(__dirname, '..');
const source = readFileSync(join(root, 'index.js'), 'utf8');
const api = () => import(pathToFileURL(join(root, 'lore-manager-translations.js')).href);
function extract(start, end) {
    const a = source.indexOf(start), b = source.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
}
const entry = (world, uid, comment, jev = false) => ({type:'wi',world,uid,comment,stwiiJevRecall:jev});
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
const tick = () => new Promise(resolve => setImmediate(resolve));
async function harness({original=false, manager=true, legacy=null, order=true, fetchBook}={}) {
    const lib = await api();
    let active = true, placements=0, moves=0;
    const calls=[], children=[];
    const settings={worldInfoInfo:{showOriginalLore:original,order}};
    if(legacy) settings['simple-lorebook']=legacy;
    const panel={
        classList:{contains:()=>active},
        insertBefore(row,before) {
            moves++;
            children.splice(children.indexOf(row),1);
            if(before===null)children.push(row);
            else children.splice(children.indexOf(before),0,row);
        },
    };
    function node() {
        const result={};
        Object.defineProperty(result,'nextSibling',{get:()=>children[children.indexOf(result)+1] || null});
        return result;
    }
    const ctx=vm.createContext({
        ...lib, panel, extension_settings:settings, window:{__slbLoreManagerActive:manager},
        getContext:()=>({getRequestHeaders:()=>({'X-Test':'1'})}),
        wiT:key=>key, placePanelNearTrigger(){placements++;},
        fetch:async(url,options)=>{
            calls.push({url,options});
            const snapshot=await fetchBook?.(url,options);
            return snapshot?{ok:true,json:async()=>snapshot}:{ok:false,status:404};
        },
        listTitleRows:[],listTitleSession:null,
    });
    vm.runInContext(extract('function showOriginalLore() {','// Cherry&Solti RT')+
        extract('    function releaseListTitleSession() {','    function updatePanel(entryList) {'),ctx);
    function render(items) {
        children.length=0;
        const header=node(); children.push(header);
        const rows=items.map(entry=>{
            const row=node(), title={textContent:ctx.displayWiTitle(entry)};
            row.title='['+entry.world+'] '+title.textContent+(entry.stwiiJevRecall?'\nreader.reason.jev':'');
            children.push(row); return {entry,row,title,header};
        });
        ctx.listTitleRows=rows;
        return rows;
    }
    return {
        lib,calls,children,settings,render,refresh:()=>ctx.refreshListTitles(),
        close(){active=false;ctx.releaseListTitleSession();},
        open(){active=true;ctx.refreshListTitles();},
        clear(){ctx.clearListTitles();children.length=0;},
        placements:()=>placements,moves:()=>moves,
    };
}
test('cold visible list reads each needed book once and uses saved titles, without changing lore or injection order',async()=>{
    const a=entry('A',1,'First',true), b=entry('A',2,'Second'), c=entry('B',1,'First');
    const known=entry('Loaded',1,'Loaded');
    const legacy={translations:{['Loaded\u241f1']:record(known,'이미 로드됨')}};
    const lib=await api();
    const files=new Map([[lib.managerTranslationBookPath('A'),file('A',[[a,'첫째'],[b,'둘째']])],
        [lib.managerTranslationBookPath('B'),file('B',[[c,'다른 책']])]]);
    const h=await harness({legacy,fetchBook:url=>files.get(url)});
    const rows=h.render([a,b,c,known]);
    assert.deepEqual(rows.map(x=>x.title.textContent),['First','Second','First','이미 로드됨']);
    h.refresh();h.refresh();await tick();
    assert.equal(h.calls.length,2);
    assert.deepEqual(rows.map(x=>x.title.textContent),['첫째','둘째','다른 책','이미 로드됨']);
    assert.equal(rows[0].row.title,'[A] 첫째\nreader.reason.jev');
    assert.equal(a.comment,'First');
    assert.equal(h.moves(),0);
    assert.ok(h.placements()>=1);
    for(const {options} of h.calls) {
        assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');
        assert.equal(options.headers['X-Test'],'1');
    }
    h.refresh();await tick();assert.equal(h.calls.length,2);
});
test('original mode, absent manager, closed list and empty list do no translation reads',async()=>{
    const a=entry('A',1,'First');
    for(const options of [{original:true},{manager:false},{}]){
        const h=await harness(options);
        const rows=h.render(options.original||options.manager===false?[a]:[]);
        h.refresh();await tick();
        assert.equal(h.calls.length,0);
        if(rows.length)assert.equal(rows[0].title.textContent,'First');
    }
    const h=await harness();
    h.render([a]);h.close();h.refresh();await tick();
    assert.equal(h.calls.length,0);
});
test('stale source, missing file or mismatched language never renders a wrong title; reopening retries',async()=>{
    const a=entry('A',1,'Current'), b=entry('A',2,'Other');
    let snapshot=file('A',[[{...a,comment:'Old'},'오래된 제목'],[b,'다른 제목']]);
    snapshot.pairs['A\u241f2'].translationLanguage='Japanese';
    const h=await harness({fetchBook:()=>snapshot});
    const rows=h.render([a,b]);h.refresh();await tick();
    assert.deepEqual(rows.map(x=>x.title.textContent),['Current','Other']);
    h.close();snapshot=file('A',[[a,'최신 제목'],[b,'정상 제목']]);
    h.open();await tick();
    assert.deepEqual(rows.map(x=>x.title.textContent),['최신 제목','정상 제목']);
    assert.equal(h.calls.length,2);
    h.close();snapshot=null;h.open();await tick();
    assert.deepEqual(rows.map(x=>x.title.textContent),['Current','Other']);
    assert.equal(h.calls.length,3);
});
test('close and chat replacement abort outstanding reads and reject late replies',async()=>{
    const a=entry('A',1,'First'), b=entry('B',1,'Second');
    const lib=await api();
    const pending=new Map();
    const h=await harness({fetchBook:url=>new Promise(resolve=>pending.set(url,resolve))});
    const old=h.render([a]);h.refresh();await tick();
    h.clear();
    assert.equal(h.calls[0].options.signal.aborted,true);
    const next=h.render([b]);h.refresh();await tick();
    pending.get(lib.managerTranslationBookPath('A'))(file('A',[[a,'이전 채팅']]));
    pending.get(lib.managerTranslationBookPath('B'))(file('B',[[b,'현재 채팅']]));
    await tick();
    assert.equal(old[0].title.textContent,'First');
    assert.equal(next[0].title.textContent,'현재 채팅');
    h.close();assert.equal(h.calls[1].options.signal.aborted,true);
});
test('a visible list repaint reuses its current book read and ignores replaced rows',async()=>{
    const a=entry('A',1,'First'), b=entry('A',2,'Second');
    let resolve;
    const h=await harness({fetchBook:()=>new Promise(r=>resolve=r)});
    const old=h.render([a]);h.refresh();await tick();
    const next=h.render([a,b]);h.refresh();await tick();
    assert.equal(h.calls.length,1);
    resolve(file('A',[[a,'첫째'],[b,'둘째']]));
    await tick();
    assert.equal(old[0].title.textContent,'First');
    assert.deepEqual(next.map(x=>x.title.textContent),['첫째','둘째']);
});
test('alphabetical mode moves existing nodes into translated title order without rebuilding them',async()=>{
    const a=entry('A',1,'Alpha'), b=entry('A',2,'Beta');
    const h=await harness({order:false,fetchBook:()=>file('A',[[a,'Z'],[b,'A']])});
    const rows=h.render([a,b]);h.refresh();await tick();
    assert.deepEqual(h.children.slice(1),[rows[1].row,rows[0].row]);
    assert.equal(h.moves(),1);
});
test('only actual visible lore rows are registered; lifecycle clears the translation session',()=>{
    assert.match(source,/listTitleRows\.push\(\{ entry, title, row: e, header: w \}\)/);
    assert.match(source,/if \(!opened\) releaseListTitleSession\(\)/);
    assert.match(source,/function renderGenerationEntries\(list\)[\s\S]*else \{ clearListTitles\(\);/);
    assert.match(source,/const onChatChanged = \(\) => \{[\s\S]*clearListTitles\(\);/);
    assert.match(source,/window\.STWII\.destroy = function\(\) \{\s*clearListTitles\(\);/);
});
