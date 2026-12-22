# Orbit para Android

## Canal Beta

O pacote app.vercel.orbitagrifo.mobile.beta usa o nome Orbit Beta. Pode coexistir com o antigo Orbit e tem dados locais separados. O certificado público em beta-cert.sha256 deve continuar igual entre versões. Não substitua a chave perdida por outra com o mesmo pacote.

Para uma nova versão, incremente code e version em beta.json. Em PowerShell 7 no Windows, rode `./phone/build-windows.ps1 -Beta -Sdk $env:ANDROID_WORK`. O script prepara o manifesto separado, compila, assina, verifica o certificado e confere o alinhamento. Distribua apenas Orbit-Beta.apk. O cofre em %LOCALAPPDATA%/OrbitSigning/AndroidBeta contém o PKCS12 e a senha protegida pelo Windows para o usuário atual. Mantenha um backup privado recuperável da chave e da senha em local seguro antes de migrar de máquina ou perfil. Nunca adicione esses arquivos ao repositório.

Antes de publicar, execute o teste Java com RoomLink.java, ChatImage.java e test/Peer.java no classpath de testes e rode `node integration.mjs phone/test/check` com CP e CHROMIUM configurados. Para o APK, use o AVD isolado OrbitTest na porta 5580, indique o executável adb em ADB e instale o APK com atualização. Abra o app e execute `node phone/test/emulator.mjs`. O teste usa uma sala isolada no serviço público e mídia simulada. Confira as capturas em test-output/android-*.png e faça testes físicos de eco, Bluetooth, latência e troca de rede antes de promover uma versão estável.

## Pacote anterior

No Windows, use Java 21 e PowerShell 7. Com o ambiente Android preparado em ANDROID_WORK, execute `./phone/build-windows.ps1` na raiz. O script também aceita `-Sdk` e `-OutputDirectory`. Use as mesmas pastas android-15 e android-35 indicadas abaixo e as bibliotecas OkHttp e Okio, com os nomes versionados ou com os nomes okhttp.jar e okio.jar. O resultado é um APK **sem assinatura**, alinhado e verificado para inspeção. Não distribua esse arquivo. Uma atualização precisa da assinatura original e da verificação do certificado associado ao aplicativo.

Para gerar outro APK em Linux, configure ANDROID_WORK como caminho absoluto contendo as pastas android-15 dos Build Tools 35 e android-35 do SDK, além de ecj-3.39.0.jar, okhttp-3.12.13.jar, okio-1.17.5.jar e a chave original signing.jks com senha em pass. Mantenha esses dois últimos arquivos fora do projeto. Use Java 21, zip e `bash phone/build.sh`. O resultado fica em phone/out/Orbita.apk. Uma assinatura diferente exige desinstalar a versão anterior antes de instalar a nova.

O cliente usa componentes Android, Canvas, AudioRecord, AudioTrack, Camera2 e MediaProjection. O serviço de projeção é compartilhado com o app auxiliar em android/Cast.java.

Os testes de integração em phone/test exigem o servidor e o cliente web do projeto completo com as dependências npm e Playwright, além de org.json 20250107 em ANDROID_WORK/json.jar. Execute bash phone/test/run.sh a partir da raiz.
