'use client';

import {useState,useTransition,useRef} from 'react';
import {createClient} from '@supabase/supabase-js';
import {Film,Upload,Trash2,LoaderCircle} from 'lucide-react';
import {prepareListingVideo,completeListingVideo,removeListingVideo} from '@/app/marketplace-actions';
import {isMp4Video,LISTING_VIDEO_BUCKET} from '@/lib/marketplace-model';
import {ListingVideo} from './listing-media';

export function VideoUpload({listing,title,path,ready,src,canUpload}:{listing:string;title:string;path:string|null;ready:boolean;src?:string;canUpload:boolean}){
  const [pending,startTransition]=useTransition();
  const [stage,setStage]=useState('');
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [reserved,setReserved]=useState<string|null>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const storedPath=path??reserved;

  function upload(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const file=fileInput.current?.files?.[0];if(!file||pending)return;
    setError('');setMessage('');
    startTransition(async()=>{
      try{
        setStage('Checking video…');
        if(!isMp4Video(new Uint8Array(await file.slice(0,12).arrayBuffer()),file.size,file.type)){setError('Choose an MP4 video up to 20 MB. For best playback, use H.264 video with AAC audio.');return;}
        setStage('Preparing upload…');
        const prepared=await prepareListingVideo(listing,file.size);
        if(prepared.path)setReserved(prepared.path);
        if(prepared.completed){setMessage('Walkthrough video uploaded.');return;}
        if(prepared.error||!prepared.path||!prepared.token){setError(prepared.error??'Upload could not be prepared.');return;}
        setStage('Uploading video… Keep this page open.');
        const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
        const video=new Blob([file],{type:'video/mp4'});
        const {error:uploadError}=await db.storage.from(LISTING_VIDEO_BUCKET).uploadToSignedUrl(prepared.path,prepared.token,video,{contentType:'video/mp4',upsert:false});
        if(uploadError){setError('Upload did not complete. Try again, or discard the unfinished upload.');return;}
        setStage('Finishing video…');
        const result=await completeListingVideo(listing,prepared.path);
        if(result.error){setError(result.error);return;}
        if(fileInput.current)fileInput.current.value='';
        setMessage(result.success??'Video uploaded.');
      }catch{setError('Upload interrupted. Please try again.');}
      finally{setStage('');}
    });
  }

  function remove(){
    if(!storedPath||pending)return;
    setError('');setMessage('');
    startTransition(async()=>{
      setStage('Removing video…');
      try{const result=await removeListingVideo(listing,storedPath);if(result.error)setError(result.error);else{setReserved(null);setMessage(result.success??'Video removed.');}}
      catch{setError('Unable to remove the video. Please try again.');}
      finally{setStage('');}
    });
  }

  return <section className="market-video-upload form">
    <div className="market-video-upload-heading"><Film size={20}/><div><h4>Video walkthrough</h4><p>Show tenants around the rental with one short video.</p></div><span className="badge">{ready?'1':'0'}/1</span></div>
    {ready?<ListingVideo key={src} src={src} title={title}/>:canUpload?<form className="form" onSubmit={upload}>
      <label className="field"><span>Add rental video</span><input ref={fileInput} type="file" name="video" accept="video/mp4,.mp4" required disabled={pending}/></label>
      <button className="button button-outline" type="submit" disabled={pending}><Upload size={16}/> Upload video</button>
      <p className="form-note">MP4, up to 20 MB. For best compatibility use H.264 video with AAC audio. Upload only media you have permission to share.</p>
    </form>:null}
    {storedPath&&<button className="button button-outline" type="button" disabled={pending} onClick={remove}><Trash2 size={16}/>{ready?'Remove video':'Discard unfinished upload'}</button>}
    {pending&&<p className="market-upload-status" role="status"><LoaderCircle size={16} className="market-upload-spinner"/>{stage||'Working…'}</p>}
    {error&&<p className="form-result error" role="alert">{error}</p>}
    {message&&<p className="form-result success" role="status">{message}</p>}
  </section>;
}
