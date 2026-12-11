import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync('app.html','utf8');
new vm.Script(html.match(/<script>([\s\S]+)<\/script>/)[1]);
fs.mkdirSync('dist/server',{recursive:true});
fs.writeFileSync('dist/server/index.js','const APP_HTML = '+JSON.stringify(html)+';\n'+fs.readFileSync('worker.mjs','utf8'));
fs.cpSync('drizzle','dist/drizzle',{recursive:true});
