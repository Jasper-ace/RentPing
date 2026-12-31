'use client';

import Image from 'next/image';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Building2,Film,Play,ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react';

export function ListingPhoto({src,alt,hasVideo=false}:{src?:string;alt:string;hasVideo?:boolean}){
  return <div className="market-listing-photo">{src?<Image src={src} alt={alt} fill unoptimized sizes="(max-width:760px) 100vw, 800px"/>:<div className="market-photo-empty">{hasVideo?<Film size={36} strokeWidth={1.4}/>:<Building2 size={36} strokeWidth={1.4}/>}<span>{hasVideo?'Video walkthrough':'No photo yet'}</span></div>}</div>;
}

export function ListingVideo({src,title}:{src?:string;title:string}){
  const [failed,setFailed]=useState(false);
  const router=useRouter();
  return <div className="market-video-player">{src&&!failed?
    <video src={src} aria-label={title+' video walkthrough'} controls playsInline preload="metadata" onError={()=>setFailed(true)}/>
    :<div className="market-video-unavailable"><Film size={28}/><p>Video could not be loaded.</p><button className="button button-outline" onClick={()=>{setFailed(false);router.refresh();}}><RefreshCw size={15}/> Reload video</button></div>}</div>;
}

type Item={kind:'photo'|'video';path:string;src?:string;label:string};
export function ListingMediaGallery({title,photoPaths,photos,videoPath,videoSrc,favorite}:{title:string;photoPaths:string[];photos:Record<string,string>;videoPath?:string|null;videoSrc?:string;favorite?:React.ReactNode}){
  const items:Item[]=[...photoPaths.map((path,i):Item=>({kind:'photo',path,src:photos[path],label:'Photo '+(i+1)})),...(videoPath?[{kind:'video' as const,path:videoPath,src:videoSrc,label:'Video walkthrough'}]:[])];
  const [selected,setSelected]=useState(0);
  const index=Math.min(selected,Math.max(0,items.length-1)),item=items[index];
  const move=(delta:number)=>setSelected((index+delta+items.length)%items.length);
  return <section className="market-detail-gallery" aria-label="Rental photos and video">
    <div className="market-detail-cover">
      {item?.kind==='video'?<ListingVideo key={item.path+'|'+item.src} src={item.src} title={title}/>:<ListingPhoto src={item?.src} alt={title+(item?' — '+item.label:'')}/>}
      <div className="market-gallery-favorite">{favorite}</div>
      {items.length>1&&<><button className="market-gallery-arrow previous" type="button" aria-label="Previous media" onClick={()=>move(-1)}><ChevronLeft size={20}/></button><button className="market-gallery-arrow next" type="button" aria-label="Next media" onClick={()=>move(1)}><ChevronRight size={20}/></button><span className="market-gallery-counter">{index+1} / {items.length}</span></>}
    </div>
    {items.length>1&&<div className="market-gallery-thumbs">{items.map((entry,i)=><button type="button" key={entry.path} aria-label={'View '+entry.label.toLowerCase()} aria-pressed={index===i} className={'market-gallery-thumb'+(index===i?' selected':'')} onClick={()=>setSelected(i)}>{entry.kind==='video'?<div className="market-gallery-video-thumb"><Play size={22} fill="currentColor"/><span>Video</span></div>:<ListingPhoto src={entry.src} alt={entry.label}/>}</button>)}</div>}
    {items.length>0&&<p className="market-media-label">{item?.kind==='video'?'Video walkthrough':item?.label}{items.length>1?' · Select a photo or video to view':''}</p>}
  </section>;
}
