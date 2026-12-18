'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const D=require('../lib/audit-decimal.js');
const p=D.parseDecimal,raw=D.toRawString;
const failure=(fn,code)=>assert.throws(fn,e=>e instanceof D.DecimalError&&e.code===code);

test('exact addition, subtraction, balance and unequal decimal scales',()=>{
  assert.equal(raw(D.add(p('1.7'),p('1.7'))),'3.4');
  assert.equal(raw(D.add(p('123.0001'),p('0.009'))),'123.0091');
  assert.equal(raw(D.subtract(p('1.2001'),p('9.3456'))),'-8.1455');
  assert.equal(raw(D.balance(p('100.0001'),p('100.0002'))),'-0.0001');
  assert.equal(raw(D.sum([p('0.0001'),p('2'),p('-0.0002'),p('0.2')])),'2.1999');
  assert.equal(raw(D.sum([])),'0');
});

test('display rounds once, away from zero at half, without changing amounts',()=>{
  const a=p('1.7'),total=D.add(a,a);
  assert.equal(D.formatDisplay(a),'۲');assert.equal(D.formatDisplay(total),'۳');
  assert.equal(raw(total),'3.4');assert.equal(raw(a),'1.7');
  for(const [input,shown] of [['0.49','0'],['0.5','1'],['-0.49','0'],['-0.5','-1'],['-1.5','-2'],['99.5000','100']])
    assert.equal(D.formatDisplay(p(input),{digits:'latin',grouping:false}).replace('−','-'),shown,input);
  assert.equal(D.formatDisplay(p('-1234567.8'),{negative:'parentheses'}),'(۱٬۲۳۴٬۵۶۸)');
  assert.equal(D.formatDisplay(p('1234567.8'),{digits:'latin'}),'1,234,568');
});

test('parses exact large, small, Persian, signed, grouped and scientific input',()=>{
  for(const [input,expected] of [['-۱٬۲۳۴٫۵۶۰۰','-1234.56'],['(1,234.5000)','-1234.5'],['42-','-42'],['+0.0000','0'],['.50','0.5'],['5.','5'],['1e-7','0.0000001'],['1.23e3','1230'],['9007199254740993.0001','9007199254740993.0001'],['-9999999999999999999999999','-9999999999999999999999999']])assert.equal(raw(p(input)),expected,input);
  assert.equal(raw(p(123456789n)),'123456789');assert.equal(raw(p(42)),'42');
  assert.equal(raw(p('1e-100')),'0.'+'0'.repeat(99)+'1');
  assert.equal(raw(p('9'.repeat(1000))), '9'.repeat(1000));
  assert.equal(raw(D.add(p('8'.repeat(1000)),p('1'))), '8'.repeat(999)+'9');
  failure(()=>D.add(p('9'.repeat(1000)),p('1')),'PRECISION');
});

test('invalid input and excessive precision fail explicitly, not as zero',()=>{
  for(const input of ['', '  ', '-', '—', 'abc', '3x', '1,2', '12,34', '1٬234,567', '1.2.3', '(+1)', '(-1)', '1--', '--1', '1e', true, null, undefined, {}, NaN, Infinity])failure(()=>p(input),'INVALID');
  for(const input of ['1e-101','1e1000','9'.repeat(1001),Number.MAX_SAFE_INTEGER+1])failure(()=>p(input),'PRECISION');
  failure(()=>p(1.7),'EXPLICIT_NUMBER_REQUIRED');
  failure(()=>D.parseExcelNumber(Number.MAX_SAFE_INTEGER+1),'PRECISION');
  failure(()=>D.parseExcelNumber('1.7'),'INVALID');
  failure(()=>D.formatDisplay(p('1'),{digits:'unknown'}),'INVALID_FORMAT');
});

test('comparison and explicit double boundary preserve their documented meaning',()=>{
  assert.equal(D.compare(p('1.70'),p('1.7')),0);
  assert.equal(D.compare(p('9007199254740993.0001'),p('9007199254740993.0002')),-1);
  assert.equal(D.compare(p('-2.1'),p('-2.10')),0);
  assert.equal(D.compare(p('-2.11'),p('-2.1')),-1);
  assert.equal(raw(D.parseExcelNumber(1.7)),'1.7');
  assert.equal(raw(D.parseExcelNumber(1e-7)),'0.0000001');
  assert.equal(raw(D.parseExcelNumber(0.1+0.2)),'0.30000000000000004');
});

test('amount objects cannot be silently converted to Number or mixed with foreign scales',()=>{
  const a=p('123.45');assert(Object.isFrozen(a));
  assert.throws(()=>Number(a),TypeError);assert.throws(()=>+a,TypeError);assert.throws(()=>`${a}`,TypeError);
  assert.throws(()=>JSON.stringify(a),TypeError);
  failure(()=>D.add(a,1),'INVALID_AMOUNT');failure(()=>D.add(a,{value:1n,scale:0}),'INVALID_AMOUNT');
  failure(()=>D.sum([a,'1']),'INVALID_AMOUNT');failure(()=>D.sum(null),'INVALID_COLLECTION');
  assert.equal(raw(p(raw(a))),'123.45');
});

test('random exact arithmetic and display match an independent Python Decimal oracle',()=>{
  let seed=0x12345678;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  const samples=[];for(let i=0;i<600;i++){const amount=()=>{const sign=next()%2?'-':'',a=String(next())+String(next()).padStart(10,'0'),places=next()%13;return sign+a+(places?'.'+(String(next()).padStart(10,'0')+'123').slice(0,places):'');};samples.push([amount(),amount()]);}
  const py=`import json,decimal,sys\ndecimal.getcontext().prec=1100\nfrom decimal import Decimal,ROUND_HALF_UP\ndef f(x):\n s=format(x,'f')\n return s.rstrip('0').rstrip('.') if '.' in s else s\nout=[]\nfor a,b in json.load(sys.stdin):\n x,y=Decimal(a),Decimal(b)\n out.append([f(x+y),f(x-y),(x>y)-(x<y),format(x.quantize(Decimal('1'),rounding=ROUND_HALF_UP),'f')])\njson.dump(out,sys.stdout)`;
  const oracle=JSON.parse(execFileSync('python3',['-c',py],{input:JSON.stringify(samples),encoding:'utf8',maxBuffer:4*1024*1024}));
  samples.forEach(([a,b],i)=>{const x=p(a),y=p(b),got=[raw(D.add(x,y)),raw(D.subtract(x,y)),D.compare(x,y),D.formatDisplay(x,{digits:'latin',grouping:false}).replace('−','-')];assert.deepEqual(got,oracle[i],`sample ${i}`);});
});

const real='/tmp/arena-coding-uploads/gardesh_1403_edgham.csv';
test('real 1403 ledger: independent Decimal totals, every document and every minor account',{skip:!fs.existsSync(real)&&'Real 1403 ledger unavailable',timeout:120000},()=>{
  const py=`import csv,json,sys,decimal\nfrom collections import defaultdict\nfrom decimal import Decimal\ndecimal.getcontext().prec=1100\nrows=[];docs=defaultdict(lambda:[Decimal(0),Decimal(0)]);accounts=defaultdict(lambda:[Decimal(0),Decimal(0)]);total=[Decimal(0),Decimal(0)]\nwith open(sys.argv[1],encoding='utf-8-sig',newline='') as f:\n for r in csv.DictReader(f):\n  doc=r['شماره سند'];account=r['کد حساب معین'];a=r['بدهکار'];b=r['بستانکار'];x,y=Decimal(a),Decimal(b);rows.append([doc,account,a,b])\n  for group in (total,docs[doc],accounts[account]):group[0]+=x;group[1]+=y\ndef fmt(group):return [format(group[0],'f'),format(group[1],'f')]\njson.dump({'rows':rows,'total':fmt(total),'docs':{k:fmt(v) for k,v in docs.items()},'accounts':{k:fmt(v) for k,v in accounts.items()}},sys.stdout,ensure_ascii=False)`;
  const input=JSON.parse(execFileSync('python3',['-c',py,real],{encoding:'utf8',maxBuffer:16*1024*1024}));assert.equal(input.rows.length,24794);
  const total=[p('0'),p('0')],docs=new Map(),accounts=new Map();
  for(const [doc,account,a,b] of input.rows){const dr=p(a),cr=p(b);for(const group of [total,docs.get(doc)||docs.set(doc,[p('0'),p('0')]).get(doc),accounts.get(account)||accounts.set(account,[p('0'),p('0')]).get(account)]){group[0]=D.add(group[0],dr);group[1]=D.add(group[1],cr);}}
  const equal=(actual,expected)=>actual.forEach((x,i)=>assert.equal(D.compare(x,p(expected[i])),0));equal(total,input.total);
  assert.equal(raw(total[0]),'15154179813206.4786');assert.equal(raw(total[1]),raw(total[0]));assert.equal(docs.size,736);
  for(const [key,amounts] of docs){equal(amounts,input.docs[key]);assert.equal(D.compare(amounts[0],amounts[1]),0,'Document is not balanced');}
  for(const [key,amounts] of accounts)equal(amounts,input.accounts[key]);
  assert.equal(raw(accounts.get('10501')[0]),'1392349790478.6305');
  assert.equal(raw(accounts.get('30201')[1]),'1435101501462.3505');
  assert.equal(D.formatDisplay(total[0],{digits:'latin'}),'15,154,179,813,206');
});

test('compare accepts opposite-sign 1000-digit amounts without overflow in the difference',()=>{
  const max='9'.repeat(1000),positive=p(max),negative=p('-'+max);
  assert.equal(D.compare(positive,negative),1);
  assert.equal(D.compare(negative,positive),-1);
  assert.equal(D.compare(positive,positive),0);
  const fine=p(max+'.'+'0'.repeat(99)+'1');
  assert.equal(D.compare(fine,negative),1);
  assert.equal(D.compare(positive,fine),-1);
});

test('sum permits temporary overflow followed by cancellation',()=>{
  const max='9'.repeat(1000);
  assert.equal(raw(D.sum([p(max),p('1'),p('-1')])),max);
  assert.equal(raw(D.sum([p('-'+max),p('-1'),p('1')])),'-'+max);
});

test('sum with mixed scales is independent of order even when an intermediate exceeds the limit',()=>{
  const max='9'.repeat(1000),values=[p(max),p('1.0001'),p('-1.0001'),p('0.0001'),p('-0.0001')];
  const forward=raw(D.sum(values)),reverse=raw(D.sum([...values].reverse()));
  assert.equal(forward,max);assert.equal(reverse,max);
  function* onePass(){yield* values;}
  assert.equal(raw(D.sum(onePass())),max);
  const hundredPlaces=p('1e-100');
  assert.equal(raw(D.sum([p(max),p('1'),hundredPlaces,p('-1'),p('-1e-100')])),max);
});

test('sum rejects only the final result when it exceeds the supported range',()=>{
  const max='9'.repeat(1000);
  failure(()=>D.sum([p(max),p('1')]),'PRECISION');
  failure(()=>D.sum([p('-'+max),p('-1')]),'PRECISION');
});

test('compare orders adjacent negative decimals and differing scales exactly',()=>{
  assert.equal(D.compare(p('-123456789012345.0002'),p('-123456789012345.0001')),-1);
  assert.equal(D.compare(p('-0.000100'),p('-0.0001')),0);
  assert.equal(D.compare(p('-0.00009999'),p('-0.0001')),1);
});

test('sum retains four decimal places through mixed signs and zeroes',()=>{
  const values=[p('1435101501462.3505'),p('0.0001'),p('-0.0002'),p('1.7'),p('0.0000')];
  assert.equal(raw(D.sum(values)),'1435101501464.0504');
  assert.equal(raw(D.sum([...values].reverse())),'1435101501464.0504');
});
