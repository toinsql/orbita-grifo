# Orbit 4.0 · Prévia

[Baixar Orbit Beta para Android 10 ou superior](https://github.com/toinsql/orbita-grifo/releases/download/android-v4.0.2-beta.1/Orbit-Beta.apk). A instalação tem dados próprios e mantém o aplicativo antigo.

[Aplicativo web](https://orbita-grifo.onrender.com/) · [Downloads](https://orbita-downloads.onrender.com/) · [Pacotes no GitHub](https://github.com/toinsql/orbita-grifo/releases) · [Capturas](docs/screens) · [Novidades](CHANGELOG.md) · [Estado dos testes](PROGRESS.md)

A [prévia 6 do Orbit 4.0.2 para Windows, Lite e Linux](https://github.com/toinsql/orbita-grifo/releases/tag/v4.0.2-preview.6) está no GitHub. A [versão web do Orbit](https://orbita-grifo.onrender.com/) usa o servidor 4.0.2. A edição completa do Windows inclui o Orbit Música. A edição Lite usa o mesmo binário da prévia 3, sem os bots.

Para usar o bot de música no Windows com as salas públicas, execute [Orbit Musica.cmd](./Orbit%20Musica.cmd) no projeto. Requer Node.js 24 e Python 3.10 ou superior. O programa abre uma interface local em [127.0.0.1](http://127.0.0.1:34781/) e só escuta nesse computador. Os convidados podem entrar pelo site público. A identidade do navegador local é separada da identidade do site. O YouTube exigiu verificação de login do servidor Render no teste de reprodução. Consulte o [guia](GUIA.md) para limites.

Use Node 24 e Python 3.10 ou superior. Execute `npm ci`, `npm run build` e `npm start`. Abra http://localhost:3000 e crie um servidor ou aceite um convite. O modo P2P fica na página inicial. Para testar, pare o processo local e execute `npm test` e `npm run test:integration`. Defina CHROMIUM com o caminho do navegador em ambientes sem Edge no Windows ou Chromium em /usr/bin.

## Convites

No menu do servidor, abra **Personalizar servidor** para editar ícone, banner e descrição. Esses dados aparecem na prévia pública. O aplicativo converte imagens JPG, PNG ou WebP em JPEG antes de enviar. A lista de convites aceita até 80 links ativos por servidor. Os membros veem os próprios links e a moderação vê todos os links disponíveis. Um perfil compartilhado pode ser visualizado offline. O cartão do link não informa a presença ao visitante.

Quando um convite chega ao aplicativo completo conectado ao mesmo servidor, é possível abrir texto, perfil, mensagem ou visitar um Hotel aberto mantendo a chamada atual. A mudança de conexão pede confirmação. Uma mensagem apagada ou fora do histórico disponível perde seu destino. Os links criados antes do índice de convites precisam ser acessados novamente para reaparecer na lista após reiniciar.

## Serviços e dados

Use uma instância Node com HTTPS e WebSockets. O domínio configurado é orbita-grifo.onrender.com. Compartilhe convites apenas com pessoas de confiança. Quem conhece o identificador de um servidor pode retornar aos canais públicos. Revogar um convite impede novos resgates, sem expulsar quem já entrou. A posse da identidade local de convidado confere acesso ao perfil. Não compartilhe os dados locais do aplicativo.

Sem ORBITA_STORE, servidores, inventários e convites permanecem em memória. Para persistência configure spaces.sql conforme COMPILAR.md e use o mesmo segredo já configurado no servidor. Não troque essa chave em instalações existentes. As gravações são agrupadas e assíncronas. O sistema não garante transações duráveis em caso de falha abrupta. O armazenamento de anexos é temporário e local à instância. URLs aleatórias dão acesso a quem as recebe, por até 24 horas ou até reinício. O limite padrão de arquivos simultâneos é 400 MiB no total, ajustável em SKY_UPLOAD_MB. Cada bloco usa até 1 MiB. Imagens admitem até 25 MiB, outros arquivos 50 MiB e vídeos 100 MiB.

Para uma instalação Supabase nova aplique social.sql e depois account-4.sql. Em instalações que já possuem as tabelas sociais, aplique apenas account-4.sql após revisar permissões e backup. A conexão usa os dados públicos de cloud.json. Cadastre a URL de retorno HTTPS, ative os provedores desejados e o vínculo manual. A conta e a identidade de convidado são vinculadas na área Perfil. O vínculo guarda a chave de acesso do perfil em tabela protegida por RLS. Não há fusão de identidades distintas. O histórico de servidores não é parte da exportação da conta.

O app usa WebRTC com STUN. ICE_SERVERS aceita um array JSON de RTCIceServer, inclusive TURN. Os dados dessa variável são entregues ao navegador, portanto use credenciais temporárias quando aplicável. Se a conexão direta falhar, o aplicativo envia quadros JPEG e áudio PCM pelo servidor Socket.IO. Nesse modo o servidor tem acesso à mídia, sem criptografia de ponta a ponta. A transmissão pode consumir bastante banda. Prefira TURN em redes restritas.

A captura de tela e o áudio de abas dependem do navegador. Para transmitir, prefira um computador. Em celulares pode ser necessário tocar na página para ouvir a chamada. Vídeos do YouTube precisam permitir incorporação e podem exigir interação local para reproduzir.


## Distribuição

Consulte COMPILAR.md para os builds. No Linux use `sh protocol.sh install` após extrair o pacote no local definitivo e `sh protocol.sh remove` antes de apagar a pasta. No Windows a associação é do instalador completo. A versão web e o desktop não abrem microfone ou câmera ao aceitar convite. O Android Beta usa app.vercel.orbitagrifo.mobile.beta e o app anterior usa app.vercel.orbitagrifo.mobile. O arquivo public/orbita.apk é o auxiliar legado para projeção de tela e não atualiza o aplicativo principal.

O endpoint /.well-known/assetlinks.json associa os certificados públicos do pacote original e do Orbit Beta. Verifique novamente o certificado com apksigner antes de publicar uma atualização. Não inclua a chave privada no Git.

## Mídia do Orbit

As imagens personalizadas são salvas em registros separados, com os mesmos requisitos de persistência do servidor. Os anexos do chat continuam temporários. A moderação pode cadastrar até 80 itens por servidor, respeitando o limite total de 2.500.000 caracteres em URLs de dados. O editor recebe arquivos de até 8 MiB e reduz as imagens antes do envio.

As buscas no catálogo local funcionam sem credenciais externas. Para habilitar a busca externa configure uma chave pública de cliente em `VITE_GIPHY_API_KEY` antes de compilar e siga a [documentação do GIPHY](https://developers.giphy.com/docs/api/endpoint/). O navegador acessa o provedor diretamente.

O catálogo combina as [anotações do Emojibase](public/emojibase-license.txt) e os [gráficos Twemoji, CC BY 4.0](public/twemoji-license.txt), organizados em uma folha de ícones. Os arquivos de animação originais são gerados por `node sky-reactions.mjs` com [gifenc](public/gifenc-license.txt). Para refazer os ícones de aplicativo a partir de public/planet.svg use `node orbit-icons.mjs`.
