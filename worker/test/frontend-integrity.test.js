import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

test("frontend inline JavaScript parses without executing browser code", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim());

  assert.equal(scripts.length, 1, "expected one inline application script");
  assert.doesNotThrow(() => new vm.Script(scripts[0], { filename: "index.html:inline-script" }));
});

test("frontend does not embed provider secrets or enable the secondary provider", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /MUSICAPI_KEY\s*[:=]/i);
  assert.doesNotMatch(html, /SOUNDZA_API_KEY\s*[:=]/i);
  assert.doesNotMatch(html, /api\.soundza\.com/i);
  assert.doesNotMatch(html, /innerHTML\s*=/i, "user content must be rendered with textContent or DOM nodes");
  assert.match(html, /lumiGeneratedSongs/);
  assert.match(html, /id="engineSelect"/);
  assert.match(html, /loadEngineCatalog/);
  assert.match(html, /engine_id:engineId/);
  assert.match(html, /api\/music\/credits\?engine_id=/);
  assert.match(html, /!lumiSessionToken\|\|!\["owner","customer"\]\.includes\(lumiAccountRole\)/);
  assert.match(html, /data\.source!=="provider"/);
  assert.match(html, /id="refreshCreditBalance"/);
  assert.match(html, /Atualizar saldo de créditos/);
  assert.match(html, /data\.source!=="lumi"/);
  assert.match(html, /api\/music\/task\/.*engine_id=/);
  assert.match(html, /generationCost/);
  assert.match(html, /customerLoginForm/);
  assert.match(html, /localStorage\.setItem\("lumiSessionToken",data\.token\)/);
  assert.match(html, /localStorage\.getItem\("lumiSessionToken"\)/);
  assert.match(html, /localStorage\.removeItem\("lumiSessionToken"\)/);
  assert.match(html, /lumi-entry-customer-primary/);
  assert.match(html, /lumi-entry-owner" hidden/);
  assert.match(html, /new URLSearchParams\(window\.location\.search\)\.get\("owner"\)==="1"/);
  assert.ok(html.indexOf('id="customerLoginForm"') < html.indexOf('id="accessForm"'), "customer login is the primary visible entry");
  assert.match(html, /href="\.\/legal\/index\.html"/);
  assert.match(html, /id="legal"/);
  assert.match(html, /copyright-and-ai-guide\.txt/);
  assert.match(html, /voice-image-consent\.txt/);
  assert.match(html, /customerRegisterForm/);
  assert.match(html, /ownerAdminPanel/);
  assert.match(html, /customerPasswordPanel/);
  assert.match(html, /customerPasswordChangeForm/);
  assert.match(html, /api\/account\/password/);
  assert.match(html, /As outras sessões da conta foram terminadas/);
  assert.match(html, /api\/admin\/invitations/);
  assert.match(html, /Idempotency-Key/);
  assert.doesNotMatch(html, /data\.source==='lumi'/);
  assert.match(html, /function lumiStorageKey\(key\)/);
  assert.match(html, /let lumiAccountId = "lumi-unauthenticated"/);
  assert.match(html, /lumiAccountId==="lumi-owner-v1"/);
  assert.match(html, /accountId:targetAccountId/);
  assert.match(html, /storageKey:targetAccountId/);
  assert.match(html, /indexedDB\.open\(LUMI_AUDIO_DB_NAME,2\)/);
  assert.match(html, /keyPath:"storageKey"/);
  assert.match(html, /record\.accountId\|\|"lumi-owner-v1"/);
  assert.match(html, /switchLumiAccountWorkspace/);
  assert.match(html, /async function saveLumiAudioRecord\(record,accountId=lumiAccountId\)/);
  assert.match(html, /async function listLumiAudioRecords\(accountId=lumiAccountId\)/);
  assert.match(html, /let lumiAudioRestoreVersion=0/);
  assert.match(html, /restoreVersion!==lumiAudioRestoreVersion/);
  assert.match(html, /targetAccountId!==lumiAccountId/);
  assert.match(html, /const syncAccountId=lumiAccountId,syncToken=lumiSessionToken/);
  assert.match(html, /const isCurrentSync=\(\)=>lumiAccountId===syncAccountId&&lumiSessionToken===syncToken/);
  assert.match(html, /const exportAccountId=lumiAccountId,exportToken=lumiSessionToken/);
  assert.match(html, /exportIsCurrent\(\)/);
  assert.match(html, /module:\["voice","mixer","generated"\]/);
  assert.match(html, /!\["voice","mixer","generated"\]\.includes\(item\.module\)/);
  assert.match(html, /localAudioId:typeof item\.localAudioId/);
  assert.match(html, /saveLumiAudioRecords\(decodedAudio,importAccountId\)/);
  assert.match(html, /existingAudioRecords=await listLumiAudioRecords\(importAccountId\)/);
  assert.match(html, /const importStorageKey=key=>importAccountId==="lumi-owner-v1"/);
  assert.match(html, /importStorageRemove\(key\)/);
  assert.match(html, /importedGeneratedAudioIds=new Set\(\[/);
  assert.match(html, /const importAccountId=lumiAccountId,importToken=lumiSessionToken/);
  assert.doesNotMatch(html, /localStorage\.(?:getItem|setItem|removeItem)\(["']lumi(?:Projects|Ideas|GeneratedSongs)["']/);
  assert.match(html, /overflow-x:hidden;overflow-y:auto/);
  assert.match(html, /Number\.isSafeInteger\(engine\.generationCost\)/);
  assert.match(html, /O custo do motor não foi confirmado/);
  assert.match(html, /Privacidade e direitos/);
  assert.match(html, /Créditos e direitos/);
  assert.match(html, /rightsNotes/);
  assert.match(html, /lyricist:previous\.lyricist/);
  assert.match(html, /Esta consulta não consome créditos/);
  assert.match(html, /Confirma o envio\?/);
  assert.match(html, /Idempotency-Key/);
  assert.match(html, /lumiEditingProjectId/);
  assert.match(html, /trackBounds/);
  assert.match(html, /fadeInSeconds/);
  assert.match(html, /Fade de entrada e saída/);
  assert.match(html, /requestedFadeIn\+requestedFadeOut>segmentDuration/);
  assert.match(html, /Histórico de versões/);
  assert.match(html, /generatedMusicFilter/);
  assert.match(html, /Separar voz \+ instrumental \(30 créditos\)/);
  assert.match(html, /Separação avançada multi-faixas \(75 créditos\)/);
  assert.match(html, /provider_cost_consent=true/);
  assert.match(html, /Idempotency-Key/);
  assert.match(html, /lumiPendingAudio:/);
  assert.match(html, /Downloads e exportações finais permanecem reservados/);
  assert.match(html, /Guardar referência na Minha Música/);
  assert.match(html, /não uma cópia permanente do áudio/);
  assert.match(html, /async function saveGeneratedSongLocally/);
  assert.match(html, /module:"generated"/);
  assert.match(html, /Cópia de áudio guardada neste dispositivo/);
  assert.match(html, /30\*1024\*1024/);
  assert.match(html, /O áudio continua alojado no serviço e o link pode expirar/);
  assert.match(html, /updateGeneratedSong/);
  assert.match(html, /lumi-library-backup",version:3/);
  assert.match(html, /audioEditorProcess/);
  assert.match(html, /OfflineAudioContext/);
  assert.match(html, /lumiEncodeWav/);
  assert.match(html, /navigator\.canShare/);
  assert.match(html, /Guardar em Ficheiros/);
  assert.match(html, /decodedMemory>64\*1024\*1024/);
  assert.match(html, /estimatedWorkingBytes>64\*1024\*1024/);
  assert.match(html, /decodedMemory\+estimatedWorkingBytes>96\*1024\*1024/);
  assert.match(html, /duration>120/);
  assert.match(html, /O processamento acontece neste dispositivo/);
  assert.match(html, /id="exportMixerWav"/);
  assert.match(html, /id="mixerMixPreview"/);
  assert.match(html, /id="mixerMixDownload"/);
  assert.match(html, /LOCAL MIXDOWN EXPORT/);
  assert.match(html, /wrappers\.length>4/);
  assert.match(html, /totalInputBytes>30\*1024\*1024/);
  assert.match(html, /decodedMemory>64\*1024\*1024/);
  assert.match(html, /mixDuration>120/);
  assert.match(html, /estimatedWorkingBytes>64\*1024\*1024/);
  assert.match(html, /source\.start\(0,track\.start,track\.duration\)/);
  assert.match(html, /Mixagem concluída/);
  assert.match(html, /Owner isento · clientes usam créditos Lumi/);
  assert.match(html, /teste no iPhone pendente/);
  assert.match(html, /Em desenvolvimento · não integrado/);
  assert.match(html, /Stable Audio 3\.0 está em avaliação para instrumentais e efeitos/);
  assert.match(html, /não gera canto nem letras/);
  assert.match(html, /1 motor ativo · candidato em análise/);
  assert.match(html, /sem motor de IA externo/);
  assert.match(html, /ferramentas profissionais de masterização continuam em desenvolvimento/);
  assert.match(html, /function invalidateLumiMixerExport/);
  assert.match(html, /invalidateLumiMixerExport\(\)/);
  assert.match(html, /if\(peak>0\.98\)/);
  assert.match(html, /const scale=0\.98\/peak/);
});

test("Owner profile loads once after login and also after session restoration", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  const loginStart = html.indexOf('document.getElementById("accessForm")');
  const restoreStart = html.indexOf("async function restoreLumiSession()");
  const profileStart = html.indexOf("async function loadAccountProfile()");
  assert.ok(loginStart >= 0 && restoreStart > loginStart && profileStart > restoreStart);
  const customerLoginStart = html.indexOf('document.getElementById("customerLoginForm")');
  const loginSection = html.slice(loginStart, customerLoginStart);
  const customerSection = html.slice(customerLoginStart, restoreStart);
  const restoreSection = html.slice(restoreStart, profileStart);
  assert.ok(customerLoginStart > loginStart && customerLoginStart < restoreStart);
  assert.equal((loginSection.match(/loadAccountProfile\(\);/g) || []).length, 1);
  assert.match(loginSection, /await switchLumiAccountWorkspace\(\)/);
  assert.ok(loginSection.indexOf("await switchLumiAccountWorkspace()") < loginSection.indexOf('getElementById("accessGate").remove()'));
  assert.match(customerSection, /await switchLumiAccountWorkspace\(\)/);
  assert.ok(customerSection.indexOf("await switchLumiAccountWorkspace()") < customerSection.indexOf('getElementById("accessGate").remove()'));
  assert.match(restoreSection, /await switchLumiAccountWorkspace\(\)/);
  assert.match(restoreSection, /loadAccountProfile\(\);/);
  assert.match(html, /individualCustomerAccountsEnabled===true/);
  assert.match(html, /Contas individuais de clientes ainda não estão ativas/);
});

test("PWA shell does not cache API, cross-origin, or write requests", async () => {
  const worker = await readFile(new URL("../../sw.js", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../../manifest.webmanifest", import.meta.url), "utf8"));
  assert.match(worker, /request\.method !== "GET"/);
  assert.match(worker, /url\.origin !== self\.location\.origin/);
  assert.match(worker, /request\.mode === "navigate"/);
  assert.match(worker, /lumi-shell-v5/);
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
});


test("backup restore enforces limits and rolls back local storage if audio restore fails", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  assert.match(html, /file\.size>45\*1024\*1024/);
  assert.match(html, /totalAudioBytes>30\*1024\*1024/);
  assert.match(html, /projects\.length>200\|\|backup\.ideas\.length>200/);
  assert.match(html, /incomingAudio\.length>100\|\|incomingSongs\.length>200/);
  assert.match(html, /!\/\^\(\?:\[A-Za-z0-9\+\/\]\{4\}\)\*/);
  assert.match(html, /audioBytes>30\*1024\*1024/);
  assert.match(html, /saveLumiAudioRecords\(decodedAudio,importAccountId\)/);
  assert.match(html, /importStorageSet\(key,previous\[key\]\)/);
  assert.match(html, /db\.transaction\(LUMI_AUDIO_STORE,"readwrite"\)/);
});

test("PWA icon files are valid 192 by 192 PNGs and are precached", async () => {
  const sw = await readFile(new URL("../../sw.js", import.meta.url), "utf8");
  const manifest = JSON.parse(await readFile(new URL("../../manifest.webmanifest", import.meta.url), "utf8"));
  const apple = await readFile(new URL("../../icons/apple-touch-icon.png", import.meta.url));
  const app = await readFile(new URL("../../icons/lumi-icon-192.png", import.meta.url));
  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  for (const icon of [apple, app]) {
    assert.deepEqual(icon.subarray(0, 8), pngSignature);
    assert.equal(icon.readUInt32BE(16), 192);
    assert.equal(icon.readUInt32BE(20), 192);
  }
  assert.ok(manifest.icons.some(icon => icon.src === "./icons/lumi-icon-192.png" && icon.sizes === "192x192"));
  assert.match(sw, /\.\/icons\/apple-touch-icon\.png/);
  assert.match(sw, /\.\/icons\/lumi-icon-192\.png/);
});


test("Voice Lab releases microphone tracks on startup failure and prevents overlapping recordings", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  assert.match(html, /let lumiRecorder=null,lumiChunks=\[\],lumiRecordingStream=null/);
  assert.match(html, /const startButton=document\.getElementById\('recordStart'\);[\s\S]*?startButton\.disabled=true/);
  assert.match(html, /if\(lumiRecordingStream\)\{lumiRecordingStream\.getTracks\(\)\.forEach\(track=>track\.stop\(\)\);lumiRecordingStream=null;\}/);
  assert.match(html, /lumiRecorder\.onstop=\(\)=>\{[\s\S]*?lumiRecordingStream=null;[\s\S]*?recordStart'\)\.disabled=false/);
  assert.match(html, /if\(lumiRecorder&&lumiRecorder\.state!=='inactive'\)\{\s*stopButton\.disabled=true;\s*lumiRecorder\.stop\(\);/);
  assert.match(html, /Não foi possível iniciar a gravação/);
});

test("home player exposes playlist controls, media session and accessible motion states", async () => {
  const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  assert.match(html, /class="lumi-home-player"/);
  assert.match(html, /id="lumiPlayerQueue"/);
  assert.match(html, /id="lumiPlayerToggle"/);
  assert.match(html, /id="lumiPlayerSeek"/);
  assert.match(html, /id="lumiPlayerVolume"/);
  assert.match(html, /navigator\.mediaSession\.setActionHandler/);
  assert.match(html, /previoustrack/);
  assert.match(html, /nexttrack/);
  assert.match(html, /lumiPlayerSource/);
  assert.match(html, /lumiPlayerUpdateQueue/);
  assert.match(html, /prefers-reduced-motion:reduce/);
  assert.match(html, /--lumi-body:#d5dbe3/);
  assert.match(html, /font-family:Inter,-apple-system,BlinkMacSystemFont/);
});
