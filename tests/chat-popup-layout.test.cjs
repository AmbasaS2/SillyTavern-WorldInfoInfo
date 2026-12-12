const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mod = () => import('../popup-layout.mjs');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('tablet landscape confines the modal to the chat column rather than the full display', async () => {
    const { chatPopupInsets } = await mod();
    assert.deepEqual(chatPopupInsets(1024,768,null,{left:215,right:809,width:594}), {left:227,right:227,top:12,bottom:12});
    assert.deepEqual(chatPopupInsets(1440,900,null,{left:450,right:950,width:500}), {left:462,right:502,top:12,bottom:12});
});

test('mobile, zoomed and hidden chat bounds leave the modal visible', async () => {
    const { chatPopupInsets } = await mod();
    assert.deepEqual(chatPopupInsets(390,844,null,{left:0,right:390,width:390}), {left:12,right:12,top:12,bottom:12});
    assert.deepEqual(chatPopupInsets(1024,768,{offsetLeft:400,offsetTop:120,width:390,height:500},{left:215,right:809,width:594}), {left:412,right:246,top:132,bottom:160});
    assert.deepEqual(chatPopupInsets(390,844,null,{left:0,right:0,width:0}), {left:12,right:12,top:12,bottom:12});
    assert.deepEqual(chatPopupInsets(390,844,null,{left:400,right:450,width:50}), {left:12,right:12,top:12,bottom:12});
});

test('layout is read only on mount and coalesced visible resize, with complete cleanup', async () => {
    const { mountChatPopupLayout } = await mod();
    function target() {
        const listeners = new Map();
        return {
            addEventListener(type, fn) { listeners.set(type, fn); },
            removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
            emit(type) { listeners.get(type)?.(); },
            count() { return listeners.size; },
        };
    }
    const viewport = Object.assign(target(), {width:1024,height:768,offsetLeft:0,offsetTop:0});
    const frames = new Map();
    let reads=0, seq=0, chat={left:215,right:809,width:594};
    const win=Object.assign(target(),{
        document:{documentElement:{clientWidth:1024,clientHeight:768},getElementById(id){
            assert.equal(id,'sheld'); return {getBoundingClientRect(){reads++;return chat;}};
        }},
        visualViewport:viewport,
        requestAnimationFrame(fn){frames.set(++seq,fn);return seq;},
        cancelAnimationFrame(id){frames.delete(id);},
    });
    const values={};
    const modal={style:{setProperty(key,value){values[key]=value;}}};
    const release=mountChatPopupLayout(modal,win);
    assert.equal(reads,1);
    assert.equal(values['--stwii-popup-left'],'227px');
    assert.equal(values['--stwii-popup-right'],'227px');
    chat={left:100,right:700,width:600};
    win.emit('resize'); viewport.emit('resize'); viewport.emit('scroll');
    assert.equal(frames.size,1);
    const [id,fn]=frames.entries().next().value; frames.delete(id);fn();
    assert.equal(reads,2);
    assert.equal(values['--stwii-popup-left'],'112px');
    assert.equal(values['--stwii-popup-right'],'336px');
    viewport.emit('resize'); release(); release();
    assert.equal(win.count()+viewport.count()+frames.size,0);
    win.emit('resize'); assert.equal(reads,2);
});

test('reader, Insight and native report use shared layout, without persisted reader drag coordinates', () => {
    const index=read('index.js'), insight=read('lore-insight.mjs'), css=read('style.css');
    assert.doesNotMatch(index,/readerPosMobile|readerPosDesktop|placeViewer\(/);
    assert.match(index,/viewer\.releaseLayout = mountChatPopupLayout\(overlay\)/);
    assert.match(index,/viewer\.releaseLayout\?\.\(\)/);
    assert.match(index,/mountChatPopupLayout\(popup\.dlg\)/);
    assert.match(index,/finally\s*\{\s*releaseLayout\(\)/);
    assert.match(insight,/current\.releaseLayout=mountChatPopupLayout\(overlay\)/);
    assert.match(insight,/old\.releaseLayout\?\.\(\)/);
    assert.match(css,/width: min\(560px, 100%\)/);
    assert.match(css,/height: auto; max-height: min\(62dvh, 550px\)/);
    assert.doesNotMatch(css,/stwii--reader-dragging|width: min\(660px, 100%\)/);
});
