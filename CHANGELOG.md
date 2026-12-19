# Orbit 4.0.2 · Prévia 4

- A edição completa para Windows inclui o mecanismo de busca e reprodução de áudio. A versão Linux usa o Python 3.10 ou superior instalado no sistema. A edição Lite mantém as funções anteriores.
- A janela tenta reabrir a interface quando uma conexão local falha na partida. O serviço local tolera respostas mais lentas na inicialização.
- As sessões de música usam a mesma fila da web. Os participantes ouvem apenas o áudio no Orbit Música e o vídeo fica no Orbit Vídeo.

# Orbit · Música local e fila

- A interface do Orbit Música permite buscar pelo nome ou por link. As versões aparecem com imagem, título, artista, duração e fonte. Vídeo fica no bot de vídeo.
- Favoritas e Recentes ficam no aparelho. A fila compartilhada aceita arrastar, mover e tocar a seguir.
- O inicializador Orbit Musica.cmd abre uma interface local para as salas públicas. O participante escolhe uma faixa autorizada e envia o áudio temporário à sala. Quem recebe não precisa do inicializador. O limite é de 12 MB.
- O YouTube solicitou verificação de login ao servidor Render. A reprodução de links diretamente pelo site depende da disponibilidade da fonte. A busca local e a reprodução por arquivo continuam disponíveis.

# Orbit · Música e chamadas na web

- O Orbit Música busca por nome ou link do YouTube Music ou YouTube e entrega somente áudio disponível. Vídeos permanecem no Orbit Vídeo.
- O chat de chamadas recebe imagens e vídeos temporários, com prévia antes do envio. O vídeo fica no corpo da mensagem.
- O navegador solicita áudio de 48 kHz para voz e compartilhamento, quando disponível. As opções de eco e ganho atuam no microfone ligado.

# Orbit · Perfil na web

- Novo cartão de perfil com pronomes, personagem do Hotel, cargo, amigos em comum e prévias para amigos e demais membros.
- Status personalizado com emoji e prazo. A mensagem e a atividade musical possuem controles separados de privacidade.
- O título da música fica fora dos registros persistentes de perfil. Arquivos MP3 aparecem como Faixa local no cartão de atividade. Ouvir junto abre a sala da música em reprodução.
- Esta revisão da web é posterior aos instaladores da prévia 3.

# Orbit 4.0.2 · Prévia 3

- Nova identidade em azul-claro no aplicativo, no ícone e nos downloads. Identificadores e protocolo de convites preservados para compatibilidade.
- Administração de servidores com hierarquia, permissões, pastas, saída, transferência e exclusão com confirmação.
- Seletor de mídia com busca em português, favoritos, recentes, figurinhas, GIFs e pacotes do servidor. Área de imagens com prévia, recorte e arraste.

- Busca com Ctrl + K, histórico, redimensionamento dos painéis e ações de canal por clique direito ou toque prolongado.
- Resenha com 16 sons CC0, prévias, volume, favoritos, atalhos e efeitos personalizados.
- Instaladores Windows completo e Lite e pacote Linux x64 com nome Orbit e versão 4.0.2. O aplicativo completo inclui as reações, os emojis e as licenças para leitura local.
- As novidades de servidor, incluindo busca no histórico de mensagens, administração avançada e envio de efeitos, exigem o backend atualizado. O serviço público continuava em 4.0.1 durante a preparação desta prévia.
- Windows completo testado com convite público. Instaladores sem assinatura de editor. Linux verificado por conteúdo, sem execução nativa. Lite inclui voz, chat e tela pelo servidor, sem a interface completa. Android permanece no pacote anterior até a assinatura com o certificado original.

# Concord Sky 4.0.1 · Prévia 2

- Ícone, banner e descrição editáveis por administradores. Os convites mostram o servidor, o destino, o remetente, a validade e os usos restantes.
- Abertura de canais, perfis, mensagens e visitas ao Hotel no mesmo servidor sem interromper a chamada em andamento. Trocas de conexão com confirmação na web e no desktop completo.
- A prévia consulta os dados atuais. Convites para mensagens removidas ficam indisponíveis. Perfis compartilhados funcionam offline.
- Índice de convites com recuperação após reinício em servidores com armazenamento configurado. O teste de persistência usa uma API de armazenamento local em memória.
- No código Android, links direcionam ao perfil ou à mensagem e preservam chamadas compatíveis. A nova compilação ainda não tem a assinatura original.
- Windows completo e Linux x64 em 4.0.1. A edição Lite continua em 4.0.0. Os instaladores Windows não têm assinatura de editor. O Linux foi compilado sem execução nativa.

[Aplicativo web](https://orbita-grifo.onrender.com/) · [Captura do convite](https://github.com/toinsql/orbita-grifo/blob/main/docs/screens/invite.png) · [Testes e limitações](https://github.com/toinsql/orbita-grifo/blob/main/PROGRESS.md)

## Concord Sky 4.0 · Prévia 1

- Início sem chamada automática na web e no desktop completo. O Android abre um menu inicial. Nova navegação móvel na versão web.
- Links de convite com prévia, QR Code, duração, limite de uso e revogação. O aplicativo completo recebe o protocolo concordsky. A edição Lite aceita colar o link de sala no campo existente.
- Chamadas privadas na web e no desktop completo, indicação de fala, teste de microfone, preferência de permissão no desktop e status de inatividade.
- O Hotel pode ser visitado durante uma chamada no mesmo servidor. Percurso por toque com obstáculos e passos intermediários. Loja, itens, saldo e recompensa diária por servidor.
- Enquetes com campos individuais, mensagens de voz, emojis recentes e favoritos, anexos temporários em partes, zoom, respostas por gesto, código, links e spoilers.
- Ajustes no ranking da busca musical e opção de exibir a música atual no perfil.
- Fluxos de recuperação, provedores, perfil e dados de conta via Supabase. WhatsApp Premium exibe um aviso de indisponibilidade.
- Correções no acesso à sala após banimento, nos indicadores de presença e no consumo de convites de uso único.
- Controle da fila de vídeo 4K e alternativa de convite clássico para servidores anteriores.

**Compatibilidade** O [servidor público](https://orbita-grifo.onrender.com/) e a [página de downloads](https://orbita-downloads.onrender.com/) foram atualizados. A migração de perfis foi aplicada. O login com provedores externos ainda precisa de validação. Os instaladores Windows não têm assinatura de editor. O pacote Linux x86_64 foi compilado sem teste de execução no Linux.

[Capturas das telas](https://github.com/toinsql/orbita-grifo/tree/v4.0.0-preview.1/docs/screens) · [Testes e limites](https://github.com/toinsql/orbita-grifo/blob/main/PROGRESS.md)

A prévia depende do serviço do projeto para recursos online. Não inclui um APK assinado. Consulte PROGRESS.md para conhecer os testes e limites.
