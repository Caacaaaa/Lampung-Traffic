const bcrypt=require('bcryptjs');const {init,get,run,close}=require('./db');
(async()=>{await init();
if(!await get('SELECT 1 x FROM users LIMIT 1')){
 await run("INSERT INTO users(name,username,password,role) VALUES('Administrator','admin',?,'admin')",bcrypt.hashSync('admin123',10));
 await run("INSERT INTO users(name,username,password,role) VALUES('Petugas Lapangan','petugas',?,'petugas')",bcrypt.hashSync('petugas123',10));
 // Lokasi awal: koordinat perkiraan, sesuaikan dengan titik penelitian yang sebenarnya (menu Lokasi)
 for(const l of [['Tugu Adipura','Pusat Kota',-5.4308,105.2619],['Simpang Kimaja','Pusat Kota',-5.4290,105.2610],['Pasar Bambu Kuning','Pusat Kota',-5.4349,105.2610],['Simpang Way Halim','Timur',-5.3994,105.2795]])
  await run('INSERT INTO locations(name,cluster,lat,lng,demo) VALUES(?,?,?,?,0)',...l);
 console.log('Seed selesai: admin/admin123 dan petugas/petugas123 (GANTI setelah login).')}else console.log('Data sudah ada, seed dilewati.');
await close()})().catch(e=>{console.error('Seed gagal:',e.message);process.exit(1)});
