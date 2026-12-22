/* Pen underline */
const pen=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)e.target.classList.add('drawn')}),{threshold:1});
document.querySelectorAll('h2:not(.burst)').forEach(h=>{h.innerHTML=`<span class="pen">${h.innerHTML}<svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8C40 3 90 10 130 6S180 4 198 5"/></svg></span>`;pen.observe(h.firstChild)});
