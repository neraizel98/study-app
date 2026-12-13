const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {IDBFactory,IDBDatabase}=require('fake-indexeddb');
const transaction=IDBDatabase.prototype.transaction;
let failNext=false;
IDBDatabase.prototype.transaction=function(stores,mode,...rest){const tx=transaction.call(this,stores,mode,...rest);if(failNext&&mode==='readwrite'){failNext=false;tx.abort();}return tx;};
async function open(indexedDB,values=new Map(),limit=2048){
    const c={console,indexedDB,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},dispatchEvent(){},addEventListener(){},
        localStorage:{get length(){return values.size;},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k),setItem(k,v){
            const next=new Map(values);next.set(k,String(v));if([...next].reduce((n,[key,value])=>n+key.length+value.length,0)>limit){const e=new Error('Quota exceeded');e.name='QuotaExceededError';throw e;}values.set(k,String(v));
        }}};
    c.window=c;vm.createContext(c);
    for(const f of ['storage-keys.js','storage-events.js','schema-migrations.js','durable-store.js','local-repository.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);
    await c.SmartStudy.LocalRepository.ready;return c.SmartStudy;
}
(async()=>{
    const factory=new IDBFactory(),values=new Map(),app=await open(factory,values),key='SmartStudy_MockExam_child_2026-12-07';
    const draft={assessmentId:'mock:child:2026-12-07:1',status:'submitted',initialScore:78,responses:{q1:'B'},questions:Array.from({length:125},(_,i)=>({id:'q'+i,passageText:'x'.repeat(6000)}))};
    app.LocalRepository.setPreference(key,draft);
    await app.LocalRepository.flush();
    assert.equal(values.has(key),false,'large exam uses IndexedDB rather than the limited localStorage');
    assert.deepEqual(JSON.parse(JSON.stringify((await open(factory,values)).LocalRepository.getPreference(key))),draft,'answers, initial score and questions survive restart');
    const legacyValues=new Map([[key,JSON.stringify(draft)]]),legacyFactory=new IDBFactory();
    const migrated=await open(legacyFactory,legacyValues);
    assert.equal(legacyValues.has(key),false,'legacy exam is removed only after migration commit');
    assert.deepEqual(JSON.parse(JSON.stringify(migrated.LocalRepository.getPreference(key))),draft);
    assert.equal((await open(legacyFactory,legacyValues)).DurableStore.getMeta('archive:'+key),JSON.stringify(draft),'original exam retained in recovery archive');
    const newer={...draft,responses:{q1:'D'},initialScore:74};
    failNext=true;migrated.LocalRepository.setPreference(key,newer);
    await assert.rejects(migrated.LocalRepository.flush());
    assert.equal(migrated.LocalRepository.getPreference(key).responses.q1,'D','failed write keeps latest answer in the dirty cache');
    await migrated.LocalRepository.retryPersistence();
    assert.deepEqual(JSON.parse(JSON.stringify((await open(legacyFactory,legacyValues)).LocalRepository.getPreference(key))),newer);
    assert.equal(migrated.DurableStore.handles('SmartStudy_MockExam_Index_child'),false,'small slot index keeps its existing storage contract');
    const failedMigration=new Map([[key,JSON.stringify(draft)]]);failNext=true;
    await assert.rejects(open(new IDBFactory(),failedMigration));
    assert.equal(failedMigration.get(key),JSON.stringify(draft),'failed migration must not remove the legacy source');
    const conflicting=new Map([[key,JSON.stringify({...newer,responses:{q1:'A'}})]]);
    await assert.rejects(open(legacyFactory,conflicting),/서로 다른 모의고사 답안/);
    assert.equal(JSON.parse(conflicting.get(key)).responses.q1,'A','ambiguous source remains intact rather than silently replacing either answer');
    const collisionFactory=new IDBFactory(),collisionValues=new Map(),first=await open(collisionFactory,collisionValues);
    first.LocalRepository.setPreference(key,{...draft,status:'in-progress',submittedAt:null,responses:{q1:'A'}});await first.LocalRepository.flush();
    const submitted={...draft,submittedAt:1797037200000,responses:{q1:'C'}};collisionValues.set(key,JSON.stringify(submitted));
    const recovered=await open(collisionFactory,collisionValues);
    assert.equal(recovered.LocalRepository.getPreference(key).responses.q1,'C','submitted legacy answers supersede the in-progress IDB copy');
    assert.equal(collisionValues.has(key),false);
    assert.equal((await open(collisionFactory,collisionValues)).LocalRepository.getPreference(key).submittedAt,submitted.submittedAt);
    console.log('Large125 exam survives small localStorage quota, exact migration, retry and restart without changing answers or scores.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{IDBDatabase.prototype.transaction=transaction;});
