import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import vm from 'node:vm'
const ts=createRequire(import.meta.url)('typescript')
function load(name){ const module={exports:{}}; const code=ts.transpileModule(readFileSync(new URL(`../lib/${name}.ts`,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText; vm.runInNewContext(code,{URLSearchParams,module,exports:module.exports,require:dep=>load(dep.replace('./','')),Intl,Date,Set});return module.exports }
const {clientStatus,overdueCount,clientAddress,listQuery,propertyHref,editPropertyHref}=load('properties-view')
const property={id:'p',name:'12 Main St',city:'Tampa',state:'FL',detailedStatus:'completed'}
test('client chips obey precedence and 30-day boundary across years',()=>{
 assert.equal(clientStatus({...property,isDraft:true},2,'2026-12-14',7900,'2026-12-12').label,'2 systems')
 assert.equal(clientStatus({...property,isDraft:true},0,'2026-12-14',7900,'2026-12-12').label,'Setting up')
 assert.equal(clientStatus(property,0,'2027-01-11',7900,'2026-12-12').tone,'amber')
 assert.equal(clientStatus(property,0,'2027-01-12',7900,'2026-12-12').label,'+$7.9K')
 assert.equal(clientStatus(property,0,'2026-12-11',undefined,'2026-12-12').fallback,true)
})
test('only overdue systems count, and addresses use available fields',()=>{
 assert.equal(overdueCount([{percentage_used:99,timeframe:'Within 12 months'},{percentage_used:101,timeframe:''}]),1)
 assert.match(clientAddress(property),/12 Main St.*Tampa, FL/)
 assert.equal(clientAddress({id:'p',name:'Main',location:'Main'}),'Main')
})

test('a property link keeps the list it came from',()=>{
 const list=listQuery(new URLSearchParams('id=old&property=x&page=2&filter=attention&q=pebble beach'))
 assert.equal(list,'q=pebble+beach&filter=attention&page=2')
 assert.equal(propertyHref('p 1',list,true),`/manage-properties?${list}&id=p+1`)
 assert.equal(propertyHref('p 1',list),`/manage-properties/p%201?${list}`)
 assert.equal(propertyHref('p1'),'/manage-properties/p1')
 assert.equal(editPropertyHref('p1'),'/manage-properties/p1/edit')
})
