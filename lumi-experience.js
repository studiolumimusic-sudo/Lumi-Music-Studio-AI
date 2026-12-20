/* Lumi experience layer: English-first UI, settings and local custom covers. No paid APIs. */
(()=>{"use strict";
const $=id=>document.getElementById(id);
const languageKey="lumiLanguage";
let language="pt";
try{language=localStorage.getItem(languageKey)==="en"?"en":"pt";}catch(_){}
const ptToEn={
"Entrar no universo Lumi":"Enter the Lumi universe","Dê vida à sua identidade sonora.":"Bring your sound identity to life.","Seu estúdio":"Your Studio","Criação musical por letra e estilo.":"Create music from lyrics and style.","Biblioteca de projetos musicais.":"Your music project library.","As músicas guardadas aparecerão aqui.":"Your saved tracks will appear here.","Escolha uma música":"Choose a track","Informações da faixa":"Track information","SUA BIBLIOTECA MUSICAL":"YOUR MUSIC LIBRARY","Estado do player":"Player status","As músicas guardadas em My Music serão carregadas neste tocador.":"Your saved Music tracks will appear in this player.","As músicas geradas são guardadas em My Music e aparecem aqui automaticamente.":"Generated tracks are saved in Music and appear here automatically.","Abrir My Music ↗":"Open Music ↗","As tuas criações":"Your creations","Processamento, versões e coleções num só espaço.":"Processing, versions and collections in one place.","A TUA COLEÇÃO":"YOUR COLLECTION","Pesquisar músicas...":"Search tracks...","Todas as músicas":"All tracks","Favoritas":"Favorites","Mais recentes":"Newest","Mais antigas":"Oldest","Título":"Title","Criar música":"Create music","Nova música":"New track","Ouvir":"Play","Música sem título":"Untitled track","A tua biblioteca está pronta":"Your library is ready","As tuas primeiras criações aparecerão aqui assim que gerares uma música.":"Your first creations will appear here after you generate a track.","Ainda não tens músicas favoritas":"No favorite tracks yet","Toca na estrela de uma música para a guardar aqui.":"Tap a track's star to save it here.","Nenhum resultado encontrado":"No results found","Experimenta outro título, estilo ou coleção.":"Try another title, style or collection.","Privacidade e sincronização":"Privacy and sync","Backup e recuperação":"Backup and recovery","Exportar backup":"Export backup","Importar backup":"Import backup","♫ Músicas geradas":"♫ Generated tracks","Music Creator":"Music Creator","Voice Lab":"Voice Lab","Studio Mixer":"Studio Mixer","Lumi Intelligence":"Lumi Intelligence","Studio System":"Studio System","Direitos":"Legal","Ideias":"Ideas","Biblioteca":"Projects","A tua biblioteca":"Your library","Músicas":"Tracks","Coleções":"Collections","Projetos":"Projects","EM PROCESSAMENTO":"PROCESSING","A preparar a tua música":"Preparing your track","O pedido está a ser processado.":"Your request is being processed.","Nome da música":"Track title","Estilo musical":"Music style","Tipo de voz":"Voice type","Idioma principal":"Primary language","Letra":"Lyrics","Descrição do som":"Sound description","Escreva sua letra aqui...":"Write your lyrics here...","Escolhe uma sugestão ou escreve livremente.":"Choose a suggestion or write freely.","Motor e configurações avançadas":"Engine and advanced settings","Motor de geração":"Generation engine","Abrir biblioteca":"Open library","Abrir biblioteca de músicas":"Open Music library","Criar outra música":"Create another track","A reproduzir":"NOW PLAYING","As tuas versões geradas, organizadas num só lugar.":"Your generated versions, organized in one place.","As tuas músicas":"Your tracks","As versões guardadas aparecerão nesta área.":"Saved versions will appear here.","A tua nova música":"Your new track","Quando a geração terminar, as versões aparecerão abaixo.":"When generation is complete, your versions will appear below.","Ainda não há versões nesta sessão.":"There are no versions in this session yet.","Detalhes da criação":"Creation details","A preparar o teu espaço. A música será apresentada aqui quando estiver pronta.":"Preparing your workspace. Your track will appear here when it is ready.","A validar o saldo, a confirmação e o envio ao motor.":"Checking your balance, confirmation and engine request.","O motor está a criar a tua música. Esta área será atualizada quando houver resultados.":"The engine is creating your track. This area will update when results are available.","Geração concluída.":"Generation complete.","Geração cancelada. Nenhum crédito foi utilizado.":"Generation cancelled. No credits were used.","A geração falhou. Podes rever os detalhes abaixo.":"Generation failed. You can review the details below.","Saldo insuficiente. Nenhum pedido foi enviado.":"Insufficient balance. No request was sent.","Não foi possível confirmar o saldo. Nenhum pedido foi enviado.":"Could not confirm your balance. No request was sent.","Música concluída!":"Track complete!","guardada(s) em My Music.":"saved in Music.","Guardada em My Music":"Saved in Music","Guardada em Music":"Saved in Music","＋ Guardar em Music":"＋ Save to Music","＋ Guardar em My Music":"＋ Save to Music","Já podes encontrá-la em My Music e na playlist Home.":"You can now find it in Music and the Home playlist.","Mais ações da música":"More track actions","Partilhar":"Share","Copiar link":"Copy link","Descarregar MP3":"Download MP3","Remover da biblioteca":"Remove from library","Adicionar aos favoritos":"Add to favorites","Remover dos favoritos":"Remove from favorites","Change cover":"Change cover","Guardar projeto":"Save project","Novo projeto":"New project","Abrir projeto":"Open project","Sem coleção":"No collection","Pasta de Ideias":"Ideas folder","Criar ou organizar ideias":"Create or organize ideas","Sobre esta ferramenta":"About this tool","Estado da exportação":"Export status","Estado da sessão":"Session status","Estado do Mixer":"Mixer status","Selecionar áudio":"Select audio","Gravar voz":"Record voice","Parar gravação":"Stop recording","Uso responsável":"Responsible use","Configurações":"Settings","Idioma":"Language","Privacidade e direitos":"Privacy and rights","Créditos e direitos":"Credits and rights","Atualizar saldo de créditos":"Refresh credit balance","Exportar backup agora":"Export backup now","Ligação disponível · ferramentas locais prontas":"Connection available · local tools ready","Sem ligação · ferramentas locais continuam disponíveis":"Offline · local tools remain available","Sem ligação · ferramentas locais continuam disponíveis; geração online indisponível":"Offline · local tools remain available; online generation is unavailable","Guardar rascunho neste dispositivo":"Save draft on this device","Recuperar rascunho":"Restore draft","A tua biblioteca está vazia.":"Your library is empty.","As ideias ficam neste dispositivo e podem ser sincronizadas com a nuvem.":"Ideas are stored on this device and can be synced to the cloud.","A verificar a proteção das músicas neste dispositivo...":"Checking music protection on this device...","Todas as músicas listadas têm cópia local confirmada neste dispositivo.":"All listed tracks have a confirmed local copy on this device.","As músicas criadas aparecerão aqui após serem guardadas.":"Created tracks will appear here after they are saved.","Guardar cópia neste dispositivo":"Save a copy on this device","Organizar e informações":"Organize and details","A tua coleção":"Your collection","Música":"Track","Anterior":"Previous","Próxima música":"Next track","VOLUME":"VOLUME","SUA BIBLIOTECA MUSICAL":"YOUR MUSIC LIBRARY","SUA BIBLIOTECA":"YOUR LIBRARY","Sobre o Mixer":"About Mixer","Informações da reprodução":"Playback information","Privacidade e sincronização":"Privacy and sync","Motor e configurações avançadas":"Engine and advanced settings","Sobre as músicas guardadas":"About saved tracks","As músicas guardadas em My Music serão carregadas neste tocador.":"Your saved Music tracks will appear in this player.","A tua coleção está vazia.":"Your collection is empty."
,
"O teu espaço. A tua identidade sonora.":"Your space. Your sound identity.",
"LEVE O LUMI CONSIGO":"TAKE LUMI WITH YOU",
"Instalar o aplicativo":"Install the app",
"Adicione o Lumi à tela inicial e abra-o como um aplicativo, sem App Store ou Play Store.":"Add Lumi to your home screen and open it like an app, without the App Store or Play Store.",
"Instalar Lumi neste dispositivo":"Install Lumi on this device",
"Toque em Partilhar → Adicionar à Tela de Início → Adicionar.":"Tap Share → Add to Home Screen → Add.",
"Android e computador":"Android and desktop",
"Use “Instalar aplicação” ou “Adicionar ao ecrã inicial” no menu do navegador, quando disponível.":"Use “Install app” or “Add to Home Screen” in your browser menu, when available.",
"A instalação fica disponível quando esta versão estiver publicada num endereço HTTPS.":"Installation is available once this version is published at an HTTPS address.",
"ACESSO DO UTILIZADOR":"CUSTOMER ACCESS",
"E-mail da conta":"Account email",
"Senha da conta":"Account password",
"Entrar na minha conta":"Sign in to my account",
"Tenho um convite para criar conta":"I have an invitation to create an account",
"Código de convite":"Invitation code",
"Criar senha (mínimo 12 caracteres)":"Create password (at least 12 characters)",
"Criar conta":"Create account",
"OWNER · ACESSO EXCLUSIVO DO PROPRIETÁRIO":"OWNER · PRIVATE OWNER ACCESS",
"SENHA DO PROPRIETÁRIO":"OWNER PASSWORD",
"Entrar como Owner":"Sign in as Owner",
"Ao continuar, consulta os":"By continuing, you acknowledge the",
"termos, direitos autorais e privacidade":"terms, copyright and privacy",
"do Lumi.":"of Lumi.",
"Área privada. O acesso do proprietário e as contas de clientes são separados.":"Private area. Owner access and customer accounts are kept separate.",
"Seu estúdio":"Your studio",
"Trabalho com gravações e vozes autorizadas.":"Work with recordings and authorized voices.",
"Produção e processamento de áudio.":"Audio production and processing.",
"Espaço de ideias e composição.":"A space for ideas and songwriting.",
"Painel central e acesso aos módulos do estúdio.":"Central dashboard and access to studio modules.",
"Preparado · geração requer 20 créditos":"Ready · generation requires 20 credits",
"Pronto para criar. A geração só começa após confirmar o custo.":"Ready to create. Generation starts only after you confirm the cost.",
"A carregar motores...":"Loading engines...",
"Motor e custo serão confirmados antes de criar.":"The engine and cost will be confirmed before creation.",
"O motor e o custo serão apresentados antes de iniciar qualquer geração.":"The engine and cost will be shown before any generation starts.",
"Conta, segurança e créditos":"Account, security and credits",
"A identificar o perfil de acesso...":"Identifying access profile...",
"Terminar sessão":"Sign out",
"Segurança da conta":"Account security",
"Senha atual":"Current password",
"Nova senha (mínimo 12 caracteres)":"New password (at least 12 characters)",
"Confirmar nova senha":"Confirm new password",
"Alterar senha":"Change password",
"Ao alterar a senha, as outras sessões desta conta serão terminadas.":"Changing your password will sign out this account's other sessions.",
"Consulte o saldo Lumi da conta ou o saldo do fornecedor.":"View your Lumi account balance or provider balance.",
"Histórico de créditos Lumi":"Lumi credit history",
"O histórico aparecerá aqui para contas de clientes.":"History will appear here for customer accounts.",
"Créditos e direitos de autoria":"Credits and authorship rights",
"Letrista":"Lyricist",
"Compositor":"Composer",
"Produtor / arranjador":"Producer / arranger",
"Notas de direitos e autorizações":"Rights and permissions notes",
"Privacidade e direitos autorais":"Privacy and copyright",
"Music Player Studio":"Music Player",
"As tuas versões geradas, organizadas num só lugar.":"Your generated versions, organized in one place.",
"＋ Nova música":"＋ New track",
"Músicas":"Tracks",
"Coleções":"Collections",
"Projetos":"Projects",
"Nome A–Z":"Title A–Z",
"As tuas músicas guardadas aparecerão aqui.":"Your saved tracks will appear here.",
"A tua nova música":"Your new track",
"As informações da música aparecerão aqui.":"Track information will appear here.",
"VOICE RECORDING":"VOICE RECORDING",
"Voice Lab · ferramentas locais":"Voice Lab · local tools",
"Sobre o Voice Lab":"About Voice Lab",
"Importe uma gravação, escute, controle o volume e faça uma gravação pelo microfone quando o navegador permitir.":"Import a recording, listen, adjust the volume and record through your microphone when your browser allows it.",
"Use apenas gravações suas ou autorizadas.":"Use only your own or authorized recordings.",
"Selecionar áudio":"Select audio",
"● Gravar voz":"● Record voice",
"■ Parar gravação":"■ Stop recording",
"Estado da gravação":"Recording status",
"Guardar áudio no iPhone":"Save audio to iPhone",
"Não há clonagem de voz nem afinação automática nesta etapa. Use apenas gravações suas ou autorizadas.":"Voice cloning and automatic tuning are not available in this stage. Use only your own or authorized recordings.",
"Editor de áudio local":"Local audio editor",
"Sobre o editor":"About the editor",
"Escolher áudio para editar":"Choose audio to edit",
"Limites do processamento":"Processing limits",
"Início (segundos)":"Start (seconds)",
"Fim (segundos)":"End (seconds)",
"Volume (%)":"Volume (%)",
"Fade-in (segundos)":"Fade-in (seconds)",
"Fade-out (segundos)":"Fade-out (seconds)",
"Processar e exportar WAV":"Process and export WAV",
"Guardar WAV editado":"Save edited WAV",
"O editor é local e gratuito. Não utiliza créditos de geração.":"The editor is local and free. It does not use generation credits.",
"MIXING CONSOLE":"MIXING CONSOLE",
"Balance · Shape · Blend":"Balance · Shape · Blend",
"Sobre o Mixer":"About Mixer",
"+ Adicionar faixa":"+ Add track",
"▶ Reproduzir todas":"▶ Play all",
"■ Parar todas":"■ Stop all",
"Exportação local":"Local export",
"Sobre a exportação":"About export",
"Exportar mixagem WAV":"Export WAV mix",
"Guardar mixagem WAV":"Save WAV mix",
"A exportação suporta até dois minutos por mixagem e tem limites de memória para proteger o telemóvel.":"Export supports up to two minutes per mix and has memory limits to protect your device.",
"Ajuste as faixas e ouça a prévia antes de exportar.":"Adjust tracks and listen to the preview before exporting.",
"YOUR MUSIC LIBRARY":"YOUR MUSIC LIBRARY",
"Projects · Versions · Collections":"Projects · Versions · Collections",
"Entre no estúdio para sincronizar a biblioteca.":"Sign in to sync your library.",
"Sua biblioteca está vazia.":"Your library is empty.",
"♫ Músicas geradas":"♫ Generated tracks",
"Sobre as músicas guardadas":"About saved tracks",
"Mostrar":"Show",
"Ainda não há músicas guardadas.":"No saved tracks yet.",
"✧ Pasta de Ideias":"✧ Ideas folder",
"Suas ideias e rascunhos guardados, sincronizados com a nuvem.":"Your saved ideas and drafts, synced to the cloud.",
"Estado das ideias":"Ideas status",
"Carregando ideias...":"Loading ideas...",
"+ Criar ou organizar ideias":"+ Create or organize ideas",
"IDEA WORKSPACE":"IDEA WORKSPACE",
"Inspiration · Lyrics · Structure":"Inspiration · Lyrics · Structure",
"Tema ou sentimento":"Theme or feeling",
"Estrutura":"Structure",
"Verso + refrão":"Verse + chorus",
"Verso + pré-refrão + refrão":"Verse + pre-chorus + chorus",
"Refrão curto":"Short chorus",
"Criar rascunho":"Create draft",
"Guardar ideia":"Save idea",
"As ideias ficam neste dispositivo e podem ser sincronizadas com a nuvem.":"Ideas are stored on this device and can be synced to the cloud.",
"Centro de controlo Lumi":"Lumi control center",
"Estado do estúdio:":"Studio status:",
"Fluxo de produção":"Production workflow",
"01 · Criar":"01 · Create",
"Desenvolve a música, define o estilo e organiza a letra.":"Develop your track, set the style and organize the lyrics.",
"Abrir criação":"Open Creator",
"02 · Gravar":"02 · Record",
"Grava ou importa os teus próprios áudios e vozes autorizadas.":"Record or import your own audio and authorized voices.",
"Abrir Voice Lab":"Open Voice Lab",
"03 · Misturar":"03 · Mix",
"Organiza faixas, ajusta volumes e ouve a prévia.":"Arrange tracks, adjust volumes and listen to the preview.",
"Abrir Mixer":"Open Mixer",
"04 · Guardar":"04 · Save",
"Consulta os projetos e as músicas que já guardaste.":"View your saved projects and tracks.",
"Ferramentas do estúdio":"Studio tools",
"Criação por letra, estilo e descrição através do motor atualmente ligado.":"Create from lyrics, style and description using the currently connected engine.",
"Owner isento · clientes usam créditos Lumi":"Owner exempt · customers use Lumi credits",
"Gravação, importação e edição local. Personas e geração vocal ainda não integradas.":"Local recording, import and editing. Personas and voice generation are not integrated yet.",
"Disponível · ferramentas locais":"Available · local tools",
"Prévia, organização e exportação WAV local de até quatro faixas.":"Preview, organization and local WAV export for up to four tracks.",
"Implementado · teste no iPhone pendente":"Implemented · iPhone test pending",
"Private library, backups e referências de áudio; links externos podem expirar.":"Private library, backups and audio references; external links may expire.",
"Masculina":"Male",
"Feminina":"Female",
"Dueto":"Duet",
"Instrumental":"Instrumental",
"Português do Brasil":"Brazilian Portuguese",
"Português de Angola":"Angolan Portuguese",
"Instrumental / sem voz":"Instrumental / no vocals"
,
"As músicas guardadas em Music serão carregadas neste tocador.":"Your saved tracks will appear in this player.",
"As músicas geradas são guardadas em Music e aparecem aqui automaticamente.":"Generated tracks are saved in Music and appear here automatically.",
"Escolhe uma sugestão ou escreve livremente. Também podes misturar vários estilos.":"Choose a suggestion or write freely. You can also combine multiple styles.",
"Gospel épico":"Epic Gospel",
"Español":"Spanish",
"Français":"French",
"Registe os créditos e as autorizações relevantes. Estes dados ficam privados no projeto e entram no backup; não substituem contratos ou licenças.":"Record relevant credits and permissions. This information stays private in the project and is included in backups; it does not replace contracts or licenses.",
"＋ Criar música":"＋ Create track",
"Os ficheiros são guardados localmente neste dispositivo e incluídos no backup. A gravação depende da permissão do microfone e do suporte do navegador.":"Files are stored locally on this device and included in backups. Recording depends on microphone permission and browser support.",
"Escolha um ficheiro de até 25 MB e cinco minutos. O trecho exportado é limitado a dois minutos para proteger a memória do telemóvel.":"Choose a file up to 25 MB and five minutes long. Exported segments are limited to two minutes to protect device memory.",
"Sua biblioteca é privada: os projetos ficam neste dispositivo e podem ser sincronizados com a nuvem. Nada é publicado automaticamente.":"Your library is private: projects stay on this device and can be synced to the cloud. Nothing is published automatically.",
"Ferramenta local de composição: organiza uma ideia e monta um rascunho por estrutura, sem chamar serviços pagos nem um modelo de IA externo.":"Local composition tool: organize an idea and build a structured draft without paid services or an external AI model.",
"O teu ponto de partida para organizar o processo musical. Abre qualquer módulo abaixo e continua o trabalho onde precisares.":"Your starting point for organizing your music workflow. Open any module below and continue where you need to.",
"Disponível · biblioteca e backup":"Available · library and backup",
"Rascunhos de composição gerados localmente por estrutura, sem motor de IA externo.":"Composition drafts generated locally from a structure, without an external AI engine.",
"Disponível · ferramenta local":"Available · local tool",
"Personas vocais, duetos e harmonias com consentimento e suporte técnico confirmado.":"Vocal personas, duets and harmonies with consent and confirmed technical support.",
"Em desenvolvimento · não integrado":"In development · not integrated",
"Separação vocal/instrumental e faixas individuais, dependente de serviço compatível e créditos.":"Vocal/instrumental separation and individual stems, dependent on a compatible service and credits.",
"Organização de entregas Full Mix, instrumental, voz principal e backing vocals; depende de stems compatíveis.":"Organize Full Mix, instrumental, lead vocal and backing vocal deliverables; compatible stems are required.",
"Em desenvolvimento · não disponível":"In development · not available",
"Estrutura preparada · 1 motor ativo · candidato em análise":"Structure ready · 1 active engine · candidate under review",
"Owner Console · Gestão de contas":"Owner Console · Account management",
"Cria convites, aprova clientes e atribui créditos Lumi. Os planos pagos e o checkout continuam desativados nesta fase.":"Create invitations, approve customers and assign Lumi credits. Paid plans and checkout remain disabled at this stage.",
"E-mail do cliente (convite vinculado a este endereço)":"Customer email (invitation is tied to this address)",
"Os convites são de utilização única e expiram em sete dias.":"Invitations are single-use and expire after seven days.",
"A lista de contas será carregada ao abrir a consola Owner.":"The account list will load when the Owner Console opens.",
"Central de Direitos, Privacidade e Uso Responsável":"Rights, Privacy and Responsible Use Center",
"Termos de utilização":"Terms of use",
"Direitos autorais e conteúdo gerado por IA":"Copyright and AI-generated content",
"Aviso de privacidade e proteção de dados":"Privacy and data protection notice",
"Autorização de voz, imagem e interpretação":"Voice, image and performance authorization",
"Regras de utilização responsável":"Responsible use rules",
"Abrir a central pública completa":"Open the full public center",
"Utiliza apenas letras, melodias, gravações, samples, imagens e vozes que criaste ou para os quais tens autorização suficiente.":"Use only lyrics, melodies, recordings, samples, images and voices you created or are sufficiently authorized to use.",
"Não imites nem clones a voz, identidade ou interpretação reconhecível de outra pessoa sem consentimento explícito e documentado.":"Do not imitate or clone another person's recognizable voice, identity or performance without explicit, documented consent.",
"Confirma as condições do motor de IA e as licenças de terceiros antes de qualquer exploração comercial.":"Check the AI engine terms and third-party licenses before any commercial use.",
"Guarda contratos, licenças, autorizações, versões e comprovativos de criação.":"Keep contracts, licenses, permissions, versions and proof of creation.",
"Não introduzas dados pessoais sensíveis, material confidencial ou conteúdo de terceiros sem base legal e autorização.":"Do not enter sensitive personal data, confidential material or third-party content without a legal basis and authorization.",
"Contacto para questões sobre direitos e privacidade: danielafonsodaniel62@gmail.com. Não envies palavras-passe nem dados sensíveis por e-mail.":"For rights and privacy questions, contact danielafonsodaniel62@gmail.com. Do not send passwords or sensitive data by email."
,
"Música gerada":"Generated track",
"A consultar o catálogo de motores ativos...":"Checking the active engine catalog...",
"Selecione o motor desejado. O custo e o saldo serão confirmados antes de qualquer geração.":"Select an engine. The cost and balance will be confirmed before generation.",
"Não foi possível alterar a senha.":"Could not change the password.",
"Senha alterada com sucesso. As outras sessões da conta foram terminadas.":"Password changed successfully. Other sessions for this account have been signed out.",
"Falha de conexão. Tenta novamente.":"Connection failed. Please try again.",
"Não foi possível entrar na conta.":"Could not sign in to the account.",
"Não foi possível concluir o registo.":"Could not complete registration.",
"Registo recebido. A tua conta ficará disponível depois da aprovação do proprietário.":"Registration received. Your account will be available after Owner approval.",
"Falha de conexão. Verifica a internet e tenta novamente.":"Connection failed. Check your internet connection and try again.",
"Não foi possível concluir a operação.":"Could not complete the operation.",
"Ainda não há contas de clientes registadas.":"There are no registered customer accounts yet.",
"Quantidade de créditos Lumi":"Lumi credit amount",
"Contas individuais de clientes ainda não estão ativas.":"Individual customer accounts are not active yet.",
"Entre numa conta autorizada para consultar os créditos.":"Sign in to an authorized account to view credits.",
"A consultar os créditos Lumi desta conta...":"Checking this account's Lumi credits...",
"Não foi possível consultar os créditos.":"Could not retrieve credits.",
"Faixa adicionada ao Mixer. Este link remoto não entra no backup local; descarregue o ficheiro e importe-o para o guardar.":"Track added to Mixer. This remote link is not included in local backups; download the file and import it to save a copy.",
"Não foi possível confirmar o perfil da conta.":"Could not confirm the account profile.",
"Não consegui confirmar o saldo Lumi. Por segurança, não enviei o pedido.":"I could not confirm your Lumi balance. For your safety, the request was not sent.",
"O ficheiro está a ser preparado. A verificar novamente sem custo adicional...":"Preparing the file. Checking again without additional cost...",
"O serviço está a preparar o ficheiro, mas não devolveu o identificador para acompanhar. Nenhum novo pedido foi enviado.":"The service is preparing the file but did not return a tracking ID. No new request was sent.",
"A tarefa foi concluída, mas a API não retornou um link de áudio.":"The task completed, but the API did not return an audio link.",
"Áudio arquivado neste dispositivo. Para uma cópia fora do navegador, use ⋯ e Descarregar MP3/WAV e escolha Guardar em Ficheiros.":"Audio archived on this device. For a copy outside the browser, use ⋯, Download MP3/WAV and choose Save to Files.",
"Separar voz + instrumental (30 créditos)":"Separate vocals + instrumental (30 credits)",
"Separação avançada multi-faixas (75 créditos)":"Advanced multi-track separation (75 credits)",
"Falha na sincronização (HTTP":"Sync failed (HTTP",
"A conta mudou durante a sincronização. Os dados foram mantidos.":"The account changed during sync. Your data was preserved.",
"Não foi possível enviar todos os registros para a nuvem.":"Could not sync all records to the cloud.",
"A preparar projetos, ideias e ficheiros de áudio...":"Preparing projects, ideas and audio files...",
"A conta mudou durante a preparação do backup. Inicie uma nova exportação.":"The account changed while preparing the backup. Start a new export.",
"O backup ultrapassa os limites de 200 projetos, 200 ideias, 200 músicas guardadas ou 100 áudios.":"The backup exceeds the limits of 200 projects, 200 ideas, 200 saved tracks or 100 audio files.",
"Backup importado. Projetos e ideias foram sincronizados com a nuvem; referências de músicas e áudios locais foram restaurados neste dispositivo.":"Backup imported. Projects and ideas were synced to the cloud; track references and local audio were restored on this device.",
"Não foi possível importar o backup:":"Could not import the backup:",
"Entre numa conta antes de guardar áudio.":"Sign in before saving audio.",
"Entre numa conta antes de restaurar áudios.":"Sign in before restoring audio.",
"Entre numa conta antes de remover áudio.":"Sign in before removing audio.",
"Este áudio não pertence à conta ativa.":"This audio does not belong to the active account.",
"Falha ao remover o áudio.":"Could not remove the audio.",
"Não foi possível listar os áudios.":"Could not list audio files.",
"Falha ao ler os áudios.":"Could not read audio files.",
"Ainda não há faixas do Mixer nesta conta.":"There are no Mixer tracks in this account yet.",
"A criar uma cópia local do áudio...":"Creating a local audio copy...",
"Não há espaço disponível suficiente neste dispositivo. Descarregue o áudio para Ficheiros ou liberte espaço.":"There is not enough storage on this device. Save the audio to Files or free up space.",
"A conta mudou durante a preparação do áudio. Tente novamente.":"The account changed while preparing the audio. Try again.",
"Não foi possível copiar o link neste navegador.":"Could not copy the link in this browser.",
"Não foi possível obter uma cópia local. Verifique se o link original ainda está válido.":"Could not get a local copy. Check whether the original link is still valid.",
"Não foi possível identificar esta música na biblioteca.":"Could not find this track in the library.",
"Música retirada dos favoritos.":"Track removed from favorites.",
"Música adicionada aos favoritos.":"Track added to favorites.",
"Organizar em coleção":"Organize into collection",
"Por enquanto, esta música tem apenas uma referência ao fornecedor; o link pode expirar. A Lumi tentará guardar uma cópia local enquanto o link estiver ativo.":"This track currently has only a provider reference; the link may expire. Lumi will try to save a local copy while the link is active.",
"Projeto salvo neste dispositivo. A nuvem será sincronizada quando a ligação voltar.":"Project saved on this device. The cloud will sync when the connection returns.",
"Não foi possível salvar localmente. Verifique o espaço disponível no navegador.":"Could not save locally. Check available browser storage.",
"Gravando... fale próximo ao microfone.":"Recording... speak near the microphone.",
"Não foi possível iniciar a gravação. Verifique a permissão do microfone e tente novamente.":"Could not start recording. Check microphone permission and try again.",
"O Safari bloqueou a nova aba. Reproduza o áudio e use o menu Compartilhar do navegador para guardar.":"Safari blocked the new tab. Play the audio and use the browser Share menu to save it.",
"O mixer básico permite até quatro faixas.":"The basic mixer supports up to four tracks.",
"Este navegador não oferece processamento de áudio offline compatível.":"This browser does not support compatible offline audio processing.",
"O Mixer permite até quatro faixas.":"Mixer supports up to four tracks.",
"As faixas descodificadas excedem o limite de memória do telemóvel.":"Decoded tracks exceed this device's memory limit.",
"A processar localmente. Mantenha esta página aberta...":"Processing locally. Keep this page open...",
"Edição concluída:":"Edit complete:",
"KB. O original não foi alterado.":"KB. The original was not changed.",
"A edição não foi concluída:":"Edit could not be completed:",
"Áudio editado no Lumi":"Audio edited in Lumi",
"A cópia local desta faixa não foi encontrada neste dispositivo.":"The local copy of this track was not found on this device.",
"Esta faixa não tem um endereço de áudio disponível.":"This track does not have an available audio address.",
"Produção Lumi":"Lumi production",
"A iniciar reprodução…":"Starting playback…",
"Música Lumi":"Lumi track",
"O navegador bloqueou a reprodução automática. Toque em Reproduzir.":"The browser blocked autoplay. Tap Play.",
"Este formato ou endereço de áudio não é compatível com o navegador.":"This audio format or address is not supported by the browser.",
"Não foi possível iniciar o áudio. Verifique a ligação ou tente guardar uma cópia local em Music.":"Could not start audio. Check your connection or try saving a local copy in Music.",
"O áudio continua sem resposta. O link pode ter expirado ou a ligação estar instável. Em Music, tente guardar uma cópia local.":"Audio is still unresponsive. The link may have expired or the connection may be unstable. Try saving a local copy in Music.",
"A ligação ao áudio falhou.":"Audio connection failed.",
"Em Music, tente guardar uma cópia local se o link ainda estiver ativo.":"In Music, try saving a local copy if the link is still active.",
"O Lumi está pronto para ser instalado neste navegador.":"Lumi is ready to install in this browser.",
"Instalação confirmada pelo navegador.":"Installation confirmed by the browser.",
"A instalação não foi concluída. Pode tentar novamente pelo menu do navegador.":"Installation was not completed. You can try again from the browser menu.",
"O navegador não concluiu a instalação. Use a opção de instalação no menu.":"The browser did not complete installation. Use the install option in the menu."
,
"Sem ligação · projetos e ferramentas locais continuam disponíveis":"Offline · projects and local tools remain available",
"Sem ligação · projetos e ferramentas locais continuam disponíveis; geração online indisponível":"Offline · projects and local tools remain available; online generation is unavailable",
"Afrobeat moderno, groove dançante, baixo quente e percussão orgânica.":"Modern Afrobeat, danceable groove, warm bass and organic percussion.",
"Semba angolano com guitarra rítmica, percussão viva e energia tradicional contemporânea.":"Angolan Semba with rhythmic guitar, lively percussion and contemporary traditional energy.",
"Rascunho local recuperado. Ainda não foi enviado para nenhum motor.":"Local draft restored. It has not been sent to any engine.",
"Alternar repetição: desligada, playlist ou faixa atual":"Toggle repeat: off, playlist or current track",
"⤨ Aleatório":"⤨ Shuffle",
"Ativar ou desativar reprodução aleatória":"Toggle shuffle playback",
"⤨ Aleatório ativo":"⤨ Shuffle on",
"Espaço local: informação não disponível neste navegador.":"Local storage: information is unavailable in this browser."
,
"Configurações":"Settings",
"Fechar configurações":"Close settings",
"Enviar capa":"Upload cover",
"Alterar capa":"Change cover",
"Reproduzir":"Play",
"Reproduzir música":"Play track",
"A tua conta, as tuas músicas, a assinatura e os créditos não são alterados por esta configuração.":"Your account, music, subscription and credits are not changed by this setting.",
"A tua biblioteca permanece privada. As capas são guardadas localmente neste dispositivo.":"Your library remains private. Cover images are stored locally on this device."
,
"▤ Library":"▤ Library",
"Biblioteca de projetos musicais.":"Music project library.",
"Music Player Studio":"Music",
"As tuas versões geradas, organizadas num só lugar.":"Your generated tracks, organized in one place.",
"Processamento, versões e coleções num só espaço.":"Processing, versions and collections in one place.",
"Coleções":"Collections",
"Projetos":"Projects",
"Seu estúdio":"Your Studio",
"Dê vida à sua identidade sonora.":"Bring your sound identity to life.",
"Entrar no universo Lumi":"Enter the Lumi universe",
"Nova música":"New track",
"Criar música":"Create music",
"Pesquisar músicas...":"Search tracks...",
"Todas as músicas":"All tracks",
"Favoritas":"Favorites",
"Mais recentes":"Newest",
"Mais antigas":"Oldest",
"Nome A–Z":"Name A–Z",
"A preparar a tua música":"Preparing your track",
"O pedido está a ser processado.":"Your request is being processed.",
"EM PROCESSAMENTO":"PROCESSING",
"Escolha uma música":"Choose a track",
"Informações da faixa":"Track information",
"Estado do player":"Player status",
"PLAYLIST":"PLAYLIST",
"faixas":"tracks",
"SUA BIBLIOTECA MUSICAL":"YOUR MUSIC LIBRARY",
"Reproduzir":"Play",
"Pausar":"Pause",
"Volume":"Volume",
"Anterior":"Previous",
"Próxima":"Next",
"Conta, segurança e créditos":"Account, security and credits",
"Terminar sessão":"Sign out",
"Segurança da conta":"Account security",
"Senha atual":"Current password",
"Nova senha (mínimo 12 caracteres)":"New password (at least 12 characters)",
"Confirmar nova senha":"Confirm new password",
"Alterar senha":"Change password",
"Histórico de créditos Lumi":"Lumi credit history",
"Atualizar saldo de créditos":"Refresh credit balance",
"Créditos e direitos de autoria":"Credits and authorship rights",
"Letrista":"Lyricist",
"Compositor":"Composer",
"Produtor / arranjador":"Producer / arranger",
"Notas de direitos e autorizações":"Rights and permissions notes",
"Privacidade e direitos autorais":"Privacy and copyright",
"Sobre o Mixer":"About Mixer",
"Adicionar faixa":"Add track",
"Reproduzir todas":"Play all",
"Parar todas":"Stop all",
"Exportação local":"Local export",
"Exportar mixagem WAV":"Export WAV mix",
"Guardar mixagem WAV":"Save WAV mix",
"Estado da exportação":"Export status",
"Estado do Mixer":"Mixer status",
"Privacidade e sincronização":"Privacy and sync",
"Backup e recuperação":"Backup and recovery",
"Exportar backup":"Export backup",
"Importar backup":"Import backup",
"Mostrar":"Show",
"Músicas geradas":"Generated tracks",
"Sobre as músicas guardadas":"About saved tracks",
"Pasta de Ideias":"Ideas folder",
"Estado das ideias":"Ideas status",
"Criar ou organizar ideias":"Create or organize ideas",
"Recursos em desenvolvimento":"Features in development",
"Outras etapas:":"Other steps:",
"Central de Direitos, Privacidade e Uso Responsável":"Rights, Privacy and Responsible Use Center",
"Documentos para leitura e download":"Documents for reading and download",
"Termos de utilização":"Terms of use",
"Direitos autorais e conteúdo gerado por IA":"Copyright and AI-generated content",
"Aviso de privacidade e proteção de dados":"Privacy and data protection notice",
"Autorização de voz, imagem e interpretação":"Voice, image and performance authorization",
"Regras de utilização responsável":"Responsible use rules",
"Regras essenciais":"Essential rules",
"Contacto para questões sobre direitos e privacidade: danielafonsodaniel62@gmail.com. Não envies palavras-passe nem dados sensíveis por e-mail.":"For rights and privacy questions, contact danielafonsodaniel62@gmail.com. Do not send passwords or sensitive data by email."
};
const enToPt=new Map(Object.entries(ptToEn).map(([pt,en])=>[en,pt]));
function translate(value){const trimmed=value.trim();if(!trimmed)return value;const replacement=language==="en"?ptToEn[trimmed]:enToPt.get(trimmed);if(!replacement)return value;const start=value.indexOf(trimmed);return value.slice(0,start)+replacement+value.slice(start+trimmed.length);}
function translateNode(node){
 if(node.nodeType===Node.TEXT_NODE){node.nodeValue=translate(node.nodeValue);return;}
 if(node.nodeType!==Node.ELEMENT_NODE)return;
 if(node.matches("input,textarea")){for(const attr of ["placeholder","aria-label","title"]){const value=node.getAttribute(attr);if(value)node.setAttribute(attr,translate(value));}}
 else{for(const attr of ["aria-label","title"]){const value=node.getAttribute(attr);if(value)node.setAttribute(attr,translate(value));}}
 node.childNodes.forEach(translateNode);
}
function applyLanguage(root=document.body){
 document.documentElement.lang=language==="en"?"en":"pt-BR";
 if(root)translateNode(root);
 const select=$("lumiLanguageSelect");if(select)select.value=language;
 const status=$("lumiLanguageStatus");if(status)status.textContent=language==="en"?"Language: English":"Idioma: Português";
}
const style=document.createElement("style");
style.textContent=`
.lumi-home-menu{position:absolute;right:16px;top:16px;z-index:9;width:44px;height:44px;min-height:44px;padding:0;margin:0;border-radius:50%;font-size:25px;background:rgba(10,10,12,.78);border-color:rgba(214,177,91,.45);backdrop-filter:blur(12px)}
.lumi-settings-panel{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.8);backdrop-filter:blur(14px)}
.lumi-settings-panel.open{display:flex}
.lumi-settings-card{width:min(100%,460px);max-height:min(88vh,700px);overflow:auto;padding:25px;border:1px solid rgba(214,177,91,.42);border-radius:21px;background:linear-gradient(145deg,#202024,#111113);box-shadow:0 24px 80px #000}
.lumi-settings-card h2{color:#f0d58d;margin:10px 0 20px}.lumi-settings-card label{margin:16px 0 7px}.lumi-settings-card select{margin:0 0 8px}
.lumi-settings-close{float:right;width:40px;min-height:40px;padding:0;border-radius:50%;font-size:21px}
.lumi-settings-note{font-size:12px;line-height:1.65;color:#aaa6a0}
.lumi-workspace-tracks{grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr));gap:17px}
.lumi-workspace-track{position:relative;overflow:visible;border-radius:17px;background:linear-gradient(155deg,#1c1b1d,#101013);box-shadow:0 12px 30px rgba(0,0,0,.22)}
.lumi-workspace-art{position:relative;display:flex;aspect-ratio:1/1;min-height:190px;align-items:flex-end;justify-content:flex-start;padding:17px;isolation:isolate;cursor:pointer;border-radius:16px 16px 0 0;background:radial-gradient(circle at 72% 22%,rgba(232,199,127,.26),transparent 34%),linear-gradient(135deg,#332817,#171a20 62%,#090b10)}
.lumi-workspace-art:before{z-index:-1;width:64%;right:-12%;top:-18%;left:auto;border-color:rgba(235,207,151,.26)}
.lumi-workspace-art:after{content:none}
.lumi-workspace-art img{position:absolute;inset:0;z-index:0;width:100%;height:100%;object-fit:cover;border-radius:16px 16px 0 0}
.lumi-workspace-art:has(img):before{z-index:1;opacity:.45}
.lumi-workspace-art-mark,.lumi-workspace-art-title,.lumi-workspace-art-style{position:relative;z-index:2;text-shadow:0 2px 12px rgba(0,0,0,.85)}
.lumi-workspace-art-mark{font-size:9px;letter-spacing:3px;color:#f2d991}
.lumi-workspace-art-title{max-width:100%;font-family:Georgia,serif;font-size:clamp(19px,3vw,25px);font-weight:600;color:#fff0c8;overflow-wrap:anywhere}
.lumi-workspace-art-style{font-size:9px;letter-spacing:1.3px;text-transform:uppercase;color:#eee1c1}
.lumi-workspace-art .lumi-cover-play{position:absolute;z-index:3;right:13px;bottom:13px;width:48px;height:48px;min-height:48px;padding:0;margin:0;border:1px solid rgba(255,240,190,.65);border-radius:50%;background:rgba(9,9,10,.72);color:#f3d990;font-size:19px;backdrop-filter:blur(8px)}
.lumi-workspace-track-body{padding:14px}.lumi-workspace-track-body strong{font-size:15px}.lumi-workspace-track-body p{min-height:18px;margin:5px 0 11px}
.lumi-workspace-track-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.lumi-workspace-track-actions .lumi-workspace-play{display:none}
.lumi-workspace-track-actions .lumi-workspace-favorite{width:40px;min-height:40px;padding:0;font-size:17px}
.lumi-track-actions{position:relative}.lumi-track-actions>summary{display:grid;place-items:center;width:40px;height:40px;list-style:none;cursor:pointer;border:1px solid rgba(214,177,91,.35);border-radius:50%;color:#f0d58d;font-size:22px}
.lumi-track-actions>summary::-webkit-details-marker{display:none}
.lumi-track-actions-menu{position:absolute;z-index:20;right:0;top:calc(100% + 6px);display:grid;min-width:190px;max-width:min(78vw,250px);padding:7px;border:1px solid rgba(214,177,91,.3);border-radius:13px;background:#171719;box-shadow:0 16px 40px rgba(0,0,0,.55)}
.lumi-track-actions-menu button{width:100%;justify-content:flex-start;margin:0;padding:10px 12px;border:0;border-radius:8px;background:transparent;text-align:left}
.lumi-track-actions-menu button:hover{background:rgba(214,177,91,.1)}
.lumi-cover-upload{display:inline-flex;align-items:center;min-height:34px;margin:0!important;padding:7px 10px!important;border:1px solid rgba(214,177,91,.3);border-radius:9px;color:#d9bd77;font-size:10px!important;cursor:pointer}
.lumi-cover-upload input{display:none}
@media(max-width:600px){.lumi-workspace-tracks{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.lumi-workspace-art{min-height:0;padding:11px}.lumi-workspace-art-title{font-size:17px}.lumi-workspace-track-body{padding:10px}.lumi-workspace-track-body strong{font-size:13px}.lumi-workspace-track-body p{font-size:10px}.lumi-workspace-track-actions{gap:5px}}
@media(max-width:390px){.lumi-workspace-tracks{grid-template-columns:1fr}.lumi-workspace-art{aspect-ratio:1.12}}
@media(prefers-reduced-motion:reduce){.lumi-workspace-track{transition:none}}
`;
document.head.appendChild(style);
const settings=document.createElement("div");settings.className="lumi-settings-panel";settings.setAttribute("role","dialog");settings.setAttribute("aria-modal","true");settings.setAttribute("aria-label","Settings");
const card=document.createElement("section");card.className="lumi-settings-card";
const close=document.createElement("button");close.type="button";close.className="lumi-settings-close";close.textContent="×";close.setAttribute("aria-label",language==="en"?"Close settings":"Fechar configurações");
const heading=document.createElement("h2");heading.textContent="Settings";
const languageLabel=document.createElement("label");languageLabel.textContent="Language";languageLabel.htmlFor="lumiLanguageSelect";
const languageSelect=document.createElement("select");languageSelect.id="lumiLanguageSelect";
[["en","English"],["pt","Português"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;languageSelect.appendChild(option);});
const status=document.createElement("p");status.id="lumiLanguageStatus";status.className="lumi-settings-note";
const note=document.createElement("p");note.className="lumi-settings-note";note.textContent=language==="en"?"Your account, music, subscription and credits are not changed by this setting.":"A tua conta, as tuas músicas, a assinatura e os créditos não são alterados por esta configuração.";
const privacy=document.createElement("p");privacy.className="lumi-settings-note";privacy.textContent=language==="en"?"Your library remains private. Cover images are stored locally on this device.":"A tua biblioteca permanece privada. As capas são guardadas localmente neste dispositivo.";
card.append(close,heading,languageLabel,languageSelect,status,note,privacy);settings.appendChild(card);document.body.appendChild(settings);
function openSettings(){settings.classList.add("open");close.focus();}
function closeSettings(){settings.classList.remove("open");}
close.addEventListener("click",closeSettings);settings.addEventListener("click",event=>{if(event.target===settings)closeSettings();});
document.addEventListener("keydown",event=>{if(event.key==="Escape"&&settings.classList.contains("open"))closeSettings();});
languageSelect.value=language;languageSelect.addEventListener("change",()=>{language=languageSelect.value;try{localStorage.setItem(languageKey,language);}catch(_){}applyLanguage();});
const home=$("home");if(home){const menu=document.createElement("button");menu.type="button";menu.className="lumi-home-menu";menu.textContent="☰";menu.setAttribute("aria-label","Settings");menu.title="Settings";menu.addEventListener("click",openSettings);const hero=home.querySelector(".lumi-hero")||home;hero.appendChild(menu);}
const account=()=>String(typeof lumiAccountId!=="undefined"?lumiAccountId:"guest");
const coverKey=id=>"lumiTrackCover::"+account()+"::"+id;
function compressCover(file){return new Promise((resolve,reject)=>{if(!file||!file.type.startsWith("image/")||file.size>8*1024*1024){reject(new Error("Choose an image under 8 MB."));return;}const image=new Image();const url=URL.createObjectURL(file);image.onload=()=>{try{const scale=Math.min(1,1000/Math.max(image.width,image.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));const context=canvas.getContext("2d");if(!context)throw new Error("Image processing is unavailable.");context.drawImage(image,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL("image/jpeg",.78));}catch(error){reject(error);}finally{URL.revokeObjectURL(url);}};image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Image could not be opened."));};image.src=url;});}
function decorateMusicCards(){
 const host=$("lumiWorkspaceTracks");if(!host)return;
 host.querySelectorAll(".lumi-workspace-track").forEach(card=>{
  const art=card.querySelector(".lumi-workspace-art"),body=card.querySelector(".lumi-workspace-track-body");
  if(!art||!body||art.dataset.lumiEnhanced)return;
  art.dataset.lumiEnhanced="1";
  const songs=typeof window.readGeneratedSongs==="function"?window.readGeneratedSongs():[];
  const song=songs.find(item=>String(item.id||"")===String(card.dataset.songId||""));
  if(!song)return;
  let savedCover="";try{savedCover=localStorage.getItem(coverKey(song.id))||"";}catch(_){}
  if(savedCover){const image=document.createElement("img");image.src=savedCover;image.alt=(song.title||"Track")+" cover";art.prepend(image);}
  const play=card.querySelector(".lumi-workspace-play");
  if(play){const coverPlay=document.createElement("button");coverPlay.type="button";coverPlay.className="lumi-cover-play";coverPlay.textContent="▶";coverPlay.setAttribute("aria-label","Play "+(song.title||"track"));coverPlay.addEventListener("click",event=>{event.stopPropagation();play.click();});art.appendChild(coverPlay);art.addEventListener("click",()=>play.click());}
  const upload=document.createElement("label");upload.className="lumi-cover-upload";upload.textContent=savedCover?(language==="en"?"Change cover":"Alterar capa"):(language==="en"?"Upload cover":"Enviar capa");
  const input=document.createElement("input");input.type="file";input.accept="image/jpeg,image/png,image/webp,image/gif";input.setAttribute("aria-label","Upload track cover");input.addEventListener("change",async()=>{try{const data=await compressCover(input.files&&input.files[0]);localStorage.setItem(coverKey(song.id),data);renderLumiMusicWorkspace();}catch(error){alert(error.message||"Could not save cover.");}finally{input.value="";}});
  upload.appendChild(input);body.appendChild(upload);
 });
}
if(typeof window.renderLumiMusicWorkspace==="function"){const baseRender=window.renderLumiMusicWorkspace;window.renderLumiMusicWorkspace=function(){baseRender();decorateMusicCards();};}
const musicHost=$("lumiWorkspaceTracks");if(musicHost)new MutationObserver(()=>decorateMusicCards()).observe(musicHost,{childList:true,subtree:true});
applyLanguage();
const languageObserver=new MutationObserver(records=>{for(const record of records){if(record.type==="characterData")translateNode(record.target);else record.addedNodes.forEach(node=>translateNode(node));}});
languageObserver.observe(document.body,{subtree:true,childList:true,characterData:true});
window.addEventListener("storage",event=>{if(event.key===languageKey){language=event.newValue==="pt"?"pt":"en";applyLanguage();}});
})();