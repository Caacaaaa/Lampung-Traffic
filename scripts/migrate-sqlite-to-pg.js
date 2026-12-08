#!/usr/bin/env node
// Migrasi data SQLite (data.db) -> PostgreSQL.
//  - data.db dibuka READ-ONLY dan TIDAK diubah/dihapus; salinan backup dibuat otomatis di folder backup/
//  - seluruh penyalinan berjalan dalam SATU transaksi: jumlah baris diverifikasi sebelum COMMIT, jika gagal -> ROLLBACK
//  - ID lama dipertahankan (relasi/foreign key tetap valid), sequence identity disetel ulang setelahnya
// Pemakaian: node scripts/migrate-sqlite-to-pg.js [--sqlite=path/ke/data.db] [--dry-run] [--force]
//   --dry-run : jalankan seluruh proses lalu ROLLBACK (uji coba, tidak ada data tersimpan)
//   --force   : kosongkan tabel tujuan terlebih dulu bila sudah berisi data (mis. hasil seed otomatis)
const fs=require('fs'),path=require('path');
const arg=n=>{const a=process.argv.find(x=>x===`--${n}`||x.startsWith(`--${n}=`));return a?(a.includes('=')?a.split('=')[1]:true):null};
const SRC=path.resolve(arg('sqlite')||path.join(__dirname,'..','data.db')),DRY=!!arg('dry-run'),FORCE=!!arg('force');
const TABLES=['users','locations','reports','verifications','observations','settings','logs']; // urutan sesuai foreign key
const {pool,schemaSQL,close}=require('../db');
(async()=>{
 if(!fs.existsSync(SRC)){console.error('File SQLite tidak ditemukan: '+SRC);process.exit(1)}
 const {DatabaseSync}=require('node:sqlite');
 const bak=path.join(__dirname,'..','backup','data.db.premigrate-'+new Date().toISOString().replace(/[-:T]/g,'').slice(0,14));
 fs.mkdirSync(path.dirname(bak),{recursive:true});fs.copyFileSync(SRC,bak);console.log('Backup SQLite  :',bak);
 const lite=new DatabaseSync(SRC,{readOnly:true});
 const c=await pool.connect();
 try{
  await c.query('BEGIN');await c.query(schemaSQL());
  const non=[];for(const t of TABLES){const n=+(await c.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;if(n)non.push(`${t}(${n})`)}
  if(non.length&&!FORCE)throw new Error('Tabel tujuan PostgreSQL sudah berisi data: '+non.join(', ')+'. Gunakan --force untuk mengosongkannya (data tujuan akan hilang), atau gunakan database kosong.');
  if(non.length){await c.query(`TRUNCATE ${TABLES.join(',')} RESTART IDENTITY CASCADE`);console.log('Tabel tujuan dikosongkan (--force).')}
  const res=[];
  for(const t of TABLES){
   const src=lite.prepare(`SELECT * FROM ${t}`).all();
   const tcols=(await c.query('SELECT column_name FROM information_schema.columns WHERE table_name=$1',[t])).rows.map(r=>r.column_name);
   const cols=src.length?Object.keys(src[0]).filter(k=>tcols.includes(k)):[];
   for(const r of src){
    await c.query(`INSERT INTO ${t}(${cols.join(',')}) VALUES(${cols.map((_,i)=>'$'+(i+1)).join(',')})`,cols.map(k=>r[k]===undefined?null:r[k]));
   }
   if(tcols.includes('id'))await c.query(`SELECT setval(pg_get_serial_sequence('${t}','id'),COALESCE((SELECT max(id) FROM ${t}),0)+1,false)`);
   const dst=+(await c.query(`SELECT count(*) n FROM ${t}`)).rows[0].n;
   res.push({tabel:t,sqlite:src.length,postgres:dst,status:src.length===dst?'OK':'BEDA'});
  }
  console.table(res);
  if(res.some(r=>r.status!=='OK'))throw new Error('Jumlah baris tidak sama, dibatalkan (ROLLBACK).');
  const bad=(await c.query(`SELECT 'verifications.report_id' k,count(*) n FROM verifications v LEFT JOIN reports r ON r.id=v.report_id WHERE r.id IS NULL
   UNION ALL SELECT 'observations.location_id',count(*) FROM observations o LEFT JOIN locations l ON l.id=o.location_id WHERE l.id IS NULL`)).rows.filter(r=>+r.n);
  if(bad.length)throw new Error('Ada relasi yatim: '+JSON.stringify(bad));
  if(DRY){await c.query('ROLLBACK');console.log('\nDRY-RUN selesai: semua pemeriksaan lolos, tidak ada data disimpan.')}
  else{await c.query('COMMIT');console.log('\nMigrasi SELESAI dan di-commit. data.db tidak diubah (simpan sebagai arsip sampai Anda yakin).')}
 }catch(e){try{await c.query('ROLLBACK')}catch(_){}console.error('\nMIGRASI GAGAL (di-rollback, PostgreSQL tidak berubah, data.db aman):',e.message);process.exitCode=1}
 finally{c.release();lite.close();await close()}
})();
