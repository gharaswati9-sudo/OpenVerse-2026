/* Mobile menu */
const nav=$('#nav'),menu=$('#menu');
function toggle(open){nav.classList.toggle('open',open);menu.setAttribute('aria-expanded',open)}
menu.onclick=()=>toggle(!nav.classList.contains('open'));
nav.onclick=e=>{if(e.target.closest('a'))toggle(false)};
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
