// Interaksi UI bersama: menu panel, modal konfirmasi, validasi form, kunci tombol kirim, salin teks, toggle password, pratinjau foto.
(function(){
 const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
 // menu sidebar panel (mobile)
 const sb=$('#sidebar'),bd=$('#sbBackdrop');
 const tog=o=>{if(!sb)return;sb.classList.toggle('open',o);bd&&bd.classList.toggle('show',o)};
 $$('[data-sb-toggle]').forEach(b=>b.addEventListener('click',()=>tog(!sb.classList.contains('open'))));bd&&bd.addEventListener('click',()=>tog(false));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')tog(false)});
 // validasi form (novalidate + was-validated)
 $$('form.needs-validation').forEach(f=>f.addEventListener('submit',e=>{if(!f.checkValidity()){e.preventDefault();e.stopPropagation();f.classList.add('was-validated');const x=f.querySelector(':invalid');if(x){x.scrollIntoView({block:'center',behavior:'smooth'});x.focus({preventScroll:true})}}},true));
 // modal konfirmasi menggantikan confirm() bawaan browser
 const mEl=$('#confirmModal');let pend=null;
 if(mEl&&window.bootstrap){const modal=bootstrap.Modal.getOrCreateInstance(mEl);
  $$('form[data-confirm]').forEach(f=>f.addEventListener('submit',e=>{if(f.dataset.ok){return}e.preventDefault();pend={f,s:e.submitter};$('#confirmMsg').textContent=f.dataset.confirm;modal.show()}));
  $('#confirmOk').addEventListener('click',()=>{if(!pend)return;const {f,s}=pend;f.dataset.ok='1';modal.hide();f.requestSubmit?f.requestSubmit(s):f.submit()})}
 // cegah kirim ganda (hanya bila submit tidak dibatalkan)
 $$('form').forEach(f=>f.addEventListener('submit',e=>{if(e.defaultPrevented)return;const b=e.submitter||f.querySelector('[type=submit]');if(b)setTimeout(()=>{b.disabled=true;b.dataset.t=b.innerHTML;b.innerHTML='<span class="spinner-border spinner-border-sm me-2"></span>Memproses...'},0)}));
 window.addEventListener('pageshow',e=>{if(e.persisted)$$('form [type=submit]').forEach(b=>{if(b.dataset.t){b.disabled=false;b.innerHTML=b.dataset.t}})});
 // salin ke clipboard
 $$('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{const t=$(b.dataset.copy).textContent.trim();try{await navigator.clipboard.writeText(t)}catch(_){const r=document.createRange();r.selectNode($(b.dataset.copy));getSelection().removeAllRanges();getSelection().addRange(r);document.execCommand('copy')}const o=b.innerHTML;b.innerHTML='<i class="bi bi-check2"></i> Tersalin';setTimeout(()=>b.innerHTML=o,1600)}));
 // tampil/sembunyi password
 $$('[data-pw]').forEach(b=>b.addEventListener('click',()=>{const i=$(b.dataset.pw);const s=i.type==='password';i.type=s?'text':'password';b.innerHTML=s?'<i class="bi bi-eye-slash"></i>':'<i class="bi bi-eye"></i>'}));
 // pratinjau & validasi foto
 const fi=$('#foto');if(fi){const dz=$('#drop'),err=$('#fotoErr');const def=dz.innerHTML;
  const reset=()=>{dz.innerHTML=def;dz.classList.remove('on')};
  fi.addEventListener('change',()=>{err.textContent='';const f=fi.files[0];if(!f){reset();return}
   if(!/^image\/(jpeg|png)$/.test(f.type)){err.textContent='Format harus JPG atau PNG.';fi.value='';reset();return}
   if(f.size>3*1024*1024){err.textContent='Ukuran foto maksimal 3 MB.';fi.value='';reset();return}
   const r=new FileReader();r.onload=ev=>{dz.classList.add('on');dz.innerHTML=`<img src="${ev.target.result}" alt="Pratinjau foto"><span class="small">${f.name.replace(/[<>&"]/g,'')} · ${(f.size/1024).toFixed(0)} KB — klik untuk mengganti</span>`};r.readAsDataURL(f)});
  ['dragenter','dragover'].forEach(n=>dz.addEventListener(n,e=>{e.preventDefault();dz.classList.add('on')}));['dragleave','drop'].forEach(n=>dz.addEventListener(n,e=>{e.preventDefault();if(!fi.files.length)dz.classList.remove('on')}));
  dz.addEventListener('drop',e=>{if(e.dataTransfer.files.length){fi.files=e.dataTransfer.files;fi.dispatchEvent(new Event('change'))}})}
})();
