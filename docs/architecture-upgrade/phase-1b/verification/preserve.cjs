const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../../..');
function files(d) { return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]); }
async function main() {
  const roots=['Backend/src','Backend/prisma','Frontend/src','docs/benchmark-results'];
  const hashes={};
  const pending=roots.flatMap(d=>files(path.join(root,d))).sort();
  let cursor=0, complete=0;
  await Promise.all(Array.from({length:8},async()=>{
    while(cursor<pending.length) {
      const p=pending[cursor++];
      const h=crypto.createHash('sha256');
      for await(const chunk of fs.createReadStream(p)) h.update(chunk);
      hashes[path.relative(root,p).replaceAll('\\','/')]=h.digest('hex');
      if(++complete%5000===0) console.log(`Hashed ${complete}/${pending.length}`);
    }
  }));
  const before=path.join(__dirname,'source-before.json');
  if(!fs.existsSync(before)) fs.writeFileSync(before,JSON.stringify(hashes,null,2));
  else { const old=JSON.parse(fs.readFileSync(before,'utf8'));fs.writeFileSync(path.join(__dirname,'preservation-result.json'),JSON.stringify({checked:Object.keys(old).length,changed:Object.keys(old).filter(p=>old[p]!==hashes[p]),added:Object.keys(hashes).filter(p=>!old[p])},null,2)); }
  console.log(`Hashed ${Object.keys(hashes).length} files`);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
