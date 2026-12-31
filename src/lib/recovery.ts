/** Normalize a recovery credential without following or trusting an email URL. */
export function recoveryCredential(value:string,supabaseUrl:string|undefined):{kind:'code';token:string}|{kind:'link';token_hash:string}|null {
  const text=value.trim();
  if(/^\d{6}$/.test(text))return {kind:'code',token:text};
  if(!supabaseUrl||text.length>2048)return null;
  try{
    const url=new URL(text),configured=new URL(supabaseUrl);
    if(url.origin!==configured.origin||url.pathname!=='/auth/v1/verify'||url.username||url.password||url.hash)return null;
    const tokens=url.searchParams.getAll('token'),types=url.searchParams.getAll('type');
    if(tokens.length!==1||types.length!==1||types[0]!=='recovery'||!/^(?:pkce_)?(?:[a-f0-9]{56}|[a-f0-9]{64})$/.test(tokens[0]))return null;
    return {kind:'link',token_hash:tokens[0]};
  }catch{return null;}
}
