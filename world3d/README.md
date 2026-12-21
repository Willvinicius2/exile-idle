# Exile Idle em 3D • versão experimental

A exploração usa Rust, Bevy e WebAssembly. O espadachim encapuzado tem 16 ossos. A passada é calculada por distância com cinemática inversa para quadril, joelho e tornozelo. O vale e o ossuário têm relevo em blocos. O script terrain.mjs gera os dois mapas a partir das trilhas e produz arquivos binários intermediários antes da compilação. O Bevy agrupa a geometria por trechos de seis metros. A câmera usa projeção ortográfica com rotação horizontal de 30 graus. Os guardas compartilham a malha do herói e usam material escuro.

A lógica de viagem, recompensas e patrulhas usa os módulos JS do jogo. O botão **Arena e itens** abre a interface 2D. Os dois modos compartilham o save local quando abertos na mesma origem. Em arquivo local, o suporte a salvamento depende do navegador. Evite duas abas gravando o mesmo save.

## Compilar

Use Node 22+, Rust 1.89 e Bash. Na raiz do repositório, execute

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.105 --locked
bash world3d/build.sh
python -m http.server 8080 --bind 127.0.0.1
```

Abra http://127.0.0.1:8080/3d.html ou use o arquivo gerado Exile-Idle-3D.html no navegador. A compilação padrão usa WebGL 2. Há uma opção experimental para WebGPU com `bash world3d/build.sh --no-default-features --features gpu`. Os arquivos gerados e a pasta target ficam fora do Git.

## Jogar

- Caminhe com WASD ou setas, inclusive na diagonal, dentro dos corredores das trilhas. Solte para parar. Clique ou toque nas trilhas e no minimapa para escolher destinos.
- Q usa Fender, E lança Centelha e R ativa Impacto. F investiga ou atravessa portais. Espaço pausa.
- As patrulhas atacadas entregam ouro. A rota inicial passa pela capela a noroeste e pelo arco a nordeste.

## Verificação e arte

```sh
node --test
rustc --edition=2021 --test world3d/src/gait.rs -o /tmp/exile-gait
/tmp/exile-gait
node world3d/check.mjs
```

A última verificação requer o WASM compilado. Ela testa a estrutura do módulo e do esqueleto, além de simular controles e a passagem secreta sem criar um contexto gráfico. Para gerar a malha novamente, execute `blender -b -P ranger.py` dentro da pasta world3d com Blender 4.3.
