# Lumi Music Studio AI — Roadmap oficial

**Marca:** Lumi Music Studio AI  
**Assinatura:** Where purpose meets melody  
**Direção visual:** preto/grafite, detalhes metálicos discretos e tipografia elegante. Evitar dourado excessivamente amarelo, efeitos chamativos ou aparência genérica de IA.

## Objetivo do produto

Construir um estúdio musical digital, acessível pelo navegador em iPhone, Android e computador, com possibilidade de empacotamento como aplicativo nativo/distribuível numa fase posterior. O produto deve reunir criação, gravação, organização, edição e exportação de áudio, sem ficar preso a um único fornecedor de IA.

## Regra de custo — prioridade obrigatória

**Não consumir créditos nem executar geração real de música durante as etapas de desenvolvimento atuais.**

- Não chamar endpoints de criação musical em testes, demonstrações ou verificações automáticas.
- Não executar testes pagos de stems, masterização, extensão, download ou processamento remoto.
- Preferir testes unitários, mocks, validações estáticas e verificações de segurança sem chamadas a fornecedores.
- A geração real e qualquer consumo de créditos ficam reservados à etapa final de validação, depois de confirmar preço, saldo, fornecedor, permissões e autorização explícita do responsável pelo projeto.
- Antes do teste final, apresentar o custo estimado e pedir confirmação. Se não houver saldo ou autorização, não executar.
- Consultas de estado e de saldo só devem ser feitas quando necessárias e sem iniciar tarefas pagas; confirmar previamente se o fornecedor cobra por essas consultas.

## Princípios permanentes

- Segredos de fornecedores apenas no backend, nunca no HTML, JavaScript público, repositório ou armazenamento do navegador.
- Não apresentar uma integração como ativa se não estiver configurada e verificada.
- Exibir claramente fornecedor, capacidades, estado, limitações e custo conhecido de cada motor.
- Não prometer direitos autorais, exclusividade ou propriedade sobre conteúdo gerado sem base contratual e confirmação das licenças aplicáveis.
- Usar apenas letras, gravações, vozes, imagens e dados próprios ou com autorização válida.
- Proteger contas, sessões, projetos, gravações e bibliotecas contra acesso cruzado.
- Não enviar áudio ou dados privados a serviços externos sem consentimento claro.
- Manter acessibilidade, transparência, tratamento de erros e opção de exportar os dados do utilizador.

## Estado de implementação conhecido

### Base já presente no repositório
- Frontend web com layout responsivo e manifesto PWA.
- Service worker com cache do shell da aplicação; chamadas de API, pedidos de escrita e mídia cross-origin não são armazenados em cache.
- Ferramentas locais de gravação/reprodução e exportação WAV no navegador.
- Organização local de projetos e áudio com isolamento por conta no armazenamento.
- Fluxos de conta/sessão e rotas de backend presentes no código.
- Registo de motores (multi-engine registry) com metadados públicos limitados e adaptador MusicAPI no backend.
- Verificações automatizadas de sintaxe, testes e limites de segurança executadas no CI.

### Ainda não considerar concluído
- Teste físico de Safari/microfone/reprodução no iPhone 11.
- Testes em Android e navegadores de computador.
- Revisão completa de segurança e privacidade antes de disponibilização pública.
- Confirmação operacional de autenticação, proteção contra abuso, rate limits e configuração dos serviços de produção.
- Integração e validação final de geração musical com fornecedor real.
- Qualidade de mixagem/masterização e compatibilidade de exportação em dispositivos reais.
- Publicação/distribuição em lojas de aplicativos.

## Arquitetura e compatibilidade

1. **Primeiro: PWA responsiva.** Uma única aplicação web adaptável a telas pequenas e grandes, instalável pelo navegador quando o dispositivo suportar.
2. **iPhone.** Validar instalação pela opção “Adicionar à Tela de Início”, navegação, gravação, permissões de microfone, reprodução, exportação e recuperação após fechar/reabrir.
3. **Android.** Validar instalação PWA, permissões, gravação, reprodução, exportação e funcionamento offline do shell.
4. **Computador.** Validar Chrome, Edge e Safari/Firefox conforme disponibilidade, com teclado, mouse, telas largas e áudio.
5. **Aplicativo distribuível.** Só depois de estabilizar a PWA, avaliar empacotamento com tecnologia multiplataforma (por exemplo, Capacitor) e requisitos de publicação Apple/Google. Não manter duas aplicações independentes sem necessidade.

## Módulos do estúdio

1. **Studio System:** painel central, navegação e estado claro de cada ferramenta.
2. **Music Creator / Engine:** criação por descrição ou letra autorizada, título, estilo, idioma, tipo vocal e seleção de motor.
3. **Voice Lab:** gravação, edição e recursos vocais; clonagem ou uso de voz identificável apenas com consentimento verificável.
4. **Stem Studio:** separação de voz/instrumental e stems, condicionada às capacidades reais do fornecedor.
5. **Show Mode:** preparar versões de entrega (mix completo, instrumental, voz principal e backing vocals) somente quando os stems e o processamento realmente permitirem.
6. **Studio Mixer:** edição, efeitos, mixagem e masterização, distinguindo ferramentas locais de serviços remotos.
7. **My Music:** biblioteca, histórico, favoritos, versões, metadados e gestão de arquivos.
8. **Exportação:** formatos e qualidade efetivamente suportados, com avisos de tamanho e limitações do dispositivo.
9. **Contas e créditos:** autenticação, saldo, histórico e limites transparentes; impedir ações pagas sem saldo/custo confirmado e autorização.
10. **Idiomas:** português como idioma principal; outros idiomas em etapas posteriores.

## Roteiro de trabalho sem consumo de créditos

### Fase A — fundação e documentação
- Auditar a estrutura atual e alinhar documentação com o código real.
- Mapear módulos, rotas, estados, armazenamento e dependências externas.
- Separar claramente funções locais, funções de backend e funções de fornecedores.
- Definir critérios de aceitação e mensagens de indisponibilidade.

### Fase B — segurança e contas
- Revisar isolamento de dados, sessões, autenticação e recuperação de conta.
- Verificar proteção de endpoints, rate limiting, validação de entradas e segredos.
- Rever backup/restauro, exportação e exclusão de dados.
- Garantir que erros e logs não exponham tokens, letras privadas ou áudio.

### Fase C — experiência e interface
- Refinar hierarquia visual, tipografia, navegação e estados vazios/carregando/erro.
- Melhorar responsividade e acessibilidade sem comprometer a identidade elegante.
- Tornar evidente o que está disponível, em avaliação ou ainda planejado.
- Não usar animações ou efeitos que prejudiquem desempenho ou acessibilidade.

### Fase D — testes gratuitos e preparação multiplataforma
- Executar testes automatizados locais e CI sem chamadas pagas.
- Usar mocks para simular respostas de motores, tarefas pendentes, falhas e limites.
- Fazer auditoria estática de compatibilidade e segurança.
- Preparar roteiro de teste manual para iPhone, Android e computador.
- Preparar documentação de instalação PWA e eventual empacotamento nativo.

### Fase E — validação final com fornecedor real
**Esta é a única fase em que se considera consumir créditos.**
- Confirmar fornecedor e motor selecionados, preço atualizado, saldo e limites.
- Informar o custo antes de qualquer ação e obter autorização explícita.
- Fazer primeiro um único teste controlado de geração, sem repetir automaticamente.
- Validar reprodução, resultado, histórico e exportação conforme o que foi contratado.
- Só então decidir se haverá testes adicionais, stems ou outros recursos pagos.

### Fase F — lançamento
- Corrigir problemas encontrados nos testes reais.
- Rever termos, privacidade, direitos, licenças e política de conteúdo.
- Confirmar domínio, monitoramento, backups e resposta a incidentes.
- Decidir entre PWA pública e publicação em lojas, considerando custos e requisitos.

## Critérios de conclusão

Uma funcionalidade só pode ser marcada como concluída quando estiver implementada, testada no contexto correspondente e documentada. Testes automatizados não substituem testes físicos de microfone, áudio ou instalação. A existência de um adaptador de fornecedor não significa que a conta esteja configurada, que haja créditos ou que a geração tenha sido validada.
