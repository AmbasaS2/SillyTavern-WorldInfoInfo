const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');

function extract(start, end) {
    const a = source.indexOf(start);
    const b = source.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
}

test('book list and settings switch exclusively in both directions', () => {
    const handlers = {};
    const trigger = { addEventListener(type, fn) { handlers[type] = fn; } };
    function makePanel() {
        let active = false;
        return { classList: {
            toggle() { return active = !active; },
            add() { active = true; },
            remove() { active = false; },
            contains() { return active; }
        }};
    }
    const panel = makePanel(), configPanel = makePanel();
    const code = extract('    function onConfigOutsidePointer(', '    // Apply saved position if present') +
        extract("        trigger.addEventListener('click', ()=>{", "        document.body.append(trigger);");
    new Function('trigger', 'panel', 'configPanel', 'panelNeedsRender', 'requestAnimationFrame',
        'ensurePanelsVisible', 'scheduleTokenSummary', 'longPressTimer', 'lastLongPressMenuAt',
        'refreshListTitles', 'releaseListTitleSession', 'document',
        code)(trigger, panel, configPanel, false, fn => fn(), () => {}, () => {}, null, 0, () => {}, () => {}, {addEventListener(){},removeEventListener(){}});
    const state = () => [panel.classList.contains(), configPanel.classList.contains()];
    const right = () => handlers.contextmenu({ preventDefault() {} });
    handlers.click(); assert.deepEqual(state(), [true, false]);
    right(); assert.deepEqual(state(), [false, true]);
    handlers.click(); assert.deepEqual(state(), [true, false]);
    handlers.click(); assert.deepEqual(state(), [false, false]);
    right(); right(); assert.deepEqual(state(), [false, false]);
});

test('chat switch closes reader and invalidates pending library fallback', async () => {
    let closeCount = 0, opened = 0, resolve;
    const code = extract('let linkedLoreClickSerial = 0;', 'let currentLoreViewer=null;') +
        extract('    const onChatChanged = () => {', '        backgroundOverlap = false;') +
        '\n};\nreturn {showInjectedLore, onChatChanged};';
    const api = new Function('window', 'extension_settings', 'tryOpenInLoreLibrary',
        'showLoreViewer', 'closeLoreViewer', code)(
        {__slbLoreLibraryBridge:{apiVersion:1,openEntry(){}}},
        {worldInfoInfo:{linkLoreLibrary:true}}, () => new Promise(r => { resolve=r; }),
        () => { opened++; }, () => { closeCount++; });
    const request = api.showInjectedLore({world:'A',uid:1});
    api.onChatChanged();
    resolve(false);
    await request;
    assert.equal(closeCount, 1);
    assert.equal(opened, 0);
});

test('host command-only start does not reset RP; after-commands event still starts it', () => {
    const handlers = {};
    const types = {GENERATION_STARTED:'started',GENERATION_AFTER_COMMANDS:'after'};
    let calls = 0;
    const code = extract('    const generationStartEvent =', '    const onChatChanged =');
    const selected = new Function('event_types','eventSource','beginRealGeneration',
        code + '\nreturn generationStartEvent;')(types, {on(k,fn){ handlers[k]=fn; }}, () => calls++);
    handlers.started?.();
    assert.equal(calls,0);
    handlers.after();
    assert.equal(calls,1);
    assert.equal(selected,'after');
    assert.ok(source.includes('removeListener?.(generationStartEvent, beginRealGeneration)'));
});

test('command teardown restores only owned commands and preserves later replacements', () => {
    const parser = {commands:{'wi-triggered':{owner:'previous'}},
        addCommandObject(command) { this.commands[command.name]=command; }};
    const api = new Function('SlashCommandParser',extract('    const registeredCommands = new Map();',
        '// Optional teardown to remove UI and unpatch console')+
        '\nreturn {registerOwnedCommand,releaseOwnedCommands};')(parser);
    const old=parser.commands['wi-triggered'];
    for(const name of ['wi-triggered','wi-position-reset','wi-report'])api.registerOwnedCommand({name});
    const foreign={name:'wi-report',owner:'later'};
    parser.commands['wi-report']=foreign;
    api.releaseOwnedCommands();
    assert.equal(parser.commands['wi-triggered'],old);
    assert.equal(parser.commands['wi-position-reset'],undefined);
    assert.equal(parser.commands['wi-report'],foreign);
    api.releaseOwnedCommands();
    api.registerOwnedCommand({name:'wi-position-reset'});
    assert.ok(parser.commands['wi-position-reset']);
    api.releaseOwnedCommands();
    assert.equal(parser.commands['wi-position-reset'],undefined);
    assert.ok(source.includes('    releaseOwnedCommands();\n    if (STWII.recordStloJevRecall'));
});

function logParser() {
    return new Function(extract('            function isEntryProcessingLine(', '            const overrideById =')+
        extract('            function parseFromLogsByUid(', '            // Build frequency map:')+
        '\nreturn parseFromLogsByUid;')();
}
test('report never borrows a following entry keyword, including same UID in a different book', () => {
    const parse=logParser();
    const header=(uid,world)=>"[WI] Entry "+uid+" from '"+world+"' processing";
    const match=(uid,key)=>"[WI] Entry "+uid+" activated by primary key match "+key;
    assert.equal(parse([header(1,'A'),'[WI] Entry 1 activated because of constant',header(2,'A'),match(2,'apple')],1,'A'),null);
    assert.equal(parse([header(1,'A'),header(1,'B'),match(1,'banana')],1,'A'),null);
    assert.equal(parse([header(1,'A'),'[WI] --- LOOP #2 START ---',match(1,'banana')],1,'A'),null);
    assert.equal(parse([header(1,"A's book"),match(1,'pear')],1,"A's book").primary,'pear');
    assert.equal(parse([header(1,'A'),match(1,'apple'),header(1,'B'),match(1,'banana')],1,'A').primary,'apple');
    assert.ok(source.includes('if (!isEntryLogDetail(lnN, uid)) break;'));
    assert.equal(source.split('if (!isEntryLogDetail(lnN, uid)) break;').length,3);
});
