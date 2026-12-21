# Exile Idle

Idle ARPG **top-down em pixel art 2.5D** inspirado em *Path of Exile 2*, construído em JavaScript puro (ES Modules) + HTML5 Canvas, sem dependências externas em runtime.

## Funcionalidades

- **Combate Top-Down em Pixel Art 2.5D:** arena `360×216` (`image-rendering: pixelated`) com paredes góticas, portão gradeado, piso de lajes irregulares, props em Y-sorting, braseiros com luz dinâmica, clima por zona (chuva, esporos e cinzas), marcas persistentes no chão e esquiva automática (*dodge roll*).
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