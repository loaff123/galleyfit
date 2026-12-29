import {validate} from './core.mjs'
export function parse(raw){
  if(raw.length>1048576)throw Error('size')
  const job=JSON.parse(raw)
  // Preserve significant spaces inside paragraph strings. Reject duplicate
  // keys or alternate encodings that would not survive a canonical round trip.
  const compact=raw.replace(/"(?:[^"\\]|\\.)*"|\s+/g,x=>x.startsWith('"')?x:'')
  if(compact!==JSON.stringify(job))throw Error('encoding')
  return validate(job)
}
export function costs(layout){
  const lines=[...layout.left,...layout.right]
  const ragged=lines.reduce((sum,l)=>sum+(l.end?0:(l.cap-l.text.length)**2),0)
  const hyphens=lines.filter(l=>l.hyphen).length
  const balance=16*(layout.left.length-layout.right.length)**2
  return {ragged,hyphens,balance}
}
const escapeXML=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
// The illustration uses the same inset as the solver, including a clear edge.
function seal(w,h){
  if(!w)return ''
  const side=Math.min(w,h)
  return `<g transform="translate(18 18)">
<rect width="${w}" height="${h}" fill="#193e42"/>
<g transform="translate(${(w-side)/2} ${(h-side)/2}) scale(${side/100})">
<circle cx="50" cy="50" r="38" fill="#ffb35c"/>
<path d="M10 49H90M10 57H90M10 66H90M10 76H90" stroke="#193e42" stroke-width="4"/>
<path d="M50 3V97M3 50H97" stroke="#fff5dc" stroke-width="2"/>
</g></g>`
}
export function proof(job,l){
  if(!l)throw Error('no fit')
  const w=job.width*10,h=l.height*24
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="${2*w+76}" height="${h+36}" viewBox="0 0 ${2*w+76} ${h+36}" role="img" aria-label="Two-column proof">
<rect width="100%" height="100%" fill="#fffdf5"/>
<path stroke="#c4c0ae" d="M${w+38} 18v${h}"/>
${seal(job.inset?job.inset*10-8:0,job.depth*24-5)}
<g text-rendering="geometricPrecision" font-family="monospace" font-size="16" fill="#172b30">`]
  for(const [col,lines] of [l.left,l.right].entries()){
    for(const [i,line] of lines.entries()){
      const x=18+col*(w+40)+w-line.cap*10
      const y=i*24+35
      parts.push(`<text x="${x}" y="${y}" textLength="${line.text.length*10}" lengthAdjust="spacingAndGlyphs">${escapeXML(line.text)}</text>`)
      if(line.end)parts.push(`<path d="M${x-7} ${y-5}h5" stroke="#a54023" stroke-width="3"/>`)
    }
  }
  return [...parts,'</g></svg>',''].join('\n')
}
