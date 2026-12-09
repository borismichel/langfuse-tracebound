// Runs every level's built-in solution through the pure sim, then checks an empty board fails.
// Usage: node prototype/check-levels.js prototype/tracebound-iso-prototype.html
const fs=require('fs');
const html=fs.readFileSync(process.argv[2],'utf8');
const grab=id=>html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const {Sim,LEVELS}=new Function(grab('sim')+grab('levels')+';return {Sim,LEVELS};')();
for(const lv of LEVELS){
  let s=Sim.createRun(lv,lv.solution);
  while(s.status==='running') s=Sim.step(s);
  const pc={};for(const p of Object.values(lv.solution))pc[p.k]=(pc[p.k]||0)+1;
  console.log(lv.id,s.status,s.failure&&s.failure.msg,JSON.stringify(s.score),'tick',s.tick,'pieces',JSON.stringify(pc),'allowed',JSON.stringify(lv.pieces));
  console.log('  traces:',Sim.buildTraces(s).map(t=>t.status+':'+t.obs.map(o=>o.name).join('>')).join(' | '));
  // empty board should fail
  let e=Sim.createRun(lv,{}); while(e.status==='running') e=Sim.step(e); console.log('  empty:',e.failure.msg);
}
