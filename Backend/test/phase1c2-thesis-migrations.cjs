const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{spawnSync}=require('child_process'),{PrismaClient}=require('@prisma/client');
const root=path.resolve(__dirname,'../..'),evidence=path.join(root,'docs/architecture-upgrade/phase-1c/phase-1c2/verification');
const c=JSON.parse(fs.readFileSync(path.join(root,'artifacts/phase1c2-thesis-credentials.json')));
const url=n=>'mysql://thesis_test:'+c.password+'@127.0.0.1:33372/'+n;
async function identity(db,n){const [r]=await db.$queryRawUnsafe('SELECT @@port port,@@server_id serverId,@@datadir dataDir,DATABASE() dbName,CURRENT_USER() account');assert.equal(Number(r.port),33372);assert.equal(Number(r.serverId),13202);assert.match(r.dataDir,/[\\/]artifacts[\\/]phase1c2-mysql[\\/]$/);assert.equal(r.dbName,n);assert.equal(r.account,'thesis_test@localhost');}
function deploy(n,schema,label){const r=spawnSync(process.execPath,[path.join(root,'Backend/node_modules/prisma/build/index.js'),'migrate','deploy','--schema',schema],{cwd:path.join(root,'Backend'),env:{...process.env,DATABASE_URL:url(n)},encoding:'utf8'});fs.writeFileSync(path.join(evidence,label+'.log'),r.stdout+r.stderr);assert.equal(r.status,0,label+' failed; inspect log');}
(async()=>{
 for(const n of c.names){const db=new PrismaClient({datasources:{db:{url:url(n)}}});await identity(db,n);await db.$disconnect();}
 deploy(c.names[0],path.join(root,'Backend/prisma/schema.prisma'),'thesis-fresh-migrations');
 const stage=path.join(root,'artifacts/phase1c2-thesis-pre/prisma');fs.mkdirSync(path.join(stage,'migrations'),{recursive:true});
 fs.copyFileSync(path.join(evidence,'schema-before.prisma'),path.join(stage,'schema.prisma'));
 for(const entry of fs.readdirSync(path.join(root,'Backend/prisma/migrations'))){if(entry==='20261201080000_lifecycle_policy')continue;fs.cpSync(path.join(root,'Backend/prisma/migrations',entry),path.join(stage,'migrations',entry),{recursive:true});}
 deploy(c.names[1],path.join(stage,'schema.prisma'),'thesis-upgrade-pre-migrations');
 const db=new PrismaClient({datasources:{db:{url:url(c.names[1])}}});await identity(db,c.names[1]);
 await db.$executeRawUnsafe("INSERT INTO patient_types(code,name) VALUES ('THESIS_RETAIN','Retained test')");
 await db.$executeRawUnsafe("INSERT INTO patients(id,phone,full_name,patient_type_id,updated_at) SELECT '11111111-1111-4111-8111-111111111111','THESIS_RETAIN','Retained synthetic fixture',id,UTC_TIMESTAMP(3) FROM patient_types WHERE code='THESIS_RETAIN'");
 const before=await db.$queryRawUnsafe('SELECT * FROM patients');await db.$disconnect();
 deploy(c.names[1],path.join(root,'Backend/prisma/schema.prisma'),'thesis-upgrade-official-migrations');
 const checks=[];
 for(const n of c.names){const db=new PrismaClient({datasources:{db:{url:url(n)}}});await identity(db,n);
 const migrations=await db.$queryRawUnsafe('SELECT migration_name,finished_at,rolled_back_at FROM _prisma_migrations');assert.equal(migrations.length,12);assert(migrations.every(x=>x.finished_at&&!x.rolled_back_at));
 const policy=await db.lifecyclePolicyConfig.findUniqueOrThrow({where:{id:1}});assert.equal(policy.policyEnabled,false);assert.equal(policy.expirationSchedulerEnabled,false);
 if(n===c.names[1])assert.deepEqual(await db.$queryRawUnsafe('SELECT * FROM patients'),before);
 checks.push({database:n,migrations:migrations.length,officialLifecycleMigration:true,flagsOff:true,retainedRecords:n===c.names[1]?'UNCHANGED':'fresh database'});await db.$disconnect();}
 fs.writeFileSync(path.join(evidence,'thesis-migrations-result.json'),JSON.stringify({result:'PASS',checks,reusedEvidence:'additive-migration-result.json: ten retained categories'},null,2));console.log('PASS official fresh and pre-Phase1C upgrade migration histories, defaults and retained record');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
