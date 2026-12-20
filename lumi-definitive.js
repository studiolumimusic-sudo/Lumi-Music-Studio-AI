/* Lumi Definitive Experience — navigation and workspace framing only.
   Authentication, account state, credit rules and provider calls are intentionally untouched. */
(function(){
 "use strict";
 const body=document.body;
 if(!body)return;
 const pageNames={home:"Visão geral",create:"Music Creator",playerStudio:"Playback Studio",voice:"Voice Lab",mixer:"Studio Mixer",library:"My Music",ideas:"Lumi Intelligence",system:"Studio System",legal:"Direitos e privacidade"};
 let installed=false;
 function addWorkspaceFrame(){
  if(installed||document.getElementById("accessGate"))return;
  installed=true;
  body.classList.add("lumi-definitive-ready");
  body.dataset.lumiExperience="definitive-v1";
  const header=document.querySelector("body>header");
  const nav=document.querySelector("body>nav");
  if(header&&!header.querySelector(".lumi-definitive-topbar")){
   const tools=document.createElement("div");
   tools.className="lumi-definitive-topbar";
   tools.innerHTML='<div class="lumi-definitive-location"><small>WORKSPACE</small><strong id="lumiWorkspacePage">Visão geral</strong></div><span class="lumi-definitive-session"><i aria-hidden="true"></i> PRIVATE STUDIO</span><button type="button" id="lumiQuickCreate">＋ Nova música</button>';
   header.appendChild(tools);
   tools.querySelector("#lumiQuickCreate").addEventListener("click",function(){if(typeof window.show==="function")window.show("create");updatePage("create");});
  }
  if(nav){
   const buttons=Array.from(nav.querySelectorAll("button"));
   if(buttons.length){
    buttons[0].classList.add("is-current");buttons[0].setAttribute("aria-current","page");
    const groups=[["WORKSPACE",0],["PRODUÇÃO",3],["BIBLIOTECA",5],["SUPORTE",7]];
    groups.slice().reverse().forEach(([label,index])=>{
     if(buttons[index]){
      const caption=document.createElement("div");
      caption.className="lumi-nav-caption";caption.textContent=label;
      nav.insertBefore(caption,buttons[index]);
     }
    });
   }
   nav.addEventListener("click",function(){window.setTimeout(function(){const active=nav.querySelector("button.is-current");if(active){const match=(active.getAttribute("onclick")||"").match(/show\('([^']+)'\)/);if(match)updatePage(match[1]);}},0);});
  }
  document.addEventListener("click",function(event){
   const trigger=event.target.closest("[onclick*=\"show('\"]");
   if(!trigger)return;
   const match=(trigger.getAttribute("onclick")||"").match(/show\('([^']+)'\)/);
   if(match)window.setTimeout(function(){updatePage(match[1]);},0);
  });
  updatePage("home");
  const observer=new MutationObserver(function(){
   const active=document.querySelector(".tab.active");
   if(active)updatePage(active.id);
  });
  const main=document.querySelector("body>main");
  if(main)observer.observe(main,{subtree:true,attributes:true,attributeFilter:["class"]});
 }
 function updatePage(id){
  const label=pageNames[id]||"Lumi Music Studio";
  const node=document.getElementById("lumiWorkspacePage");
  if(node)node.textContent=label;
  document.title=label+" · Lumi Music Studio AI";
 }
 if(!document.getElementById("accessGate"))addWorkspaceFrame();
 const observer=new MutationObserver(function(){
  if(!document.getElementById("accessGate")){addWorkspaceFrame();observer.disconnect();}
 });
 observer.observe(body,{childList:true,subtree:true});
 window.addEventListener("pageshow",function(){if(!document.getElementById("accessGate"))addWorkspaceFrame();});
})();
