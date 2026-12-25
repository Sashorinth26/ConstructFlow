const fs=require('node:fs'),path=require('node:path');
const at=x=>path.join(__dirname,x);
const html=fs.readFileSync(at('shell.html'),'utf8').replace('/*ENGINE*/',()=>fs.readFileSync(at('engine.js'),'utf8')).replace('/*APP*/',()=>fs.readFileSync(at('app.js'),'utf8'));
fs.writeFileSync(at('ConstructFlow_Working_Prototype.html'),html);
