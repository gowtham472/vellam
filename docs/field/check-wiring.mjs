// Run from any directory with Node. Evaluate only the DOM-independent model.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const html=readFileSync(new URL('./wiring.html',import.meta.url),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
new Function(script); // Include the renderer in the syntax check.
const api=runInNewContext(script.slice(0,script.indexOf('const bench='))+
  script.slice(script.indexOf('// Independent teaching model'),script.indexOf('const silver='))+
  '\n({fresh,labels,diagnostics,validLayout,faults,advance,labState,reboot,operator})');
const d=api.fresh();
assert(api.validLayout(d));
assert.equal(api.faults(d).length,0);
for(const w of d.wires){
  assert.equal(w.map(i=>api.labels[i]).join(','),'D25,D26,TX2,RX2,D27,VIN,GND');
  for(let i=0;i<7;i++){
    const old=w[i];
    for(let v=-1;v<30;v++){
      w[i]=v;
      const valid=v===old||(i===6&&v===28);
      assert.equal(api.faults(d).length,valid?0:1);
      if(!valid){
        const m=api.labState();
        assert.equal(api.advance(m,'H001',d),false);
        assert.equal(m.cases.H001.cache,0);
      }
    }
    w[i]=old;
  }
}
for(const bad of [null,{}, {...d,wires:[[0]]},{...d,pos:{...d.pos,pc:[0,'x']}}])assert(!api.validLayout(bad));
const results=api.diagnostics(d);
for(const result of results)assert(result.pass,result.label);
assert.equal(results.length,15);
const m=api.labState(),id='H001',c=m.cases[id];
function until(predicate){
  for(let i=0;i<100&&!predicate();i++)api.advance(m,id,d);
  assert(predicate());
}
until(()=>c.stage===17&&c.reply===3);
c.reply=1;
api.advance(m,id,d);
assert.equal(m.log[0].title,'Stale receipt rejected');
assert.equal(c.cache,2);
until(()=>c.done);
assert.equal(c.shown,3);
api.reboot(m,id,'BLE');
assert.equal(c.cache,3);
assert.equal(c.budget,3);
assert(api.operator(m,id,4));
until(()=>c.done);
assert.equal(c.phone,4);
assert.equal(c.shown,4);
console.log('Passed 15 simulated paths, 434 jumper choices, invalid layouts, stale receipt and BLE restart.');
