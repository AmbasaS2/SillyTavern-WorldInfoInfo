const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
const ko=JSON.parse(fs.readFileSync(path.join(__dirname,'..','i18n','ko-kr.json'),'utf8'));
function extract(start,end){
    const a=source.indexOf(start),b=source.indexOf(end,a);
    assert.ok(a>=0&&b>a);
    return source.slice(a,b);
}
class Element{
    constructor(){const classes=new Set();this.classList={add(...names){names.forEach(name=>classes.add(name));},contains:name=>classes.has(name)};this.children=[];this.textContent='';this.className='';}
    append(...nodes){for(const node of nodes){node.remove();node.parentElement=this;this.children.push(node);}}
    remove(){if(this.parentElement){const siblings=this.parentElement.children;siblings.splice(siblings.indexOf(this),1);this.parentElement=null;}}
    set innerHTML(value){for(const node of [...this.children])node.remove();}
    get firstElementChild(){return this.children[0];}
    get lastElementChild(){return this.children.at(-1);}
    setAttribute(){}
    addEventListener(){}
    get text(){return [this.textContent,...this.children.map(c=>c.text)].join(' ');}
    has(name){return this.classList.contains(name)||this.className===name;}
    find(name){return this.has(name)?this:this.children.map(c=>c.find(name)).find(Boolean);}
}
const world_info_position={before:0,after:1,ANBottom:2,ANTop:3,atDepth:4,EMTop:5,EMBottom:6};
const entry=(world,uid,comment,more={})=>({type:'wi',world,uid,comment,position:0,order:uid,...more});
function harness({docked=true,group=false,order=true,mes=true,admin=true,chat=[],note='',depth=1,entries=[]}={}){
    const panel=new Element();panel.id=docked?'top_chat_stwii_lore':'';
    const currentDepths=new Map(entries.filter(e=>Number.isFinite(e.depth)).map(e=>[JSON.stringify([e.world,e.uid]),e.depth]));
    const env={
        panel,document:{createElement:()=>new Element()},extension_settings:{worldInfoInfo:{group,order,mes}},
        isAdmin:()=>admin,getCurrentUserHandle:()=> 'me',canShowInsightWorld:world=>world!=='Hidden',
        world_info_position,chat_metadata:{},metadata_keys:{depth:'depth'},currentDepths,currentChat:chat,currentChatNote:note,currentChatNoteDepth:depth,
        displayWiTitle:e=>e.comment??'',renderListTitle:(node,label)=>node.textContent=label,
        showInjectedLore(){},strategy:{normal:'🟢',constant:'🔵',jev:'🔮',vectorized:'🔗'},
        getStrategy:e=>e.stwiiJevRecall?'jev':e.constant?'constant':e.vectorized?'vectorized':'normal',
        wiT:(key,...values)=>(ko['worldInfoInfo.'+key]??key).replace(/\{(\d+)\}/g,(_,i)=>String(values[i])),
        showTokenTotal:()=>true,currentEntryList:entries,generationSerial:1,finalizedTokenGeneration:1,
        tokenGenerationAwaitingEnd:false,realGenerationInProgress:false
    };
    const api=new Function(...Object.keys(env),'let tokenFooter=null,tokenSummary=null;\n'+
        extract('function messageRangeSentences(', '\nlet generationType;')+
        extract('    function syncTokenFooter() {','    function scheduleTokenSummary() {')+
        extract('    const renderPanelContents =','    // Raw console lines are transient')+
        '\nreturn {render:()=>renderPanelContents(currentEntryList,new Map()),measure:(count,partial=false)=>{tokenSummary={serial:1,count,partial};syncTokenFooter();},syncTokenFooter};')(...Object.values(env));
    return {panel,api};
}
test('docked group cards keep books, visible counts, flat dots and special markers',()=>{
    const h=harness({group:true,entries:[entry('A',1,'Alpha'),entry('A',2,'Blue',{constant:true}),entry('B',3,'Vector',{vectorized:true}),entry('B',4,'Jev',{stwiiJevRecall:true})]});
    h.api.render();
    assert.ok(h.panel.children[0].has('stwii--dock-header'));
    const cards=h.panel.children.slice(1);
    assert.equal(cards.length,2);
    assert.ok(cards.every(c=>c.has('stwii--dock-lore-card')));
    assert.match(cards[0].children[0].text,/A\s+2개/);
    assert.ok(cards[0].children[1].find('stwii--dock-dot-normal'));
    assert.ok(cards[0].children[2].find('stwii--dock-dot-constant'));
    assert.match(cards[1].text,/🔗/);
    assert.match(cards[1].text,/🔮/);
});
test('ordered ungrouped callouts preserve the original interleaved sequence; floating list stays flat',()=>{
    const inputs={entries:[entry('A',1,'Before'),entry('A',2,'Deep',{position:4,depth:3}),entry('A',3,'Shallow',{position:4,depth:1})],
        chat:[{id:0,mes:'First.'},{id:1,mes:'Second.'},{id:2,mes:'Third.'},{id:3,mes:'Fourth.'},{id:4,mes:'Fifth.'}],note:'Original note',depth:2};
    const dock=harness(inputs),floating=harness({...inputs,docked:false});
    dock.api.render();floating.api.render();
    const rows=node=>node.children.flatMap(child=>child.has('stwii--dock-lore-card')?child.children.slice(1):child.has('stwii--entry')?[child]:[]);
    assert.deepEqual(rows(dock.panel).map(r=>r.title),rows(floating.panel).map(r=>r.title));
    assert.ok(dock.panel.children.filter(c=>c.has('stwii--dock-lore-card')).length>1);
    assert.ok(dock.panel.children.some(c=>c.has('stwii--messages')&&c.find('stwii--dock-message-label')));
    assert.ok(dock.panel.children.some(c=>c.has('stwii--note')));
    assert.ok(floating.panel.children[0].has('stwii--world'));
    assert.equal(floating.panel.find('stwii--dock-header'),undefined);
    assert.equal(floating.panel.find('stwii--dock-dot-normal'),undefined);
});
test('private entries never contribute to displayed card counts; hidden placeholders remain',()=>{
    const h=harness({admin:false,group:false,entries:[entry('A',1,'Visible'),entry('Hidden',2,'Secret'),entry('Hidden',3,'Secret2')]});
    h.api.render();
    assert.match(h.panel.text,/1개/);assert.doesNotMatch(h.panel.text,/2개|Secret/);
    assert.match(h.panel.text,/숨김 처리된 항목/);
    const grouped=harness({admin:false,group:true,entries:[entry('Hidden',2,'Secret')]});
    grouped.api.render();
    assert.equal(grouped.panel.find('stwii--dock-count'),undefined);
    assert.doesNotMatch(grouped.panel.text,/Secret/);
});
test('only a completed token count appears at the top; floating keeps the original footer',()=>{
    const inputs={entries:[entry('A',1,'Visible')]};
    const dock=harness(inputs),floating=harness({...inputs,docked:false});
    dock.api.render();floating.api.render();
    assert.equal(dock.panel.find('stwii--token-total'),undefined);
    dock.api.measure(1901,true);assert.equal(dock.panel.find('stwii--token-total'),undefined);
    dock.api.measure(1901);
    assert.equal(dock.panel.firstElementChild.lastElementChild.className,'stwii--token-total');
    assert.match(dock.panel.firstElementChild.lastElementChild.text,/약 1,901 토큰/);
    const existing=dock.panel.firstElementChild.lastElementChild;
    dock.api.syncTokenFooter();assert.equal(dock.panel.firstElementChild.lastElementChild,existing);
    dock.api.render();assert.match(dock.panel.firstElementChild.lastElementChild.text,/약 1,901 토큰/);
    dock.api.measure(1901,true);assert.equal(dock.panel.find('stwii--token-total'),undefined);
    floating.api.measure(1901);
    assert.equal(floating.panel.lastElementChild.className,'stwii--token-total');
    assert.match(floating.panel.lastElementChild.text,/합계 1,901/);
});
