/* Lumi preferences — bilingual UI and discreet metallic settings. */
(function(){
 "use strict";
 const root=document.documentElement;
 const storageKey="lumi-ui-language";
 const dictionaries={
  en:{
   "⌂ Home":"⌂ Home","♫ Create":"♫ Create","♫ Minhas músicas":"♫ My Music","Voice":"Voice","Mixer":"Mixer","Biblioteca":"Library","✧ Ideias":"✧ Ideas","Direitos":"Legal",
   "Visão geral":"Overview","Music Creator":"Music Creator","Playback Studio":"Playback Studio","Voice Lab":"Voice Lab","Studio Mixer":"Studio Mixer","My Music":"My Music","Lumi Intelligence":"Lumi Intelligence","Studio System":"Studio System","Direitos e privacidade":"Rights & Privacy",
   "THE SOUND OF YOUR VISION":"THE SOUND OF YOUR VISION","Your music.":"Your music.","Your identity.":"Your identity.","Dê vida à sua identidade sonora.":"Bring your sound identity to life.","Entrar no universo Lumi":"Enter the Lumi universe","Seu estúdio":"Your studio",
   "NOW PLAYING":"NOW PLAYING","LUMI PLAYER":"LUMI PLAYER","SUA BIBLIOTECA MUSICAL":"YOUR MUSIC LIBRARY","Escolha uma música":"Choose a track","Informações da faixa":"Track information","As músicas guardadas aparecerão aqui.":"Your saved tracks will appear here.","Estado do player":"Player status","As músicas guardadas em My Music serão carregadas neste tocador.":"Your saved tracks from My Music will appear in this player.","VOLUME":"VOLUME","PLAYLIST":"PLAYLIST","0 faixas":"0 tracks","As músicas geradas são guardadas em My Music e aparecem aqui automaticamente.":"Generated tracks are saved in My Music and appear here automatically.",
   "Music Creator":"Music Creator","CREATE SOUND":"CREATE SOUND","Compose · Arrange · Produce":"Compose · Arrange · Produce","Nome da música":"Track name","Estilo musical":"Music style","Tipo de voz":"Vocal type","Idioma principal":"Song language","Letra":"Lyrics","Descrição do som":"Sound description","Criar música":"Create track","Pronto para criar. A geração só começa após confirmar o custo.":"Ready to create. Generation starts only after you confirm the cost.","Novo projeto":"New project","Guardar projeto":"Save project","Abrir biblioteca":"Open library","Motor e configurações avançadas":"Engine & advanced settings","Conta, segurança e créditos":"Account, security & credits",
   "Criação musical por letra e estilo.":"Create music from lyrics and style.","Trabalho com gravações e vozes autorizadas.":"Work with recordings and authorized voices.","Produção e processamento de áudio.":"Audio production and processing.","Biblioteca de projetos musicais.":"Your music project library.","Espaço de ideias e composição.":"A space for ideas and songwriting.","Painel central e acesso aos módulos do estúdio.":"Central dashboard and studio modules.",
   "Música anterior":"Previous track","Próxima música":"Next track","Reproduzir":"Play","Pausar":"Pause","Anterior":"Previous","Próxima":"Next",
   "As tuas músicas":"Your tracks","As versões guardadas aparecerão nesta área.":"Your saved versions will appear here.","Abrir biblioteca de músicas":"Open music library","Criar outra música":"Create another track","Detalhes da criação":"Creation details","Informações da reprodução":"Playback information","Estado da sessão":"Session status","Quando a geração terminar, as versões aparecerão abaixo.":"When generation finishes, your versions will appear below.","Ainda não há versões nesta sessão.":"There are no versions in this session yet.",
   "Configurações":"Settings","Idioma da interface":"Interface language","Português":"Português","English":"English","Fechar":"Close",
   "Masculina":"Male","Feminina":"Female","Dueto":"Duet","Instrumental":"Instrumental","Português de Angola":"Angolan Portuguese","Português do Brasil":"Brazilian Portuguese","Espanhol":"Spanish","Francês":"French","Instrumental / sem voz":"Instrumental / no vocals",
   "Nome da música":"Track name","Escreva sua letra aqui...":"Write your lyrics here...","Ex.: romântico, dançante, cinematográfico":"E.g. romantic, danceable, cinematic",
   "A identificar o perfil de acesso...":"Identifying account access...","A carregar motores...":"Loading engines...","Motor e custo serão confirmados antes de criar.":"Engine and cost will be confirmed before creation.",
   "Gerar música":"Generate music","Enviando...":"Sending...","A preparar o teu espaço. A música será apresentada aqui quando estiver pronta.":"Preparing your workspace. Your track will appear here when ready.",
   "Ainda não há músicas guardadas. Depois de gerar uma música, ela aparecerá aqui. Também podes abrir My Music para consultar a biblioteca.":"No saved tracks yet. After generating a track, it will appear here. You can also open My Music to browse your library.",
   "Ouvir música":"Play track","A reproduzir: ":"Now playing: ","Não foi possível iniciar a reprodução. Verifique se o link do áudio ainda está ativo.":"Playback could not start. Check whether the audio link is still active.",
   "A música será apresentada aqui quando estiver pronta.":"Your track will appear here when ready.","A preparar a sessão de criação e a enviar o pedido após a tua confirmação...":"Preparing the creation session and sending the request after your confirmation...",
   "Digite o nome da música.":"Enter a track name.","Escreva a letra ou descreva o som que deseja criar.":"Write lyrics or describe the sound you want to create.","O título deve ter no máximo 80 caracteres.":"The title must be no more than 80 characters.","A descrição deve ter no máximo 400 caracteres.":"The description must be no more than 400 characters."
  },
  pt:{
   "Overview":"Visão geral","Playback Studio":"Estúdio de reprodução","Rights & Privacy":"Direitos e privacidade",
   "Male":"Masculina","Female":"Feminina","Duet":"Dueto","Angolan Portuguese":"Português de Angola","Brazilian Portuguese":"Português do Brasil","Spanish":"Espanhol","French":"Francês","Instrumental / no vocals":"Instrumental / sem voz",
   "Write your lyrics here...":"Escreva sua letra aqui...","E.g. romantic, danceable, cinematic":"Ex.: romântico, dançante, cinematográfico","Enter a track name.":"Digite o nome da música.","The title must be no more than 80 characters.":"O título deve ter no máximo 80 caracteres.","Write lyrics or describe the sound you want to create.":"Escreva a letra ou descreva o som que deseja criar.","The description must be no more than 400 characters.":"A descrição deve ter no máximo 400 caracteres.",
   "Identifying account access...":"A identificar o perfil de acesso...","Loading engines...":"A carregar motores...","Engine and cost will be confirmed before creation.":"Motor e custo serão confirmados antes de criar.","Sending...":"Enviando...","Generate music":"Gerar música","Play track":"Ouvir música","Now playing: ":"A reproduzir: ","Your music.":"Sua música.","Your identity.":"Sua identidade.","Bring your sound identity to life.":"Dê vida à sua identidade sonora.","Enter the Lumi universe":"Entrar no universo Lumi","Your studio":"Seu estúdio",
   "YOUR MUSIC LIBRARY":"SUA BIBLIOTECA MUSICAL","Choose a track":"Escolha uma música","Track information":"Informações da faixa","Your saved tracks will appear here.":"As músicas guardadas aparecerão aqui.","Player status":"Estado do player","Your saved tracks from My Music will appear in this player.":"As músicas guardadas em My Music serão carregadas neste tocador.","0 tracks":"0 faixas","Generated tracks are saved in My Music and appear here automatically.":"As músicas geradas são guardadas em My Music e aparecem aqui automaticamente.",
   "Track name":"Nome da música","Music style":"Estilo musical","Vocal type":"Tipo de voz","Song language":"Idioma principal","Lyrics":"Letra","Sound description":"Descrição do som","Create track":"Criar música","Ready to create. Generation starts only after you confirm the cost.":"Pronto para criar. A geração só começa após confirmar o custo.","New project":"Novo projeto","Save project":"Guardar projeto","Open library":"Abrir biblioteca","Engine & advanced settings":"Motor e configurações avançadas","Account, security & credits":"Conta, segurança e créditos",
   "Create music from lyrics and style.":"Criação musical por letra e estilo.","Work with recordings and authorized voices.":"Trabalho com gravações e vozes autorizadas.","Audio production and processing.":"Produção e processamento de áudio.","Your music project library.":"Biblioteca de projetos musicais.","A space for ideas and songwriting.":"Espaço de ideias e composição.","Central dashboard and studio modules.":"Painel central e acesso aos módulos do estúdio.",
   "Previous track":"Música anterior","Next track":"Próxima música","Play":"Reproduzir","Pause":"Pausar","Previous":"Anterior","Next":"Próxima",
   "Your tracks":"As tuas músicas","Your saved versions will appear here.":"As versões guardadas aparecerão nesta área.","Open music library":"Abrir biblioteca de músicas","Create another track":"Criar outra música","Creation details":"Detalhes da criação","Playback information":"Informações da reprodução","Session status":"Estado da sessão","When generation finishes, your versions will appear below.":"Quando a geração terminar, as versões aparecerão abaixo.","There are no versions in this session yet.":"Ainda não há versões nesta sessão.",
   "Settings":"Configurações","Interface language":"Idioma da interface","Close":"Fechar"
  }
 };
 let language=localStorage.getItem(storageKey)==="en"?"en":"pt";
 const translate=(value)=>dictionaries[language][value]||value;
 function translateTree(node){
  if(!node)return;
  if(node.nodeType===Node.TEXT_NODE){
   const raw=node.nodeValue;
   const trimmed=raw.trim();
   if(trimmed&&dictionaries[language][trimmed])node.nodeValue=raw.replace(trimmed,translate(trimmed));
   return;
  }
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  if(node.closest&&node.closest("#lumiLanguageMenu"))return;
  ["placeholder","title","aria-label"].forEach(attr=>{
   const value=node.getAttribute(attr);
   if(value&&dictionaries[language][value])node.setAttribute(attr,translate(value));
  });
  if(node.tagName==="OPTION"&&node.textContent.trim()&&dictionaries[language][node.textContent.trim()]){
   node.textContent=translate(node.textContent.trim());return;
  }
  Array.from(node.childNodes).forEach(translateTree);
 }
 function setLanguage(next){
  language=next==="en"?"en":"pt";
  localStorage.setItem(storageKey,language);
  root.lang=language==="en"?"en":"pt-BR";
  document.body.dataset.lumiLanguage=language;
  document.querySelectorAll("[data-lumi-original]").forEach(el=>{
   el.textContent=el.dataset.lumiOriginal;
   delete el.dataset.lumiOriginal;
  });
  translateTree(document.body);
  updateSettings();
  const title=document.getElementById("lumiWorkspacePage");
  if(title)title.textContent=translate(title.textContent);
  document.title=(language==="en"?"Lumi Music Studio AI":"Lumi Music Studio AI");
 }
 function updateSettings(){
  const menu=document.getElementById("lumiLanguageMenu");
  if(!menu)return;
  const heading=menu.querySelector(".lumi-language-heading");
  if(heading)heading.textContent=language==="en"?"Interface language":"Idioma da interface";
  const trigger=document.getElementById("lumiSettingsButton");
  if(trigger){trigger.setAttribute("aria-label",language==="en"?"Settings":"Configurações");trigger.title=language==="en"?"Settings":"Configurações";}
  menu.querySelectorAll("button[data-language]").forEach(button=>{
   button.setAttribute("aria-pressed",String(button.dataset.language===language));
  });
 }
 function installSettings(){
  const hero=document.querySelector(".lumi-hero-content");
  if(!hero||document.getElementById("lumiSettingsButton"))return;
  const wrap=document.createElement("div");
  wrap.className="lumi-settings-wrap";
  wrap.innerHTML='<button type="button" id="lumiSettingsButton" class="lumi-settings-button" aria-label="Configurações" aria-expanded="false" aria-controls="lumiLanguageMenu" title="Configurações">···</button><div id="lumiLanguageMenu" class="lumi-language-menu" hidden><p class="lumi-language-heading">Idioma da interface</p><button type="button" data-language="pt" aria-pressed="true">Português</button><button type="button" data-language="en" aria-pressed="false">English</button></div>';
  hero.appendChild(wrap);
  const trigger=wrap.querySelector("#lumiSettingsButton"),menu=wrap.querySelector("#lumiLanguageMenu");
  trigger.addEventListener("click",()=>{
   const open=menu.hidden;menu.hidden=!open;trigger.setAttribute("aria-expanded",String(open));
  });
  menu.querySelectorAll("[data-language]").forEach(button=>button.addEventListener("click",()=>{
   setLanguage(button.dataset.language);menu.hidden=true;trigger.setAttribute("aria-expanded","false");
  }));
  document.addEventListener("click",event=>{
   if(!wrap.contains(event.target)){menu.hidden=true;trigger.setAttribute("aria-expanded","false");}
  });
  updateSettings();
 }
 function boot(){
  installSettings();
  setLanguage(language);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot,{once:true});else boot();
 const observer=new MutationObserver(records=>{
  for(const record of records)record.addedNodes.forEach(node=>translateTree(node));
 });
 observer.observe(document.body,{childList:true,subtree:true});
 window.addEventListener("pageshow",boot);
})();