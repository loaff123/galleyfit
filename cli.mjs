import {readFileSync,statSync} from 'node:fs'
import {solve,choose} from './core.mjs'
import {parse,proof} from './formats.mjs'
import sample from './examples/night.json' with {type:'json'}
import {greedy,sequential} from './baselines.mjs'
function read(path){
  const info=statSync(path)
  if(!info.isFile()||info.size>1048576)throw Error('Invalid file or too large')
  return new TextDecoder('utf8',{fatal:true}).decode(readFileSync(path))
}
try{
  const [cmd,...args]=process.argv.slice(2)
  if(!((cmd==='demo'&&!args.length)||(cmd==='plan'&&args.length===1)||
       (cmd==='verify'&&args.length===2)||(cmd==='svg'&&args.length===2&&/^[1-9]\d?$/.test(args[1]))))
    throw Error('demo | plan job.json | svg job.json limit | verify job.json report.json')
  const r=solve(cmd==='demo'?sample:parse(read(args[0])))
  if(cmd==='plan')console.log(JSON.stringify(r))
  if(cmd==='verify'){
    if(read(args[1]).trim()!==JSON.stringify(r))throw Error('Report mismatch')
    console.log('Verified')
  }
  if(cmd==='svg')process.stdout.write(proof(r.job,choose(r,Number(args[1]))))
  if(cmd==='demo'){
    for(const h of [12,13]){
      const l=choose(r,h)
      console.log('Row limit',h,'joint',l.score,'greedy',greedy(sample,h)?.score??'no fit',
        'sequential',sequential(sample,h)?.score??'no fit')
      for(let i=0;i<l.height;i++){
        const left=l.left[i]
        console.log((left?' '.repeat(sample.width-left.cap)+left.text:'').padEnd(sample.width),'|',l.right[i]?.text??'')
      }
    }
  }
}catch(e){
  console.error(e instanceof SyntaxError?'Invalid JSON':e.code?'Cannot read file':e.message)
  process.exitCode=1
}
