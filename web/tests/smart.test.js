'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Smart=require('../smart.js'),OCR=require('../ocr.cjs');
test('description suggestions learn from existing records and use keyword fallback',()=>{
 const records=[...Array(4)].map(()=>({type:'expense',category:'Transport',description:'Rapid metro travel'})).concat([...Array(3)].map(()=>({type:'expense',category:'Food & dining',description:'Cafe coffee lunch'})));
 assert.equal(Smart.suggest('Rapid metro',records).category,'Transport');
 assert.equal(Smart.suggest('Rapid metro',records).method,'learned from matching descriptions');
 assert.equal(Smart.suggest('Electricity bill',[]).category,'Utilities');
 assert.equal(Smart.suggest('salary for November',[],'income').category,'Salary');
 assert.equal(Smart.suggest('unrecognizable text',[]),null);
});
test('receipt extraction prefers grand total and supports Indian dates',()=>{
 const r=Smart.receipt('COFFEE CORNER\nReceipt 12\nDate: 29/12/2026\nSubtotal 400.00\nGST 20.00\nGrand Total INR 420.00\nCash Tendered 500.00\nChange 80.00');
 assert.equal(r.amount,'420.00');assert.equal(r.date,'2026-12-29');assert.equal(r.merchant,'COFFEE CORNER');assert.equal(r.category,'Food & dining');
 assert.equal(Smart.receipt('random text').amount,'');
 assert.equal(Smart.receipt('Cafe\n2026-02-31\nTotal 12.5').date,'');
});
test('OCR image validation rejects mismatched and oversized files',()=>{
 assert.throws(()=>OCR.dimensions(Buffer.from('not png'),'image/png'));
 const png=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.write('IHDR',12);png.writeUInt32BE(200,16);png.writeUInt32BE(100,20);
 assert.deepEqual(OCR.dimensions(png,'image/png'),{w:200,h:100});
 png.writeUInt32BE(9999,16);assert.throws(()=>OCR.dimensions(png,'image/png'));
});
