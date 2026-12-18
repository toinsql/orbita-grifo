# Concord Sky

App em português para chamadas em salas ilustradas com até 18 assentos, chamadas diretas e Hotel isométrico. Para testar localmente, use Node.js 24 e execute na pasta do projeto

```sh
npm ci
npm run build
npm start
```

Abra http://localhost:3000. Em **Convidar**, copie o link para outra janela. O grupo inteiro é acessível pelo link, inclusive o histórico recente. Qualquer participante pode editar o cenário e controlar o telão. Clique em um assento vazio para se mover e no avatar para mudar nome e cor.

## Hospedagem para amigos

Use um serviço Node persistente de instância única com HTTPS, WebSockets e suporte à porta indicada por PORT. A pasta dist sozinha não inclui o servidor. Configure o comando de build como `npm ci && npm run build` e o de execução como `npm start`. HTTPS é necessário fora de localhost para câmera, microfone e captura de tela. Compartilhe o link da sala gerado no endereço publicado. Use com pessoas de confiança. O primeiro perfil do grupo é o dono. Os demais podem entrar como convidados.

Sem ORBITA_STORE, os grupos ficam na memória. Para guardar salas e canais use seu próprio projeto Supabase, ajuste cloud.json e execute spaces.sql substituindo :sha256 pelo SHA-256 hexadecimal do texto de ORBITA_STORE, uma chave aleatória de 32 bytes codificada em hexadecimal. Mantenha essa chave somente no servidor. Para contas, aplique também social.sql. Grupos sem conexões podem ser removidos após 24 horas. Nome, avatar e preferência de ruído são locais.

O app usa WebRTC com STUN. ICE_SERVERS aceita um array JSON de RTCIceServer, inclusive TURN. Os dados dessa variável são entregues ao navegador, portanto use credenciais temporárias quando aplicável. Se a conexão direta falhar, o aplicativo envia quadros JPEG e áudio PCM pelo servidor Socket.IO. Nesse modo o servidor tem acesso à mídia, sem criptografia de ponta a ponta. A transmissão pode consumir bastante banda. Prefira TURN em redes restritas.

A captura de tela e o áudio de abas dependem do navegador. Para transmitir, prefira um computador. Em celulares pode ser necessário tocar na página para ouvir a chamada. Vídeos do YouTube precisam permitir incorporação e podem exigir interação local para reproduzir.

## Verificação

Com o servidor em execução, rode `npm test` em Linux com Chromium em /usr/bin/chromium. O teste Playwright usa duas sessões, dispositivos simulados e um substituto local da API do YouTube para conferir os eventos de reprodução.

## Render e Vercel

O arquivo render.yaml permite criar um Blueprint no Render a partir de um repositório com esses arquivos na raiz. Use uma única instância. O serviço gratuito pode reiniciar e está sujeito às cotas de tráfego e de horas do espaço de trabalho. A versão Vercel usa /api/room com duração de até 300 segundos. Conexões em instâncias diferentes não compartilham o estado.

## Compartilhamento de celular

Em navegadores com getDisplayMedia, toque em Compartilhar tela e autorize a captura pelo sistema. Em Android 10 ou mais recente sem essa API, baixe public/orbita.apk pelo botão da sala. O APK é assinado pelo projeto e distribuído fora da Play Store. Copie o código de uso único gerado pelo seu próprio navegador, abra Concord Sky Tela, cole o código e confira o domínio antes de autorizar a captura. O aplicativo aceita orbita-grifo.vercel.app e subdomínios de onrender.com. Ao trocar o domínio, atualize a lista em android/Main.java e recompile.

A transmissão auxiliar envia imagens JPEG pelo servidor, até cerca de 7 quadros por segundo, sem áudio interno. O servidor e todos os participantes da sala podem ver a imagem. Use a captura de um único app sempre que possível. O botão Parar do app ou da notificação, o encerramento no telão e a desconexão do navegador da sala encerram o envio. Gere novo código para retomar.

Para testar o protocolo, rode URL=http://localhost:3000 node mobile-test.mjs. Esse teste simula o cliente emissor. O código Java em android/ usa SDK 35, OkHttp 3.12.13 e Okio 1.17.5. A chave privada de assinatura não é distribuída.
