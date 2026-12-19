const ORIGIN = "https://studiolumimusic-sudo.github.io";
async function authorized(request, env) {
 const token=request.headers.get("Authorization")||"";
 if(!token.startsWith("Bearer ")||token.length<8)return {ok:false,reason:"TOKEN_MISSING_OR_INVALID"};
 try{
  const response=await env.MAIN_AUTH.fetch(new Request("https://lumi-auth.internal/api/auth/verify",{method:"POST",headers:{"Authorization":token,"Origin":ORIGIN}}));
  if(!response.ok)return {ok:false,reason:"AUTH_UPSTREAM_HTTP_"+response.status};
  const data=await response.json().catch(()=>({}));
  const accountId=typeof data.account?.id==="string"?data.account.id:"";
  const role=data.account?.role;
  return accountId&&(role==="owner"||role==="customer")
   ?{ok:true,accountId,role}
   :{ok:false,reason:"AUTH_ACCOUNT_ID_OR_ROLE_INVALID"};
 }catch{return {ok:false,reason:"AUTH_SERVICE_BINDING_FAILED"};}
}
async function readBodyLimited(request,maxBytes){
 const declaredLength=Number(request.headers.get("Content-Length"));
 if(Number.isFinite(declaredLength)&&declaredLength>maxBytes)return {tooLarge:true,text:""};
 if(!request.body)return {tooLarge:false,text:""};
 const reader=request.body.getReader();
 const chunks=[];
 let total=0;
 while(true){
  const part=await reader.read();
  if(part.done)break;
  total+=part.value.byteLength;
  if(total>maxBytes){
   try{await reader.cancel();}catch{}
   return {tooLarge:true,text:""};
  }
  chunks.push(part.value);
 }
 const bytes=new Uint8Array(total);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return {tooLarge:false,text:new TextDecoder().decode(bytes)};
}
function json(data,status=200){
 return new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET, POST, DELETE, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Vary":"Origin"}});
}
export default {
 async fetch(request,env){
  const origin=request.headers.get("Origin")||"";
  if(request.method==="OPTIONS")return origin===ORIGIN?new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Methods":"GET, POST, DELETE, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Max-Age":"86400","Vary":"Origin"}}):new Response(null,{status:403});
  if(origin!==ORIGIN)return json({error:"Origem não autorizada."},403);
  const parts=new URL(request.url).pathname.split("/").filter(Boolean);
  const deletionList=parts.length===3&&parts[0]==="api"&&parts[1]==="cloud"&&parts[2]==="deletions"&&request.method==="GET";
  const libraryRoute=parts[0]==="api"&&parts[1]==="cloud"&&["projects","ideas"].includes(parts[2])&&((parts.length===3&&["GET","POST"].includes(request.method))||(parts.length===4&&request.method==="DELETE"&&/^[A-Za-z0-9_-]{1,100}$/.test(parts[3])));
  if(!deletionList&&!libraryRoute)return json({error:"Rota não encontrada."},404);
  const auth=await authorized(request,env);
  if(!auth.ok)return json({error:"Acesso protegido. Entre novamente no Lumi."},401);
  try{
   if(deletionList){
    const result=await env.LUMI_DB.prepare("SELECT kind, record_id, deleted_at FROM lumi_deletions WHERE owner_id = ? ORDER BY deleted_at DESC").bind(auth.accountId).all();
    return json({ok:true,items:(result.results||[]).map(row=>({kind:row.kind,id:row.record_id,deletedAt:row.deleted_at}))});
   }
   const kind=parts[2]==="projects"?"project":"idea";
   const recordId=parts[3]||"";
   if(request.method==="GET"){
    const result=await env.LUMI_DB.prepare("SELECT id, payload, updated_at FROM lumi_documents WHERE owner_id = ? AND kind = ? ORDER BY updated_at DESC LIMIT 200").bind(auth.accountId,kind).all();
    return json({ok:true,items:(result.results||[]).map(row=>({id:row.id,payload:JSON.parse(row.payload),updatedAt:row.updated_at}))});
   }
   if(request.method==="POST"){
    const limitedBody=await readBodyLimited(request,150000);
    if(limitedBody.tooLarge)return json({error:"Registro muito grande."},413);
    const raw=limitedBody.text;
    let body;try{body=JSON.parse(raw)}catch{return json({error:"JSON inválido."},400)}
    if(!body||typeof body!=="object"||Array.isArray(body)||!body.payload||typeof body.payload!=="object"||Array.isArray(body.payload))return json({error:"Envie um registro válido."},400);
    const id=typeof body.id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(body.id)?body.id:crypto.randomUUID();
    const payload=JSON.stringify(body.payload);
    if(payload.length>140000)return json({error:"O conteúdo ultrapassa o limite permitido."},413);
    const updatedAt=new Date().toISOString();
    const write=await env.LUMI_DB.prepare("INSERT INTO lumi_documents (id, owner_id, kind, payload, updated_at) SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM lumi_deletions WHERE owner_id = ? AND kind = ? AND record_id = ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at WHERE lumi_documents.owner_id = excluded.owner_id AND lumi_documents.kind = excluded.kind AND NOT EXISTS (SELECT 1 FROM lumi_deletions WHERE owner_id = ? AND kind = ? AND record_id = ?)").bind(id,auth.accountId,kind,payload,updatedAt,auth.accountId,kind,id,auth.accountId,kind,id).run();
    const tombstone=await env.LUMI_DB.prepare("SELECT 1 AS deleted FROM lumi_deletions WHERE owner_id = ? AND kind = ? AND record_id = ? LIMIT 1").bind(auth.accountId,kind,id).first();
    if(tombstone)return json({error:"Este registro foi excluído e não pode ser restaurado por uma sincronização antiga.",code:"RECORD_DELETED"},409);
    if(!write.meta||write.meta.changes===0)return json({error:"Conflito ao guardar o registro."},409);
    return json({ok:true,id,updatedAt});
   }
   if(request.method==="DELETE"){
    if(!recordId)return json({error:"Informe o identificador do registro."},400);
    const deletedAt=new Date().toISOString();
    await env.LUMI_DB.batch([
     env.LUMI_DB.prepare("INSERT INTO lumi_deletions (owner_id, kind, record_id, deleted_at) VALUES (?, ?, ?, ?) ON CONFLICT(owner_id, kind, record_id) DO UPDATE SET deleted_at = excluded.deleted_at").bind(auth.accountId,kind,recordId,deletedAt),
     env.LUMI_DB.prepare("DELETE FROM lumi_documents WHERE id = ? AND owner_id = ? AND kind = ?").bind(recordId,auth.accountId,kind)
    ]);
    return json({ok:true,id:recordId,deletedAt});
   }
  }catch(error){return json({error:"Falha ao acessar a biblioteca em nuvem."},500)}
 }
};
