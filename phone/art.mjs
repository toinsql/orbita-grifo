import {chromium} from 'playwright'
import {readFileSync,writeFileSync} from 'node:fs'
import {transformWithOxc} from 'vite'
const src=readFileSync('src.jsx','utf8')
const parts=src.slice(src.indexOf('const colors'),src.indexOf('const icons'))+src.slice(src.indexOf('function Avatar'),src.indexOf('function Btn'))+src.slice(src.indexOf('function Chair'),src.indexOf('const emojis'))
const {code}=await transformWithOxc(parts,'art.jsx',{jsx:{runtime:'classic'}})
const b=await chromium.launch({executablePath:'/usr/bin/chromium'})
const page=await b.newPage()
await page.addScriptTag({content:readFileSync("art.js","utf8").replace("export function","function")+code})
const all=await page.evaluate(async()=>{
 const pics={}
 const canvas=document.createElement('canvas'),c=canvas.getContext("2d")
 for(const sky of [false,true]){
 canvas.width=sky?292:480;canvas.height=sky?160:360;draw(canvas,0,sky);pics[sky?'sky':'room']=canvas.toDataURL()
 }
 window.React={createElement(tag,attrs,...children){
 if(tag==='button')return children[0]
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
 for(const [name,val] of Object.entries(attrs||{}))el.setAttribute(name==="shapeRendering"?"shape-rendering":name,val)
 el.append(...children.flat());return el
 }}
 window.socket={id:'other'};window.Plus='g'
 for(let n=0;n<=6;n++){
 let svg=n===6?Chair({i:0}):Avatar({n})
 canvas.width=n===6?84:24;canvas.height=n===6?64:24
 let image=new Image()
 image.src='data:image/svg+xml,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
 await image.decode()
 c.drawImage(image,0,0,canvas.width,canvas.height)
 pics[n===6?'chair':'pet'+n]=canvas.toDataURL()
 }
 return pics
})
for(const [name,pic] of Object.entries(all))writeFileSync('phone/assets/'+name+'.png',Buffer.from(pic.split(',')[1],'base64'))
await b.close()
