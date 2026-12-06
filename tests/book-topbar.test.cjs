const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
function harness({withJobs=false,withName=true}={}){
    function classList(){
        const classes=new Set();
        return {contains:name=>classes.has(name),toggle(name,value){value?classes.add(name):classes.delete(name);},remove:name=>classes.delete(name)};
    }
    let moved=0,listMoved=0,notified=0,cancelled=0,closed=0,released=0,available=true,buttonAnchor;
    const body={id:'body',append(node){node.parentElement=this;if(node===panel)listMoved++;else moved++;}};
    const host={id:'sheld'};
    const bar={id:'extensionTopBar',parentElement:host,
        insertBefore(node,anchor){buttonAnchor=anchor;node.parentElement=this;moved++;},
        insertAdjacentElement(where,node){assert.equal(where,'afterend');assert.equal(node,panel);node.parentElement=this.parentElement;listMoved++;}
    };
    const close={parentElement:bar};
    const name={parentElement:bar};
    const jobs={parentElement:bar,nextElementSibling:withName?name:close};
    const trigger={parentElement:body,isConnected:true,style:{left:'12px'},badge:8,classList:classList()};
    const panel={id:'',parentElement:body,classList:classList(),style:{position:'fixed',left:'11px','max-width':'245px','max-height':'280px',
        removeProperty(name){delete this[name];}}};
    const ctx={trigger,panel,currentEntryList:[{uid:1}],panelNeedsRender:false,bookDockRow:{},dragRow:{},STWII:{},extension_settings:{worldInfoInfo:{triggerPos:{left:12,top:33}}},
        document:{body,getElementById(id){return id==='extensionTopBar'?(available?bar:null):id==='stmb-jobs-topbar'?(withJobs?jobs:null):id==='extensionTopBarChatName'?(withName?name:null):id==='extensionTopBarCloseChat'?close:null;}},
        setConfigPanelOpen(open){assert.equal(open,false);closed++;},releaseListTitleSession(){released++;},
        cancelGesture(){cancelled++;},keepTriggerVisible(){},STLOTopBar:{sync(){notified++;}}};
    const start=source.indexOf('    function syncBookDock(){');
    const end=source.indexOf('    // One coalesced reposition',start);
    vm.runInNewContext(source.slice(start,end),ctx);
    return {ctx,body,bar,host,trigger,panel,name,jobs,close,buttonAnchor:()=>buttonAnchor,available:value=>available=value,moved:()=>moved,listMoved:()=>listMoved,
        notified:()=>notified,cancelled:()=>cancelled,closed:()=>closed,released:()=>released};
}
test('only installed chat top bar exposes checkbox; same book and badge moves once and restores',()=>{
    const h=harness(),{ctx,body,bar,host,trigger,panel}=h;
    ctx.syncBookDock();assert.equal(ctx.bookDockRow.hidden,false);assert.equal(trigger.parentElement,body);
    assert.equal(panel.parentElement,body);panel.classList.toggle('stwii--isActive',true);
    ctx.extension_settings.worldInfoInfo.dockBookInTopBar=true;
    ctx.syncBookDock();assert.equal(trigger.parentElement,bar);assert.equal(trigger.badge,8);
    assert.equal(ctx.STWII.isBookDocked(),true);assert.equal(ctx.dragRow.hidden,true);
    assert.equal(h.notified(),1);assert.equal(h.moved(),1);assert.equal(h.closed(),1);
    assert.equal(panel.parentElement,host);assert.equal(panel.id,'top_chat_stwii_lore');
    assert.equal(panel.classList.contains('stwii--list-docked'),true);
    assert.equal(panel.classList.contains('stwii--isActive'),false);
    assert.equal(ctx.panelNeedsRender,true);ctx.panelNeedsRender=false;
    assert.equal(panel.style.position,undefined);assert.equal(panel.style['max-width'],undefined);
    assert.equal(h.listMoved(),1);assert.equal(h.released(),1);
    ctx.syncBookDock();assert.equal(h.notified(),1);assert.equal(h.moved(),1);assert.equal(h.closed(),1);
    assert.equal(h.listMoved(),1);assert.equal(h.released(),1);assert.equal(ctx.panelNeedsRender,false);
    ctx.extension_settings.worldInfoInfo.dockBookInTopBar=false;
    ctx.syncBookDock();assert.equal(trigger.parentElement,body);assert.equal(ctx.dragRow.hidden,false);
    assert.equal(ctx.STWII.isBookDocked(),false);assert.equal(h.notified(),2);assert.equal(h.closed(),2);
    assert.equal(panel.parentElement,body);assert.equal(panel.id,'');
    assert.equal(panel.classList.contains('stwii--list-docked'),false);assert.equal(h.listMoved(),2);assert.equal(ctx.panelNeedsRender,true);
    assert.equal(ctx.extension_settings.worldInfoInfo.triggerPos.left,12);
});
test('docked button goes next to Memory Books, or before the chat name without it',()=>{
    for(const options of [{withJobs:true},{withJobs:false},{withJobs:false,withName:false}]){
        const h=harness(options);
        h.ctx.extension_settings.worldInfoInfo.dockBookInTopBar=true;
        h.ctx.syncBookDock();
        assert.equal(h.buttonAnchor(),options.withJobs?h.jobs.nextElementSibling:options.withName===false?h.close:h.name);
        assert.equal(h.moved(),1);
        h.ctx.syncBookDock();
        assert.equal(h.moved(),1);
        assert.equal(h.listMoved(),1);
    }
});
test('missing top bar falls back even with stored checked option; later ready can dock',()=>{
    const h=harness(),{ctx,body,bar,host,trigger,panel}=h;ctx.extension_settings.worldInfoInfo.dockBookInTopBar=true;
    h.available(false);ctx.syncBookDock();assert.equal(ctx.bookDockRow.hidden,true);assert.equal(trigger.parentElement,body);
    h.available(true);ctx.syncBookDock();assert.equal(trigger.parentElement,bar);assert.equal(ctx.bookDockRow.hidden,false);
    assert.equal(panel.parentElement,host);
    h.available(false);ctx.syncBookDock();assert.equal(trigger.parentElement,body);assert.equal(ctx.bookDockRow.hidden,true);
    assert.equal(panel.parentElement,body);
    assert.equal(ctx.extension_settings.worldInfoInfo.dockBookInTopBar,true);
});
test('docked lore drawer never receives floating coordinates; settings remain anchored',()=>{
    const start=source.indexOf('    function getVisibleBounds() {'),end=source.indexOf('    function setTriggerPosition(',start);
    const a=source.indexOf('    function placePanelNearTrigger(el) {'),b=source.indexOf('    function ensurePanelsVisible()',a);
    const panel={style:{},getBoundingClientRect(){throw Error('docked list should not measure its bounds');}};
    const settings={style:{setProperty(k,v){this[k]=v;}},getBoundingClientRect:()=>({width:240,height:220})};
    let top=40,measured=0;
    const ctx={window:{visualViewport:{offsetLeft:0,offsetTop:0,width:390,height:500}},panel,
        trigger:{parentElement:{id:'extensionTopBar'},getBoundingClientRect(){measured++;return {left:340,right:370,top,bottom:top+30};}}};
    vm.runInNewContext(source.slice(start,end)+source.slice(a,b),ctx);
    ctx.placePanelNearTrigger(panel);assert.equal(measured,0);assert.deepEqual(panel.style,{});
    ctx.placePanelNearTrigger(settings);assert.equal(settings.style.top,'73px');assert.equal(settings.style.left,'130px');
    top=450;ctx.placePanelNearTrigger(settings);assert.equal(settings.style.top,'227px');
});
test('dock drawer uses normal flow, full host width and capped height',()=>{
    const css=fs.readFileSync(path.join(__dirname,'..','style.css'),'utf8');
    const rules=css.match(/\.stwii--list-panel\.stwii--list-docked\s*\{([^}]+)\}/)[1];
    assert.match(rules,/position:\s*relative/);
    assert.match(rules,/width:\s*100%/);
    assert.match(rules,/max-height:\s*min\(40dvh, 420px\)/);
    assert.match(rules,/flex:\s*0 0 auto/);
});
