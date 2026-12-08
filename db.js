// Koneksi PostgreSQL (node-postgres). Konfigurasi lewat environment variable / file .env (lihat .env.example).
require('dotenv').config({quiet:true});
const fs=require('fs'),path=require('path'),{Pool,types}=require('pg');
// Samakan tipe hasil dengan perilaku SQLite lama agar view EJS & JSON API tidak berubah:
types.setTypeParser(20,v=>parseInt(v,10));   // bigint (count/sum) -> number, bukan string
types.setTypeParser(1700,v=>parseFloat(v));  // numeric (round/avg) -> number
types.setTypeParser(1114,v=>v);              // timestamp -> string 'YYYY-MM-DD HH:MM:SS' (UTC)
types.setTypeParser(1082,v=>v);              // date -> string 'YYYY-MM-DD'
const cfg=process.env.DATABASE_URL?{connectionString:process.env.DATABASE_URL}:{host:process.env.PGHOST||'localhost',port:+(process.env.PGPORT||5432),user:process.env.PGUSER||'postgres',password:process.env.PGPASSWORD,database:process.env.PGDATABASE||'lampung_traffic'};
if(process.env.PGSSL==='true'||process.env.PGSSL==='1')cfg.ssl={rejectUnauthorized:false};
const pool=new Pool({...cfg,max:+(process.env.PGPOOL_MAX||10)});
pool.on('error',e=>console.error('Koneksi PostgreSQL idle error:',e.message));
// Query ditulis dengan placeholder "?" (gaya lama) lalu diubah ke $1,$2,... milik PostgreSQL.
const pg=s=>{let i=0;return s.replace(/\?/g,()=>'$'+(++i))};
const all=async(s,...p)=>(await pool.query(pg(s),p)).rows,get=async(s,...p)=>(await all(s,...p))[0],run=async(s,...p)=>{const r=await pool.query(pg(s),p);return {changes:r.rowCount}};
// Transaksi: tx(async t=>{await t.run(...);await t.get(...)}) -> COMMIT otomatis, ROLLBACK bila error.
async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');const r=await fn({run:async(s,...p)=>({changes:(await c.query(pg(s),p)).rowCount}),all:async(s,...p)=>(await c.query(pg(s),p)).rows,query:(s,p)=>c.query(s,p)});await c.query('COMMIT');return r}catch(e){try{await c.query('ROLLBACK')}catch(_){}throw e}finally{c.release()}}
const schemaSQL=()=>fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8');
const init=()=>pool.query(schemaSQL());
const close=()=>pool.end();
module.exports={pool,all,get,run,tx,init,close,schemaSQL};
