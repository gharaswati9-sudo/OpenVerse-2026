/* Preview form */
$('#form').onsubmit=e=>{e.preventDefault();const f=e.target,b=$('#send');if(b.disabled)return;b.disabled=true;b.className='btn busy';b.textContent='Sending…';
setTimeout(()=>{b.className='btn sent';b.textContent='✓ Sent (preview)';$('#done').textContent='This was a demo. Nothing was sent or saved.';f.reset();
setTimeout(()=>{b.disabled=false;b.className='btn';b.textContent='Send (preview)'},2500)},900)};
