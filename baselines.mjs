// Use an already validated GalleyFit job. The two baselines share the
// line rules and the same final column balancing pass.
function prepare({paragraphs,width,inset,depth},limit){
  if(!Number.isInteger(limit)||limit<1||limit>40)throw Error('limit')
  const words=[]
  for(const p of paragraphs){
    const chunks=p.split(/[ ~]/)
    let at=0
    for(const chunk of chunks){
      at+=chunk.length
      words.push({chunk,after:p[at++]??''})
    }
  }
  const n=words.length
  function edges(cap){
    return words.map((_,i)=>{
      const list=[]
      let text=''
      for(let j=i;j<n;j++){
        const {chunk,after}=words[j]
        text+=chunk
        const end=after==='',hyphen=after==='~'
        const used=text.length+Number(hyphen)
        if(used>cap)break
        // A position inside a word is reachable only after a hyphen.
        if(!(hyphen&&i>0&&words[i-1].after==='~')){
          const line={text:text+(hyphen?'-':''),cap,end,hyphen}
          const cost=(end?0:(cap-used)**2)+(hyphen?36:0)
          list.push({to:j+1,cost,line})
        }
        if(end)break
        if(!hyphen)text+=' '
      }
      return list
    })
  }
  // The ornament must be covered by left text. This fixes all widths
  // before we know where the column boundary will land.
  const full=edges(width),narrow=depth?edges(width-inset):null
  return {n,forRow:k=>k<depth?narrow:full}
}

function split(lines,cost,depth,limit,best=null,byHeight){
  const n=lines.length
  for(let k=Math.max(1,depth,n-limit);k<=Math.min(n-1,limit);k++){
    if(!lines[k-1].end&&(k===1||lines[k-2].end||lines[k].end))continue
    const score=cost+16*(k-(n-k))**2
    if(byHeight){
      const height=Math.max(k,n-k)
      if(!byHeight[height]||score<byHeight[height].score)
        byHeight[height]={height,score,left:lines.slice(0,k),right:lines.slice(k)}
    }
    if(!best||score<best.score){
      best={height:Math.max(k,n-k),score,left:lines.slice(0,k),right:lines.slice(k)}
    }
  }
  return best
}

export function greedy(job,limit=40,byHeight){
  if(job.depth>limit)return null
  const {n,forRow}=prepare(job,limit)
  const lines=[]
  let pos=0,cost=0
  while(pos<n&&lines.length<2*limit){
    const edge=forRow(lines.length)[pos].at(-1)
    if(!edge)return null
    lines.push(edge.line)
    cost+=edge.cost
    pos=edge.to
  }
  return pos===n?split(lines,cost,job.depth,limit,null,byHeight):null
}

// Retain one best sequence for each possible total line count. Unlike
// joint optimisation, discard other line breaks before testing the split.
export function sequential(job,limit=40,byHeight){
  if(job.depth>limit)return null
  const {n,forRow}=prepare(job,limit)
  let current=new Map([[0,{cost:0}]]),best=null
  for(let k=0;k<2*limit&&current.size;k++){
    const table=forRow(k),next=new Map()
    for(const [i,last] of current){
      for(const {line,to,cost} of table[i]){
        const total=last.cost+cost
        if(!next.has(to)||total<next.get(to).cost)next.set(to,{line,cost:total,last})
      }
    }
    if(next.has(n)){
      const tail=next.get(n),lines=[]
      for(let p=tail;p.last;p=p.last)lines.push(p.line)
      best=split(lines.reverse(),tail.cost,job.depth,limit,best,byHeight)
      next.delete(n)
    }
    current=next
  }
  return best
}

// A smaller ceiling only eliminates splits. The line sequences generated
// for a fixed total count do not depend on the eventual column height.
export function compare(job){
  return [greedy,sequential].map(method=>{
    const table=[null]
    method(job,40,table)
    for(let h=1;h<=40;h++){
      const old=table[h-1]
      if(!table[h]||(old&&old.score<=table[h].score))table[h]=old
    }
    return table
  })
}
