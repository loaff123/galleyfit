import {solve,choose} from './core.mjs'
import {compare} from './baselines.mjs'
import {costs,proof,parse} from './formats.mjs'

const $=id=>document.getElementById(id)
const t=(en,zh)=>cn?zh:en
function el(name,text){
  const node=document.createElement(name)
  node.textContent=text
  return node
}
let cn=false,example,result,custom=false,selected=0,actual=false,shown
const bound=()=>Number($('limit').value)
let last,tables
function display(){
  if(!result)return
  $('work').hidden=false
  const {job,layouts}=result,h=bound(),min=layouts[0]?.height
  const methods=[t('Joint','联合排版'),t('Greedy','贪心法'),t('Sequential','分步法')]
  if(last!==job){tables=compare(job);last=job}
  const trials=[choose(result,h),tables[0][h],tables[1][h]]
  if(!trials[selected])selected=0
  shown=trials[selected]
  $('name').textContent=custom?t('Custom copy','自定义文稿'):t('Night market / 01','夜市 / 01')
  $('grid').textContent=t('Cells ','栏宽 ')+job.width+' · '+t('Inset ','占位 ')+job.inset+' × '+job.depth
  $('value').textContent=h
  $('less').disabled=h===1
  $('more').disabled=h===40
  $('min').disabled=!min
  $('choices').replaceChildren()
  for(const [i,item] of trials.entries()){
    const btn=el('button',methods[i])
    btn.append(el('b',item?.score??t('No fit','未找到')))
    btn.disabled=!item
    btn.setAttribute('aria-pressed',i===selected)
    btn.onclick=()=>{
      selected=i
      display()
      $('choices').children[i].focus({preventScroll:true})
    }
    $('choices').append(btn)
  }
  $('note').textContent=h===12&&!custom?t('Try 13 rows to compare all three methods.','试试 13 行，比较三种排法。'):t('Compare methods by cost. Lower is better.','点击比较各排法，代价越低越好。')
  $('empty').hidden=!!shown
  $('preview').replaceChildren()
  $('metrics').replaceChildren()
  $('text').replaceChildren()
  $('svg').disabled=$('zoom').disabled=!shown
  if(shown){
    const {ragged,hyphens,balance}=costs(shown)
    for(const [label,value] of [
      [t('Left / right rows','左栏 / 右栏'),shown.left.length+' / '+shown.right.length],
      [t('Uneven lines','行尾不齐'),ragged],
      [t('Hyphens','断词'),hyphens+' × 36'],
      [t('Height penalty','栏高差罚分'),balance],
      [t('Total cost','总代价'),shown.score]
    ]){
      const row=el('div',label)
      row.className='bar'
      row.append(el('b',value))
      $('metrics').append(row)
    }
    const xml=new DOMParser().parseFromString(proof(job,shown),'image/svg+xml')
    $('preview').append(document.importNode(xml.documentElement,true))
    for(const col of [shown.left,shown.right])$('text').append(el('pre',col.map(x=>x.text+(x.end?'\n':'')).join('\n')))
  }else{
    const reason=min?t('Needs at least '+min+' rows. Try the shortest fit.','至少需要 '+min+' 行，请试用最少行数。'):
      t('No fit within 40 rows. Check long words, paragraph splits and the inset.','40 行内无法排下，请检查长词、跨栏段落及占位。')
    $('empty').textContent=reason
    $('metrics').textContent=reason
    $('text').textContent=reason
  }
  $('preview').classList.toggle('actual',actual)
  $('zoom').setAttribute('aria-pressed',actual)
  for(const [i,btn] of [...$('trials').children].entries()){
    const score=choose(result,i+1)?.score??'—'
    btn.replaceChildren(String(i+1),el('b',score))
    btn.setAttribute('aria-pressed',h===i+1)
    btn.setAttribute('aria-label',t('Row limit ','行数上限 ')+(i+1)+t(', joint cost ','，联合代价 ')+score)
  }
}
function limit(h){
  $('limit').value=h
  selected=0
  display()
}
for(let i=1;i<=40;i++){
  const button=el('button',i)
  button.onclick=()=>limit(i)
  $('trials').append(button)
}
$('min').onclick=()=>limit(result.layouts[0].height)
$('more').onclick=()=>limit(bound()+1)
$('less').onclick=()=>limit(bound()-1)
$('limit').oninput=()=>limit(bound())
$('zoom').onclick=()=>{actual=!actual;display()}
function reset(){
  custom=false
  actual=false
  result=solve(example)
  limit(12)
}
$('reset').onclick=reset
function language(){
  document.documentElement.lang=t('en','zh-Hans')
  $('lang').textContent=t('简体中文','English')
  for(const node of document.querySelectorAll('[data-t]'))node.textContent=t(...node.dataset.t.split('|'))
  for(const node of document.querySelectorAll('[data-label]'))node.setAttribute('aria-label',t(...node.dataset.label.split('|')))
  display()
}
$('lang').onclick=()=>{cn=!cn;language()}
$('help').onclick=()=>$('guide').showModal()
for(const btn of document.querySelectorAll('.close'))btn.onclick=()=>btn.closest('dialog').close()
$('edit').onclick=()=>{
  const job=result?.job??{width:36,inset:0,depth:0,paragraphs:[]}
  for(const k of ['width','inset','depth'])$(k).value=job[k]
  $('copy').value=job.paragraphs.join('\n')
  $('invalid').textContent=''
  $('editor').showModal()
}
$('apply').onclick=()=>{
  try{
    result=solve({width:$('width').valueAsNumber,inset:$('inset').valueAsNumber,
      depth:$('depth').valueAsNumber,paragraphs:$('copy').value.split('\n')})
  }catch(e){
    const [code,index]=e.message.split(' ')
    $('invalid').textContent=({
      width:t('Set 12–64 whole cells.','栏宽请填 12–64 的整数。'),
      inset:t('Check inset dimensions. Leave six cells or more.','请检查占位，至少留出 6 格。'),
      text:t('Check ASCII, spaces and empty lines in paragraph ','请检查字符、空格或空行，段号 ')+index,
      break:t('Place ~ between letters in paragraph ','请将 ~ 放在两个英文字母之间，段号 ')+index,
      paragraphs:t('Use 1–24 paragraphs.','请输入 1–24 段。'),
      size:t('Too many characters or fragments.','字符或词段超限。')
    })[code]||t('Check copy.','请检查文稿。')
    return
  }
  custom=true
  $('editor').close()
  limit(bound())
}
for(const id of ['input','report','svg'])$(id).onclick=()=>{
  const svg=id==='svg'
  const body=svg?proof(result.job,shown):JSON.stringify(id==='input'?result.job:result)+'\n'
  const link=el('a','')
  link.href=URL.createObjectURL(new Blob([body],{type:svg?'image/svg+xml':'application/json'}))
  link.download=svg?'proof.svg':id+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
language()
try{
  const res=await fetch('./examples/night.json')
  if(!res.ok)throw Error('example')
  example=parse(await res.text())
  if(!custom)reset()
  $('reset').disabled=false
}catch{
  $('error').textContent='Example unavailable. Edit copy or reload. / 示例未载入，请编辑文稿或刷新。'
}
