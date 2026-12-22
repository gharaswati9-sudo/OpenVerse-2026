// Loads the HTML parts first, then the logic files in order.
const scripts=['theme','menu','scroll-spy','cards','timer','form','letter-roll','arrow-relay','selection-hop','pen-underline','tilt-cursor'];
(async()=>{
  try{
    await Promise.all([...document.querySelectorAll('[data-include]')].map(async el=>{
      const res=await fetch(el.dataset.include);
      if(!res.ok)throw new Error(el.dataset.include);
      el.outerHTML=await res.text();
    }));
  }catch(err){
    document.body.innerHTML='<p style="padding:40px">The page parts could not load. Run a local server in this folder (python -m http.server) and open http://localhost:8000, or open standalone.html.</p>';
    return;
  }
  for(const n of scripts){
    const s=document.createElement('script');s.src=`js/${n}.js`;s.async=false;document.body.append(s);
  }
  if(location.hash)document.querySelector(location.hash)?.scrollIntoView();
})();
