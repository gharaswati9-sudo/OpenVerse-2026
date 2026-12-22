/* Focus timer */
let left=1500,tick=null,end=0;
const show=()=>$('#time').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
function stop(label){clearInterval(tick);tick=null;$('#start').textContent=label}
$('#start').onclick=()=>{
if(tick)return stop('Resume timer');
if(!left)left=1500;
end=Date.now()+left*1000;show();$('#start').textContent='Pause timer';
tick=setInterval(()=>{left=Math.max(0,Math.round((end-Date.now())/1000));show();if(!left)stop('Start again')},250)};
$('#reset').onclick=()=>{stop('Start timer');left=1500;show()};
