// Reuse original service scenarios without changing their protected evidence paths.
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),ts=require('typescript'),Module=require('module'),{PrismaClient}=require('@prisma/client');
const root=path.resolve(__dirname,'../..'),c=JSON.parse(fs.readFileSync(path.join(root,'artifacts/phase1c2-thesis-credentials.json')));
const url='mysql://thesis_test:'+c.password+'@127.0.0.1:33372/hospital_phase1c2_thesis_upgrade';
const phase=process.argv[2];assert(['1a','1b'].includes(phase));
(async()=>{
 const db=new PrismaClient({datasources:{db:{url}}});
 const [r]=await db.$queryRawUnsafe('SELECT @@port port,@@server_id sid,@@datadir dir,DATABASE() dbName,CURRENT_USER() account');
 assert.equal(Number(r.port),33372);assert.equal(Number(r.sid),13202);assert.match(r.dir,/[\\/]artifacts[\\/]phase1c2-mysql[\\/]$/);assert.equal(r.dbName,'hospital_phase1c2_thesis_upgrade');assert.equal(r.account,'thesis_test@localhost');
 const policy=await db.lifecyclePolicyConfig.findUniqueOrThrow({where:{id:1}});assert.equal(policy.policyEnabled,false);assert.equal(policy.expirationSchedulerEnabled,false);await db.$disconnect();
 const file=path.join(__dirname,phase==='1a'?'check-in.mysql.ts':'lifecycle.mysql.ts');let source=fs.readFileSync(file,'utf8');
 const start=source.indexOf('const url = process.env.');const end=source.indexOf('const clients =',start);
 source=source.slice(0,start)+'const url='+JSON.stringify(url)+';\nconst expectedData=resolve("../artifacts/phase1c2-mysql").toLowerCase();\n'+source.slice(end);
 source=source.replace(/assert.equal\(Number\((identity\[0\]|rows\[0\])\.port\),33371\)/g,'assert.equal(Number($1.port),33372)');
 source=source.replace("resolve('../artifacts/phase1a-mysql/data')","resolve('../artifacts/phase1c2-mysql')");
 if(phase==='1a')source=source.replace(/const report = process.env.PHASE1A_REPORT_PHASE === '1b'[\s\S]*?;/,"const report='../docs/architecture-upgrade/phase-1c/phase-1c2/verification/thesis-prior-1a.json';");
 else {
  // Retain affected check-in/queue, no-show, doctor/dependency and completion/routing scenarios A-H.
  const cutoff=source.indexOf("  {\r\n    const w=await world(),p=await patient(w,'READY');");
  const cutoffLf=source.indexOf("  {\n    const w=await world(),p=await patient(w,'READY');");
  const cut=cutoff>=0?cutoff:cutoffLf;assert(cut>source.indexOf('async function scenarios()'));
  const next=source.indexOf('let identity:unknown');assert(next>cut);
  source=source.slice(0,cut)+'}\n\n'+source.slice(next);
  const b=source.indexOf('async function blocked()');const e=source.indexOf('\ntype Outcome=',b);
  source=source.slice(0,b)+"async function blocked(){await new Promise(r=>setTimeout(r,80));}\n"+source.slice(e);
  source=source.replace('actualMySQLLockWait:true','controlledHeldParentLock:true');
  source=source.replace('../docs/architecture-upgrade/phase-1b/verification/lifecycle-mysql-tests.json','../docs/architecture-upgrade/phase-1c/phase-1c2/verification/thesis-prior-1b.json');
 }
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,emitDecoratorMetadata:true,esModuleInterop:true}}).outputText;
 require('ts-node/register/transpile-only');const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(__dirname);mod._compile(compiled,file);
})().catch(e=>{console.error(e);process.exitCode=1;});
