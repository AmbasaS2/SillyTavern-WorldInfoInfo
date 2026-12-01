const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const source=readFileSync(join(__dirname,'../index.js'),'utf8');
const css=readFileSync(join(__dirname,'../style.css'),'utf8');
const less=readFileSync(join(__dirname,'../style.less'),'utf8');
const attribute='data-stwii--badge-count';

function badgeHarness(){
    const attributes=new Map([[attribute,'0']]);
    const classes=new Set();
    const pending=[];
    const trigger={
        setAttribute:(key,value)=>attributes.set(key,value),
        classList:{
            add:(...names)=>names.forEach(name=>classes.add(name)),
            remove:(...names)=>names.forEach(name=>classes.delete(name)),
        },
    };
    const start=source.indexOf('    let entries = [];');
    const end=source.indexOf('    let currentEntryList = [];',start);
    assert.ok(start>=0&&end>start,'extract shipped badge implementation');
    const update=vm.runInNewContext(source.slice(start,end)+'\nupdateBadge',{trigger,delay:()=>new Promise(resolve=>pending.push(resolve))});
    return {update,attributes,classes,pending};
}

test('badge is initialized to zero before its first insertion, even without CHAT_CHANGED',()=>{
    const start=source.indexOf("const trigger = document.createElement('div');");
    const append=source.indexOf('document.body.append(trigger);',start);
    assert.ok(start>=0&&append>start);
    assert.match(source.slice(start,append),/trigger\.setAttribute\('data-stwii--badge-count', '0'\)/);
});

test('verified count transitions and rapid chat reset never resurrect a badge',async()=>{
    const {update,attributes,classes,pending}=badgeHarness();
    assert.equal(attributes.get(attribute),'0');
    await update([]);
    assert.equal(pending.length,0);
    const first=update(['A','B']);
    assert.equal(attributes.get(attribute),'2');
    assert.ok(classes.has('stwii--badge-in'));
    const changed=update(['A','C']);
    assert.ok(classes.has('stwii--badge-bounce'));
    await update([]);
    assert.equal(attributes.get(attribute),'0');
    assert.equal(classes.size,0);
    pending.splice(0).forEach(resolve=>resolve());
    await Promise.all([first,changed]);
    assert.equal(attributes.get(attribute),'0');
    assert.equal(classes.size,0);
    const next=update(Array.from({length:123},(_,i)=>String(i)));
    assert.equal(attributes.get(attribute),'123');
    pending.splice(0).forEach(resolve=>resolve());
    await next;
    assert.equal(classes.size,0);
});

test('all badge pseudo-element selectors require a present, nonempty, nonzero count',()=>{
    const badgeRules=css.split('\n').filter(line=>line.startsWith('.stwii--trigger')&&line.includes('::after'));
    assert.equal(badgeRules.length,5);
    for(const selector of badgeRules){
        assert.ok(selector.includes('[data-stwii--badge-count]'),selector);
        assert.ok(selector.includes(':not([data-stwii--badge-count=""])'),selector);
        assert.ok(selector.includes(':not([data-stwii--badge-count="0"])'),selector);
    }
});

test('both styles size the padded badge as a circle that grows with its centered count',()=>{
    const countRule=/::after\s*\{\s*content: attr\(data-stwii--badge-count\);[^}]+\}/;
    const properties=['box-sizing: border-box','padding: 0.25em','display: grid','place-items: center','width: max-content','min-width: 1.5em','height: auto','min-height: 0','aspect-ratio: 1 / 1','border-radius: 50%','white-space: nowrap','transition: opacity 200ms'];
    for(const [file,stylesheet] of [['style.css',css],['style.less',less]]){
        const rule=stylesheet.match(countRule)?.[0];
        assert.ok(rule,file);
        for(const property of properties){
            assert.ok(rule.includes(`${property};`),`${file}: ${property}`);
        }
    }
});

test('badge animations use uniform scaling',()=>{
    const frames=css.slice(css.indexOf('@keyframes stwii--badge-popin'),css.indexOf('@keyframes stwii--badge-bounce')+css.slice(css.indexOf('@keyframes stwii--badge-bounce')).indexOf('\n}\n')+3);
    assert.ok(frames.includes('@keyframes stwii--badge-bounce'));
    assert.doesNotMatch(frames,/scale\([^)]*,[^)]*\)|scale[XY]\(/);
});
