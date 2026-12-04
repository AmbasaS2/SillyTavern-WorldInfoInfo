const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
function extract(start, end) {
    const a = source.indexOf(start);
    const b = source.indexOf(end, a);
    assert.ok(a >= 0 && b > a);
    return source.slice(a, b);
}
function run(bounds, triggerRect, sizes) {
    function panel(size) {
        return {
            style: { setProperty(name, value) { this[name] = value; } },
            classList: { contains() { return true; } },
            getBoundingClientRect() { return size; },
        };
    }
    const list = panel(sizes[0]), settings = panel(sizes[1]);
    const ctx = vm.createContext({
        window: {
            visualViewport: { offsetLeft: bounds.left, offsetTop: bounds.top, width: bounds.width, height: bounds.height },
        },
        trigger: { getBoundingClientRect: () => triggerRect },
        panel: list, configPanel: settings, keepTriggerVisible() {},
    });
    vm.runInContext(extract('    function getVisibleBounds() {','    function setTriggerPosition(')
        + extract('    function placePanelNearTrigger(el) {','    STWII.repairPositions = ensurePanelsVisible;')
        + '\nensurePanelsVisible();', ctx);
    return [list.style, settings.style];
}
test('list and right-click settings share the book top on desktop', () => {
    const [list, settings] = run({left:0,top:0,width:1200,height:900},
        {left:200,right:240,top:220,height:40}, [{width:220,height:100},{width:300,height:340}]);
    assert.equal(list.top,'220px');
    assert.equal(settings.top,'220px');
    assert.equal(settings.left,'243px');
});
test('list has the same 245px width and 280px height on desktop and mobile; settings keep their original bounds', () => {
    const [list,settings]=run({left:0,top:0,width:2560,height:1440},
        {left:200,right:240,top:220,height:40}, [{width:245,height:180},{width:360,height:380}]);
    assert.equal(list['max-width'],'245px');
    assert.equal(list['max-height'],'280px');
    assert.equal(settings['max-width'],'360px');
    const [smallList,smallSettings]=run({left:0,top:0,width:390,height:500},
        {left:8,right:48,top:40,height:40}, [{width:245,height:100},{width:312,height:300}]);
    assert.equal(smallList['max-width'],'245px');
    assert.equal(smallList['max-height'],'280px');
    assert.equal(smallSettings['max-width'],'312px');
    assert.equal(smallSettings['max-height'],'350px');

    // A tiny visual viewport (e.g. zoom or a keyboard) must still contain the list.
    const [tinyList, tinySettings] = run({left:10,top:20,width:240,height:200},
        {left:20,right:60,top:40,height:40}, [{width:234,height:194},{width:192,height:140}]);
    assert.equal(tinyList['max-width'],'234px');
    assert.equal(tinyList['max-height'],'194px');
    assert.equal(tinyList.left,'13px');
    assert.equal(tinyList.top,'23px');
    assert.equal(tinySettings['max-width'],'192px');
    assert.equal(tinySettings['max-height'],'140px');
});

test('text-only status popup retains its intrinsic width near the viewport edge', () => {
    const bounds = {left:0,top:0,width:390,height:500};
    const trigger = {left:340,right:380,top:180,height:40};
    const [status] = run(bounds, trigger, [{width:20,height:24},{width:260,height:240}]);
    const [populated] = run(bounds, trigger, [{width:245,height:280},{width:260,height:240}]);
    assert.equal(status.left,'317px');
    assert.equal(populated.left,'92px');
    assert.equal(status['max-width'],'245px');
});

test('mobile long-press and list align to the same top with visualViewport offsets', () => {
    const [list,settings] = run({left:0,top:120,width:390,height:500},
        {left:340,right:380,top:180,height:40}, [{width:180,height:100},{width:260,height:240}]);
    assert.equal(list.top,'180px');
    assert.equal(settings.top,'180px');
    assert.equal(settings.left,'77px');
});
test('both popups remain completely visible near bottom of a small viewport', () => {
    const [list,settings] = run({left:0,top:0,width:390,height:500},
        {left:8,right:48,top:452,height:40}, [{width:180,height:100},{width:280,height:300}]);
    assert.equal(list.top,'397px');
    assert.equal(settings.top,'197px');
    assert.equal(settings['max-height'],'350px');
});

test('numbered date titles split for display without losing any original characters', () => {
    const ctx = vm.createContext({ document: { createElement(tag) {
        assert.equal(tag, 'span');
        return { textContent: '', className: '' };
    } } });
    vm.runInContext(extract('function renderListTitle(', 'function displayWiBody('), ctx);
    const render = label => {
        const title = { textContent: '', children: [], append(child) { this.children.push(child); } };
        ctx.renderListTitle(title, label);
        return title;
    };
    for (const label of [
        '038 - 1981/10/16–1981/10/17 | 캐서린과 리무스의 첫 파리 여행',
        '048 - 1981/10/21 | 코트와 결혼 농담',
        '001 - 1981-10-16–17 | <literal>',
        '002 — 1981.10.16 ~ 10.17 ｜ 日本語',
    ]) {
        const title = render(label);
        assert.deepEqual(title.children.map(x => x.className),
            ['stwii--title-meta', 'stwii--title-separator', 'stwii--title-name']);
        assert.equal(title.children.map(x => x.textContent).join(''), label);
    }
    for (const label of ['LT 08 | 사적인 애칭', '핵심 기억', 'Other | title', '038 - 1981/10/16 | ', '<literal>']) {
        const title = render(label);
        assert.equal(title.children.length, 0);
        assert.equal(title.textContent, label);
    }
});

function gestureHarness(drag = false) {
    function eventTarget() {
        const listeners = new Map();
        return {
            addEventListener(type, fn) {
                if (!listeners.has(type)) listeners.set(type, new Set());
                listeners.get(type).add(fn);
            },
            removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
            emit(type, event = {}) {
                for (const fn of [...(listeners.get(type) || [])]) fn(event);
            },
            count() { return [...listeners.values()].reduce((n, set) => n + set.size, 0); },
        };
    }
    const window = eventTarget(), trigger = eventTarget();
    const timers = new Map(), moved = [], released = [];
    let nextTimer = 0, saved = 0, opened = 0, rect = { left: 100, top: 100 };
    Object.assign(trigger, {
        style: {}, offsetWidth: 40, offsetHeight: 40,
        getBoundingClientRect: () => rect,
        setPointerCapture() {},
        releasePointerCapture(id) { released.push(id); },
    });
    const ctx = vm.createContext({
        window, trigger,
        extension_settings: { worldInfoInfo: { drag } },
        panel: { classList: { remove() {} } },
        configPanel: { classList: { add() { opened++; } } },
        getVisibleBounds: () => ({ left: 0, top: 0, right: 500, bottom: 500 }),
        clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
        setTriggerPosition(left, top) { rect = { left, top }; moved.push([left, top]); },
        saveSettingsDebounced() { saved++; },
        ensurePanelsVisible() {},
        releaseListTitleSession() {},
        requestAnimationFrame(fn) { fn(); },
        setTimeout(fn, delay) { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; },
        clearTimeout(id) { timers.delete(id); },
    });
    vm.runInContext(extract('    let dragging = false;', '    // Prevent click toggle'), ctx);
    const pointer = (id, x=100, y=100, pointerType='touch') =>
        ({ pointerId: id, clientX: x, clientY: y, pointerType, button: 0, preventDefault() {} });
    return {
        window, trigger, timers, moved, released, pointer,
        saved: () => saved, opened: () => opened,
        state: () => vm.runInContext('({ gesturePointerId, dragging, movedEnough, longPressTimer, suppressNextClick })', ctx),
        fire(delay) {
            const match = [...timers].find(([, timer]) => timer.delay === delay);
            assert.ok(match, 'expected timer ' + delay);
            timers.delete(match[0]); match[1].fn();
        },
        destroy() {
            vm.runInContext(extract('    // Release an active gesture and its timers before removing the trigger.',
                '    try {\n        const t = window.STWII.trigger;'), ctx);
        },
    };
}

test('idle and disabled mouse drag register no global gesture listeners', () => {
    const h = gestureHarness();
    assert.equal(h.window.count(), 0);
    h.trigger.emit('pointerdown', h.pointer(1, 100, 100, 'mouse'));
    assert.equal(h.window.count(), 0);
    h.trigger.emit('pointerdown', h.pointer(1));
    assert.equal(h.window.count(), 4);
    h.window.emit('pointerup', h.pointer(1));
    assert.equal(h.window.count(), 0);
    assert.equal(h.timers.size, 0);
});

test('unrelated pointer cannot move or finish an owned drag', () => {
    const h = gestureHarness(true);
    h.trigger.emit('pointerdown', h.pointer(1));
    h.trigger.emit('pointerdown', h.pointer(2));
    h.window.emit('pointermove', h.pointer(2, 180, 180));
    h.window.emit('pointerup', h.pointer(2));
    assert.equal(h.state().gesturePointerId, 1);
    assert.equal(h.moved.length, 0);
    assert.equal(h.window.count(), 4);
    h.window.emit('pointermove', h.pointer(1, 140, 150));
    assert.deepEqual(h.moved, [[140, 150]]);
    h.window.emit('pointerup', h.pointer(1, 140, 150));
    assert.equal(h.saved(), 1);
    assert.deepEqual(h.released, [1]);
    assert.equal(h.window.count(), 0);
    assert.equal(h.state().gesturePointerId, null);
});

test('another finger cannot cancel long press; long press does not persist drag', () => {
    const h = gestureHarness(true);
    h.trigger.emit('pointerdown', h.pointer(1));
    h.window.emit('pointercancel', h.pointer(2));
    h.fire(550);
    assert.equal(h.opened(), 1);
    assert.equal(h.state().dragging, false);
    assert.equal(h.state().suppressNextClick, true);
    h.window.emit('pointerup', h.pointer(1));
    assert.equal(h.saved(), 0);
    assert.equal(h.window.count(), 0);
    h.fire(850);
    assert.equal(h.state().suppressNextClick, false);
});

test('pointer cancel and window blur clean up the owned gesture', () => {
    const h = gestureHarness(true);
    h.trigger.emit('pointerdown', h.pointer(1));
    h.window.emit('pointercancel', h.pointer(1));
    assert.equal(h.window.count(), 0);
    assert.equal(h.timers.size, 0);
    h.trigger.emit('pointerdown', h.pointer(2));
    h.window.emit('blur');
    assert.equal(h.window.count(), 0);
    assert.equal(h.timers.size, 0);
    assert.equal(h.state().gesturePointerId, null);
    assert.equal(h.state().dragging, false);
    assert.equal(h.trigger.style.touchAction, '');
});

test('destroy releases active gesture, trigger handler and both timers', () => {
    const h = gestureHarness(true);
    h.trigger.emit('pointerdown', h.pointer(1));
    h.window.emit('pointermove', h.pointer(1, 140, 150));
    h.window.emit('pointerup', h.pointer(1));
    h.trigger.emit('pointerdown', h.pointer(2));
    assert.equal(h.timers.size, 2);
    h.destroy();
    assert.equal(h.window.count(), 0);
    assert.equal(h.trigger.count(), 0);
    assert.equal(h.timers.size, 0);
    assert.equal(h.state().gesturePointerId, null);
    assert.equal(h.state().dragging, false);
    assert.equal(h.state().suppressNextClick, false);
});

test('ungrouped injection-order view appends author note when there is no shallower lore', () => {
    const block=extract('                    if (an?.length) {','                    const segmenter');
    const insert=new Function('entries','an','ad','isAtDepth','sortDepth','world_info_position',
        block+String.fromCharCode(10)+"return entries.map(x=>x.type==='note'?'note':x.uid);");
    const apply=entries=>insert(entries,'Author note',2,e=>[2,3,4].includes(e.position),e=>e.depth,{ANBottom:2});
    assert.deepEqual(apply([{uid:1,position:0},{uid:2,position:1}]),[1,2,'note']);
    assert.deepEqual(apply([{uid:1,position:0},{uid:2,position:4,depth:5}]),[1,2,'note']);
    assert.deepEqual(apply([{uid:1,position:0},{uid:2,position:4,depth:5},{uid:3,position:4,depth:1}]),[1,2,'note',3]);
    assert.deepEqual(apply([]),['note']);
});
