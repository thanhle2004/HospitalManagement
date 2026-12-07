// Read-only source inventory. Output is confined to this directory.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../../..');
const rel = p => path.relative(root, p).replaceAll('\\', '/');
const read = p => fs.readFileSync(p, 'utf8');
function files(dir) { return fs.readdirSync(dir, {withFileTypes:true}).flatMap(e => e.isDirectory() ? files(path.join(dir,e.name)) : [path.join(dir,e.name)]); }
const backend = files(path.join(root,'Backend/src'));
const frontend = files(path.join(root,'Frontend/src'));
const graph = {};
const lines = ['# Source inventory','','VERIFIED (source/filesystem inspection), not runtime verification.','','## Nest module imports','','| Source | Imported local modules |','|---|---|'];
for (const p of backend.filter(p=>p.endsWith('.module.ts'))) {
  const deps = [...read(p).matchAll(/from ['"]([^'"]+\.module)['"]/g)].map(m=>rel(path.resolve(path.dirname(p),m[1]+'.ts')));
  graph[rel(p)] = deps; lines.push('| `'+rel(p)+'` | '+deps.map(d=>'`'+d+'`').join(', ')+' |');
}
const cycles = new Set();
function walk(n, seen) { if(seen.includes(n)) { cycles.add([...seen.slice(seen.indexOf(n)),n].join(' -> ')); return; } for(const d of graph[n]??[]) walk(d,[...seen,n]); }
Object.keys(graph).forEach(n=>walk(n,[]));
lines.push('', 'Static module-import cycles: '+([...cycles].join('; ')||'none detected')+'. Not a complete runtime/provider or TypeScript import-cycle proof.','','## Controller route and permission anchors','');
for(const p of backend.filter(p=>p.endsWith('.controller.ts')&&!p.includes(`${path.sep}simulation${path.sep}`))) {
 lines.push('### '+rel(p),'','```text',...read(p).split(/\r?\n/).flatMap((s,i)=>/@(Controller|Get|Post|Patch|Delete|Permissions|UseGuards|Public)/.test(s)?[`${i+1}: ${s.trim()}`]:[]),'```','');
}
lines.push('## Frontend route inventory','',...frontend.filter(p=>['page.tsx','layout.tsx','route.ts'].includes(path.basename(p))).map(p=>'- `'+rel(p)+'`'));
const tests = [...backend.filter(p=>p.endsWith('.spec.ts')), ...['tests','e2e','e2e-pwa'].flatMap(d=>files(path.join(root,'Frontend',d)))];
lines.push('','## Test file inventory (not execution)','',...tests.map(p=>'- `'+rel(p)+'`'));
lines.push('','## Relevant schema with original line numbers','');
const names=new Set(['Visit','VisitStep','VisitStepDependency','VisitAssignment','VisitToken','Room','RoomRuntime','RoomQueueEntry','CheckInLog','Device','DoctorAssignment','RoutingQueue']); let active=false;
read(path.join(root,'Backend/prisma/schema.prisma')).split(/\r?\n/).forEach((s,i)=>{ const m=s.match(/^model (\w+) /); if(m&&names.has(m[1])){active=true;lines.push('','```prisma');} if(active)lines.push(`${i+1}: ${s}`);if(active&&s==='}'){active=false;lines.push('```');}});
fs.writeFileSync(path.join(__dirname,'source-inventory.md'),lines.join('\n')+'\n');
const history=path.join(root,'docs/benchmark-results');
const folders=fs.readdirSync(history,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>path.join(history,e.name));
const inventory=folders.map(d=>{const all=files(d);return {directory:rel(d),fileCount:all.length,bytes:all.reduce((n,p)=>n+fs.statSync(p).size,0),topLevelFiles:fs.readdirSync(d,{withFileTypes:true}).filter(e=>e.isFile()).map(e=>e.name)};});
fs.writeFileSync(path.join(__dirname,'historical-artifact-inventory.json'),JSON.stringify(inventory,null,2));
const protectedPaths=[...backend.filter(p=>!p.includes('.phase0.spec.')),...frontend,...files(path.join(root,'Backend/prisma')),...files(path.join(root,'Frontend/public/patient-pwa')),...['Backend/package.json','Frontend/package.json','Frontend/next.config.ts','Frontend/public/patient-sw.js'].map(p=>path.join(root,p)),...folders.flatMap(d=>fs.readdirSync(d,{withFileTypes:true}).filter(e=>e.isFile()&&/\.(md|json)$/.test(e.name)).map(e=>path.join(d,e.name)).filter(p=>fs.statSync(p).size<2000000))];
const hashes=Object.fromEntries(protectedPaths.sort().map(p=>[rel(p),crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')]));
const target=path.join(__dirname,'protected-source-hashes.json');
if(fs.existsSync(target)){const old=JSON.parse(read(target));fs.writeFileSync(path.join(__dirname,'preservation-check.json'),JSON.stringify({checkedFiles:Object.keys(old).length,changed:Object.keys(old).filter(p=>old[p]!==hashes[p]),scope:'Source, migrations, selected historical root configs/summaries; large traces inventoried only'},null,2));}
else fs.writeFileSync(target,JSON.stringify(hashes,null,2));
console.log(JSON.stringify({modules:Object.keys(graph).length,cycles:[...cycles],testFiles:tests.length,protectedFiles:Object.keys(hashes).length,historicalDirectories:inventory.length}));
