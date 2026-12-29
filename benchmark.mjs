// Synthetic paired workload. All elapsed times and memory are measured
// on this process. Validation and scoring below are outside the timers.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {solve} from './core.mjs'
import {greedy,sequential,compare} from './baselines.mjs'

const seed=0x5370696e
let state=seed
function draw(n){
  state^=state<<13
  state^=state>>>17
  state^=state<<5
  return Math.floor((state>>>0)*n/2**32)
}
const groups=['single','short','inset','marked','tight','plain']
function generate(group){
  const width=14+draw(30)
  const inset=['inset','marked','tight'].includes(group)?2+draw(width-10):0
  const depth=inset?1+draw(7):0
  const marked=['marked','tight'].includes(group)
  function word(){
    const n=1+draw(10)
    const part=String.fromCharCode(97+draw(26)).repeat(n)
    if(n<5||!marked||draw(3)===0)return part
    const cut=2+draw(n-3)
    return part.slice(0,cut)+'~'+part.slice(cut)
  }
  const count=group==='single'?1:group==='short'?6+draw(10):2+draw(6)
  const paragraphs=Array.from({length:count},()=>{
    const n=group==='single'?20+draw(85):group==='short'?1+draw(10):5+draw(22)
    return Array.from({length:n},word).join(' ')
  })
  const area=paragraphs.join('').replaceAll('~','').length+inset*depth
  // Budget uses copy size alone. No solver guides instance selection.
  const limit=group==='tight'?Math.min(40,Math.ceil(area/(2*width))+draw(5)):40
  return {job:{width,inset,depth,paragraphs},limit,group}
}

function verify({paragraphs,width,inset,depth},limit,{left,right,height,score}){
  const k=left.length
  assert.ok(k>=Math.max(1,depth)&&right.length>0)
  assert.ok(height===Math.max(k,right.length)&&height<=limit)
  let p=0,i=0,previous=false,total=16*(k-right.length)**2
  const ps=[]
  for(const [r,line] of [...left,...right].entries()){
    const {text,hyphen,cap,end}=line
    assert.equal(cap,r<depth?width-inset:width)
    assert.ok(text.length<=cap&&text.length>Number(hyphen))
    assert.ok(!(hyphen&&previous))
    if(hyphen)assert.ok(text.endsWith('-'))
    ps.push(p)
    const input=paragraphs[p]
    for(const c of hyphen?text.slice(0,-1):text){
      if(input[i]==='~')i++
      assert.equal(input[i++],c)
    }
    assert.equal(end,i===input.length)
    assert.equal(hyphen,input[i]==='~')
    if(end){p++;i=0}
    else assert.equal(input[i++],hyphen?'~':' ')
    total+=(end?0:(cap-text.length)**2)+(hyphen?36:0)
    previous=hyphen
  }
  assert.equal(p,paragraphs.length)
  if(ps[k-1]===ps[k])assert.ok(ps[k-2]===ps[k]&&ps[k+1]===ps[k])
  assert.equal(score,total)
}
function choose(layouts,limit){
  let best=null
  for(const l of layouts)if(l.height<=limit&&(!best||l.score<best.score))best=l
  return best
}
const timings={greedy:[],sequential:[],exact:[]}
const orders=[['exact','greedy','sequential'],['exact','sequential','greedy'],
  ['greedy','sequential','exact'],['greedy','exact','sequential'],
  ['sequential','exact','greedy'],['sequential','greedy','exact']]
const cases=[]
for(let i=0;i<108;i++)for(const group of groups)cases.push({...generate(group),order:orders[i%6]})
function run({job,limit,group,order},warmup=false){
  const result={}
  let layouts
  for(const method of order){
    const start=performance.now()
    if(method==='exact'){
      layouts=solve(job).layouts
      result.exact=choose(layouts,limit)
    }else result[method]=(method==='greedy'?greedy:sequential)(job,limit)
    const ms=performance.now()-start
    if(!warmup)timings[method].push(ms)
  }
  for(const l of layouts)verify(job,40,l)
  for(const method of ['greedy','sequential']){
    const l=result[method]
    if(l){
      verify(job,limit,l)
      assert.ok(result.exact&&result.exact.score<=l.score)
    }
  }
  const costs=Object.fromEntries(Object.entries(result).map(([m,l])=>[m,l?.score??null]))
  return {job,limit,group,costs}
}
for(const c of cases.slice(0,36))run(c,true)
const rows=cases.map(c=>run(c))
function summary(rows){
  const feasible=rows.filter(r=>r.costs.exact!==null)
  function compare(method){
    const scored=feasible.filter(r=>r.costs[method]!==null)
    const gaps=scored.map(({costs:c})=>c[method]-c.exact)
    return {wins:gaps.filter(v=>v>0).length,ties:gaps.filter(v=>v===0).length,
      missed:feasible.length-scored.length,maxGap:Math.max(0,...gaps),
      totalGap:gaps.reduce((a,b)=>a+b,0)}
  }
  return {jobs:rows.length,feasible:feasible.length,infeasible:rows.length-feasible.length,
    greedy:compare('greedy'),sequential:compare('sequential')}
}
function example(condition){
  return rows.filter(r=>r.costs.exact!==null&&condition(r.costs))
    .sort((a,b)=>JSON.stringify(a.job).length-JSON.stringify(b.job).length)[0]??null
}
const examples={
  beatsBoth:example(c=>c.greedy>c.exact&&c.sequential>c.exact),
  tie:example(c=>c.exact>0&&c.greedy===c.exact&&c.sequential===c.exact),
  greedyMiss:example(c=>c.greedy===null),
  sequentialMiss:example(c=>c.sequential===null),
  noFit:rows.find(r=>r.costs.exact===null)
}
const ms={}
for(const [m,v] of Object.entries(timings)){
  v.sort((a,b)=>a-b)
  const percentile=p=>+v[Math.ceil(v.length*p)-1].toFixed(5)
  ms[m]={p50:percentile(.5),p95:percentile(.95),max:percentile(1)}
}
const job={width:64,inset:14,depth:8,paragraphs:Array(24).fill(Array(50).fill('a').join(' '))}
const start=performance.now()
const layouts=solve(job).layouts
ms.stress=+(performance.now()-start).toFixed(5)
for(const l of layouts)verify(job,40,l)
const best=choose(layouts,40)
assert.ok(best)
const stress={job,fragments:1200,heights:layouts.map(l=>l.height),height:best.height,score:best.score}
// One long paragraph exposes many more candidate lines at each layer.
const long={...job,inset:1,paragraphs:[Array(1200).fill('a').join(' ')]}
const t0=performance.now()
const full=solve(long)
const t1=performance.now()
const tables=compare(long)
const t2=performance.now()
ms.longSolve=+(t1-t0).toFixed(5)
ms.longBaselines=+(t2-t1).toFixed(5)
assert.ok(full.layouts.length)
for(const l of full.layouts)verify(long,40,l)
for(let h=1;h<=40;h++)for(const table of tables)if(table[h]){
  verify(long,h,table[h])
  assert.ok(choose(full.layouts,h).score<=table[h].score)
}
const longCase={job:long,heights:full.layouts.map(l=>l.height),score:choose(full.layouts,40).score}
const rssKiB=process.resourceUsage().maxRSS
console.log(JSON.stringify({seed,warmups:36,groups,
  design:'Synthetic fixed-pitch copy. 108 per group. Same input and height ceiling. All six method orders equally represented. Single thread, no timeout. Exact returns all heights. Other methods return one layout.',
  measures:'Wins count lower exact score when both fit. Missed counts baseline failures on exact-feasible jobs. Gaps exclude misses. Timings exclude independent witness checks. RSS is Linux process peak.',
  all:summary(rows),byGroup:Object.fromEntries(groups.map(g=>[g,summary(rows.filter(r=>r.group===g))])),
  examples,stress,longCase,ms,rssKiB},null,2))
if(ms.stress>=5000||ms.longSolve+ms.longBaselines>=5000||rssKiB>=384*1024)process.exitCode=1
