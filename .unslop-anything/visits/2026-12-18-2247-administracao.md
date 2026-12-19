# Administração do Concord Sky

O painel agora mostra quem pode fazer o quê sem esconder a hierarquia em outro formulário.

React, Vite, Edge e Playwright. Revisão de criação e atribuição de cargos, permissões e navegação na administração web. A referência solicitada foi a organização do Discord com o vermelho do Concord Sky.

| Critério | Antes | Depois |
|---|---|---|
| Caminho da tarefa | 2 | 4 |
| Fidelidade dos estados | 3 | 3 |
| Uso no navegador | 2 | 3 |
| Entradas e estados | 2 | 3 |
| Acessibilidade | 2 | 3 |
| Identidade | 2 | 4 |
| Total estimado | 13/24 | 20/24 |

Sem perfil de desempenho nesta revisão.

## Correções

- Crítico. Em Hub.jsx o menu de canais podia interceptar toques após fechar a administração. A abertura agora dispensa o menu. O teste móvel volta à lista e abre o registro.
- Relevante. Em Governance.jsx o seletor não explicava a posição dos cargos personalizados. A hierarquia inclui os três cargos fixos, as cores e o número de membros por cargo personalizado.
- Relevante. O editor só mostrava o nome no seletor de cargos. Agora as permissões ficam ao lado de Exibição e o retorno de gravação aparece junto do botão.
- Menor. O cabeçalho móvel identifica o servidor e o formulário mantém a ação de salvar ao alcance durante a rolagem.

## Verificação

O detector inicial apontou nove ocorrências. As três restantes ficam no compositor de mensagens, nas opções de enquete e na ampliação da imagem, fora das telas de administração. O registro de eventos reconheceu 124 de 129 após a formatação. Quatro chamadas individuais de navegação passaram para o menu gerado por dados. O manipulador assíncrono de transferência continua no botão e a transferência foi exercitada com dois clientes. Todos os links e identificadores registrados permaneceram.

Capturas locais de 320 a 1920 px. O tema do produto é escuro, inclusive com a preferência clara do navegador. Sem validação em aparelho físico, leitor de tela, zoom real de 200% ou todas as combinações de campos. O teste com dois clientes cobriu salvamento, revogação, transferência e Escape. Preservados o nome, a tipografia e as cores personalizadas.

## Textos alterados

- Configurar grupo → Visão geral, dentro das configurações do servidor.
- Atribua cargos pela ficha de cada membro → Cargos superiores podem moderar os inferiores se tiverem permissão.
- A hierarquia agora mostra Dono, Moderador e Membro em linhas individuais.
