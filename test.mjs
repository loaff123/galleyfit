import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {solve,choose,validate} from './core.mjs'
import {costs,parse,proof} from './formats.mjs'
import {greedy,sequential} from './baselines.mjs'
import night from './examples/night.json' with {type:'json'}

const job=(paragraphs,options={})=>({width:12,inset:0,depth:0,paragraphs,...options})
const words=(n,s='a')=>Array(n).fill(s).join(' ')
const demo=solve(night)

test('both columns require text, including when the only paragraph fits on one line',()=>{
  assert.deepEqual(solve(job(['A'])).layouts,[])
  const r=solve(job(['A','B']))
  assert.deepEqual(r.layouts.map(l=>[l.height,l.score]),[[1,0]])
  assert.equal(r.layouts[0].left[0].end,true)
  assert.equal(r.layouts[0].right[0].text,'B')
})

test('an internal split requires two lines on each side of the seam',()=>{
  assert.deepEqual(solve(job(['one two three'])).layouts,[])
  const l=choose(solve(job(['one two three four'])))
  assert.equal(l.score,9**2+9**2+7**2)
  assert.deepEqual(l.left.map(x=>x.text),['one','two'])
  assert.deepEqual(l.right.map(x=>x.text),['three','four'])
})

test('a paragraph boundary needs no minimum fragment length',()=>{
  const l=choose(solve(job(['A','B','C'])))
  assert.equal(l.score,16)
  assert.equal(l.height,2)
  assert.equal(l.left.length+l.right.length,3)
})

test('exact heights preserve alternatives after the best score has already been reached',()=>{
  const r=solve(job(['A','B','C','D','E','F']))
  assert.deepEqual(r.layouts.map(l=>[l.height,l.score]),[[3,0],[4,64],[5,256]])
  assert.equal(choose(r,2),null)
  assert.equal(choose(r,5).height,3)
  for(const bad of [0,41,3.5,'4',true,NaN])assert.throws(()=>choose(r,bad),/limit/)
})

test('the ornament consumes only the first left rows and must be covered',()=>{
  const opts={inset:6,depth:2}
  assert.equal(choose(solve(job(['A','B'],opts))),null)
  assert.equal(choose(solve(job(['A','1234567','B'],opts))),null)
  const l=choose(solve(job(['A','B','1234567','C','D','E'],opts)))
  assert.deepEqual(l.left.map(x=>x.cap),[6,6,12])
  assert.deepEqual(l.right.map(x=>x.cap),[12,12,12])
  assert.equal(l.score,0)
})

test('discretionary breaks consume one cell when used and add 36 points',()=>{
  const l=choose(solve(job(['aaaaaaaaaa~bbb','A'])))
  assert.deepEqual(l.left[0],{text:'aaaaaaaaaa-',cap:12,end:false,hyphen:true})
  assert.deepEqual(costs(l),{ragged:1,hyphens:1,balance:16})
  assert.equal(l.score,53)
  assert.equal(choose(solve(job(['aaaaaaaaaaaa~bbb','A']))),null)
})

test('unused markers disappear and existing literal hyphens remain',()=>{
  const l=choose(solve(job(['ab~cd~ef~gh','x-y-'])))
  assert.equal(l.left[0].text,'abcdefgh')
  assert.equal(l.right[0].text,'x-y-')
  assert.equal(l.right[0].hyphen,false)
  assert.equal(l.score,0)
})

test('two successive discretionary breaks across the column seam are forbidden',()=>{
  // The only four-line split would end the middle two lines in hyphens.
  const p='123456789012 abcdefghij~klmnopqrst~uvwxyz'
  for(const fit of [greedy,sequential,j=>choose(solve(j))])assert.equal(fit(job([p])),null)
  const permitted=choose(solve(job(['123456789012 abcdefghij~klmnopqrst uvwxyz'])))
  assert.equal(permitted.left.at(-1).hyphen,true)
  assert.equal(permitted.right[0].text,'klmnopqrst')
})

test('the joint solver retains a legal seam discarded by both baselines',()=>{
  const j=job(['Bay 2 at dusk again','A red light signals boats','We go slowly on'])
  assert.equal(greedy(j,4),null)
  assert.equal(sequential(j,4),null)
  const l=choose(solve(j),4)
  assert.equal(l.score,4**2+7**2+7**2+5**2)
  assert.deepEqual(l.left.map(x=>x.text),['Bay 2 at','dusk again','A red','light'])
  assert.deepEqual(l.right.map(x=>x.text),['signals','boats','We go slowly','on'])
})

test('the night edition trades a row of space for a lower penalty',()=>{
  assert.equal(choose(demo,11),null)
  assert.equal(choose(demo,12).score,902)
  assert.equal(greedy(night,12),null)
  assert.equal(sequential(night,12),null)
  assert.equal(choose(demo,13).score,297)
  assert.equal(greedy(night,13).score,383)
  assert.equal(sequential(night,13).score,297)
})

test('all example scores agree with line and balance components',()=>{
  for(const l of demo.layouts){
    const c=costs(l)
    assert.equal(c.ragged+36*c.hyphens+c.balance,l.score)
    assert.equal(Math.max(l.left.length,l.right.length),l.height)
    for(const x of [...l.left,...l.right])assert.ok(x.text.length>0&&x.text.length<=x.cap)
  }
})

test('forty full rows per column fit, an eighty-first line cannot',()=>{
  const full='X'.repeat(12)
  const r=solve(job([words(80,full)]))
  assert.deepEqual(r.layouts.map(l=>[l.height,l.score]),[[40,0]])
  assert.deepEqual(solve(job([words(81,full)])).layouts,[])
})

test('input and report are independent snapshots',()=>{
  const j=job(['a','b'])
  const r=solve(j)
  j.paragraphs[0]='z'
  assert.equal(r.job.paragraphs[0],'a')
})

test('reject invalid width, inset combinations and unknown fields',()=>{
  const bad=extra=>()=>validate(job(['A'],extra))
  for(const width of [11,65,20.2,null,true,'12'])assert.throws(bad({width}),/width/)
  for(const [inset,depth] of [[0,1],[1,0],[7,1],[1,9],[-1,2],[1,2.5]])
    assert.throws(bad({inset,depth}),/inset/)
  assert.throws(bad({unknown:1}),/fields/)
  assert.throws(()=>validate(null),/fields/)
})

test('reject invalid copy and report the offending paragraph',()=>{
  for(const p of ['',' a','a ','a  b','A\nB','café','\x7f',3])
    assert.throws(()=>validate(job(['OK',p])),/text 2/)
  for(const p of ['~A','A~','A~~B','1~a','x~9','A ~B','A~ B'])
    assert.throws(()=>validate(job(['OK',p])),/break 2/)
  for(const ps of [null,'copy',[],Array(25).fill('x')])
    assert.throws(()=>validate(job(ps)),/paragraphs/)
})

test('fragment and character limits apply to totals across all paragraphs',()=>{
  validate(job([words(1198),'a~b']))
  assert.throws(()=>validate(job([words(1199),'a~b'])),/size/)
  validate(job(['x'.repeat(3000),'y'.repeat(3000)]))
  assert.throws(()=>validate(job(['x'.repeat(3000),'y'.repeat(3001)])),/size/)
})

test('JSON round trips quoted text and rejects ambiguous encodings',()=>{
  const j=job(['"A B"','C\\D'])
  assert.deepEqual(parse(JSON.stringify(j,null,2)),j)
  const raw=JSON.stringify(j)
  assert.throws(()=>parse(raw.replace('{','{"width":12,')),/encoding/)
  assert.throws(()=>parse(raw.replace('12','1.2e1')),/encoding/)
  assert.throws(()=>parse(' '.repeat(1048577)),/size/)
})

test('SVG preserves printable symbols as text, never markup',()=>{
  const j=job(['<script>&','A&amp;B'])
  const svg=proof(j,choose(solve(j)))
  assert.match(svg,/&lt;script&gt;&amp;/)
  assert.match(svg,/A&amp;amp;B/)
  assert.doesNotMatch(svg,/<script|href=/i)
  assert.equal((svg.match(/<text /g)||[]).length,2)
  assert.throws(()=>proof(j,null),/no fit/)
})

const cli=(...args)=>spawnSync(process.execPath,['cli.mjs',...args],{cwd:import.meta.dirname,encoding:'utf8'})
const src='examples/night.json'
test('CLI reproduces the archived plan, demonstration and rendered proof',()=>{
  const plan=cli('plan',src)
  assert.equal(plan.status,0)
  assert.equal(plan.stdout,readFileSync(new URL('./evidence/plan.json',import.meta.url),'utf8'))
  assert.equal(cli('verify',src,'evidence/plan.json').stdout,'Verified\n')
  assert.equal(cli('svg',src,'12').stdout,proof(night,choose(demo,12)))
  assert.match(cli('demo').stdout,/Row limit 12 joint 902/)
})

test('CLI refuses altered text, insufficient rows and invalid invocations without partial output',()=>{
  for(const [args,error] of [
    [['verify',src,'evidence/damaged.json'],/Report mismatch/],
    [['svg',src,'11'],/no fit/],
    [['svg',src,'41'],/limit/],
    [['plan','examples'],/Invalid file/],
    [['plan','LICENSE'],/Invalid JSON/],
    [['demo','extra'],/demo/]
  ]){
    const result=cli(...args)
    assert.equal(result.status,1)
    assert.equal(result.stdout,'')
    assert.match(result.stderr,error)
  }
})

test('prefilled comparison tables match per-limit baseline costs',async()=>{
  const {compare,greedy,sequential}=await import('./baselines.mjs')
  for(const j of [night,job(['A','B']),job(['A']),job(['Bay 2 at dusk again','A red light signals boats','We go slowly on'])]){
    const [g,s]=compare(j)
    for(let h=1;h<=40;h++){
      assert.equal(g[h]?.score,greedy(j,h)?.score)
      assert.equal(s[h]?.score,sequential(j,h)?.score)
    }
  }
})
