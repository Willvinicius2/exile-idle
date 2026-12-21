# Exile Idle


**[Exploração 3D em Rust e Bevy](world3d/README.md)** — compilação opcional. O jogo 2D permanece disponível sem Rust.
ARPG de navegador em JavaScript e Canvas. Explore o Vale dos Exilados ou alterne para as ondas automáticas do Ato I. O combate da arena fica suspenso durante a exploração.

## Primeiros passos

O cavaleiro usa articulações calculadas a cada quadro, com pernas, braços, elmo, capa e espada desenhados em Canvas. Nas trilhas, use **Q** (Fender), **E** (Centelha contra até três alvos) e **R** (Impacto em área ao aterrissar). Existem botões equivalentes para toque. As habilidades das trilhas usam recargas próprias. Na arena, a tecla **W** volta a ser Centelha e **E** ativa Impacto Rolante.

- Clique em uma trilha ou no minimapa para seguir a rota. WASD e setas escolhem a próxima bifurcação. O personagem segue as trilhas desenhadas no mapa.
- Procure os brilhos perto de esconderijos e investigue a capela. Ao chegar a uma passagem, use **F** ou **Atravessar**. As descobertas, o último ponto alcançado e as recompensas ficam salvos no navegador.
- As patrulhas nas trilhas rendem ouro automaticamente. Use **M** para trocar de modo. As três zonas de combate compartilham uma arena ilustrada com clima próprio.
- Na arena, clique no inimigo para priorizá-lo, no chão para esquivar e no saque para recolher. Q, W e E ativam as habilidades.
- Para gerar uma cópia em arquivo único, execute `node build.mjs` e abra `Exile-Idle.html`. Não há dependências de runtime. O navegador pode separar os saves de arquivos locais e de sites.

## Funcionalidades

- **3 Zonas e Chefes do Ato I:** *Clareira Sombria*, *Bosque Retorcido* e *Cripta do Vale Rubro*, cada uma com monstros Mágicos/Raros (afixos e auras), chefe com ataques telegrafados e modificador **Pedra de Caminho: Corrompida** (`+35% XP / +60% Raridade`).
- **Gemas de Habilidade e Suporte:** 3 habilidades ativas (*Fender*, *Centelha*, *Impacto Rolante*) com **6 Gemas de Suporte encaixáveis** (*Múltiplos Projéteis*, *Dano de Fogo Adicional*, *Ataque Veloz*, *Roubo de Vida*, *Crítico Aprimorado* e *Área Amplificada*) e *Frasco de Vida* (manual na tecla `1` ou automático).
- **Equipamentos, Loot no Chão e Crafting com Orbs:** 4 slots (*Arma*, *Armadura*, *Anel*, *Amuleto*), drops físicos com pilares de luz e etiquetas clicáveis, filtro de auto-desmontar e forja usando **Orb da Transmutação**, **Orb Régia** e **Orb do Caos**.
- **Árvore de Passivas SVG Interativa:** 16 nós em 3 ramos (`FOR`, `DES`, `INT`) com 3 *Keystones* (*Técnica Resoluta*, *Dança das Sombras* e *Sobrecarga Arcana*) usando o pipeline estilo PoE `(Base + Flat) × Increased % × More %`.
- **Save Automático:** progresso salvo em `localStorage` (`exile_idle_v2`).

## Arquitetura

```text
src/
  data/      # Tabelas de zonas, inimigos, skills/suportes, itens/orbs e árvore de passivas
  core/      # Cálculo de stats estilo PoE e simulação de combate/loot/crafting
  render/    # Pintura procedural de sprites/ícones pixel art e renderizador 2.5D
  ui/        # Controlador de HUD, orbes, encaixes de gemas, forja e árvore SVG
  main.js    # Loop de tempo fixo, atalhos de teclado e save automático
tests/
  core.test.mjs  # Testes unitários com node:test
```

## Como executar localmente

Como o projeto utiliza ES Modules, sirva a pasta com qualquer servidor estático:

```bash
python3 -m http.server 8080
```

Depois abra `http://localhost:8080` no navegador.

### Atalhos

- `1`: Usar Frasco de Vida
- `2`: Alternar velocidade (`1×` / `2×`)
- `Espaço`: Pausar / Continuar

## Testes

Requer Node.js com suporte a `node:test` (Node 18+):

```bash
npm test
```