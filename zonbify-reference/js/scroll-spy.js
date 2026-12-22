/* Highlight current section */
const spy=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)nav.querySelectorAll('a').forEach(a=>a.hash==='#'+e.target.id?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current'))}),{rootMargin:'-40% 0px -55% 0px'});
document.querySelectorAll('section').forEach(s=>spy.observe(s));
