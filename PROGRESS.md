# Concord Sky 4.0 · Prévia

Base 37845ea. O projeto continua usando os identificadores Órbita e o mesmo domínio do Render. Esta é uma entrega parcial. Os resultados abaixo são locais, exceto quando indicado.

| Área | Estado | Verificação ou pendência |
|---|---|---|
| 1, 25 · Execução | Em desenvolvimento | Revisão por área neste arquivo. Lista individual local em CHECKLIST.local.md, fora do repositório público |
| 2–4 · Interface | Testado parcialmente | Início em nove resoluções, navegação móvel, perfil, convite, sala e mensagens. Faltam navegação global, histórico, redimensionamento e paridade nativa |
| 5 · Conta | Implementado em parte | WhatsApp Premium apenas informativo, testado. Recuperação, vínculo e exportação aguardam provedores, migração SQL e testes reais. Sincronização de perfil é manual, sem somar saldos |
| 6–7 · Presença | Em desenvolvimento | Ausência, privacidade, Não perturbe e título opcional do Sky Música. Faltam jogos externos e MediaSession |
| 8–9 · Comunidades | Testado parcialmente | DMs, sala privada e rejeição de terceiro. Permissões por canal, hierarquia completa, chamadas nativas e administração avançada pendentes |
| 10 · Convites | Testado parcialmente | HTTP, QR, aceitação única, sala trancada, prévia web e links antigos. Android físico e associações após atualização pendentes |
| 11–12 · Mídia | Testado parcialmente | Edge com fontes simuladas, mídia Java e autorização de desenho. Faltam medições em hardware e chamadas prolongadas |
| 13 · Hotel | Testado parcialmente | Visita em chamada, A*, colisão, compra e recompensa diária. Loja e progresso são por servidor. Faltam editor completo, emotes, presentes, missões e minijogos adicionais |
| 14 · Cinema | Testado parcialmente | Inspeção visual dos dez ambientes e 18 lugares. Nove cenários ainda compartilham um atlas |
| 15 · Bots | Testado parcialmente | Controle, filas, playlists, identificação de live por link e busca. Player do YouTube substituído nos testes. Catálogos adicionais e letras pendentes |
| 16–18 · Conversas | Testado parcialmente | Upload HTTP em dois blocos, enquete e DM. Falta armazenamento durável de mídia, API de GIFs, packs, soundboard licenciada e teste de voz gravada |
| 19–20 · Configurações e desempenho | Em desenvolvimento | Teste de microfone e permissões. Sem benchmark de RAM ou FPS, sem validação em hardware móvel |
| 21–22 · Serviços e atualização | Em desenvolvimento | SQL aditivo e verificação de versão. Falta validar Supabase, migração, sessões e atualização assinada |
| 23–24 · Distribuição | Em desenvolvimento | Web, Rust Windows, Lite e Linux compilados. APK compilado sem assinatura. Certificado público conferido no APK legado. A chave privada de atualização não está no projeto |

## Retomada

Executar npm ci, npm run build, npm test e npm run test:integration. A integração Java usa phone/test e requer o SDK descrito em COMPILAR.md. Verificar o estado do Render e /api/version antes de testar os pacotes. Validar a migração em instância de teste antes da produção. Não publicar APK com outro certificado.
