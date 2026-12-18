# Lendas do Reino Perdido

Jogo de plataforma 2D para navegador feito com **HTML5 Canvas 2D + JavaScript puro**. Não usa engine, biblioteca, imagem nem arquivo de áudio externo: todos os cenários, personagens, efeitos, músicas e sons são gerados por código. Funciona offline.

## Como jogar

Abra `index.html` direto no navegador (duplo clique). Funciona por `file://` e também por qualquer servidor estático. Na primeira tela, clique ou pressione uma tecla: o som é ativado nesse momento, por exigência dos navegadores.

### Controles

| Ação | Teclado | Gamepad |
|---|---|---|
| Andar | ← → / A D | Analógico / D-pad |
| Correr | segure Shift | LB / RB |
| Pular / pulo duplo | Espaço / Z / ↑ / W | A |
| Escalar cipós | ↑ ↓ perto do cipó | ↑ ↓ |
| Descer de plataforma vazada | ↓ + Pular | ↓ + A |
| Deslizar (carrinho) | ↓ enquanto corre | ↓ |
| Atacar (espada) | X / J | X |
| Lâmina de Aurora (especial) | C / K | Y |
| Investida (dash) | V / L | B / RT |
| Pausar | Esc / P | Start |

Em telas de toque, os botões aparecem sozinhos (ou ative em *Configurações → Controles de toque*). Menus funcionam com teclado, mouse, toque e gamepad.

## História

O Cristal da Aurora protegia o Reino de Valéria, até o **Rei do Caos** despedaçá-lo em cinco fragmentos e entregá-los a guardiões corrompidos. **Arion**, jovem aprendiz da Ordem da Aurora, parte para recuperar os fragmentos. Cada chefe derrotado devolve um fragmento e libera um novo poder. O final é contado depois de vencer o Rei do Caos.

## Conteúdo

| Mundo | Fases | Chefe | Recompensa |
|---|---|---|---|
| 1 · Floresta Encantada | 1-1 a 1-5 (completo) | Ancião Raiz | Lâmina de Aurora |
| 2 · Deserto das Sombras | 2-1, 2-2 | Escaravelho Faraó | Investida |
| 3 · Montanhas Congeladas | 3-1, 3-2 | Yeti Glacial | Lanterna da Aurora |
| 4 · Reino das Trevas | 4-1, 4-2 | Espectro Sombrio | +1 coração |
| 5 · Castelo do Caos | 5-1, 5-2 | Rei do Caos (3 formas) | Final do jogo |

O pulo duplo é liberado no santuário da fase 1-2.

- **Mecânicas:** física com passo fixo (120 Hz) e colisão AABB por eixo, sem atravessar paredes; aceleração e inércia; tempo de tolerância ao sair da borda (*coyote time*) e pulo antecipado (*jump buffer*); altura do pulo variável; pulo em parede; escalada; carrinho; investida; pisão em inimigos (combo); plataformas móveis, que desmoronam, que piscam e invisíveis; molas; gelo; areia movediça; vento; blocos quebráveis; paredes falsas com passagens secretas; fases escuras com iluminação dinâmica.
- **Inimigos:** terrestre, voador, perseguidor, atirador, blindado (escudo frontal) e emboscador, com visual próprio em cada mundo.
- **Chefes:** barra de vida, ataques diferentes, momentos de vulnerabilidade (ponto fraco), segunda fase com 50% de vida e animação de derrota.
- **Itens:** moedas (100 dão uma vida extra), gemas raras, chaves e baús secretos, corações, vidas extras e checkpoints.
- **Progresso:** pontuação, tempo e ranking (S, A, B ou C) por fase, 14 conquistas, loja de melhorias (corações, energia, lâmina e vidas) e salvamento automático no `localStorage`. Se o `localStorage` estiver bloqueado, o progresso vale só para a sessão atual.

## Estrutura do código

```
index.html        canvas, CSS e ordem dos scripts
js/engine.js      constantes, utilidades, entrada (teclado/toque/gamepad), câmera, partículas
js/audio.js       Web Audio: efeitos sintetizados e sequenciador de músicas por mundo e por chefe
js/save.js        salvamento (localStorage com alternativa em memória) e conquistas
js/levels.js      paletas dos mundos e mapas ASCII das fases
js/art.js         tiles com auto-tiling, parallax de 3 ou mais camadas, clima, água, vegetação
js/sprites.js     herói, inimigos e itens desenhados com vetores e animação procedural
js/entities.js    inimigos, projéteis, perigos e plataformas especiais
js/player.js      controle e estados do herói
js/bosses.js      os cinco chefes
js/level.js       fase em execução: leitura do mapa, colisões, combate, itens, renderização
js/ui.js          HUD, menus, loja, conquistas, configurações, pausa e telas de resultado
js/main.js        laço principal (requestAnimationFrame + delta time), telas, transições e fluxo
```

Todos os módulos usam o namespace global `window.LRP` e são scripts clássicos, por isso funcionam via `file://`.

### Como criar uma fase nova

Adicione um objeto em `LRP.LEVELS` (`js/levels.js`) com `id`, `world`, `name`, `par` (tempo de referência em segundos) e `map` (linhas ASCII). Legenda principal:

```
#  chão/rocha        W  parede de escalada   -  gelo            %  bloco quebrável
&  parede falsa      =  plataforma vazada    ^  espinhos        ~  água/lava/veneno
Q  areia movediça    L  cipó                 |  porta da arena  X  plataforma que desmorona
M/V movem (horiz./vert.)  B/N piscam (fases alternadas)  I invisível
o  moeda   *  gema   k  chave   C  baú   h  coração   +  vida   ?  placa (texto em signs[])
P  início  K  checkpoint   F  bandeira final   S  mola   U  santuário de habilidade   Z  chefe
T  tocha   R  barra de fogo giratória   A  avalanche   Y  estalactite de gelo
s b c t a p   inimigos: terrestre, voador, perseguidor, atirador, blindado, emboscador
```

Para um chefe novo, crie uma classe que estenda `Boss` em `js/bosses.js` e registre-a em `LRP.Bosses`.

### Ideias para expandir

Completar os mundos 2 a 5 com cinco fases cada (o motor, as paletas, os inimigos e os perigos de cada tema já existem). Também dá para criar novos tipos de perigo (correntes de água, pêndulos), um modo contra o relógio com tabela de tempos e um editor de fases no próprio navegador.

### Depuração

No console do navegador, `LRP.Game.unlockAll()` libera todas as fases e habilidades.
