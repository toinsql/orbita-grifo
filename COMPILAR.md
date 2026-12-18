# Como compilar

Use Node 24 e execute `npm ci` na raiz. A versão web continua disponível com `npm run build` e `npm start`. Cada versão das aplicações utiliza o servidor existente em orbita-grifo.onrender.com, que pode ser substituído em clients.js e phone/Main.java. O teste de integração também usa esse endereço.

## Desktop

Instale Rust estável com Cargo. Em Linux, execute `sh desktop/build.sh`. Para Windows a partir do Linux, adicione o alvo x86_64-pc-windows-gnu e instale o compilador cruzado MinGW-w64 no PATH. Use `sh desktop/build.sh --target x86_64-pc-windows-gnu`. No Windows também é possível construir a interface com VITE_CLIENT=desktop no ambiente e `npm run build`, seguido de `cargo build --manifest-path desktop/Cargo.toml --release`.

O executável Rust incorpora a interface de dist, atende às requisições da janela local usando uma credencial por execução e controla a vida útil do processo de interface. O Electron 45.8.2 é empacotado na pasta runtime. O seletor de tela usa desktopCapturer e solicita a seleção do usuário. O processo Rust sai quando a janela fecha. A opção --test-server é exclusiva para testes sem a interface gráfica.

Depois de compilar os dois binários no Linux, execute `OUT=/caminho/para/pasta-nova bash desktop/package.sh`. Use NSIS 3.11, curl, unzip, zip, tar e Python 3. O script verifica os hashes dos arquivos do Electron, preserva as licenças e cria os arquivos portáteis e o instalador. O binário Rust sozinho requer os arquivos em runtime.

## Android

Para gerar outro APK em Linux, configure ANDROID_WORK como caminho absoluto contendo as pastas android-15 dos Build Tools 35 e android-35 do SDK, além de ecj-3.39.0.jar, okhttp-3.12.13.jar, okio-1.17.5.jar e uma chave própria signing.jks com senha em pass. Mantenha esses dois últimos arquivos fora do projeto. Use Java 21, zip e `bash phone/build.sh`. O resultado fica em phone/out/Orbita.apk. Uma assinatura diferente exige desinstalar a versão anterior antes de instalar a nova.

O cliente usa componentes Android, Canvas, AudioRecord, AudioTrack, Camera2 e MediaProjection. O serviço de projeção é compartilhado com o app auxiliar em android/Cast.java.

## Versão 3

Para o Windows, rode `bash native/build.sh` com o alvo GNU, MinGW e windres. O binário orbita-lite.exe é independente. O auxiliar loopback.exe deve ficar ao lado de OrbitaUI.exe em runtime na edição completa. Para instalar a Lite use NSIS com `makensis native/install.nsi`. A edição completa e o APK seguem as instruções anteriores. O layout de assentos é compartilhado por React e Android. Atualize a folha de sprites Android após alterar Cat.jsx com `node cats.mjs` e Chromium instalado em /usr/bin/chromium.

Para habilitar contas na web em um projeto Supabase novo, aplique social.sql e configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY com URL e chave pública. Nunca use service_role no frontend. Defina o site e autorize o retorno à raiz HTTPS da aplicação, configure e-mail e os provedores OAuth no Supabase. VITE_WHATSAPP=true só deve ser usado após configurar um provedor oficial de WhatsApp e validar os custos. O módulo de contas é experimental e exige testes de isolamento e login antes de produção. Banco e provedores externos não são provisionados pelo build.

Os testes locais são `node room-test.mjs`, `npm test`, `URL=http://localhost:3000 node lounge-test.mjs` e `bash phone/test/run.sh`. Os testes de interface exigem npm run build, npm start e Chromium. Os testes Java usam o SDK descrito no README de phone.
