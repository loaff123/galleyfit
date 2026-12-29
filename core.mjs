const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b
export function validate(job){
  if(!job||Object.keys(job).sort().join(' ')!=='depth inset paragraphs width'||
    Object.keys(job).length!==4)throw Error('fields')
  const {width,inset,depth,paragraphs}=job
  if(!integer(width,12,64))throw Error('width')
  if(!integer(inset,0,width-6)||!integer(depth,0,8)||!!inset!==!!depth)throw Error('inset')
  if(!Array.isArray(paragraphs)||!integer(paragraphs.length,1,24))throw Error('paragraphs')
  let size=0,parts=0
  for(const [i,p] of paragraphs.entries()){
    if(typeof p!=='string'||!p.length||p.length>6000||/[^ -~]|^ | $|  /.test(p))throw Error('text '+(i+1))
    if(/(?<![A-Za-z])~|~(?![A-Za-z])/.test(p))throw Error('break '+(i+1))
    size+=p.length
    parts+=p.split(/[ ~]/).length
  }
  if(size>6000||parts>1200)throw Error('size')
  return job
}

// Nodes are break opportunities. A line is a directed edge [i,j).
// Starting at a discretionary node means the preceding line was hyphenated.
function graph({paragraphs,width}){
  const parts=[],sep=['']
  for(const p of paragraphs){
    for(const match of p.matchAll(/([^ ~]+)([ ~]|$)/g)){
      parts.push(match[1])
      sep.push(match[2])
    }
  }
  return parts.map((_,i)=>{
    const edges=[]
    let content=''
    for(let j=i+1;j<=parts.length;j++){
      if(j>i+1&&sep[j-1]===' ')content+=' '
      content+=parts[j-1]
      if(content.length>width)break
      const hyphen=sep[j]==='~',end=sep[j]===''
      if(!hyphen||sep[i]!=='~'){
        const text=content+(hyphen?'-':'')
        if(text.length<=width)edges.push({i,j,text,hyphen,end,
          leftOK:end||Boolean(sep[i]),rightOK:!sep[i]||!end})
      }
      if(end)break
    }
    return edges
  })
}
const INF=1e9
function layer(n){
  return {cost:new Int32Array(n+1).fill(INF),join:new Int32Array(n+1).fill(INF),
    via:Array(n+1),boundary:Array(n+1)}
}
// For each length and endpoint keep unrestricted minima for further extension
// and separately the cheapest final edge that is legal at the column seam.
function build(edges,job,left){
  const n=edges.length,layers=[layer(n)]
  layers[0].cost[left?0:n]=0
  for(let k=1;k<=40;k++){
    const cap=job.width-(left&&k<=job.depth?job.inset:0)
    const prev=layers[k-1].cost,cur=layer(n)
    let found=false
    for(let i=0;i<n;i++){
      if(left&&prev[i]===INF)continue
      for(const e of edges[i]){
        const prior=prev[left?i:e.j]
        if(prior===INF||e.text.length>cap)continue
        const at=left?e.j:i
        const cost=prior+(e.end?0:(cap-e.text.length)**2)+(e.hyphen?36:0)
        if(cost<cur.cost[at]){
          found=true
          cur.cost[at]=cost
          cur.via[at]=e
        }
        if((left?e.leftOK:e.rightOK)&&cost<cur.join[at]){
          cur.join[at]=cost
          cur.boundary[at]=e
        }
      }
    }
    if(!found)break
    layers.push(cur)
  }
  return layers
}
function trace(layers,k,at,job,left){
  const lines=[]
  let e=layers[k].boundary[at]
  for(;k>0;k--){
    const {text,end,hyphen}=e
    const cap=job.width-(left&&k<=job.depth?job.inset:0)
    lines.push({text,cap,end,hyphen})
    e=layers[k-1].via[left?e.i:e.j]
  }
  return left?lines.reverse():lines
}
export function solve(input){
  const job=structuredClone(validate(input)),edges=graph(job)
  const L=build(edges,job,true),R=build(edges,job,false),best=[]
  for(let a=Math.max(1,job.depth);a<L.length;a++){
    for(let b=1;b<R.length;b++){
      const h=Math.max(a,b),balance=16*(a-b)**2
      let score=best[h]?.score??INF,cut=-1
      for(let i=1;i<edges.length;i++){
        const candidate=L[a].join[i]+R[b].join[i]+balance
        if(candidate<score){score=candidate;cut=i}
      }
      if(cut!==-1)best[h]={height:h,score,a,b,cut}
    }
  }
  return {job,layouts:best.filter(Boolean).map(({height,score,a,b,cut})=>({
    height,score,left:trace(L,a,cut,job,true),right:trace(R,b,cut,job,false)
  }))}
}
export function choose(result,limit=40){
  if(!integer(limit,1,40))throw Error('limit')
  let best=null
  for(const l of result.layouts)if(l.height<=limit&&(!best||l.score<best.score))best=l
  return best
}
