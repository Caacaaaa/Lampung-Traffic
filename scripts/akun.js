#!/usr/bin/env node
// Lihat daftar akun, atau reset password:
//   npm run akun                         -> tampilkan username & peran
//   npm run akun -- admin PasswordBaru1  -> setel password baru (min. 8 karakter)
const bcrypt=require('bcryptjs');const {all,get,run,close}=require('../db');
const [,,user,pass]=process.argv;
(async()=>{
 if(!user){console.table(await all('SELECT id,name,username,role,created_at FROM users ORDER BY id'));console.log('Password disimpan terenkripsi (bcrypt) sehingga tidak bisa dilihat. Untuk mengganti:\n  npm run akun -- <username> <passwordBaru>');return}
 if(!pass||pass.length<8){console.log('Password baru minimal 8 karakter.');process.exitCode=1;return}
 const u=await get('SELECT id FROM users WHERE username=?',user);
 if(!u){console.log('Username "'+user+'" tidak ditemukan. Daftar akun:');console.table(await all('SELECT username,role FROM users'));process.exitCode=1;return}
 await run('UPDATE users SET password=? WHERE id=?',bcrypt.hashSync(pass,10),u.id);console.log('Password untuk "'+user+'" berhasil diganti.')
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(close);
