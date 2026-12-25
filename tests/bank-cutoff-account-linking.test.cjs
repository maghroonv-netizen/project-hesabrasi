'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const html=fs.readFileSync(require.resolve('../audit-google-auto-redesigned.html'),'utf8');
const match=html.match(/function accountCodeKey\([\s\S]*?\n\}/);
const matcher=html.match(/function accountMatchesCodes\([\s\S]*?\n\}/);
assert.ok(match&&matcher,'account code normalization and matching definitions exist');
const sandbox={norm:value=>String(value??'').trim().replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))),ACCOUNT_LEVELS:[{code:'کد حساب کل'},{code:'کد حساب معین'},{code:'کد حساب تفصیلی'}],accountCode:(row,index)=>String(row?.[sandbox.ACCOUNT_LEVELS[index]?.code]??'').trim()};
vm.createContext(sandbox);
vm.runInContext(`${match[0]};${matcher[0]};this.matches=accountMatchesCodes`,sandbox);

test('links next-year detail ledger rows to bank account codes regardless of digit and decimal formatting',()=>{
 const bank={pathCodes:['100','110','001']};
 const cases=[
  {row:{'کد حساب کل':'۱۰۰','کد حساب معین':'۱۱۰','کد حساب تفصیلی':'۰۰۱'},expected:true},
  {row:{'کد حساب کل':100,'کد حساب معین':110,'کد حساب تفصیلی':1},expected:true},
  {row:{'کد حساب کل':'100.0','کد حساب معین':'110.00','کد حساب تفصیلی':'001.0'},expected:true},
  {row:{'کد حساب کل':'100','کد حساب معین':'110','کد حساب تفصیلی':'002'},expected:false},
 ];
 for(const {row,expected} of cases)assert.equal(sandbox.matches(row,bank),expected,JSON.stringify(row));
});
