# Órbita para PC e Android

## Entrar na mesma chamada

1. No Windows 10 ou 11 de 64 bits, execute `Orbita-Setup.exe` e abra **Órbita** pelo menu Iniciar. O instalador cria um atalho na área de trabalho e pode ser removido em Aplicativos instalados. A versão portátil exige extrair o ZIP inteiro antes de abrir `Orbita.exe`. No Linux x64, extraia o pacote e execute `./Orbita` dentro da pasta. Mantenha a pasta `runtime` junto do executável. O aplicativo inclui o Electron e seu motor Chromium, com janela e perfil próprios. Nenhum navegador externo precisa ser instalado ou aberto. O executável e o instalador para Windows não possuem assinatura Authenticode.
2. No Android 10 ou superior, instale Orbita.apk. O APK é assinado pelo projeto e distribuído fora da Play Store. A versão nativa 2.0 atualiza o Órbita 1.0. Guarde seu convite antes de atualizar e configure seu perfil novamente. Este é o aplicativo completo, separado do antigo Órbita Tela.
3. No PC, clique em **Convidar** e copie o link. No Android, toque no ícone de corrente ou em **Entrar por convite** no menu, cole o link e confirme. Também funciona no sentido inverso. Use convites de https://orbita-grifo.onrender.com/.
4. Ative o microfone e, se quiser, a câmera. No Android, use a engrenagem para mudar o nome. Use fones para evitar eco. A câmera desliga ao sair da tela do app. O microfone pode continuar ativo em segundo plano.

O serviço gratuito do Render pode levar um minuto para despertar. Compartilhe o link apenas com pessoas de confiança. Ele dá acesso a todas as salas do grupo. O estado fica na memória do servidor e pode desaparecer se ele reiniciar.

## Compartilhar tela no PC

Selecione **Compartilhar tela**, escolha a qualidade e confirme a tela ou janela. O padrão é 1080p a 60 fps. O perfil máximo solicita 3840 × 2160 a 120 fps. O indicador no telão exibe a resolução e a taxa de quadros codificada por conexão direta quando o WebRTC fornece esses dados. O receptor pode exibir menos quadros.

Para o perfil máximo, use monitor configurado em 4K e pelo menos 120 Hz, captura e codificação aceleradas, GPU compatível e conexão rápida. O limite solicitado ao codificador é de 90 Mbit/s por participante nesse perfil. O uso de upload aumenta com cada pessoa na sala. O aplicativo, o sistema, a rede e o aparelho receptor podem reduzir resolução e taxa. Se houver travamentos, experimente 1080p a 60 fps ou 720p a 30 fps.

O modo **Via servidor** entra em ação quando a conexão direta falha. Nesse modo o servidor processa áudio e imagens, a transmissão é limitada a 960 pixels de largura e cerca de 7 fps e não há criptografia de ponta a ponta.

### Captura NVIDIA experimental no Windows

Opcionalmente instale uma versão confiável do FFmpeg com ddagrab e h264_nvenc em `C:\Program Files\FFmpeg\bin\ffmpeg.exe` e reinicie o Órbita. O FFmpeg não acompanha o aplicativo. Se o aplicativo tiver suporte a WebCodecs e MediaStreamTrackGenerator, o perfil 4K a 120 fps oferecerá a opção NVIDIA. A GPU deve suportar NVENC e decodificação H.264 dessa resolução. Aceitar o aviso nativo compartilha o monitor de índice 0 inteiro, incluindo notificações, sem áudio do sistema. Desative notificações privadas. Use **Encerrar transmissão** no telão para parar. Se a opção não funcionar, desmarque-a e use o seletor do sistema.

## Compartilhar tela no Android

Toque em **Compartilhar tela** e confirme a captura pelo Android. Prefira um único aplicativo quando disponível. As imagens passam pelo servidor com resolução reduzida e sem áudio interno. Para parar, use **Parar** na notificação do Android ou encerre a transmissão no telão.


## Chamadas no Android 2.0

A interface usa componentes nativos do Android. A mídia entre o celular e os demais participantes sempre passa pelo servidor, sem criptografia de ponta a ponta. O telão recebido do PC fica limitado a cerca de 960 pixels de largura e 7 fps. A supressão de ruído depende do aparelho.

Toque no vídeo para abrir o app oficial do YouTube na posição indicada pela sala. O player externo segue de forma independente.
