import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require = createRequire(import.meta.url), ts = require('typescript');
function load(path) {
 const module = {exports:{}};
 const code = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:dep => dep.endsWith('.css') ? {} : dep === '@/lib/home-systems' ? load('lib/home-systems.ts') : dep.startsWith('./') ? load(`lib/${dep.slice(2)}.ts`) : require(dep)});
 return module.exports;
}
const {getSystemIcon} = load('components/manage-properties/detail/system-icon.tsx');
const icons = require('lucide-react');
test('system icons prioritize type and match numbered names without AC substring collisions',()=>{
 for(const [name,icon] of [['water_heater_tankless','Droplet'],['HVAC Unit 2','Fan'],['A/C','Fan'],['heat pump','Fan'],['furnace','Flame'],['roof_shingle','House'],['electrical','Zap'],['plumbing','Wrench'],['solar','Sun'],['spa','Waves'],['appliance','Refrigerator'],['dryer','WashingMachine'],['garage door','DoorClosed'],['unknown','Wrench']]) assert.equal(getSystemIcon({name}),icons[icon],name);
 assert.equal(getSystemIcon({system_type:'water_heater',name:'HVAC Unit 2'}),icons.Droplet);
 assert.equal(getSystemIcon({system_type:'  ',name:'HVAC Unit 2'}),icons.Fan);
});
const {getSystemTone, systemNotes, sortedSystems} = load('lib/home-systems.ts');
test('backend status wins; fallback requires installation evidence and uses upper lifespan',()=>{
 const s={current_age:15,lifespan_max:20,replacement_history:[{event_type:'full_replacement',replacement_date:'2011-01-01'}]};
 assert.equal(getSystemTone(s),'amber');
 assert.equal(getSystemTone({...s,current_age:20}),'red');
 assert.equal(getSystemTone({...s,current_age:5}),'green');
 assert.equal(getSystemTone({...s,replacement_history:[],mfg_year:2011}),'gray');
 assert.equal(getSystemTone({...s,lifecycle_status:'within_lifespan',current_age:30}),'green');
 assert.equal(sortedSystems([{...s,system_id:'a',current_age:5},{...s,system_id:'b',current_age:20}])[0].system_id,'b');
});
test('notes use actual inspector text and exclude superseded reports',()=>{
 assert.equal(systemNotes({}).length,0);
 assert.equal(systemNotes({inspector_remaining_life_text:'5 years'}).length,1);
 assert.equal(systemNotes({inspection_superseded:true,inspector_remaining_life_text:'5 years'}).length,0);
});

const {systemName, systemMetadata, needsConditionConfirmation} = load('lib/home-systems.ts');
test('shared identity, metadata and safe inspector notes',()=>{
 const s={system_type:'water_heater',name:'Unit 1',brand:'Whirlpool',current_age:12.2,lifespan_min:8,lifespan_max:8,mfg_year:2014};
 assert.equal(systemName(s),'Water Heater Unit 1');
 assert.equal(systemName({...s,name:'Water Heater \u00b7 Unit 1'}),'Water Heater Unit 1');
 assert.equal(systemMetadata(s),'Whirlpool \u00b7 12.2 yrs old \u00b7 typical life 8 yrs');
 assert.match(systemMetadata({...s,replacement_history:[{event_type:'full_replacement',replacement_date:'2014-01-01'}]}),/Installed 2014/);
 assert.match(systemMetadata({...s,current_age:null}),/Install year not found/);
 assert.equal(systemNotes({inspector_remaining_life_text:'no remaining-life date was invented'}).length,0);
 assert.equal(systemNotes({inspector_remaining_life_qualitative:'nearing the end of its typical life expectancy'} )[0].text,'Nearing the end of its typical life expectancy.');
 assert.equal(needsConditionConfirmation({inspector_estimate_ignored_reason:'qualitative_only'}),true);
 assert.equal(needsConditionConfirmation({inspection_superseded:true,inspector_estimate_ignored_reason:'qualitative_only'}),false);
 assert.equal(needsConditionConfirmation({needs_review:true}),false);
});

test('known diagnostic flag maps to one safe note without exposing its message',()=>{
 const s={review_flags:[{code:'backend_case',message:'Inspector wrote "nearing the end of its typical life expectancy" on Oct 14, 2025 without a number; no remaining-life date was invented.'}]};
 assert.equal(systemNotes(s)[0].text,'Nearing the end of its typical life expectancy.');
 assert.equal(needsConditionConfirmation(s),true);
 assert.equal(systemNotes({...s,inspector_remaining_life_qualitative:'nearing the end of its typical life expectancy'}).length,1);
});
