# Orbit 4.0 para Android



No Windows, use Java 21 e PowerShell 7. Com o ambiente Android preparado em ANDROID_WORK, execute `./phone/build-windows.ps1` na raiz. O script também aceita `-Sdk` e `-OutputDirectory`. Use as mesmas pastas android-15 e android-35 indicadas abaixo e as bibliotecas OkHttp e Okio, com os nomes versionados ou com os nomes okhttp.jar e okio.jar. O resultado é um APK **sem assinatura**, alinhado e verificado para inspeção. Não distribua esse arquivo. Uma atualização precisa da assinatura original e da verificação do certificado associado ao aplicativo.

Para gerar outro APK em Linux, configure ANDROID_WORK como caminho absoluto contendo as pastas android-15 dos Build Tools 35 e android-35 do SDK, além de ecj-3.39.0.jar, okhttp-3.12.13.jar, okio-1.17.5.jar e a chave original signing.jks com senha em pass. Mantenha esses dois últimos arquivos fora do projeto. Use Java 21, zip e `bash phone/build.sh`. O resultado fica em phone/out/Orbita.apk. Uma assinatura diferente exige desinstalar a versão anterior antes de instalar a nova.

O cliente usa componentes Android, Canvas, AudioRecord, AudioTrack, Camera2 e MediaProjection. O serviço de projeção é compartilhado com o app auxiliar em android/Cast.java.

Os testes de integração em phone/test exigem o servidor e o cliente web do projeto completo com as dependências npm e Playwright, além de org.json 20250107 em ANDROID_WORK/json.jar. Execute bash phone/test/run.sh a partir da raiz.
