const $=s=>document.querySelector(s), root=document.documentElement;

/* Theme */
function setTheme(t){root.dataset.theme=t;$('#theme').textContent=t==='dark'?'Light theme':'Dark theme'}
let saved;try{saved=localStorage.getItem('zb-theme')}catch(e){}
setTheme(saved||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
$('#theme').onclick=()=>{const t=root.dataset.theme==='dark'?'light':'dark';setTheme(t);try{localStorage.setItem('zb-theme',t)}catch(e){}};
