/* Lift and tilt, cursor ring */
if(matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)').matches){
document.querySelectorAll('.card').forEach(c=>{c.onpointermove=e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;c.style.transform=`perspective(800px) translateY(-6px) rotateX(${-y*7}deg) rotateY(${x*7}deg)`};c.onpointerleave=()=>c.style.transform=''});
document.body.insertAdjacentHTML('beforeend','<div id="ring" aria-hidden="true"></div>');
const ring=$('#ring');let x=0,y=0,rx=0,ry=0;
addEventListener('pointermove',e=>{x=e.clientX;y=e.clientY;ring.style.opacity=1;ring.classList.toggle('big',!!e.target.closest('a,button,input,select,summary'))});
document.addEventListener('mouseleave',()=>ring.style.opacity=0);
(function follow(){rx+=(x-rx)*.18;ry+=(y-ry)*.18;ring.style.translate=rx+'px '+ry+'px';requestAnimationFrame(follow)})();
}
