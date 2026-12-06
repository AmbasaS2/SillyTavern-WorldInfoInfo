const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
function harness(){
    const classes=new Set();
    let moved=0,notified=0,cancelled=0,closed=0,available=true;
    const body={id:'body',append(node){node.parentElement=this;moved++;}};
    const bar={id:'extensionTopBar',insertBefore(node,anchor){assert.equal(anchor,close);node.parentElement=this;moved++;}};
    const close={parentElement:bar};
    const trigger={parentElement:body,isConnected:true,style:{left:'12px'},badge:8,classList:{
        contains:name=>classes.has(name),toggle(name,value){value?classes.add(name):classes.delete(name);}
    }};
    const ctx={trigger,bookDockRow:{},dragRow:{},STWII:{},extension_settings:{worldInfoInfo:{triggerPos:{left:12,top:33}}},
        document:{body,getElementById(id){return id==='extensionTopBar'?(available?bar:null):close;}},
        setConfigPanelOpen(open){assert.equal(open,false);closed++;},cancelGesture(){cancelled++;},keepTriggerVisible(){},STLOTopBar:{sync(){notified++;}}};
    const start=source.indexOf('    function syncBookDock(){');
    const end=source.indexOf('    // One coalesced reposition',start);
    vm.runInNewContext(source.slice(start,end),ctx);
    return {ctx,body,bar,trigger,classes,available:value=>available=value,moved:()=>moved,notified:()=>notified,cancelled:()=>cancelled,closed:()=>closed};
}
test('only installed chat top bar exposes checkbox; same book and badge moves once and restores',()=>{
    const h=harness(),{ctx,body,bar,trigger}=h;
    ctx.syncBookDock();assert.equal(ctx.bookDockRow.hidden,false);assert.equal(trigger.parentElement,body);
    ctx.extension_settings.worldInfoInfo.dockBookInTopBar=true;
    ctx.syncBookDock();assert.equal(trigger.parentElement,bar);assert.equal(trigger.badge,8);
    assert.equal(ctx.STWII.isBookDocked(),true);assert.equal(ctx.dragRow.hidden,true);
    assert.equal(h.notified(),1);assert.equal(h.moved(),1);assert.equal(h.closed(),1);
    ctx.syncBookDock();assert.equal(h.notified(),1);assert.equal(h.moved(),1);assert.equal(h.closed(),1);
    ctx.extension_settings.worldInfoInfo.dockBookInTopBar=false;
    ctx.syncBookDock();assert.equal(trigger.parentElement,body);assert.equal(ctx.dragRow.hidden,false);
    assert.equal(ctx.STWII.isBookDocked(),false);assert.equal(h.notified(),2);assert.equal(h.closed(),2);
    assert.equal(ctx.extension_settings.worldInfoInfo.triggerPos.left,12);
});
test('missing top bar falls back even with stored checked option; later ready can dock',()=>{
    const h=harness(),{ctx,body,bar,trigger}=h;ctx.extension_settings.worldInfoInfo.dockBookInTopBar=true;
    h.available(false);ctx.syncBookDock();assert.equal(ctx.bookDockRow.hidden,true);assert.equal(trigger.parentElement,body);
    h.available(true);ctx.syncBookDock();assert.equal(trigger.parentElement,bar);assert.equal(ctx.bookDockRow.hidden,false);
    h.available(false);ctx.syncBookDock();assert.equal(trigger.parentElement,body);assert.equal(ctx.bookDockRow.hidden,true);
    assert.equal(ctx.extension_settings.worldInfoInfo.dockBookInTopBar,true);
});
test('docked list and settings stay below the book when possible, otherwise above',()=>{
    const start=source.indexOf('    function getVisibleBounds() {'),end=source.indexOf('    function setTriggerPosition(',start);
    const a=source.indexOf('    function placePanelNearTrigger(el) {'),b=source.indexOf('    function ensurePanelsVisible()',a);
    const panel={style:{setProperty(k,v){this[k]=v;}},getBoundingClientRect:()=>({width:245,height:220})};
    let top=40;
    const ctx={window:{visualViewport:{offsetLeft:0,offsetTop:0,width:390,height:500}},panel,
        trigger:{parentElement:{id:'extensionTopBar'},getBoundingClientRect:()=>({left:340,right:370,top,bottom:top+30})}};
    vm.runInNewContext(source.slice(start,end)+source.slice(a,b),ctx);
    ctx.placePanelNearTrigger(panel);assert.equal(panel.style.top,'73px');assert.equal(panel.style.left,'125px');
    top=450;ctx.placePanelNearTrigger(panel);assert.equal(panel.style.top,'227px');
});
