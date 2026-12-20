/* Lumi free studio enhancements: local-only, no paid services or provider calls. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const safeText=(value)=>String(value??"");
 const accountKey=()=>String(typeof lumiAccountId!=="undefined"?lumiAccountId:"guest");
 const setStatus=(message)=>{const node=$("lumiPlayerStatus");if(node)node.textContent=message;};

 // 4) Connectivity status: local tools remain usable offline; remote generation is not attempted here.
 const connectivity=document.createElement("div");
 connectivity.className="lumi-connectivity";
 connectivity.setAttribute("role","status");
 connectivity.setAttribute("aria-live","polite");
 connectivity.textContent=navigator.onLine?"Ligação disponível · ferramentas locais prontas":"Sem ligação · projetos e ferramentas locais continuam disponíveis";
 const main=document.querySelector("main");
 if(main)main.prepend(connectivity);
 function updateConnectivity(){
  const online=navigator.onLine;
  connectivity.classList.toggle("is-offline",!online);
  connectivity.textContent=online?"Ligação disponível · ferramentas locais prontas":"Sem ligação · projetos e ferramentas locais continuam disponíveis; geração online indisponível";
 }
 window.addEventListener("online",updateConnectivity);
 window.addEventListener("offline",updateConnectivity);

 // 3) Fast creator presets and recoverable local draft. No external AI calls.
 const styleSelect=$("style");
 const presets=[
  {label:"Afrobeat",style:"Afrobeat",description:"Afrobeat moderno, groove dançante, baixo quente e percussão orgânica."},
  {label:"Kizomba",style:"Kizomba",description:"Kizomba romântica, guitarra suave, ritmo envolvente e atmosfera elegante."},
  {label:"Semba",style:"Afrobeat",description:"Semba angolano com guitarra rítmica, percussão viva e energia tradicional contemporânea."},
  {label:"R&B",style:"R&B",description:"R&B contemporâneo, harmonias suaves, groove moderno e interpretação emotiva."},
  {label:"Gospel",style:"Gospel",description:"Gospel inspirador, piano, harmonias vocais e crescimento emocional."},
  {label:"Kuduro",style:"Kuduro",description:"Kuduro enérgico, batida eletrónica, percussão forte e baixo marcado."}
 ];
 const presetHost=$("lumiCreatorPresets");
 if(presetHost&&styleSelect){
  presets.forEach(preset=>{
   const button=document.createElement("button");button.type="button";button.textContent=preset.label;
   button.addEventListener("click",()=>{
    styleSelect.value=preset.style;
    const description=$("description");
    if(description)description.value=preset.description.slice(0,400);
    if(typeof updateCreatorCounters==="function")updateCreatorCounters();
    saveDraft();
   });
   presetHost.appendChild(button);
  });
 }
 const draftFields=["name","style","vocalType","language","lyrics","description","lyricist","composer","producer","rightsNotes"];
 const draftKey="lumiCreatorDraft";
 function saveDraft(){
  try{
   const data={savedAt:new Date().toISOString(),fields:Object.fromEntries(draftFields.map(id=>[id,$(id)?.value??""]))};
   lumiLocalSet(draftKey,JSON.stringify(data));
  }catch(_){}
 }
 function restoreDraft(){
  try{
   const raw=lumiLocalGet(draftKey);if(!raw)return false;
   const data=JSON.parse(raw);if(!data||!data.fields)return false;
   draftFields.forEach(id=>{const node=$(id);if(node&&data.fields[id]!==undefined)node.value=data.fields[id];});
   if(typeof updateCreatorCounters==="function")updateCreatorCounters();
   setStatus("Rascunho local recuperado. Ainda não foi enviado para nenhum motor.");
   return true;
  }catch(_){return false;}
 }
 draftFields.forEach(id=>{const node=$(id);node?.addEventListener("input",saveDraft);node?.addEventListener("change",saveDraft);});
 const createPanel=document.querySelector("#create .lumi-create-panel");
 if(createPanel){
  const actions=document.createElement("div");actions.className="lumi-project-actions";
  const saveButton=document.createElement("button");saveButton.type="button";saveButton.textContent="Guardar rascunho neste dispositivo";saveButton.addEventListener("click",()=>{saveDraft();setStatus("Rascunho guardado apenas neste dispositivo.");});
  const restoreButton=document.createElement("button");restoreButton.type="button";restoreButton.textContent="Recuperar rascunho";
  restoreButton.addEventListener("click",()=>{if(!restoreDraft())setStatus("Não existe rascunho local disponível nesta conta.");});
  actions.append(saveButton,restoreButton);
  const projectActions=createPanel.querySelector(".lumi-project-actions");
  if(projectActions)projectActions.before(actions);else createPanel.appendChild(actions);
 }

 // 2) Repeat/shuffle controls use the existing local playlist and player only.
 const audio=$("lumiHomeAudio");
 const controls=document.querySelector(".lumi-player-controls");
 let repeatMode="off",shuffle=false;
 try{const state=JSON.parse(localStorage.getItem("lumiPlayerModes::"+accountKey())||"{}");repeatMode=["off","all","one"].includes(state.repeat)?state.repeat:"off";shuffle=state.shuffle===true;}catch(_){}
 function persistModes(){try{localStorage.setItem("lumiPlayerModes::"+accountKey(),JSON.stringify({repeat:repeatMode,shuffle}));}catch(_){}}
 function modeButton(id,label,title){const button=document.createElement("button");button.type="button";button.id=id;button.textContent=label;button.title=title;button.setAttribute("aria-pressed","false");return button;}
 if(controls&&audio&&typeof lumiPlayerNext==="function"){
  const oldNext=lumiPlayerNext,oldPrev=lumiPlayerPrev;
  audio.removeEventListener("ended",oldNext);
  lumiPlayerNext=function(){
   if(typeof lumiPlayerUpdateQueue==="function")lumiPlayerUpdateQueue();
   if(!Array.isArray(lumiHomeQueue)||!lumiHomeQueue.length)return;
   if(repeatMode==="one"&&!shuffle){audio.currentTime=0;audio.play().catch(()=>{});return;}
   let next;
   if(shuffle&&lumiHomeQueue.length>1){do{next=Math.floor(Math.random()*lumiHomeQueue.length);}while(next===lumiHomeIndex);}
   else{
    if(lumiHomeIndex>=lumiHomeQueue.length-1&&repeatMode==="off"){audio.pause();audio.currentTime=0;return;}
    next=lumiHomeIndex+1;
   }
   lumiPlayerSetSong(next,true);
  };
  lumiPlayerPrev=function(){
   if(audio.currentTime>3){audio.currentTime=0;return;}
   if(!Array.isArray(lumiHomeQueue)||!lumiHomeQueue.length)return;
   lumiPlayerSetSong(lumiHomeIndex<=0?lumiHomeQueue.length-1:lumiHomeIndex-1,true);
  };
  const prev=$("lumiPlayerPrev"),next=$("lumiPlayerNext");
  if(prev){const clone=prev.cloneNode(true);prev.replaceWith(clone);clone.addEventListener("click",lumiPlayerPrev);}
  if(next){const clone=next.cloneNode(true);next.replaceWith(clone);clone.addEventListener("click",lumiPlayerNext);}
  audio.addEventListener("ended",lumiPlayerNext);
  const modes=document.createElement("div");modes.className="lumi-player-modes";
  const repeatButton=modeButton("lumiRepeatMode","↻ Repetir","Alternar repetição: desligada, playlist ou faixa atual");
  const shuffleButton=modeButton("lumiShuffleMode","⤨ Aleatório","Ativar ou desativar reprodução aleatória");
  function updateModeButtons(){
   repeatButton.textContent=repeatMode==="off"?"↻ Repetir":repeatMode==="all"?"↻ Repetir tudo":"↻ Repetir faixa";
   repeatButton.setAttribute("aria-pressed",String(repeatMode!=="off"));
   repeatButton.title="Modo de repetição: "+(repeatMode==="off"?"desligado":repeatMode==="all"?"playlist":"faixa atual");
   shuffleButton.setAttribute("aria-pressed",String(shuffle));
   shuffleButton.textContent=shuffle?"⤨ Aleatório ativo":"⤨ Aleatório";
  }
  repeatButton.addEventListener("click",()=>{repeatMode=repeatMode==="off"?"all":repeatMode==="all"?"one":"off";persistModes();updateModeButtons();});
  shuffleButton.addEventListener("click",()=>{shuffle=!shuffle;persistModes();updateModeButtons();});
  modes.append(repeatButton,shuffleButton);controls.after(modes);updateModeButtons();
  if("mediaSession" in navigator){
   try{
    navigator.mediaSession.setActionHandler("play",()=>{if(audio.paused){const pending=audio.play();if(pending&&typeof pending.catch==="function")pending.catch(()=>{});}});
    navigator.mediaSession.setActionHandler("pause",()=>{if(!audio.paused)audio.pause();});
    navigator.mediaSession.setActionHandler("nexttrack",()=>lumiPlayerNext());
    navigator.mediaSession.setActionHandler("previoustrack",()=>lumiPlayerPrev());
   }catch(_){}
  }
 }

 // 1) Archive health: confirm local blobs exist, show pending provider-only tracks, and prompt portable backups.
 async function refreshProtection(){
  const host=$("lumiProtectionPanel");if(!host)return;
  try{
   const songs=typeof readGeneratedSongs==="function"?readGeneratedSongs():[];
   const records=typeof listLumiAudioRecords==="function"?await listLumiAudioRecords(accountKey()):[];
   const localIds=new Set((records||[]).map(record=>String(record.id)));
   const protectedCount=songs.filter(song=>song.localAudioId&&localIds.has(String(song.localAudioId))).length;
   const pending=songs.length-protectedCount;
   let storageText="Espaço local: informação não disponível neste navegador.";
   if(navigator.storage?.estimate){
    const estimate=await navigator.storage.estimate();
    if(Number.isFinite(estimate.usage)&&Number.isFinite(estimate.quota)){
     const used=(estimate.usage/1024/1024).toFixed(1),total=(estimate.quota/1024/1024).toFixed(0);
     storageText="Armazenamento deste navegador: "+used+" MB utilizados de aproximadamente "+total+" MB.";
    }
   }
   host.replaceChildren();
   const summary=document.createElement("strong");summary.textContent="Proteção da biblioteca: "+protectedCount+" de "+songs.length+" música(s) com cópia local confirmada.";
   const detail=document.createElement("div");detail.textContent=pending?pending+" música(s) ainda dependem de um link do fornecedor ou não têm cópia local confirmada. Esses links podem expirar.":songs.length?"Todas as músicas listadas têm cópia local confirmada neste dispositivo.":"As músicas criadas aparecerão aqui após serem guardadas.";
   const storage=document.createElement("div");storage.textContent=storageText;
   const caveat=document.createElement("div");caveat.textContent="A cópia local não é nuvem nem espaço ilimitado. Exporte um backup e guarde-o também em Ficheiros.";
   const backup=document.createElement("button");backup.type="button";backup.textContent="Exportar backup agora";backup.addEventListener("click",()=> $("exportLumiBackup")?.click());
   host.append(summary,detail,storage,caveat,backup);
  }catch(_){host.textContent="Não foi possível verificar o arquivo local. Exporte um backup e confirme as cópias em My Music.";}
 }
 const originalShow=typeof show==="function"?show:null;
 if(originalShow){show=function(id){originalShow(id);if(id==="library")refreshProtection();};}
 document.addEventListener("click",event=>{if(event.target?.id==="exportLumiBackup")setTimeout(refreshProtection,600);});
 window.addEventListener("storage",refreshProtection);
 const observerTarget=$("accessStatus")||$("accountStatus");
 if(observerTarget&&typeof MutationObserver!=="undefined"){
  new MutationObserver(()=>{refreshProtection();loadCreditHistory();}).observe(observerTarget,{childList:true,subtree:true,characterData:true});
 }
 refreshProtection();

 // 5) Customer credit transparency: read-only ledger; never query provider balances here.
 async function loadCreditHistory(){
  const panel=$("lumiCreditHistoryPanel"),host=$("lumiCreditHistory");
  if(!panel||!host||typeof lumiAccountRole==="undefined"||lumiAccountRole!=="customer"||!lumiSessionToken){panel?.setAttribute("hidden","");return;}
  panel.removeAttribute("hidden");
  host.textContent="A consultar o histórico Lumi...";
  try{
   const response=await fetch(LUMI_API_BASE+"/api/account/credits/history",{headers:{Authorization:"Bearer "+lumiSessionToken}});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"Histórico indisponível.");
   host.replaceChildren();
   const balance=document.createElement("strong");balance.textContent="Saldo atual: "+Number(data.balance||0).toLocaleString("pt-BR")+" créditos";
   host.appendChild(balance);
   const note=document.createElement("p");note.textContent="O registo atual identifica concessões, assinaturas, gerações, reembolsos e ajustes. Ainda não separa tecnicamente créditos comprados de bônus promocionais; não apresentamos uma classificação que o sistema não consegue comprovar.";
   host.appendChild(note);
   (Array.isArray(data.entries)?data.entries:[]).forEach(entry=>{
    const row=document.createElement("div");row.className="lumi-credit-entry";
    const left=document.createElement("span");
    const labels={grant:"Créditos concedidos",subscription:"Crédito de assinatura",generation:"Geração musical",refund:"Reembolso",adjustment:"Ajuste administrativo"};
    left.textContent=(labels[entry.reason]||"Movimentação")+" · "+new Date(entry.created_at).toLocaleString("pt-BR");
    const amount=document.createElement("strong");amount.textContent=(entry.delta>0?"+":"")+Number(entry.delta).toLocaleString("pt-BR");
    row.append(left,amount);host.appendChild(row);
   });
   if(!data.entries?.length){const empty=document.createElement("p");empty.textContent="Ainda não existem movimentações registadas.";host.appendChild(empty);}
  }catch(error){host.textContent=error.message||"Não foi possível carregar o histórico de créditos.";}
 }
 $("refreshCreditBalance")?.addEventListener("click",loadCreditHistory);
 if(typeof lumiAccountRole!=="undefined"&&lumiAccountRole==="customer")loadCreditHistory();
})();
