/* Lumi Sophisticated v1 — activate only after the existing secure gate is removed.
   No login DOM, session token, account storage, or authentication code is modified. */
(function(){
 "use strict";
 const body=document.body;
 if(!body)return;
 const gateExists=()=>Boolean(document.getElementById("accessGate"));
 const activate=()=>{
  if(gateExists()||body.classList.contains("lumi-sophisticated-ready"))return;
  body.classList.add("lumi-sophisticated-ready");
  body.dataset.lumiExperience="sophisticated-v1";
 };
 if(!gateExists())activate();
 const observer=new MutationObserver(()=>{
  if(!gateExists()){activate();observer.disconnect();}
 });
 observer.observe(body,{childList:true,subtree:true});
 window.addEventListener("pageshow",activate,{once:true});
})();
