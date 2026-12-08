// Skor 1-5 (ASUMSI AWAL prototipe, harus divalidasi dengan data penelitian)
// Rumus IK, skor, dan klasifikasi TIDAK diubah; hanya akses database yang kini async (PostgreSQL).
const {get,run}=require('./db');
const VERSION='v1';
const DEF={v:0.4,q:0.3,a:0.3,hotMin:3,hotIK:3.41,autoMin:2,autoJam:3}; // autoMin = laporan terverifikasi minimum, autoJam = jendela waktu (jam) titik macet otomatis
async function settings(){const r=await get("SELECT value FROM settings WHERE key='cfg'");return Object.assign({},DEF,r?JSON.parse(r.value):{})}
async function save(c){await run("INSERT INTO settings(key,value) VALUES('cfg',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",JSON.stringify(c))}
const sv=s=>s>=40?1:s>=30?2:s>=20?3:s>=10?4:5;       // km/jam
const sq=v=>v<500?1:v<1000?2:v<1500?3:v<2000?4:5;    // kendaraan/jam
const sa=a=>a<50?1:a<100?2:a<200?3:a<400?4:5;        // meter
const klas=i=>i<=1.8?'Lancar':i<=2.6?'Ramai':i<=3.4?'Padat':i<=4.2?'Macet':'Sangat Macet';
async function hitung(speed,vol,queue){const c=await settings(),a=sv(speed),b=sq(vol),d=sa(queue);
 const ik=Math.round((c.v*a+c.q*b+c.a*d)*100)/100;
 return {sv:a,sq:b,sa:d,ik,klas:klas(ik),weights:JSON.stringify({v:c.v,q:c.q,a:c.a}),version:VERSION}}
module.exports={settings,save,hitung,klas,DEF};
