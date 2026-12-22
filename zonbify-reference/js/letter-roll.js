/* Letter roll */
nav.querySelectorAll('a').forEach(a=>{const t=a.textContent;a.setAttribute('aria-label',t);a.innerHTML='<span class="roll" aria-hidden="true">'+[...t].map((c,i)=>`<i style="--i:${i}">${c}</i>`).join('')+'</span>'});
