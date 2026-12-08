require('dotenv').config({quiet:true});
const express=require('express'),session=require('express-session'),bcrypt=require('bcryptjs'),multer=require('multer'),crypto=require('crypto'),path=require('path');
const {all,get,run,tx,init}=require('./db'),A=require('./analysis');
const app=express();
// Express 4 tidak menangkap error dari handler async; bungkus otomatis supaya masuk ke error handler di bawah.
['get','post'].forEach(m=>{const o=app[m].bind(app);app[m]=(...a)=>a.length<2?o(...a):o(a[0],...a.slice(1).map(h=>h.constructor.name==='AsyncFunction'?(q,s,n)=>h(q,s,n).catch(n):h))});
app.set('view engine','ejs');app.set('views',path.join(__dirname,'views'));
app.use(express.urlencoded({extended:true}));app.use(express.static(path.join(__dirname,'public')));
if(process.env.TRUST_PROXY)app.set('trust proxy',isNaN(+process.env.TRUST_PROXY)?process.env.TRUST_PROXY:+process.env.TRUST_PROXY); // wajib bila di belakang Nginx/Railway/Render, agar req.ip & cookie secure benar
if(!process.env.SECRET||/^ganti-dengan/.test(process.env.SECRET))console.warn('PERINGATAN: SECRET belum diisi string acak panjang di .env. Jangan dipakai publik dengan nilai ini.');
app.use(session({secret:process.env.SECRET||crypto.randomBytes(16).toString('hex'),resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:process.env.COOKIE_SECURE==='true',maxAge:8*3600e3}}));
const LEVELS=['Lancar','Ramai','Padat','Macet','Sangat Macet'];
const FACTORS=['Persimpangan / lampu lalu lintas','Volume kendaraan tinggi','Parkir liar','Penyempitan jalan','Aktivitas pasar / pinggir jalan','Kecelakaan / gangguan','Genangan / cuaca'];
const REC={'Persimpangan / lampu lalu lintas':'Evaluasi pengaturan fase lampu lalu lintas','Volume kendaraan tinggi':'Pengelolaan arus kendaraan dan rekayasa lalu lintas','Parkir liar':'Pengawasan dan penertiban parkir liar','Penyempitan jalan':'Evaluasi hambatan dan penyempitan badan jalan','Aktivitas pasar / pinggir jalan':'Penataan aktivitas pinggir jalan','Kecelakaan / gangguan':'Evaluasi rambu dan keselamatan','Genangan / cuaca':'Perbaikan drainase dan jalan'};
const hit={};const limit=(k,n,ms)=>{const t=Date.now();hit[k]=(hit[k]||[]).filter(x=>t-x<ms);if(hit[k].length>=n)return false;hit[k].push(t);return true};
setInterval(()=>{const t=Date.now();for(const k in hit){hit[k]=hit[k].filter(x=>t-x<3600e3);if(!hit[k].length)delete hit[k]}},600e3).unref(); // bersihkan memori rate-limit
const log=(req,a)=>run('INSERT INTO logs(who,action) VALUES(?,?)',req.session.user?req.session.user.username:'publik',a);
const ID=v=>{v=+v;return Number.isInteger(v)&&v>0&&v<2147483647?v:0};   // id valid untuk kolom INTEGER (0 = tidak ada baris)
const D=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'');                              // filter tanggal YYYY-MM-DD
const uniq=e=>e&&e.code==='23505',fk=e=>e&&e.code==='23503';               // kode error PostgreSQL: unique / foreign key
app.use((req,res,next)=>{res.locals.user=req.session.user||null;res.locals.LEVELS=LEVELS;res.locals.FACTORS=FACTORS;res.locals.msg=req.session.msg;delete req.session.msg;res.locals.path=req.path;res.locals.wib=t=>{if(!t)return '';const d=new Date(String(t).replace(' ','T')+'Z');return isNaN(d)?t:new Date(d.getTime()+WIB_MS).toISOString().slice(0,19).replace('T',' ')};next()});
const need=(...r)=>(req,res,n)=>req.session.user&&r.includes(req.session.user.role)?n():res.redirect('/login');
const flash=(req,m)=>req.session.msg=m;
const up=multer({storage:multer.diskStorage({destination:path.join(__dirname,'public/uploads'),filename:(q,f,cb)=>cb(null,Date.now()+'-'+crypto.randomBytes(4).toString('hex')+path.extname(f.originalname).toLowerCase())}),limits:{fileSize:3*1024*1024},fileFilter:(q,f,cb)=>cb(null,/^image\/(jpeg|png)$/.test(f.mimetype))});
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
// ---------- Waktu & wilayah ----------
const fs=require('fs');fs.mkdirSync(path.join(__dirname,'public','uploads'),{recursive:true});  // pastikan folder foto ada
const WIB_MS=7*3600e3;                                                   // WIB = UTC+7 (database menyimpan UTC)
const todayWIB=()=>new Date(Date.now()+WIB_MS).toISOString().slice(0,10); // tanggal hari ini (WIB) 'YYYY-MM-DD'
const dWIB=c=>`((${c}+interval '7 hours')::date)`;                        // tanggal WIB dari kolom timestamp UTC
// Batas administrasi resmi Kota Bandar Lampung (BIG 2026, disederhanakan ~20 m) untuk validasi lokasi laporan
let KOTA=null;try{KOTA=JSON.parse(fs.readFileSync(path.join(__dirname,'public','bandar-lampung.geojson'),'utf8')).geometry.coordinates}catch(e){console.warn('PERINGATAN: public/bandar-lampung.geojson tidak terbaca; validasi lokasi memakai kotak kasar.')}
const inRing=(x,y,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const xi=r[i][0],yi=r[i][1],xj=r[j][0],yj=r[j][1];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c};
const inKota=(lat,lng)=>KOTA?KOTA.some(p=>inRing(lng,lat,p[0])&&!p.slice(1).some(h=>inRing(lng,lat,h))):(lat>=-5.6&&lat<=-5.25&&lng>=105.15&&lng<=105.4);
// Pencarian jalan: abaikan awalan "Jl."/"Jalan", escape karakter LIKE
const jalanRaw=s=>String(s||'').replace(/^\s*(jl\.?|jalan)\s+/i,'').trim().slice(0,80);
const likeEsc=s=>s.replace(/[\\%_]/g,'\\$&');
// Kode laporan 6 digit (mudah diketik & diingat)
async function kodeUnik(){for(let i=0;i<20;i++){const c=String(crypto.randomInt(100000,1000000));if(!await get('SELECT 1 x FROM reports WHERE code=?',c))return c}throw new Error('Gagal membuat kode laporan')}
async function migrasiKode(){const old=await all("SELECT id FROM reports WHERE code IS NULL OR code !~ '^[0-9]{6}$'");for(const o of old)await run('UPDATE reports SET code=? WHERE id=?',await kodeUnik(),o.id);if(old.length)console.log('Kode '+old.length+' laporan lama diubah ke format 6 digit.')}


// ---------- TITIK MACET OTOMATIS ----------
// "Sinyal macet" = observasi petugas ber-IK >= batas rawan, atau laporan TERVERIFIKASI berlevel Macet/Sangat Macet.
// Sinyal yang berdekatan (<= 200 m) digabung. Satu observasi petugas sudah cukup; bila hanya laporan warga, dibutuhkan >= autoMin laporan.
// Hasilnya tampil otomatis di peta (merah) tanpa persetujuan admin; untuk hari ini hanya sinyal dalam autoJam jam terakhir, sehingga hilang sendiri saat macet reda.
const jarakM=(a,b)=>{const R=6371000,r=x=>x*Math.PI/180,dLa=r(b.lat-a.lat),dLn=r(b.lng-a.lng),h=Math.sin(dLa/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLn/2)**2;return 2*R*Math.asin(Math.sqrt(h))};
async function macetOtomatis(from,to,recent){const c=await A.settings(),jam=Math.max(1,Math.ceil(c.autoJam||3)),sig=[];
 const w1=recent?" AND created_at >= (now() AT TIME ZONE 'UTC') - (?::int * interval '1 hour')":'',w2=recent?" AND o.created_at >= (now() AT TIME ZONE 'UTC') - (?::int * interval '1 hour')":'';
 (await all(`SELECT street,lat,lng,level,created_at FROM reports WHERE status='Terverifikasi' AND level IN ('Macet','Sangat Macet') AND ${dWIB('created_at')}>=?::date AND ${dWIB('created_at')}<=?::date${w1}`,from,to,...(recent?[jam]:[]))).forEach(r=>sig.push({lat:r.lat,lng:r.lng,name:r.street,lv:r.level,t:r.created_at,o:0}));
 (await all(`SELECT l.name,l.lat,l.lng,o.klas,o.created_at FROM observations o JOIN locations l ON l.id=o.location_id WHERE o.ik>=? AND ${dWIB('o.created_at')}>=?::date AND ${dWIB('o.created_at')}<=?::date${w2}`,c.hotIK,from,to,...(recent?[jam]:[]))).forEach(r=>sig.push({lat:r.lat,lng:r.lng,name:r.name,lv:r.klas,t:r.created_at,o:1}));
 sig.sort((a,b)=>String(a.t).localeCompare(String(b.t)));
 const cl=[];sig.forEach(x=>{let k=cl.find(g=>jarakM(g,x)<=200);if(!k){k={lat:x.lat,lng:x.lng,it:[]};cl.push(k)}k.it.push(x);k.lat=k.it.reduce((s,y)=>s+y.lat,0)/k.it.length;k.lng=k.it.reduce((s,y)=>s+y.lng,0)/k.it.length});
 return cl.filter(g=>g.it.some(x=>x.o)||g.it.length>=Math.max(1,c.autoMin||2)).map(g=>{const cnt={};g.it.forEach(x=>cnt[x.name]=(cnt[x.name]||0)+1);const nm=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0],nl=g.it.filter(x=>!x.o).length,no=g.it.length-nl;
  return {t:'macet',lat:g.lat,lng:g.lng,title:nm,level:g.it.some(x=>x.lv==='Sangat Macet')?'Sangat Macet':'Macet',info:`Terdeteksi otomatis: ${nl} laporan terverifikasi, ${no} observasi petugas`+(recent?` (${jam} jam terakhir)`:''),date:g.it[g.it.length-1].t}})}

// ---------- HALAMAN PUBLIK ----------
app.get('/',async(req,res)=>{const c=async(s,...p)=>(await get(s,...p)).n;
 res.render('home',{s:{total:await c('SELECT count(*) n FROM reports'),ver:await c("SELECT count(*) n FROM reports WHERE status='Terverifikasi'"),obs:await c('SELECT count(*) n FROM observations'),raw:(await hotspots(true)).length},last:await get('SELECT klas,created_at FROM observations ORDER BY id DESC LIMIT 1')})});
app.get('/peta',(req,res)=>res.render('peta',{today:todayWIB()}));
app.get('/lapor',(req,res)=>res.render('lapor',{err:null,f:{}}));
app.post('/lapor',up.single('foto'),async(req,res)=>{const b=req.body,lat=parseFloat(b.lat),lng=parseFloat(b.lng);let err=null;
 if(!limit('lapor'+req.ip,5,3600e3))err='Terlalu banyak laporan. Coba lagi nanti.';
 else if(!b.street||b.street.trim().length<3)err='Nama jalan wajib diisi.';
 else if(isNaN(lat)||isNaN(lng))err='Lokasi belum dipilih (GPS atau klik peta).';
 else if(!inKota(lat,lng))err='Lokasi di luar wilayah Kota Bandar Lampung. Laporan hanya dapat dikirim untuk lokasi di dalam batas kota.';
 else if(!LEVELS.includes(b.level))err='Pilih tingkat kemacetan.';
 else if(!FACTORS.includes(b.factor))err='Pilih faktor penyebab.';
 if(err){if(req.file)fs.unlink(req.file.path,()=>{});return res.render('lapor',{err,f:b})}  // hapus foto yatim bila laporan ditolak
 let code;for(let k=0;k<8;k++){code=String(crypto.randomInt(100000,1000000));
  try{await run('INSERT INTO reports(code,reporter,street,lat,lng,level,factor,description,photo) VALUES(?,?,?,?,?,?,?,?,?)',code,(b.reporter||'').trim().slice(0,80),b.street.trim().slice(0,120),lat,lng,b.level,b.factor,(b.description||'').slice(0,500),req.file?req.file.filename:null);break}
  catch(e){if(!uniq(e)||k===7)throw e}}   // kode bentrok -> coba kode lain
 await log(req,'Laporan baru '+code);res.render('lapor_ok',{code})});
// Cek status cukup dengan kode 6 digit. Dibatasi 10 percobaan / 10 menit / IP agar tidak bisa ditebak massal.
async function cekStatus(req,res,input){const kode=String(input||'').replace(/\D/g,'').slice(0,6);
 if(!limit('st'+req.ip,10,600e3))return res.render('status',{r:null,tried:true,lim:true,v:[],kode});
 const r=kode.length===6?await get('SELECT * FROM reports WHERE code=?',kode):null;
 res.render('status',{r:r||null,tried:true,lim:false,kode,v:r?await all('SELECT decision,note,created_at FROM verifications WHERE report_id=? ORDER BY id',r.id):[]})}
app.get('/status',async(req,res)=>req.query.kode?cekStatus(req,res,req.query.kode):res.render('status',{r:null,tried:false,lim:false,v:[],kode:''}));
app.post('/status',async(req,res)=>cekStatus(req,res,req.body.kode))
  ;
app.get('/statistik',(req,res)=>res.render('statistik'));
async function hotspots(onlyPub){const c=await A.settings();
 // PostgreSQL: alias tidak boleh dipakai di HAVING/ORDER BY ekspresi, boolean di-cast ke int untuk sum()
 const rows=await all(`SELECT l.id,l.name,l.cluster,l.lat,l.lng,l.published,count(o.id) n,avg(o.ik) ik,sum((o.ik>=?)::int) k,avg(o.speed) sp,avg(o.volume) vo,avg(o.queue) q FROM locations l JOIN observations o ON o.location_id=l.id GROUP BY l.id HAVING count(o.id)>=? AND avg(o.ik)>=? ORDER BY avg(o.ik) DESC`,c.hotIK,Math.ceil(c.hotMin),c.hotIK);
 const out=await Promise.all(rows.map(async r=>{const f={};(await all('SELECT factors FROM observations WHERE location_id=?',r.id)).forEach(o=>(o.factors||'').split('|').filter(Boolean).forEach(x=>f[x]=(f[x]||0)+1));
  const top=Object.entries(f).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);return {...r,ik:+r.ik.toFixed(2),klas:A.klas(r.ik),top,rec:top.slice(0,2).map(x=>REC[x]),prio:r.ik>=4.21?'Tinggi':r.ik>=3.8?'Sedang':'Normal'}}));
 return out.filter(r=>!onlyPub||r.published)}
app.get('/titik-rawan',async(req,res)=>res.render('rawan',{h:await hotspots(true)}));
app.get('/rekomendasi',async(req,res)=>res.render('rekomendasi',{h:await hotspots(true)}));
app.get('/tentang',async(req,res)=>res.render('tentang',{c:await A.settings()}));

// ---------- API ----------
app.get('/api/markers',async(req,res)=>{const q=req.query,staff=!!req.session.user,out=[],today=todayWIB();
 // Peta PUBLIK = data hari berjalan (WIB) saja: titik hari kemarin otomatis hilang. Petugas boleh melihat riwayat, tetapi tidak melewati hari ini.
 let from=staff&&D(q.from)?q.from:today,to=staff&&D(q.to)?q.to:today;
 if(from>today)from=today;if(to>today)to=today;if(from>to)[from,to]=[to,from];
 const raw=jalanRaw(q.street),st=likeEsc(raw),src=q.source||'';
 if(!src||src==='laporan'){let s=`SELECT * FROM reports WHERE ${dWIB('created_at')}>=?::date AND ${dWIB('created_at')}<=?::date`,p=[from,to];
  if(!staff){s+=" AND status='Terverifikasi'"}else if(q.status){s+=' AND status=?';p.push(q.status)}
  if(q.level){s+=' AND level=?';p.push(q.level)}if(st){s+=' AND street ILIKE ?';p.push('%'+st+'%')}
  (await all(s,...p)).forEach(r=>out.push({t:'laporan',lat:r.lat,lng:r.lng,title:r.street,level:r.level,info:r.factor+' ('+r.status+')',date:r.created_at}))}
 if(!src||src==='observasi'){let s=`SELECT o.*,l.name,l.lat,l.lng FROM observations o JOIN locations l ON l.id=o.location_id WHERE ${dWIB('o.created_at')}>=?::date AND ${dWIB('o.created_at')}<=?::date`,p=[from,to];
  if(q.level){s+=' AND o.klas=?';p.push(q.level)}if(st){s+=' AND l.name ILIKE ?';p.push('%'+st+'%')}
  (await all(s,...p)).forEach(o=>out.push({t:'observasi',lat:o.lat,lng:o.lng,title:o.name,level:o.klas,info:`IK ${o.ik} | ${o.speed} km/j | ${o.volume} kend/j | antrean ${o.queue} m`,date:o.created_at}))}
 // Titik macet otomatis (merah): hanya sinyal yang masih baru (autoJam jam terakhir) bila melihat hari ini.
 if(!src||src==='macet'){const rc=from===today&&to===today;(await macetOtomatis(from,to,rc)).filter(h=>(!raw||h.title.toLowerCase().includes(raw.toLowerCase()))&&(!q.level||h.level===q.level)).forEach(h=>out.push(h))}
 // Titik rawan yang sudah dipublikasikan adalah hasil analisis banyak hari (bukan kejadian harian), jadi SELALU tampil, tidak ikut hilang per hari.
 if(!src||src==='rawan')(await hotspots(true)).filter(h=>(!raw||h.name.toLowerCase().includes(raw.toLowerCase()))&&(!q.level||h.klas===q.level)).forEach(h=>out.push({t:'rawan',lat:h.lat,lng:h.lng,title:h.name,level:h.klas,info:`Titik rawan, IK rata-rata ${h.ik} dari ${h.n} observasi`,date:''}));
 res.set('X-Tanggal',today).json(out)});
// Daftar nama jalan/lokasi untuk kolom pencarian (publik: hanya dari laporan terverifikasi & lokasi yang punya observasi)
app.get('/api/streets',async(req,res)=>{const staff=!!req.session.user;
 const a=await all(`SELECT DISTINCT trim(street) n FROM reports WHERE street IS NOT NULL ${staff?'':"AND status='Terverifikasi'"}`);
 const b=await all('SELECT DISTINCT l.name n FROM locations l JOIN observations o ON o.location_id=l.id');
 const seen=new Set(),list=[];[...a,...b].forEach(x=>{const n=(x.n||'').trim(),k=n.toLowerCase();if(n&&!seen.has(k)){seen.add(k);list.push(n)}});
 res.json(list.sort((x,y)=>x.localeCompare(y,'id')).slice(0,400))});
app.get('/api/stats',async(req,res)=>{const q=req.query;let w='WHERE 1=1',p=[];const tdy=todayWIB();let f0=D(q.from)?q.from:null,t0=D(q.to)?q.to:null;if(f0&&f0>tdy)f0=tdy;if(t0&&t0>tdy)t0=tdy;
 if(f0){w+=` AND ${dWIB('created_at')}>=?::date`;p.push(f0)}if(t0){w+=` AND ${dWIB('created_at')}<=?::date`;p.push(t0)}
 let ow=w.replace(/created_at/g,'o.created_at'),op=[...p];if(q.cluster){ow+=' AND l.cluster=?';op.push(q.cluster)}
 res.json({trend:await all(`SELECT ${dWIB('created_at')} d,count(*) n FROM reports ${w} GROUP BY ${dWIB('created_at')} ORDER BY ${dWIB('created_at')}`,...p),status:await all(`SELECT status s,count(*) n FROM reports ${w} GROUP BY status`,...p),
  klas:await all(`SELECT o.klas s,count(*) n FROM observations o JOIN locations l ON l.id=o.location_id ${ow} GROUP BY o.klas`,...op),
  loc:await all(`SELECT l.name,round(avg(o.speed)::numeric,1) sp,round(avg(o.volume)::numeric) vo,round(avg(o.queue)::numeric) q,round(avg(o.ik)::numeric,2) ik FROM observations o JOIN locations l ON l.id=o.location_id ${ow} GROUP BY l.id ORDER BY round(avg(o.ik)::numeric,2) DESC LIMIT 10`,...op),
  clusters:await all('SELECT DISTINCT cluster c FROM locations WHERE cluster IS NOT NULL')})});

// ---------- LOGIN ----------
app.get('/login',(req,res)=>res.render('login',{err:null}));
app.post('/login',async(req,res)=>{if(!limit('login'+req.ip,10,900e3))return res.render('login',{err:'Terlalu banyak percobaan. Tunggu 15 menit.'});
 const u=await get('SELECT * FROM users WHERE username=?',(req.body.username||'').trim());
 if(!u||!bcrypt.compareSync(req.body.password||'',u.password))return res.render('login',{err:'Username atau password salah.'});
 req.session.user={id:u.id,name:u.name,username:u.username,role:u.role};await log(req,'Login');res.redirect('/panel')});
app.get('/logout',(req,res)=>req.session.destroy(()=>res.redirect('/')));

// ---------- PANEL ----------
const P=need('admin','petugas'),ADM=need('admin');
app.get('/panel',P,async(req,res)=>{const c=async s=>(await get(s)).n;
 res.render('p_dash',{s:{menunggu:await c("SELECT count(*) n FROM reports WHERE status='Menunggu Verifikasi'"),ver:await c("SELECT count(*) n FROM reports WHERE status='Terverifikasi'"),tolak:await c("SELECT count(*) n FROM reports WHERE status='Ditolak'"),obs:await c('SELECT count(*) n FROM observations'),loc:await c('SELECT count(*) n FROM locations')},logs:await all('SELECT * FROM logs ORDER BY id DESC LIMIT 10'),h:await hotspots(false)})});
app.get('/panel/laporan',P,async(req,res)=>{const q=req.query;let s='SELECT * FROM reports WHERE 1=1',p=[];
 if(q.status){s+=' AND status=?';p.push(q.status)}if(q.q){s+=' AND (street ILIKE ? OR code ILIKE ?)';p.push('%'+q.q+'%','%'+q.q+'%')}
 res.render('p_laporan',{rows:await all(s+' ORDER BY id DESC LIMIT 200',...p),q})});
app.get('/panel/laporan/:id',P,async(req,res)=>{const r=await get('SELECT * FROM reports WHERE id=?',ID(req.params.id));if(!r)return res.redirect('/panel/laporan');
 res.render('p_detail',{r,v:await all('SELECT v.*,u.name FROM verifications v JOIN users u ON u.id=v.user_id WHERE report_id=? ORDER BY v.id',r.id)})});
app.post('/panel/laporan/:id',P,async(req,res)=>{const r=await get('SELECT * FROM reports WHERE id=?',ID(req.params.id)),b=req.body;
 if(!r||r.status!=='Menunggu Verifikasi'){flash(req,'Hanya laporan yang menunggu verifikasi yang dapat diproses.');return res.redirect('/panel/laporan')}
 const ok=b.aksi==='verifikasi';if(!ok&&!(b.catatan||'').trim()){flash(req,'Alasan penolakan wajib diisi.');return res.redirect('/panel/laporan/'+r.id)}
 const st=ok?'Terverifikasi':'Ditolak';
 await tx(async t=>{await t.run('UPDATE reports SET status=?,note=? WHERE id=?',st,b.catatan||null,r.id);await t.run('INSERT INTO verifications(report_id,user_id,decision,note) VALUES(?,?,?,?)',r.id,req.session.user.id,st,b.catatan||null)});
 await log(req,st+' '+r.code);flash(req,'Laporan '+r.code+' '+st.toLowerCase()+'.');res.redirect('/panel/laporan')});
app.get('/panel/observasi',P,async(req,res)=>res.render('p_obs',{locs:await all('SELECT * FROM locations ORDER BY name'),rows:await all('SELECT o.*,l.name,u.name petugas FROM observations o JOIN locations l ON l.id=o.location_id JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 100'),prev:null}));
app.post('/panel/observasi',P,async(req,res)=>{const b=req.body,sp=parseFloat(b.speed),vo=parseFloat(b.volume),qu=parseFloat(b.queue),loc=await get('SELECT id FROM locations WHERE id=?',ID(b.location_id));
 if(!loc||[sp,vo,qu].some(x=>isNaN(x)||x<0)||sp>150){flash(req,'Data tidak valid. Periksa lokasi, kecepatan, volume, dan antrean.');return res.redirect('/panel/observasi')}
 const f=[].concat(b.factors||[]).filter(x=>FACTORS.includes(x)).join('|'),h=await A.hitung(sp,vo,qu);
 await run('INSERT INTO observations(location_id,user_id,speed,volume,queue,factors,sv,sq,sa,ik,klas,weights,version) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',loc.id,req.session.user.id,sp,vo,qu,f,h.sv,h.sq,h.sa,h.ik,h.klas,h.weights,h.version);
 await log(req,'Observasi lokasi #'+loc.id);flash(req,`Observasi tersimpan. Indeks Kemacetan = ${h.ik} (${h.klas}).`);res.redirect('/panel/observasi')});
app.post('/panel/observasi/:id/hapus',ADM,async(req,res)=>{await run('DELETE FROM observations WHERE id=?',ID(req.params.id));await log(req,'Hapus observasi');res.redirect('/panel/observasi')});
app.get('/panel/lokasi',ADM,async(req,res)=>res.render('p_lokasi',{rows:await all('SELECT * FROM locations ORDER BY name')}));
app.post('/panel/lokasi',ADM,async(req,res)=>{const b=req.body,lat=parseFloat(b.lat),lng=parseFloat(b.lng);
 if(!b.name||isNaN(lat)||isNaN(lng)||lat<-90||lat>90||lng<-180||lng>180){flash(req,'Data lokasi tidak valid.');return res.redirect('/panel/lokasi')}
 await run('INSERT INTO locations(name,cluster,lat,lng) VALUES(?,?,?,?)',b.name.trim(),(b.cluster||'').trim()||null,lat,lng);await log(req,'Tambah lokasi '+b.name);flash(req,'Lokasi ditambahkan.');res.redirect('/panel/lokasi')});
app.post('/panel/lokasi/:id/hapus',ADM,async(req,res)=>{try{await run('DELETE FROM locations WHERE id=?',ID(req.params.id));flash(req,'Lokasi dihapus.')}catch(e){if(!fk(e))throw e;flash(req,'Lokasi tidak dapat dihapus karena sudah punya observasi.')}res.redirect('/panel/lokasi')});
app.get('/panel/petugas',ADM,async(req,res)=>res.render('p_petugas',{rows:await all('SELECT id,name,username,role,created_at FROM users ORDER BY id')}));
app.post('/panel/petugas',ADM,async(req,res)=>{const b=req.body;
 if(!b.name||!/^[a-z0-9_.]{3,30}$/i.test(b.username||'')||(b.password||'').length<8){flash(req,'Data tidak valid (username 3-30 karakter, password min. 8).');return res.redirect('/panel/petugas')}
 try{await run('INSERT INTO users(name,username,password,role) VALUES(?,?,?,?)',b.name.trim(),b.username.trim(),bcrypt.hashSync(b.password,10),b.role==='admin'?'admin':'petugas');flash(req,'Akun dibuat.')}catch(e){if(!uniq(e))throw e;flash(req,'Username sudah dipakai.')}res.redirect('/panel/petugas')});
app.post('/panel/petugas/:id/hapus',ADM,async(req,res)=>{if(+req.params.id===req.session.user.id){flash(req,'Tidak dapat menghapus akun sendiri.')}else try{await run('DELETE FROM users WHERE id=?',ID(req.params.id));flash(req,'Akun dihapus.')}catch(e){if(!fk(e))throw e;flash(req,'Akun sudah punya riwayat, tidak dapat dihapus.')}res.redirect('/panel/petugas')});
app.get('/panel/analisis',ADM,async(req,res)=>res.render('p_analisis',{c:await A.settings(),h:await hotspots(false)}));
app.post('/panel/analisis',ADM,async(req,res)=>{const v=+req.body.v,q=+req.body.q,a=+req.body.a;
 if([v,q,a].some(x=>isNaN(x)||x<0)||Math.abs(v+q+a-1)>0.001){flash(req,'Jumlah bobot harus tepat 1,0.');return res.redirect('/panel/analisis')}
 await A.save({v,q,a,hotMin:Math.max(1,+req.body.hotMin||3),hotIK:+req.body.hotIK||3.41,autoMin:Math.max(1,Math.round(+req.body.autoMin||2)),autoJam:Math.min(24,Math.max(1,+req.body.autoJam||3))});await log(req,'Ubah pengaturan analisis');flash(req,'Pengaturan disimpan. Hasil analisis lama tidak berubah (snapshot bobot).');res.redirect('/panel/analisis')});
app.post('/panel/rawan/:id',ADM,async(req,res)=>{await run('UPDATE locations SET published=? WHERE id=?',req.body.pub==='1'?1:0,ID(req.params.id));await log(req,'Publikasi titik rawan #'+req.params.id);res.redirect('/panel/analisis')});
const csv=(rows)=>'\uFEFF'+(rows.length?[Object.keys(rows[0]).join(';'),...rows.map(r=>Object.values(r).map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';'))].join('\r\n'):'kosong');
app.get('/panel/export/:t',ADM,async(req,res)=>{const rows=req.params.t==='laporan'?await all('SELECT code,street,lat,lng,level,factor,status,created_at FROM reports'):await all('SELECT l.name lokasi,o.speed,o.volume,o.queue,o.ik,o.klas,o.factors,o.created_at FROM observations o JOIN locations l ON l.id=o.location_id');
 res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename=${req.params.t==='laporan'?'laporan':'observasi'}.csv`}).send(csv(rows))});
app.use((e,req,res,n)=>{console.error(e);res.status(500).render('error',{m:e.code==='LIMIT_FILE_SIZE'?'Ukuran foto maksimal 3 MB.':'Terjadi kesalahan pada server.'})});
const port=process.env.PORT||3000;
init().then(migrasiKode).then(()=>app.listen(port,()=>console.log('LAMPUNG TRAFFIC berjalan di http://localhost:'+port))).catch(e=>{console.error('Tidak dapat terhubung ke PostgreSQL:',e.message,'\nPeriksa file .env (DATABASE_URL) dan pastikan PostgreSQL berjalan.');process.exit(1)});
