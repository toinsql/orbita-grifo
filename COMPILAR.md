# Como compilar

Use Node 24 e execute `npm ci` na raiz. A versão web continua disponível com `npm run build` e `npm start`. Cada versão das aplicações utiliza o servidor existente em orbita-grifo.onrender.com, que pode ser substituído em clients.js e phone/Main.java. O teste de integração também usa esse endereço.

## Desktop

Instale Rust estável com Cargo. Em Linux, execute `sh desktop/build.sh`. Para Windows a partir do Linux, adicione o alvo x86_64-pc-windows-gnu e instale o compilador cruzado MinGW-w64 no PATH. Use `sh desktop/build.sh --target x86_64-pc-windows-gnu`. No Windows também é possível construir a interface com VITE_CLIENT=desktop no ambiente e `npm run build`, seguido de `cargo build --manifest-path desktop/Cargo.toml --release`.

O executável Rust incorpora a interface de dist, atende às requisições da janela local usando uma credencial por execução e controla a vida útil do processo de interface. O Electron 45.8.2 é empacotado na pasta runtime. O seletor de tela usa desktopCapturer e solicita a seleção do usuário. O processo Rust sai quando a janela fecha. A opção --test-server é exclusiva para testes sem a interface gráfica.

Depois de compilar os dois binários no Linux, execute `OUT=/caminho/para/pasta-nova bash desktop/package.sh`. Use NSIS 3.11, curl, unzip, zip, tar e Python 3. O script verifica os hashes dos arquivos do Electron, preserva as licenças e cria os arquivos portáteis e o instalador. O binário Rust sozinho requer os arquivos em runtime.

## Áudio do aplicativo completo

Execute `node prepare-music.mjs` na raiz antes de empacotar. Os scripts de desktop usam `desktop/music_runtime.py` para incluir o resolvedor e seu aviso de licença. A edição Windows inclui a distribuição incorporável do Python 3.13.13, com verificação SHA-256. A edição Linux usa /usr/bin/python3, versão 3.10 ou superior. Consulte os arquivos python/LICENSE.txt e yt-dlp-LICENSE.txt no pacote Windows.

Em uma máquina Windows, defina SKY_PACKAGE para a pasta que contém Orbita.exe. O comando `node desktop-test.mjs --public --music` usa uma sala nova do serviço público para testar a entrada por convite e a reprodução sem imagem. `node desktop-upgrade-test.mjs caminho-anterior caminho-atual` verifica a passagem da prévia 3 para a 4 em um perfil isolado.

## Android

No Windows, use Java 21 e PowerShell 7. Com o ambiente Android preparado em ANDROID_WORK, execute `./phone/build-windows.ps1` na raiz. O script também aceita `-Sdk` e `-OutputDirectory`. Use as mesmas pastas android-15 e android-35 indicadas abaixo e as bibliotecas OkHttp e Okio, com os nomes versionados ou com os nomes okhttp.jar e okio.jar. O resultado é um APK **sem assinatura**, alinhado e verificado para inspeção. Não distribua esse arquivo. Uma atualização precisa da assinatura original e da verificação do certificado associado ao aplicativo.

Para gerar outro APK em Linux, configure ANDROID_WORK como caminho absoluto contendo as pastas android-15 dos Build Tools 35 e android-35 do SDK, além de ecj-3.39.0.jar, okhttp-3.12.13.jar, okio-1.17.5.jar e a chave original signing.jks com senha em pass. Mantenha esses dois últimos arquivos fora do projeto. Use Java 21, zip e `bash phone/build.sh`. O resultado fica em phone/out/Orbita.apk. Uma assinatura diferente exige desinstalar a versão anterior antes de instalar a nova.

O cliente usa componentes Android, Canvas, AudioRecord, AudioTrack, Camera2 e MediaProjection. O serviço de projeção é compartilhado com o app auxiliar em android/Cast.java.

## Versão 3

Para o Windows, rode `bash native/build.sh` com o alvo GNU, MinGW e windres. O binário orbita-lite.exe é independente. O auxiliar loopback.exe deve ficar ao lado de OrbitaUI.exe em runtime na edição completa. Para instalar a Lite use NSIS com `makensis native/install.nsi`. A edição completa e o APK seguem as instruções anteriores. O layout de assentos é compartilhado por React e Android. Atualize a folha de sprites Android após alterar Cat.jsx com `node cats.mjs` e Chromium instalado em /usr/bin/chromium.

Para habilitar contas na web em um projeto Supabase novo, aplique social.sql e configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY com URL e chave pública. Nunca use service_role no frontend. Defina o site e autorize o retorno à raiz HTTPS da aplicação, configure e-mail e os provedores OAuth no Supabase. WhatsApp Premium abre apenas um aviso de indisponibilidade. A migração account-4.sql requer social.sql e deve ser aplicada separadamente. O módulo de contas é experimental e exige testes de isolamento e login antes de produção. Banco e provedores externos não são provisionados pelo build.

Os testes locais são `node room-test.mjs`, `npm test`, `URL=http://localhost:3000 node lounge-test.mjs` e `bash phone/test/run.sh`. Os testes de interface exigem npm run build, npm start e Chromium. Os testes Java usam o SDK descrito no README de phone.

## Versão 4.0

Para habilitar a persistência, use o SHA-256 hexadecimal do texto de ORBITA_STORE em :sha256 de spaces.sql. O valor do segredo deve ter 64 dígitos hexadecimais aleatórios e deve existir apenas no ambiente do serviço. Preserve a chave existente durante atualizações.

A partir do Windows, use o alvo Rust x86_64-pc-windows-gnu, MinGW com x86_64-w64-mingw32-windres e SLINT_STYLE=fluent-dark. A variável SKY_DIST permite ao build Rust completo ler um diretório Vite separado. Gere o frontend do desktop com VITE_CLIENT=desktop e o da web sem essa variável. Para separar os artefatos, use `npm run build -- --outDir caminho` com o mesmo caminho em SKY_DIST. O teste desktop-test.mjs recebe SKY_PACKAGE apontando para a pasta com Orbita.exe e runtime/OrbitaUI.exe.

O APK requer a chave original. Confira a impressão com apksigner verify --print-certs e compare com a publicada em links.cjs. O identificador é app.vercel.orbitagrifo.mobile e o versionCode é 6. Não assine uma atualização com uma chave nova.

## Testes de banco

O arquivo tests/accounts.sql exige acesso administrativo em ambiente de teste com as duas migrações aplicadas. Use o arquivo inteiro em uma única conexão. Ele cria três identidades temporárias na transação, usa o papel authenticated para testar políticas e termina com rollback. O contador de IDs de mensagens pode avançar mesmo com rollback.

## Testes de convite e distribuição

`node links-test.mjs` usa um substituto local para a API de armazenamento e reinicia os módulos do servidor, preservando apenas os registros cifrados. `node production-test.mjs` verifica as duas páginas remotas e a aplicação. O parâmetro `--invite` cria um servidor isolado com um convite de 15 minutos e uso único. No Windows, `node desktop-test.mjs --public` também cria um servidor isolado para testar a entrega de um convite ao aplicativo minimizado. Os testes não substituem a validação da instalação e do protocolo no sistema operacional.

Use `node verify-downloads.mjs` para baixar novamente os arquivos públicos, conferir o tamanho e comparar os hashes com release.json e SHA256SUMS.txt. A página de downloads é gerada após o build web a partir de release.json. Mantenha o manifesto alinhado com os nomes, tamanhos, identificadores e hashes dos ativos publicados no GitHub. A branch downloads usa o mesmo HTML como site/index.html e mantém o histórico em site/anterior.html.

## Pacotes de desktop em host Windows

Use Python 3.11 ou superior, NSIS no PATH e uma pasta de cache fora do repositório. Os scripts usam caminhos relativos à pasta de cache. Grave os pacotes oficiais do Electron 45.8.2 x64 como win.zip e linux.zip. As duas somas SHA-256 são verificadas antes da extração. Use um checkout com LF para desktop/protocol.sh.

Compile o frontend com VITE_CLIENT=desktop e SKY_DIST definido como o diretório absoluto de saída do Vite. Compile desktop/Cargo.toml e native/Cargo.toml no ambiente Rust stable-x86_64-pc-windows-gnu com cargo build --release --locked, sem --target, usando CARGO_TARGET_DIR igual a full e target, respectivamente, dentro do cache. Para a compilação cruzada Linux do desktop, use o alvo x86_64-unknown-linux-gnu, CARGO_TARGET_DIR apontando para linux-target e CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_LINKER apontando para um wrapper de zig cc -target x86_64-linux-gnu.2.31.

Na raiz do projeto execute `python desktop/package-windows.py CACHE SAIDA` com uma pasta de saída inédita. Depois execute `python desktop/check-packages.py SAIDA CAMINHO_DO_7Z.EXE` para comparar os binários dos instaladores e do tar.gz com as pastas preparadas. O teste verifica também a arquitetura ELF e os modos executáveis. Para testar o aplicativo completo use SKY_PACKAGE apontando para SAIDA/win/Orbita e execute `node desktop-test.mjs`. O parâmetro --public testa o convite real com a janela minimizada. A validação dos pacotes não substitui o teste de atualização de uma instalação existente.

Para conferir a persistência no Windows, rode `node desktop-upgrade-test.mjs PASTA_4_0_1 PASTA_4_0_2`. Cada pasta deve conter Orbita.exe e runtime. A porta 43767 deve estar livre. O script usa um perfil Electron temporário comum, grava dados sintéticos na edição anterior e confere sua leitura no Orbit. Não instala nem desinstala programas.
