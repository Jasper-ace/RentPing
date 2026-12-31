import sharp from 'sharp';
import {acceptedImage,MAX_ID_IMAGE_BYTES} from './verification-model';

// Decode rather than trusting MIME/extension. Output JPEG without EXIF or any
// embedded metadata. Pixel and byte limits protect the image decoder.
export async function normalizeIdentityImage(data:Uint8Array){
  if(!acceptedImage(data))throw new Error('Choose a JPEG or PNG image up to 2 MB.');
  const image=sharp(data,{limitInputPixels:16_000_000,failOn:'error',animated:false});
  const meta=await image.metadata();
  if(!['jpeg','png'].includes(meta.format??'')||!meta.width||!meta.height||meta.width<250||meta.height<180||(meta.pages??1)>1)throw new Error('Choose a clear, single-page ID image.');
  const output=await image.rotate().resize({width:1800,height:1800,fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).jpeg({quality:85,mozjpeg:true}).toBuffer();
  if(output.length>MAX_ID_IMAGE_BYTES)throw new Error('The image is too large. Resize it and try again.');
  return output;
}
