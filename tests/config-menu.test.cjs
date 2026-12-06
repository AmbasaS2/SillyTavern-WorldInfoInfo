const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','index.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','style.css'),'utf8');
const start=source.indexOf('    function onConfigOutsidePointer(');
const end=source.indexOf('    // Apply saved position if present',start);
const helper=source.slice(start,end);
function harness(){
    let open=false,addCount=0,removeCount=0;
    const listeners=new Set(),panelChild={},triggerChild={},other={};
    const configPanel={contains:target=>target===panelChild,classList:{
        contains:()=>open,add(){open=true;},remove(){open=false;}
    }};
    const trigger={contains:target=>target===triggerChild};
    const document={
        addEventListener(type,fn,capture){assert.equal(type,'pointerdown');assert.equal(capture,true);listeners.add(fn);addCount++;},
        removeEventListener(type,fn,capture){assert.equal(type,'pointerdown');assert.equal(capture,true);listeners.delete(fn);removeCount++;}
    };
    const api=new Function('configPanel','trigger','document',helper+'\nreturn {setConfigPanelOpen};')(configPanel,trigger,document);
    return {api,panelChild,triggerChild,other,listeners,opened:()=>open,counts:()=>[addCount,removeCount],
        pointer(target){for(const fn of [...listeners])fn({target});}};
}
test('outside pointer closes the menu and immediately removes its only outside listener',()=>{
    const h=harness();
    assert.equal(h.listeners.size,0);
    h.api.setConfigPanelOpen(true);h.api.setConfigPanelOpen(true);
    assert.equal(h.opened(),true);assert.equal(h.listeners.size,1);
    assert.deepEqual(h.counts(),[1,0]);
    h.pointer(h.panelChild);h.pointer(h.triggerChild);
    assert.equal(h.opened(),true);assert.equal(h.listeners.size,1);
    h.pointer(h.other);assert.equal(h.opened(),false);assert.equal(h.listeners.size,0);
    h.pointer(h.other);h.api.setConfigPanelOpen(false);
    assert.deepEqual(h.counts(),[1,1]);
    h.api.setConfigPanelOpen(true);h.api.setConfigPanelOpen(false);
    assert.deepEqual(h.counts(),[2,2]);assert.equal(h.listeners.size,0);
});
test('docking, insight, chat change and teardown explicitly close the settings menu',()=>{
    assert.match(source,/dockBookInTopBar=cb.checked;\s*saveSettingsDebounced\(\);\s*setConfigPanelOpen\(false\);\s*syncBookDock\(\);/);
    assert.match(source,/insightButton.addEventListener\('click', \(\) => \{\s*setConfigPanelOpen\(false\);/);
    assert.match(source,/const onChatChanged = \(\) => \{[\s\S]*?backgroundOverlap = false;\s*setConfigPanelOpen\(false\);/);
    assert.match(source,/setConfigPanelOpen\(false\);\s*\/\/ Release an active gesture and its timers/);
});
test('settings dimensions are compact while whole labels remain touch targets',()=>{
    assert.match(css,/\.stwii--config-panel \{\s*width: 280px;/);
    assert.match(css,/\.stwii--configRow \{[^}]*min-height: 30px;/);
    assert.match(css,/\.stwii--configRow > input\[type="checkbox"\] \{[^}]*width: 26px;\s*height: 16px;/);
});
