import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url), ts=require('typescript'), module={exports:{}};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/appreciation-view.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports});
const {formatGain,gainPercentage,purchaseDate,appreciationRows}=module.exports;
test('money boundaries, losses and unavailable data',()=>{
  assert.equal(formatGain(70300),'+$70.3K');
  assert.equal(formatGain(1000000),'+$1.0M');
  assert.equal(formatGain(1200000),'+$1.2M');
  assert.equal(formatGain(-4100),'\u2212$4.1K');
  assert.equal(formatGain(0),'');
  assert.equal(formatGain(NaN),'');
  assert.equal(gainPercentage(null),null);
  assert.equal(gainPercentage(0),'0% since purchase');
  assert.equal(gainPercentage(-1.2),'\u2212'+'1.2% since purchase');
});
test('purchase dates remain stable across timezones and missing dates stay hidden',()=>{
  assert.equal(purchaseDate('2021-03-01'),'Mar 1, 2021');
  assert.equal(purchaseDate('2021-03-01',true),'Mar 2021');
  assert.equal(purchaseDate(null),null);
  assert.equal(purchaseDate('invalid'),null);
});
test('gain ordering excludes zero and missing data, date ordering leaves unknown last',()=>{
  const rows=[{property_id:'a',appreciation_amount:100,last_sale_date:'2020-01-01'},{property_id:'b',appreciation_amount:-10,last_sale_date:'2022-01-01'},{property_id:'c',appreciation_amount:200,last_sale_date:null},{property_id:'d',appreciation_amount:0},{property_id:'e',appreciation_amount:null}];
  assert.equal(appreciationRows(rows).map(p=>p.property_id).join(','),'c,a,b');
  assert.equal(appreciationRows(rows,'gain',true).map(p=>p.property_id).join(','),'b,a,c');
  assert.equal(appreciationRows(rows,'bought').map(p=>p.property_id).join(','),'b,a,c');
  assert.equal(appreciationRows(rows,'bought',true).map(p=>p.property_id).join(','),'a,b,c');
  assert.equal(rows.length,5);
});
