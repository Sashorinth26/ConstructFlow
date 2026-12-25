'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),E=require('./engine');
const elements=new Map();
function el(id){if(!elements.has(id))elements.set(id,{innerHTML:'',textContent:'',value:'',hidden:false,open:false,classList:{remove(){},toggle(){}},showModal(){this.open=true},close(){this.open=false},scrollIntoView(){},addEventListener(){}});return elements.get(id)}
const context=vm.createContext({ConstructFlow:E,console,document:{getElementById:el,addEventListener(){},createElement:()=>el('placeholder'),body:{appendChild(){}}},location:{protocol:'file:',hostname:''},localStorage:{getItem(){return null},setItem(){}},window:{scrollTo(){}},setTimeout(){return 1},clearTimeout(){},confirm(){return true},URL,Blob,fetch,assert});
vm.runInContext(fs.readFileSync(path.join(__dirname,'app.js'),'utf8'),context);
vm.runInContext(`
let views=0, forms=0;
for(const k of Object.keys(pageBuilders)){navigate(k);const text=$('main').innerHTML;assert(text.includes('<h1>'),k);assert(!text.includes('>undefined<'),k);assert(!text.includes('>NaN<'),k);views++}
for(const [k,p] of [
['supplier',{}],['supplier',{id:'SUP-001'}],['pr',{}],['quote',{}],['order',{quote:'QT-003'}],['poDetail',{id:'PO-001'}],['material',{}],['warehouse',{}],['grn',{}],['issue',{request:'MR-001'}],['project',{}],['plan',{}],['request',{}],['requestApprove',{id:'MR-003'}],['usage',{project:'PRJ-002',material:'MAT-003',kind:'Waste'}],['return',{}],['budget',{}],['invoice',{po:'PO-001'}],['match',{id:'INV-001'}],['payment',{invoice:'INV-001'}]
]){openForm(k,p);assert($('modalBody').innerHTML.length>0,k);assert($('modalTitle').textContent.length>0,k);forms++}
console.log('UI render smoke:', views,'views and',forms,'forms generated without JS exceptions (mock DOM, not real browser).');
`,context);
