const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=readFileSync(join(__dirname,'../index.js'),'utf8');
test('report loop sections lazily reuse one event index without changing ordering',()=>{
    const start=source.indexOf('const idsByLoop = Array.isArray(lastBuild?.loopEntryIds)');
    assert.ok(start>=0);
    const end=source.indexOf('const ul = document.createElement',start);
    assert.ok(end>start);
    const snippet=source.slice(start,end);
    assert.match(snippet,/let byId = null;[\s\S]*for \(let i = 0;/);
    assert.match(snippet,/byId \?\?= new Map\(events\.map/);
    assert.equal((snippet.match(/new Map\(events\.map/g)||[]).length,1);
    assert.match(snippet,/idsByLoop\[i\]\.map\(id => byId\.get\(id\)\)\.filter\(Boolean\)/);
    assert.match(snippet,/events\.slice\(start, end\)/);
});
