# Ajuste de responsividade e instalação como PWA

Trabalhe diretamente no código do aplicativo existente. Melhore a responsividade, ajuste as dimensões e a organização das telas e prepare o aplicativo para instalação como PWA pelo navegador, com abertura em janela independente.

## Escopo

- Preserve a identidade visual atual, incluindo nome, logo, paleta, tipografia, ícones e estilo dos componentes.
- Preserve todas as funcionalidades, regras de negócio, permissões, autenticação, rotas, APIs, dados e integrações.
- Reaproveite a arquitetura e os componentes atuais. Limite as mudanças à apresentação das telas e à infraestrutura necessária para o PWA.

## Responsividade e layout

- Revise as telas existentes e corrija cortes, sobreposições, rolagem horizontal da página, espaços excessivos e controles difíceis de usar no celular.
- Ajuste larguras, alturas, margens, espaçamentos e grids conforme o espaço disponível. Preserve a organização e a hierarquia visual no desktop.
- Adapte menus, cabeçalhos, formulários, modais, tabelas e demais componentes existentes. Em tabelas que precisam manter várias colunas, use rolagem dentro do próprio componente e mantenha as ações acessíveis.
- Garanta que botões e campos possam ser usados por toque e que o teclado virtual não esconda campos ou ações importantes. Respeite as áreas seguras da tela no modo instalado e mantenha o zoom do navegador disponível.

## Instalação como PWA

- Revise a configuração existente. Crie ou corrija o manifesto com o nome do aplicativo, ícones derivados da identidade visual, cores do tema, URL inicial, escopo e modo `standalone`. Respeite o caminho real de hospedagem, inclusive se o aplicativo estiver em uma subpasta.
- Configure ou ajuste o service worker conforme a arquitetura do projeto. Restrinja o cache a recursos estáticos apropriados e mantenha APIs, páginas autenticadas e dados privados fora desse cache. Permita que novas versões sejam carregadas sem exigir reinstalação.
- Use os mecanismos de instalação oferecidos pelo navegador. Se houver um botão de instalação dentro do app, preserve o estilo atual e exiba-o apenas quando ele puder iniciar a instalação. No iPhone, considere o fluxo do Safari de adicionar o site à Tela de Início.
- Preserve os fluxos online. Se o aplicativo exibir uma tela de falta de conexão, informe o estado sem simular operações concluídas.

## Validação e entrega

- Teste o layout nas larguras de 320, 390, 768, 1024 e 1440 px. Confira a navegação, os formulários, os modais e as ações principais nas telas afetadas.
- Execute o build e os testes existentes. Em um ambiente HTTPS, valide o manifesto, o escopo e o carregamento do service worker.
- Quando os dispositivos ou navegadores estiverem disponíveis, teste a instalação no Android, no iPhone e no desktop. Confira a abertura pelo ícone, o login e a navegação no modo instalado.
- Entregue as alterações implementadas e informe quais arquivos foram modificados, quais verificações foram executadas e o que ainda depende de validação no ambiente publicado.
