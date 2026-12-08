// Mengunduh batas administrasi Kota Bandar Lampung dari layanan geospasial BIG.
// Sumber: BIG RBI, layer Area Batas Wilayah Administrasi Kabupaten/Kota.
const https=require('https'),fs=require('fs'),path=require('path');
const endpoint='https://geoservices.big.go.id/rbi/rest/services/BATASWILAYAH/BATAS_WILAYAH/MapServer/13/query';
const params=new URLSearchParams({where:"namobj='Kota Bandar Lampung'",outFields:'*',returnGeometry:'true',outSR:'4326',f:'geojson'});
const url=endpoint+'?'+params.toString();
https.get(url,{headers:{'User-Agent':'LAMPUNG-TRAFFIC/1.0'}},res=>{
 let body='';res.setEncoding('utf8');res.on('data',x=>body+=x);res.on('end',()=>{
  if(res.statusCode!==200){console.error('Gagal mengunduh batas BIG. HTTP',res.statusCode);process.exit(1)}
  try{const data=JSON.parse(body);if(!data.features||!data.features.length||!data.features.some(f=>f.geometry)){throw Error('Fitur poligon Kota Bandar Lampung tidak ditemukan')}
   const dir=path.join(__dirname,'..','data');fs.mkdirSync(dir,{recursive:true});const out=path.join(dir,'bandar-lampung.geojson');fs.writeFileSync(out,JSON.stringify(data));console.log('Batas administrasi tersimpan:',out,'Jumlah fitur:',data.features.length);
  }catch(e){console.error('Respons batas tidak valid:',e.message);process.exit(1)}
 });
}).on('error',e=>{console.error('Tidak dapat menghubungi layanan BIG:',e.message);process.exit(1)}).setTimeout(30000,function(){this.destroy(new Error('Koneksi timeout'))});
