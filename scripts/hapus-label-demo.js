// Menghapus tulisan "(DEMO)" dari nama lokasi di database yang dipakai aplikasi (sesuai .env).
// Jalankan dari folder proyek:  node scripts/hapus-label-demo.js
const {init,get,all,run,close}=require('../db');
(async()=>{
 await init();
 const db=await get('SELECT current_database() d');
 console.log('Database yang dipakai:',db.d);
 const sebelum=await all("SELECT id,name FROM locations WHERE name ILIKE '%(DEMO)%' OR demo=1 ORDER BY id");
 if(!sebelum.length){console.log('Tidak ada lokasi berlabel DEMO. Tidak ada yang diubah.')}
 else{
  console.log('Akan dibersihkan:');sebelum.forEach(l=>console.log('  #'+l.id,l.name));
  await run("UPDATE locations SET name=TRIM(REGEXP_REPLACE(name,'\\s*\\(DEMO\\)','','gi')),demo=0 WHERE name ILIKE '%(DEMO)%' OR demo=1");
 }
 console.log('\nDaftar lokasi sekarang:');
 (await all('SELECT id,name,cluster,demo FROM locations ORDER BY id')).forEach(l=>console.log('  #'+l.id,l.name,'|',l.cluster||'-','| demo='+l.demo));
 await close();
})().catch(e=>{console.error('Gagal:',e.message);process.exit(1)});
