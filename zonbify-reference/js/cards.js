/* Example cards */
const data=[
['zone','Campus Makers','Build small hardware and software projects together.'],
['zone','Green Neighbours','Local people caring for shared spaces.'],
['activity','Saturday study sprint','Two focused hours with a shared goal list.'],
['activity','Beginner design meetup','Bring a sketch and get friendly feedback.'],
['quest','Map the broken streetlights','Record, verify and report problem spots safely.'],
['quest','Zero-waste event kit','Design, test and document a reusable setup.']];
const names={zone:'Zone',activity:'Activity',quest:'Quest'};
$('#cards').innerHTML=data.map(([k,t,d])=>`<article class="card" data-k="${k}"><span class="tag">${names[k]}</span><h3>${t}</h3><p>${d}</p><button class="btn ghost" type="button" aria-pressed="false">Save</button></article>`).join('');
$('#cards').onclick=e=>{const b=e.target.closest('button');if(!b)return;const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',on);b.textContent=on?'Saved':'Save'};
document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{
document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x===b));
document.querySelectorAll('[data-k]').forEach(c=>c.hidden=b.dataset.f!=='all'&&c.dataset.k!==b.dataset.f)});
