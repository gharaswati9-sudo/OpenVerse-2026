/* Selection hop */
const chips=$('.chips');chips.insertAdjacentHTML('beforeend','<span id="pill" aria-hidden="true"></span>');
const pill=$('#pill');
function place(){const c=chips.querySelector('[aria-pressed=true]');Object.assign(pill.style,{left:c.offsetLeft+'px',top:c.offsetTop+'px',width:c.offsetWidth+'px',height:c.offsetHeight+'px'})}
chips.addEventListener('click',e=>{if(!e.target.closest('button'))return;place();pill.classList.remove('hop');void pill.offsetWidth;pill.classList.add('hop')});
addEventListener('resize',place);document.fonts.ready.then(place);place();
