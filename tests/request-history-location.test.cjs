const {test}=require('node:test');
const assert=require('node:assert/strict');
const chat=[
    {is_user:false,mes:'Old context dropped'},
    {is_user:true,mes:'The visible question',name:'Ellis'},
    {is_system:true,mes:'Hidden, though it has a stored message number'},
    {is_user:false,mes:'The visible answer',name:'Mara'},
    {is_system:true,mes:'Host-only message'},
];
const records=[{role:'user',text:'The visible question'},{role:'assistant',text:'The visible answer'}];

test('verified history maps context-truncated ordinals to actual nonconsecutive chat IDs',async()=>{
    const {identifyRequestHistory}=await import('../prompt-inclusion.mjs');
    assert.deepEqual(identifyRequestHistory(records,chat,'normal').map(m=>m.id),[1,3]);
    assert.deepEqual(identifyRequestHistory(records,chat,'continue').map(m=>m.id),[1,3]);
    assert.deepEqual(identifyRequestHistory(records.slice(0,1),chat,'swipe').map(m=>m.id),[1]);
    assert.equal(identifyRequestHistory(records,chat,'swipe'),null);
    assert.equal(identifyRequestHistory([{role:'assistant',text:'Transformed answer'}],chat,'normal'),null);
    assert.deepEqual(identifyRequestHistory([{text:'Mara: The visible answer\n',formatted:true}],chat,'normal').map(m=>m.id),[3]);
});
