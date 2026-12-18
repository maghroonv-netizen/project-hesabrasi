'use strict';
// Independent decimal arithmetic. This module is not wired into the audit app.
// Amounts are immutable, branded {value: BigInt, scale: integer} pairs.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.AuditDecimal=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const MAX_SCALE=100,MAX_INTEGER_DIGITS=1000,MAX_INPUT_LENGTH=4096;
  const branded=new WeakSet();
  const powers=[1n];
  class DecimalError extends Error{
    constructor(code,message){super(message);this.name='DecimalError';this.code=code;}
  }
  const fail=(code,message)=>{throw new DecimalError(code,message);};
  function pow10(n){
    if(!Number.isInteger(n)||n<0||n>MAX_SCALE)fail('INVALID_SCALE','Invalid decimal scale');
    while(powers.length<=n)powers.push(powers[powers.length-1]*10n);
    return powers[n];
  }
  function make(value,scale){
    if(typeof value!=='bigint'||!Number.isInteger(scale)||scale<0||scale>MAX_SCALE)fail('INVALID_AMOUNT','Invalid decimal amount');
    if(value===0n)scale=0;
    else while(scale>0&&value%10n===0n){value/=10n;scale--;}
    const digits=(value<0n?-value:value).toString().length;
    if(Math.max(1,digits-scale)>MAX_INTEGER_DIGITS)fail('PRECISION','Too many integer digits');
    const amount={value,scale};
    Object.defineProperty(amount,Symbol.toPrimitive,{value(){throw new TypeError('Use AuditDecimal.toRawString or formatDisplay explicitly');}});
    branded.add(amount);
    return Object.freeze(amount);
  }
  function requireAmount(amount){
    if(!amount||typeof amount!=='object'||!branded.has(amount))fail('INVALID_AMOUNT','Expected an amount created by this decimal engine');
    return amount;
  }
  function latinDigits(text){return text.replace(/[۰-۹٠-٩]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.includes(c)?'۰۱۲۳۴۵۶۷۸۹'.indexOf(c):'٠١٢٣٤٥٦٧٨٩'.indexOf(c)));}
  function parseText(input){
    if(input.length>MAX_INPUT_LENGTH)fail('PRECISION','Input is too long');
    let s=latinDigits(input).replace(/[\u200c\u200e\u200f]/g,'').trim().replace(/٫/g,'.').replace(/−/g,'-');
    if(!s)fail('INVALID','An empty amount is not zero');
    let negative=false;
    if(s.startsWith('(')||s.endsWith(')')){
      if(!/^\([^()]+\)$/.test(s))fail('INVALID','Invalid parentheses');
      s=s.slice(1,-1).trim();negative=true;
      if(/^[+-]|[+-]$/.test(s))fail('INVALID','Multiple signs');
    }else if(s.startsWith('+')||s.startsWith('-')){
      negative=s[0]==='-';s=s.slice(1);
    }else if(s.endsWith('-')){
      negative=true;s=s.slice(0,-1);
    }
    const exponentMatch=s.match(/^(.*?)(?:[eE]([+-]?\d+))?$/);
    if(!exponentMatch)fail('INVALID','Invalid decimal amount');
    const exponentText=exponentMatch[2]||'0';
    // Bound exponents before converting the metadata to Number or allocating zeros.
    const exponentDigits=exponentText.replace(/^[+-]?0*/,'')||'0';
    if(exponentDigits.length>4)fail('PRECISION','Exponent is outside the supported range');
    const exponent=Number(exponentText);
    if(!Number.isSafeInteger(exponent)||Math.abs(exponent)>MAX_INTEGER_DIGITS+MAX_SCALE)fail('PRECISION','Exponent is outside the supported range');
    const parts=exponentMatch[1].split('.');
    if(parts.length>2)fail('INVALID','Invalid decimal point');
    let whole=parts[0],fraction=parts.length===2?parts[1]:'';
    if((!whole&&!fraction)||!/^\d*$/.test(fraction))fail('INVALID','Invalid decimal digits');
    if(whole.includes(',')||whole.includes('٬')){
      const separators=[...new Set(whole.match(/[,٬]/g))];
      if(separators.length!==1)fail('INVALID','Mixed grouping separators');
      const groups=whole.split(separators[0]);
      if(!/^\d{1,3}$/.test(groups[0])||groups.slice(1).some(group=>!/^\d{3}$/.test(group)))fail('INVALID','Invalid digit grouping');
      whole=groups.join('');
    }
    if(!/^\d*$/.test(whole))fail('INVALID','Invalid decimal digits');
    let digits=(whole+fraction).replace(/^0+/,'')||'0',scale=fraction.length-exponent;
    if(digits==='0')return make(0n,0);
    if(scale<0){
      if(digits.length-scale>MAX_INTEGER_DIGITS)fail('PRECISION','Too many integer digits');
      digits+='0'.repeat(-scale);scale=0;
    }else{
      const trailing=(digits.match(/0+$/)||[''])[0].length,remove=Math.min(trailing,scale);
      if(remove){digits=digits.slice(0,-remove);scale-=remove;}
      if(scale>MAX_SCALE||Math.max(1,digits.length-scale)>MAX_INTEGER_DIGITS)fail('PRECISION','Amount exceeds supported precision');
    }
    let value=BigInt(digits);if(negative)value=-value;
    return make(value,scale);
  }
  function parseDecimal(input){
    if(typeof input==='string')return parseText(input);
    if(typeof input==='bigint'){
      if((input<0n?-input:input).toString().length>MAX_INTEGER_DIGITS)fail('PRECISION','Too many integer digits');
      return make(input,0);
    }
    if(typeof input==='number'){
      if(!Number.isFinite(input))fail('INVALID','Non-finite number');
      if(!Number.isInteger(input))fail('EXPLICIT_NUMBER_REQUIRED','Use a decimal string or parseExcelNumber explicitly');
      if(!Number.isSafeInteger(input))fail('PRECISION','Unsafe integer Number');
      return make(BigInt(input),0);
    }
    fail('INVALID','Expected decimal text, BigInt or a safe integer');
  }
  // Explicit boundary for a numeric Excel cell already represented as a JS
  // double. It preserves the shortest decimal spelling of that double, not
  // digits that were lost before this function received it.
  function parseExcelNumber(input){
    if(typeof input!=='number'||!Number.isFinite(input))fail('INVALID','Expected a finite Excel numeric cell');
    if(Number.isInteger(input)&&!Number.isSafeInteger(input))fail('PRECISION','Unsafe integer Number');
    return parseText(String(input));
  }
  function add(a,b){a=requireAmount(a);b=requireAmount(b);const scale=Math.max(a.scale,b.scale);return make(a.value*pow10(scale-a.scale)+b.value*pow10(scale-b.scale),scale);}
  function subtract(a,b){a=requireAmount(a);b=requireAmount(b);const scale=Math.max(a.scale,b.scale);return make(a.value*pow10(scale-a.scale)-b.value*pow10(scale-b.scale),scale);}
  function compare(a,b){
    a=requireAmount(a);b=requireAmount(b);
    const scale=Math.max(a.scale,b.scale);
    const av=a.value*pow10(scale-a.scale),bv=b.value*pow10(scale-b.scale);
    return av<bv?-1:av>bv?1:0;
  }
  function sum(amounts){
    if(!amounts||typeof amounts[Symbol.iterator]!=='function')fail('INVALID_COLLECTION','Expected an iterable of decimal amounts');
    let total=0n,scale=0;
    for(const item of amounts){
      const amount=requireAmount(item);
      if(amount.scale>scale){total*=pow10(amount.scale-scale);scale=amount.scale;}
      total+=amount.value*pow10(scale-amount.scale);
    }
    return make(total,scale);
  }
  function balance(debit,credit){return subtract(debit,credit);}
  function toRawString(amount){
    const a=requireAmount(amount),negative=a.value<0n,value=negative?-a.value:a.value,unit=pow10(a.scale);
    return (negative?'-':'')+(value/unit).toString()+(a.scale?'.'+(value%unit).toString().padStart(a.scale,'0'):'');
  }
  // Excel's standard zero-place display rounds half away from zero.
  function formatDisplay(amount,options={}){
    const a=requireAmount(amount),digits=options.digits??'fa',negativeStyle=options.negative??'minus',grouping=options.grouping??true;
    if(!['fa','latin'].includes(digits)||!['minus','parentheses'].includes(negativeStyle)||typeof grouping!=='boolean')fail('INVALID_FORMAT','Invalid display options');
    const negative=a.value<0n,abs=negative?-a.value:a.value,unit=pow10(a.scale);
    const rounded=abs/unit+((abs%unit)*2n>=unit?1n:0n);
    let text=rounded.toString();if(grouping)text=text.replace(/\B(?=(\d{3})+(?!\d))/g,digits==='fa'?'٬':',');
    if(digits==='fa')text=text.replace(/[0-9]/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d.charCodeAt(0)-48]);
    if(negative&&rounded!==0n)text=negativeStyle==='parentheses'?'('+text+')':'−'+text;
    return text;
  }
  return Object.freeze({DecimalError,MAX_SCALE,MAX_INTEGER_DIGITS,parseDecimal,parseExcelNumber,add,subtract,compare,sum,balance,toRawString,formatDisplay});
});
