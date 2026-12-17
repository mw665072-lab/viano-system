import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript'),module={exports:{}};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../lib/billing-view.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module,exports:module.exports});
const {planMoney,planStatus,billingDate,recommendedPlan,PLAN_PRESENTATION}=module.exports;
test('currency formatting preserves major units and currency',()=>{assert.equal(planMoney(49),'$49');assert.equal(planMoney(49.5),'$49.50');assert.equal(planMoney(23),'$23');assert.equal(planMoney(-1.25),'-$1.25');assert.match(planMoney(23,'EUR'),/23/)});
test('billing status distinguishes payment failure, cancellation and trial without inventing trial dates',()=>{
 assert.equal(planStatus({status:'past_due',subscription:{cancel_at_period_end:true}}).text,'Past due');
 assert.equal(planStatus({status:'active',subscription:{cancel_at_period_end:true,current_period_end:'2027-01-01'}}).text,'Ends Jan 1, 2027');
 assert.equal(planStatus({status:'active',subscription:{cancel_at_period_end:true}}).text,'Canceling');
 assert.equal(planStatus({status:'trialing',subscription:{current_period_end:'2027-01-01'}}).text,'Trial');
 assert.equal(planStatus({status:'free'}),null);assert.equal(billingDate('invalid'),null);
});
test('popular configuration wins, fallback selects the next price, unimplemented features absent',()=>{
 const plans=[{slug:'core',monthly_price:49},{slug:'pro',monthly_price:99},{slug:'elite',monthly_price:149}];
 assert.equal(recommendedPlan(plans,149).slug,'pro');
 assert.equal(recommendedPlan([plans[0],plans[2]],49).slug,'elite');
 assert.equal(recommendedPlan([plans[0],plans[2]],149),undefined);
 assert.equal(Object.values(PLAN_PRESENTATION).flatMap(p=>p.features).length,0);
});
