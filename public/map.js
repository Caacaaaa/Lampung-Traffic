// Helper peta & UI bersama (Leaflet). Dipakai oleh peta, lapor, p_detail.
const COL={'Lancar':'#15803D','Ramai':'#0369A1','Padat':'#B45309','Macet':'#DC2626','Sangat Macet':'#B91C1C'};
const KCLS={'Lancar':'k-Lancar','Ramai':'k-Ramai','Padat':'k-Padat','Macet':'k-Macet','Sangat Macet':'k-SangatMacet'};
const TYPE_LABEL={laporan:'Laporan masyarakat',observasi:'Observasi petugas',rawan:'Titik rawan',macet:'Titik macet saat ini'};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function makeMap(id){const m=L.map(id,{zoomControl:true,scrollWheelZoom:true}).setView([-5.4295,105.2610],13); // [latitude, longitude]
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(m);return m}
function icon(t,lv){if(t==='macet')return L.divIcon({className:'',iconSize:[32,32],html:'<div class="pin macet">!</div>'});const c=COL[lv]||'#666',r=t==='observasi'?'6px':'50%';
 return L.divIcon({className:'',iconSize:t==='rawan'?[28,28]:[24,24],html:`<div class="pin ${t==='rawan'?'rawan':''}" style="background:${c};border-radius:${r}">${t==='rawan'?'!':''}</div>`})}
function popupHtml(x){return `<div class="pop-k">${esc(TYPE_LABEL[x.t]||x.t)}</div><div class="pop-t">${esc(x.title)}</div><span class="badge ${KCLS[x.level]||''}">${esc(x.level)}</span><div class="pop-i">${esc(x.info)}</div>${x.date?`<div class="pop-d">${esc(toWIB(x.date))} WIB</div>`:''}`}

// Waktu database (UTC, 'YYYY-MM-DD HH:MM:SS') -> WIB
function toWIB(s){const d=new Date(String(s).replace(' ','T')+'Z');return isNaN(d)?s:new Date(d.getTime()+7*3600e3).toISOString().slice(0,16).replace('T',' ')}
// Batas wilayah Kota Bandar Lampung (GeoJSON resmi BIG 2026) + uji titik-dalam-poligon
let KOTA=null;
async function loadKota(){if(KOTA)return KOTA;try{KOTA=await (await fetch('/bandar-lampung.geojson')).json()}catch(e){KOTA=null}return KOTA}
function inRing(x,y,r){let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const xi=r[i][0],yi=r[i][1],xj=r[j][0],yj=r[j][1];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c}
function inKota(lat,lng){if(!KOTA)return true;return KOTA.geometry.coordinates.some(p=>inRing(lng,lat,p[0])&&!p.slice(1).some(h=>inRing(lng,lat,h)))}
