import {useState} from 'react';
import { MoveHorizontal,Unlink,Link,Palette,Ellipsis,Trash2,Check } from 'lucide-react';
import {orderedMounts,regroupMount,removeMount} from '../mounts';
import type {Setup} from '../setup';
import type {MonitorLayout} from '../monitors';

export function MountToolbar({setup,index,apply,change,move,moving,inspect,options,notify}:{
 setup:Setup;index:number;apply:(l:MonitorLayout,i:number)=>void;change:(patch:Partial<Setup>)=>void;move:()=>void;moving:boolean;inspect:()=>void;options:()=>void;notify:(msg:string)=>void
}){
 const [menu,setMenu]=useState('');
 const groups=orderedMounts(setup),pos=groups.findIndex(g=>g.indices.includes(index)),g=groups[pos];
 if(!g)return null;
 const {key,type,indices}=g;
 const pair=type==='single'&&groups[pos+1]?.type==='single';
 const label=({single:'single arm',dual:'dual arm',superwide:'heavy duty arm',stacked:'vertical stand',quad:'vertical stand'})[type];
 const name=String.fromCharCode(65+groups.filter(x=>x.key<key).length);
 const toggle=(s:string)=>setMenu(menu===s?'':s);
 const finish=setup.armFinish??setup.finish;
 return <div className="assembly-bar" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu('')}} onKeyDown={e=>{if(menu&&e.key==='Escape'){e.stopPropagation();setMenu('')}}}>
 <div className="tool-strip" role="group" aria-label="Mount controls">
 <button aria-pressed={moving} onClick={()=>{setMenu('');move()}} title="Move the whole mount by dragging an attached display"><MoveHorizontal/>Move</button>
 {(type==='dual'||pair)&&<button onClick={()=>{setMenu('');const next=regroupMount(setup,key);if(next)apply(next.layout,next.selected+(type==="dual"?indices.indexOf(index):0));else notify('Not enough clearance for this change.')}}>{pair?<Link/>:<Unlink/>}{pair?'Pair':'Split'}</button>}
 {(type==='single'||type==='dual')&&<button aria-expanded={menu==='finish'} onClick={()=>toggle('finish')}><Palette/>Finish</button>}
 <button aria-label="Mount options" aria-expanded={menu==='more'} onClick={()=>toggle('more')}><Ellipsis/></button>
 <button aria-label="Remove mount" title={'Remove '+label+' '+name+' and '+indices.length+(indices.length===1?' screen':' screens')} className="delete-arm" onClick={()=>apply(removeMount(setup,key),-1)}><Trash2/></button>
 </div>
 {menu==='finish'&&<div className="screen-menu"><small>All standard arms</small>{(['black','white'] as const).map(c=><button key={c} onClick={()=>{change({armFinish:c});setMenu('')}}>{c==='white'?'Pure White':'Black'} {finish===c&&<Check size={13}/>}</button>)}<button onClick={()=>{change({armFinish:undefined});setMenu('')}}>Match desk</button></div>}
 {menu==='more'&&<div className="screen-menu"><button onClick={()=>{setMenu('');inspect()}}>Inspect clamps</button><button onClick={options}>Mount settings</button></div>}
 </div>
}
