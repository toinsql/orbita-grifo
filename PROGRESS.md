# Orbit 4.0 · Prévia

Base 37845ea. O projeto continua usando os identificadores Órbita e o mesmo domínio do Render. Esta é uma entrega parcial. Os resultados abaixo são locais, exceto quando indicado.

| Área | Estado | Verificação ou pendência |
|---|---|---|
| 1, 25 · Execução | Em desenvolvimento | Revisão por área neste arquivo. Lista individual local em CHECKLIST.local.md, fora do repositório público |
| 2–4 · Interface | Testado parcialmente | Início em nove resoluções, navegação móvel, perfil, convite, sala e mensagens. Busca, histórico e redimensionamento testados na web. Faltam paridade nativa, gestos adicionais e testes físicos |
| 5 · Conta | Implementado em parte | WhatsApp Premium apenas informativo, testado. Recuperação, vínculo e exportação aguardam provedores e testes reais. Sincronização de perfil é manual, sem somar saldos |
| 6–7 · Presença | Em desenvolvimento | Ausência, privacidade, Não perturbe e título opcional do Sky Música. Faltam jogos externos e MediaSession |
| 8–9 · Comunidades | Testado parcialmente | DMs, sala privada e rejeição de terceiro. Aparência do servidor e convites personalizados testados. Testes locais de hierarquia, cor e atribuição de cargos, regras por pessoa e cargo, salas restritas, avisos e transferência de propriedade. Faltam chamadas nativas, administração adicional e publicação desta revisão |
| 10 · Convites | Testado parcialmente | HTTP, QR, aceitação única, sala trancada, prévia web e links antigos. Android físico e associações após atualização pendentes |
| 11–12 · Mídia | Testado parcialmente | Edge com fontes simuladas, mídia Java e autorização de desenho. Faltam medições em hardware e chamadas prolongadas |
| 13 · Hotel | Testado parcialmente | Visita em chamada, A*, colisão, compra e recompensa diária. Loja e progresso são por servidor. Faltam editor completo, emotes, presentes, missões e minijogos adicionais |
| 14 · Cinema | Testado parcialmente | Inspeção visual dos dez ambientes e 18 lugares. Nove cenários ainda compartilham um atlas |
| 15 · Bots | Testado parcialmente | Controle, filas, playlists, identificação de live por link e busca. Player do YouTube substituído nos testes. Catálogos adicionais e letras pendentes |
| 16–18 · Conversas | Testado parcialmente | Upload HTTP em dois blocos, enquete e DM. Faltam armazenamento durável dos anexos, chave para busca externa de GIFs, validação dos avisos sonoros em hardware e teste de voz gravada |
| 19–20 · Configurações e desempenho | Em desenvolvimento | Teste de microfone e permissões. Medição de heap JS e decodificação sintética abaixo. RAM total, FPS sustentados e hardware móvel pendentes |
| 21–22 · Serviços e atualização | Em desenvolvimento | SQL aditivo e verificação de versão. Migração concord_sky_profiles_v4 aplicada no Supabase após ensaio com rollback. Políticas e permissões verificadas, sem alertas do verificador de segurança. Faltam sessões reais e atualização assinada |
| 23–24 · Distribuição | Em desenvolvimento | Prévia 3 de Windows, Lite e Linux publicada no GitHub e baixada com verificação de integridade. Render ainda em 4.0.1. APK compilado sem assinatura. Certificado público conferido no APK legado. A chave privada de atualização não está no projeto |

## Orbit 4.0.2 · Prévia 3 · 19/12/2026

Os [pacotes públicos](https://github.com/toinsql/orbita-grifo/releases/tag/v4.0.2-preview.3) correspondem ao commit c060294. A página de downloads no Git está em 6253d6d na branch downloads. A pasta local F:/ConcordBuild/orbit-402-p3 contém o material de teste. O script verify-downloads.mjs baixou os três pacotes e SHA256SUMS.txt e comparou tamanhos e hashes com release.json. Os quatro arquivos passaram. As assinaturas digitais de editor Windows não estão disponíveis.

O teste desktop/check-packages.py comparou o conteúdo extraído via 7-Zip com os 82 arquivos do Windows completo e o executável Lite. Também verificou o conteúdo Linux, os cabeçalhos ELF x64 e as permissões. Falta executar no Linux. O teste desktop-test.mjs --public validou 33 recursos incorporados, a leitura de créditos dentro da janela, abertura a frio, cancelamento, segunda instância, restauração e entrada por convite público de uso único com câmera e microfone desligados.

A primeira tentativa do teste de atualização retornou ERR_SOCKET_NOT_CONNECTED ao abrir o pacote anterior. Com a verificação da disponibilidade e a manutenção da conexão local do servidor de teste, desktop-upgrade-test.mjs abriu as duas edições completas em sequência usando o mesmo perfil temporário e a porta 43767. Preservou identidade, servidor, dados de perfil e volume. Ainda falta testar o instalador em uma conta Windows de teste e a migração automática do diretório padrão. A validação local sky-test.mjs passou em nove larguras.

O teste production-test.mjs parou na versão pública 4.0.1. O Render continua exibindo o nome anterior nos dois sites. Sem acesso autenticado ao serviço neste ambiente, o deploy ainda precisa ser realizado e validado com production-test.mjs --invite. Busca no histórico de mensagens, ações avançadas de administração e sons compartilhados dependem do servidor atualizado. Android ainda depende da chave original. As pendências anotadas abaixo são históricas quando substituídas por este registro.

## Prévia 2 · 4.0.1

- O administrador pode atualizar o ícone, banner e descrição. [Convite no celular](docs/screens/invite.png). O teste pela interface alterou as imagens e a descrição e verificou o resultado em outra sessão. Um segundo usuário sem permissão não conseguiu fazer alterações no teste de API.
- O navegador entrou em um canal pelo convite mantendo o mesmo documento e o microfone já ligado. A prévia foi aberta em outro navegador sem ativar vídeo. O teste de persistência recriou os módulos do servidor com uma API local de armazenamento, validando o índice, os usos e a revogação. A API recusou o link para uma mensagem apagada e recuperou o perfil compartilhado por um visitante offline.
- O índice tem capacidade de 80 convites ativos por servidor. Códigos anteriores ao índice reaparecem quando consultados e gravados. A persistência continua assíncrona e depende de ORBITA_STORE.
- A suíte npm test e a integração com Java, dez cenários, compartilhamento de tela, controles de mídia e conversa P2P passaram localmente. A conexão P2P foi testada em dois clientes Electron com fontes simuladas. O APK 4.0.1 foi compilado e alinhado sem assinatura. A verificação do pacote Linux confirmou os executáveis e modos 0755, sem execução no sistema de destino.
- No Windows, desktop-test.mjs --public validou a abertura a frio, cancelamento e restauração da janela minimizada com convite de uso único do Render. A instância existente exibiu o destino e entrou no grupo correto sem ativar microfone ou câmera. O teste usou o executável da interface com o servidor Rust em modo de teste.
- Ainda faltam testes nativos de instalação e atualização com dados anteriores e validação em aparelho Android. A Lite permanece em 4.0.0.

## Contas e pacotes da prévia 2

O Supabase anuncia apenas e-mail entre os provedores ativos, com confirmação obrigatória. A transação de [teste de contas](tests/accounts.sql) foi revertida após validar três identidades temporárias, vínculo com identidade de convidado, restrições de leitura e edição, inserção de atalhos, amizade e isolamento de mensagens. O teste usa políticas reais de banco, sem validar login pela interface, entrega de e-mail ou recuperação. Google e GitHub ainda precisam de configuração nos respectivos provedores e no Supabase.

O teste de desktop com o aplicativo minimizado passou também após o deploy 9e145d7. [Pacotes da prévia 2](https://github.com/toinsql/orbita-grifo/releases/tag/v4.0.1-preview.2). O comando `node verify-downloads.mjs` baixou Windows completo, Windows Lite, Linux e SHA256SUMS.txt do GitHub. Todos os tamanhos e hashes corresponderam ao manifesto.

O Render marcou como live o aplicativo 9e145d7 e o site de downloads cfb08df. Repetido ao fim da publicação, `node production-test.mjs --invite` passou em versão, arquivo de associação Android, início, aviso do WhatsApp, imagens e links nas duas páginas públicas, WebSocket, listagem, Open Graph e destino do convite. O resgate repetido e a página de um convite consumido responderam 410.

## Evidências locais da prévia 1

[Início](docs/screens/home-1366.png) · [Celular emulado](docs/screens/home-390.png) · [Chat](docs/screens/chat.png) · [Hotel](docs/screens/hotel.png) · [Cinema](docs/screens/cine.png) · [Dez ambientes](docs/screens/scenes.png)

- npm test passou nos testes de salas, mídia, bots, API e interface. A integração passou em sala, Hotel, pareamento, cinema, música e transporte Java. Dois clientes Electron trocaram áudio simulado e mensagem P2P sem WebSocket. O desktop Windows empacotado passou na abertura a frio, cancelamento, segunda instância e prévia de convite com servidor de teste. Não foi verificado o clique pelo sistema operacional após instalação. O Linux foi compilado em Windows e não executado.
- benchmark.mjs mede o Cine Club ocioso a 1366 × 768, com três amostras de quatro segundos por versão. A mediana de tempo em tarefas passou de 20 para 16 ms e a memória do heap JavaScript subiu de 5,22 para 6,27 MiB. A amostra é pequena e não mede RAM total.
- Em 4K sintético H.264, a recepção passou de 148 para 229 dos 240 quadros após ajuste da fila. A última execução levou 3,21 s. Não há comprovação de 120 FPS sustentados.

## Prévia 1 verificada em produção

O Render indicou live para a4409b5 no aplicativo e 08e5e66 na página de downloads. O teste `node production-test.mjs` confirmou a versão 4.0.0, o certificado no arquivo de associação, a página inicial, a tela informativa do WhatsApp e as imagens e URLs das duas páginas de downloads. O parâmetro opcional `--invite` cria um grupo isolado e um convite de uso único. O teste confirmou conexão WebSocket, prévia, destino Cine Club e HTTP 410 na segunda tentativa.

[Downloads](https://orbita-downloads.onrender.com/) · [Captura](docs/screens/downloads.png) · [Aplicativo](https://orbita-grifo.onrender.com/) · [Hashes](https://github.com/toinsql/orbita-grifo/releases/download/v4.0.0-preview.1/SHA256SUMS.txt)

Os arquivos públicos para Windows, Windows Lite e Linux, além de SHA256SUMS.txt, foram baixados do GitHub e conferidos com os arquivos locais usando SHA-256. O APK oferecido é o anterior, 3.2. A associação pelo sistema ainda requer confirmação em aparelho com o novo APK assinado.

## Retomada

Executar npm ci, npm run build, npm test e npm run test:integration. A integração Java usa phone/test e requer o SDK descrito em COMPILAR.md. Verificar o estado do Render e /api/version antes de testar os pacotes. Validar vínculo e restauração com contas de teste. Não publicar APK com outro certificado.

## Administração e identidade visual · 18/12/2026

A cor principal solicitada é o vermelho. Os botões usam #c9253c e os destaques claros usam #ff99a4. Mantidas as cores personalizadas dos membros. Os estilos do app, ícones SVG, capa do portal, gerador de downloads e o código Android acompanham a mudança. A instalação local de unslop-anything serviu para a [revisão da interface](.unslop-anything/visits/2026-12-18-2247-administracao.md).

Governance.jsx, governance.css e Hub.jsx organizam as configurações por seção em tela cheia, com navegação lateral no computador, busca de membros, abas de cargo e hierarquia. permissions.cjs e community.cjs validam as operações no servidor. server.cjs, links.cjs, room-extra.cjs, Visit.jsx e src.jsx propagam mudanças de acesso, capacidade, expiração e revogação. As regras individuais precedem as de cargo. O proprietário confirma o nome para transferir a propriedade. As configurações de indicadores são locais.

O build Vite, room-test, deck-test, links-test, permissions-test e sky-test passaram localmente. O teste de administração com dois clientes passou após corrigir a camada do menu de canais que bloqueava toques ao sair. O executor usa porta local livre. Capturas em test-output/roles-375.png, roles-1280.png e permissions-mobile.png. O teste de ordem automatizado usa setas. O arraste por toque ainda precisa de validação física.

Pendências desta seção incluem fóruns e validação no Android. Recompilar pacotes e verificar o deploy antes de considerar a mudança publicada. Ainda falta o certificado original do APK. O WhatsApp Premium continua apenas com o aviso de indisponibilidade.

## Ciclo de vida de servidores e pastas · 18/12/2026

Governance.jsx permite sair ou excluir com confirmação pelo nome. A saída revoga convites, cargo e permissões individuais positivas de todas as sessões da identidade. Mantém histórico, amizades, restrições de moderação e permite voltar por acesso válido. Para sair como dono, transfira a propriedade primeiro. O backend em server.cjs, persistence.cjs, community.cjs e links.cjs valida o proprietário e grava um marcador no lugar do conteúdo antes de anunciar a exclusão. Sem ORBITA_STORE, a proteção contra reutilização do ID dura só até reiniciar o processo. Com armazenamento ativo, o marcador sobrevive à reinicialização.

ServerFolders.jsx organiza os atalhos locais por conta e pasta em Portal.jsx e Hub.jsx. Na aba Servidores, use a pasta ao lado do nome para mover o atalho. Ao sair, o cliente registra a remoção do atalho sincronizado para a próxima sessão válida da mesma conta em Social.jsx. A sincronização com uma conta real ainda precisa ser verificada. A pasta é local.

Verificações locais em 18/12. links-test.mjs simulou o armazenamento com as rotinas reais de gravação e leitura, uma falha de gravação, reinício, dois clientes da mesma identidade e rejeição de links antigos. governance-ui-test.mjs abriu duas sessões no Edge, transferiu propriedade, saiu, excluiu, tentou reabrir, moveu atalhos, conferiu persistência e recolheu a pasta na barra lateral. A ordem foi testada por setas, mouse e toque emulado via CDP. A suíte de sala, player, links, permissões e sky-test passou, com nove larguras. Ver test-output/folders-mobile.png.

phone/Main.java trata remoção do servidor e da sala. Compilação Java 8 em JDK 21, D8, AAPT e zipalign passaram para F:/ConcordBuild/lifecycle-android/Concord-Sky-unsigned.apk (4.0.1, código 7). Não distribuir este APK sem o certificado original. Não houve teste físico. Publicação e atualização dos pacotes continuam pendentes.

## Orbit · 19/12/2026

O nome e a cor solicitados agora são Orbit e azul-claro (#79d4ff), substituindo a orientação anterior. Foram preservados o identificador Android, o protocolo concordsky, os nomes técnicos do projeto, os caminhos dos downloads já publicados e os perfis locais. O logotipo com planeta e anel foi gerado para web, Windows, Linux e Android. A seleção de arquivo visível agora é um componente próprio em ImageUpload.jsx para emojis, foto do personagem, ícone e banner.

MediaPicker.jsx, Composer.jsx, AssetEditor.jsx, expressions.cjs e os arquivos de mídia implementam busca em português com 1.914 emojis ilustrados, sugestões por dois-pontos, favoritos e recentes locais, GIFs, figurinhas, seis animações originais e seis versões estáticas. A busca externa depende de VITE_GIPHY_API_KEY e não foi validada com o provedor. O cliente Android nativo ainda requer paridade com o seletor web.

O teste de mídia verificou em duas janelas a seleção de imagem, arraste, recorte, animação de três quadros, envio, reutilização e remoção. A suíte de links validou permissões e restauração dos pacotes com armazenamento local de teste. Também passaram sala, player, permissões, administração, Hotel, chat e a suíte de nove larguras. O APK em F:/ConcordBuild/orbit-android/Orbit-unsigned.apk foi compilado, alinhado e identificado pelo AAPT como Orbit. Ainda aguarda o certificado original. O nome dos pacotes nas releases anteriores permanece o mesmo. A reconstrução dos instaladores desktop e a publicação em produção ainda precisam de confirmação.

## Resenha · Orbit · 19/12/2026

A interface web ganhou 16 efeitos CC0 com [créditos e fontes](public/sounds/credits.txt). Cada servidor pode acrescentar 20 sons, com até quatro segundos cada. O servidor aceita PCM mono a 16 kHz e guarda as amostras em registros separados quando ORBITA_STORE está ativo. Favoritos, volume, silêncio e atalhos ficam neste aparelho. A moderação define um intervalo por pessoa entre 1 e 60 segundos.

O teste soundboard-ui-test.mjs no Edge usou duas janelas, de 1366 e 390 px. Verificou decodificação e presença de sinal nos 16 MP3, pesquisa sem acentos, prévia individual, envio e remoção, favoritos, volume, silêncio, atalho e limite de repetição. Passaram também media-ui-test.mjs e lounge-test.mjs. links-test.mjs verificou persistência após reinício em armazenamento simulado, autorização, isolamento entre salas, aviso de mensagem e limite por identidade em duas conexões. Os avisos por evento ainda precisam de avaliação auditiva individual. A recompensa diária usa o som de conquista. A interface Android nativa, o empacotamento e a publicação desta revisão continuam pendentes.

## Navegação · 19/12/2026

O menu de canais da web inclui busca por Ctrl + K, histórico por servidor nesta sessão e recolhimento. A busca de mensagens verifica as permissões de leitura, ignora bloqueios e retorna até 30 trechos do histórico disponível no servidor conectado. Servidores salvos são pesquisados por nome. A interface permite redimensionar canais, participantes e chat da sala. O menu de contexto por clique direito ou toque prolongado silencia avisos por conversa ou canal no aparelho e permite marcar como lido.

A suíte navigation-test.mjs passou no Edge com 1366 e 390 px. Cobriu histórico em ambas as direções, mudança de destino, Hotel durante chamada, busca sem acento e salto à mensagem, recolhimento, arraste dos canais, ajuste de participantes por teclado, clique direito e toque prolongado simulado. permissions-test.mjs confirmou o isolamento da busca de canal privado entre usuários com e sem acesso. Também passaram o build Vite, downloads.mjs, as cinco suítes de npm test e os nove cenários de integration.mjs. Persistência de largura após reabertura, dimensionamento em monitor físico e navegação pelo botão Android nativo ainda precisam de validação. Capturas locais em test-output/orbit-nav.png, find-orbit.png e context-orbit.png.

## Orbit 4.0.2 na web

A versão pública foi verificada no Render em 3de70bf. O servidor resolve faixas públicas por nome ou ID com yt-dlp. A busca e o áudio dependem de disponibilidade no provedor. O servidor precisa de Python 3.10 ou mais recente e de node prepare-music.mjs, incluído em npm run build. O teste music-live-test.mjs usa acesso à rede. O chat das chamadas usa os anexos temporários já disponíveis nos canais. O teste no Edge com dispositivos simulados verificou áudio, câmera, compartilhamento de tela, recepção de imagem e reprodução de WebM entre 1366 e 390 px. Os pacotes da prévia 3 são anteriores a estas alterações.

## Orbit Música com saída de áudio nativa

Pesquisa por nome ou URL de YouTube e YouTube Music e compartilhamento de MP3 ou M4A temporários. A busca devolve opções para a pessoa escolher. Não foi adicionado um comando de texto. A versão pública 0b7f6fc retornou resultados pelo nome, mas os registros do Render confirmaram exigência de verificação pelo provedor ao resolver áudio. Não foram usadas credenciais no serviço. O inicializador local usa a mesma sala pública e o arquivo temporário só é enviado depois da seleção. A sessão do navegador em localhost tem armazenamento próprio.

O teste music-live-test.mjs foi executado em dois contextos do Edge com 1366 e 390 px. O anfitrião usou http://127.0.0.1:34781 e o convidado https://orbita-grifo.onrender.com. O teste buscou Carefree de Kevin MacLeod por texto e pelo link de ID sMcWOaJFuw0. Ambos receberam audio/mp4 de 205,31 segundos. As duas sessões tocaram, pausaram, retomaram e avançaram com áudio sem iframe nem vídeo. O teste também abriu Favoritas e Recentes. O deck-ui-test.mjs verificou os controles, reordenação por arraste, tocar a seguir, MP3 sincronizado e recusa de Spotify. A transmissão de qualquer faixa, disponibilidade irrestrita do catálogo, áudio físico, sessão em celular real, APK atualizado e empacotamento do resolvedor no instalador desktop não estão comprovados.

Para reproduzir o teste no Windows, execute npm run build e npm run music:local. Em outro terminal, configure URL para http://127.0.0.1:34781, PEER_URL para https://orbita-grifo.onrender.com e CHROMIUM para o executável do Edge. Execute node music-live-test.mjs. FULL_TRACK=1 aguarda o fim sem usar avanço. Nessa execução, as duas sessões ultrapassaram 200 segundos e o bot encerrou a fila sozinho ao final da faixa de 205 segundos.

## Candidato da prévia 4 do Orbit 4.0.2

O build Vite da edição completa foi incorporado nos lançadores Rust para Windows e Linux. O fluxo de áudio em music-request.cjs é comum à edição completa e ao inicializador local. O arquivo da distribuição Python para Windows e a dependência de busca têm verificações SHA-256. O arquivo do instalador Lite usa o binário Rust da mesma versão. A integração desktop-test.mjs --public --music passou com a pasta preparada para o instalador Windows, as 33 mídias conferidas, abertura por protocolo, janela restaurada, convite resgatado, microfone e câmera desligados e áudio de Carefree acima de 200 s de duração, sem vídeo. O teste da faixa até o fim foi feito com o navegador local e o site, sem acelerar a posição. A prévia 3 apresentou falhas intermitentes de conexão na partida, por isso a prévia 4 inclui novas tentativas limitadas e um tempo de espera maior para requisições locais.

O pacote final da prévia 4 passou em desktop/check-packages.py. Foram comparados 121 arquivos do instalador Windows e o executável Lite com os artefatos preparados. O tar Linux teve conteúdos, permissões executáveis e cabeçalhos x86-64 conferidos. Não houve teste gráfico em Linux. No teste de migração, a prévia 3 apresentou erros de conexão com o perfil temporário no volume C. Com TEMP e TMP apontando para F:/ConcordBuild, as duas prévias abriram na mesma origem de teste e desktop-upgrade-test.mjs confirmou identidade, grupos, perfil e volume preservados. A disponibilidade de áudio para todo o catálogo continua sujeita à fonte.

A prévia 4 foi publicada em https://github.com/toinsql/orbita-grifo/releases/tag/v4.0.2-preview.4 a partir de 1b998c0. Os quatro hashes informados pelo GitHub coincidiram com os arquivos locais antes da publicação.

## Android 4.0.2, código 8

A compilação com phone/build-windows.ps1 passou em Java 21 com as ferramentas Android 35. D8 produziu classes.dex, zipalign verificou o alinhamento e AAPT identificou o pacote app.vercel.orbitagrifo.mobile como Orbit, SDK mínimo 29 e alvo 35. Resultado de inspeção em F:/ConcordBuild/orbit-p4-android/build-8433e7fde3ff4bd4bf37c04573a07c0a/Orbit-unsigned.apk. Não assinado e não distribuído. A assinatura original continua necessária. O teste phone/test/check.mjs com integração local em porta dinâmica conectou o cliente de transporte Java e o Edge. O cliente Java recebeu áudio, câmera e tela simulados e o navegador recebeu áudio e câmera do par de teste. O teste não usa o MediaPlayer de um dispositivo Android físico.

O frontend 9a50beb e a página estática 1fc53c8 entraram no ar no Render. Os links das quatro mídias da prévia 4 responderam por HTTP com tamanhos iguais aos originais. O arquivo da captura do Hotel no domínio de downloads usa o nome sky-hotel.png. O primeiro teste de produção detectou o caminho incorreto e a repetição de production-test.mjs --invite confirmou imagens decodificáveis nos dois domínios, versão, App Links, aviso do WhatsApp, WebSocket, prévia e consumo único do convite. Gere a página para a branch downloads com node downloads.mjs --static e use dist/downloads-static.html como site/index.html.

## Áudio da chamada e mensagens de voz

Em duas sessões isoladas do Edge, o teste novo detectou pacotes RTP recebidos e zero amostras decodificadas. O Mixer agora conecta a trilha recebida a um elemento de áudio mudo para iniciar a decodificação no Chromium antes de ajustar o ganho com Web Audio. Em três execuções seguidas de call-audio-test.mjs o receptor mediu os dois tons enviados em Opus a 48 kHz, isolou a tela ao silenciar o microfone, recuperou a voz e encerrou a reprodução ao sair. São fontes sintéticas, sem medição de alto-falantes físicos.

O chat da chamada permite gravar até dois minutos, cancelar, ouvir e enviar a mensagem de voz. Os testes também cobrem imagem, vídeo, agrupamento por autor, data e intervalo, respostas e mudança de ano. A suíte de integração anterior à correção do Mixer passou, mas só verificava o relógio de reprodução. O teste das frequências agora faz parte da suíte.

## Orbit 4.0.2, prévia 5

A suíte local de integração passou após a correção de áudio. O Render publicou ab1b083 e tanto call-audio-test.mjs quanto test.mjs passaram em duas sessões do Edge no serviço público. A versão desktop foi gerada com VITE_CLIENT=desktop e SKY_DIST separado. Em desktop-test.mjs --public --music --peer, a edição Windows recebeu o tom de microfone do Edge e o visitante no site decodificou áudio de Carefree escolhido por link no aplicativo. Foi conferido o início da reprodução e a duração superior a 200 s. O teste da faixa até o fim foi feito anteriormente.

O teste de migração aceita 4.0.2 --previous-music para verificar a presença da função de música também na prévia 4. A migração para a prévia 5 preservou identidade, grupo, perfil e volume. desktop/check-packages.py conferiu os 121 arquivos do Windows, o binário Lite e o pacote Linux. Os tamanhos e hashes SHA-256 dos quatro arquivos no GitHub coincidiram com os locais antes da publicação da prévia 5. Não houve teste de execução em Linux.

## Orbit Música e a prévia 6

As duas páginas de downloads e os quatro arquivos da prévia 5 passaram em produção. Na busca por nome, vimos falhas intermitentes ao abrir uma gravação que funcionou por link. Para evitar reaproveitar uma URL temporária com falha, o cliente local agora descarta a entrada correspondente do cache. A interface tenta preparar o mesmo ID mais uma vez após 502, 503 ou 504, antes de obter o ticket da sala. O envio não é repetido. A lista permanece disponível em caso de erro.

TEST_RETRY=1 em music-live-test.mjs simulou duas falhas e uma resposta de tamanho excedido, verificou duas tentativas com ID igual, nenhuma repetição por excesso de tamanho e preservação dos resultados. Na sequência, as sessões local e pública receberam áudio MP4 de 205,31 segundos. desktop-test.mjs --public --music --peer --by-name confirmou a escolha da gravação de Carefree entre as versões pelo nome e a reprodução pelo visitante do site. O teste distingue a gravação exata por ID porque também há versões longas e covers. A suíte do bot com quatro clientes e o teste de vídeo e MP3 sincronizado passaram.

O teste da prévia 6 por link também passou entre a edição completa Windows e o site. Os pacotes de F:/ConcordBuild/orbit-402-p6-release passaram em desktop/check-packages.py. Os quatro SHA-256 e tamanhos corresponderam ao GitHub antes da publicação de v4.0.2-preview.6 em 7aeaed2. A prévia 6 mantém os limites de disponibilidade, assinatura e plataforma da prévia 5.

## Android 4.0.2-beta.1

O pacote app.vercel.orbitagrifo.mobile.beta, código 9, foi assinado com certificado próprio. A instalação limpa e a reinstalação com dados preservados foram aceitas pelo emulador Android 15 x86_64. O teste com Edge no PC e o APK instalado no AVD OrbitTest usou um convite de chamada no serviço público. As duas câmeras simuladas, os controles de microfone e câmera, a fala destacada pelo tom do PC, a recepção de chat e foto no visualizador nativo e o compartilhamento de tela do PC foram verificados. O teste independente com o transporte JVM mediu o áudio sintético nos dois sentidos, inclusive o áudio da tela em separado, e o envio de uma foto do cliente Java para o navegador. O emulador não possui saída de áudio física. Não foram validados eco, fones, redes móveis nem aparelhos físicos. O APK anterior conserva seu próprio certificado e não é substituído.
