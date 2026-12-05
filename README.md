# ResenJS

> **Rádio compartilhada, jam sync e addons.**
> Um player social multi-fonte com salas sincronizadas, captura de áudio do PC, Mixxx, skins, neon no ritmo, SDK para outros sites e ferramentas de debug para IA.

ResenJS é um servidor Node.js + Socket.IO que transforma o navegador em uma estação de rádio colaborativa. Várias pessoas entram na mesma **sala**, colocam músicas na **fila** e ouvem tudo **sincronizado** (play, pause, seek, próxima/anterior). O player aceita YouTube, YouTube Live, Spotify (música/álbum/playlist/podcast), MP3 local, rádio online e **áudio do computador via WebRTC** — inclusive o som do Mixxx.

Tudo é **standard por padrão**: tema `default` (Standard), estações de rádio padrão, sala `party`. O usuário escolhe outra skin, sala e fonte quando quiser.

---

## Índice

- [Destaques](#destaques)
- [Stack e requisitos](#stack-e-requisitos)
- [Instalação](#instalação)
- [Início rápido](#início-rápido)
- [Configuração](#configuração)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Como usar](#como-usar)
- [Skins](#skins)
- [Addons](#addons)
- [Captura de áudio do PC (WebRTC)](#captura-de-áudio-do-pc-webrtc)
- [Mixxx (OSC + HTTP)](#mixxx-osc--http)
- [Rádio online](#rádio-online)
- [MP3 e biblioteca local](#mp3-e-biblioteca-local)
- [Spotify, YouTube e Live](#spotify-youtube-e-live)
- [JavaScript Connect SDK](#javascript-connect-sdk)
- [Partymap](#partymap)
- [Painel Admin](#painel-admin)
- [Ninfa (`ninfa.code`)](#ninfa-ninfacode)
- [IA Agent Debug](#ia-agent-debug)
- [Vibecode](#vibecode)
- [API HTTP](#api-http)
- [Eventos Socket.IO](#eventos-socketio)
- [Banco de dados e persistência](#banco-de-dados-e-persistência)
- [Segurança e acesso](#segurança-e-acesso)
- [Solução de problemas](#solução-de-problemas)
- [Limitações](#limitações)
- [Licença](#licença)

---

## Destaques

- **Salas sincronizadas** — a sala é a fonte da verdade; o servidor reenvia o estado a cada 5 s e a cada play/pause/seek/next.
- **Fila colaborativa** — qualquer pessoa adiciona mídia; aprovação opcional pelo console do servidor.
- **Multi-fonte** — YouTube, YouTube Live, Spotify (música, álbum, playlist, show, podcast), MP3/WAV/OGG/M4A/AAC/FLAC, rádio (Icecast/MP3/AAC/OGG/HLS).
- **Áudio do PC ao vivo** — capture a aba/tela/janela com áudio e transmita para a sala via **WebRTC** (ótimo para Mixxx, DAW, jogos, etc.).
- **Mixxx Connect** — recebe decks, BPM e faixa por **OSC (UDP 9000)** e também por HTTP.
- **Spotify Jam** — embed oficial tocando junto com o estado da sala.
- **7 skins** — Standard (padrão) + Baile Funk, Frevo, Desande Automotivo, Ritmo dos Fluxo, Baile Noturno e Festa de 15 Anos.
- **Neon no ritmo** — visualizador e botões reagindo à batida (Web Audio quando possível; BPM sintético para fontes cross-origin).
- **Equalizador** — grave/médio/agudo no cliente para MP3, captura e áudio local.
- **Sistema de addons** — 13 addons prontos, com UI própria injetada no cliente e API no servidor.
- **JavaScript Connect** — SDK para **outro site** entrar na mesma sala e controlar a jam.
- **Partymap** — mapa de zonas, lineup e criação automática de salas a partir de `partymap.ppl`.
- **Painel Admin** — estatísticas, salas, addons, banco de músicas, partymap e relatório de IA.
- **Ninfa** — converte requests em HEX e traduz logs de console em **causa provável + correção**.
- **IA Agent Debug** — relatório/prompt pronto para colar em uma IA com addons, arquivos faltando e logs traduzidos.
- **Vibecode** — varre os addons, corrige metadados/client e aponta erros de sintaxe.

---

## Stack e requisitos

| Item | Versão / observação |
| --- | --- |
| Node.js | 18+ (testado em v24) |
| npm | incluso no Node |
| Sistema | Windows, macOS ou Linux |
| Navegador | Chrome/Edge recomendados (WebRTC e captura de áudio) |
| Banco | SQLite local (`music.db`) |

Dependências principais (`package.json`):

```json
{
  "dependencies": {
    "axios": "^1.13.2",
    "body-parser": "^1.20.2",
    "cors": "^2.8.5",
    "express": "^5.1.0",
    "socket.io": "^4.8.1",
    "sqlite": "^5.1.1",
    "sqlite3": "^5.1.6",
    "ytdl-core": "^4.11.5"
  }
}
```

---

## Instalação

```bash
# 1. entre na pasta do projeto
cd resens

# 2. instale as dependências
npm install

# 3. suba o servidor
node server.js
```

Abra **http://localhost:3015**.

> O `server.js` carrega automaticamente o perfil `servercom.sub15` quando nenhum `--config` é informado. Sem perfil, a porta padrão seria `3000`.

---

## Início rápido

```bash
# padrão (perfil servercom.sub15, porta 3015)
node server.js

# escolhendo outro perfil
node server.js --config servercom.sub15

# outra porta (variável de ambiente vence o perfil)
# PowerShell
$env:PORT="3016"; node server.js
# bash
PORT=3016 node server.js

# forçar acesso aberto (sem aprovação no console)
node server.js --open
# ou
$env:OPEN_ACCESS="1"; node server.js

# remover uma sala e sua playlist do disco
node Resen.js remove party
```

Ao subir, o console mostra algo como:

```
ℹ Usando perfil padrão: servercom.sub15 (use --config para trocar)
✓ Perfil carregado: ResenJS
✓ Sala carregada: party (1 faixa(s))
✓ Addon: Addon Detect v1.1.0 [ok]
...
✓ Mixxx OSC escutando em udp://0.0.0.0:9000

🚀 ResenJS Pro rodando
   Local:    http://localhost:3015
   Perfil:   ResenJS
   Sala:     party
   Skin:     default
   Acesso:   aberto (sem aprovação)
   Addons:   13 carregado(s)
   Database: .../music.db
```

---

## Configuração

### Perfil de instância (`servercom.sub15`)

O arquivo é um módulo CommonJS lido por `--config` (o `server.js` usa este por padrão):

```js
module.exports = {
  name: "ResenJS",
  port: 3015,
  openAccess: true,
  defaultRoom: "party",
  defaultTheme: "default",
  radioStation: null,
  motto: "Rádio compartilhada, jam sync e addons."
};
```

| Campo | Efeito |
| --- | --- |
| `name` | Nome exibido no banner e em `/api/config`. |
| `port` | Porta HTTP (pode ser sobrescrita por `PORT`). |
| `openAccess` | `true` = entra sem aprovação no console. |
| `defaultRoom` | Sala sugerida na tela de entrada. |
| `defaultTheme` | Skin inicial (`default` = Standard). |
| `radioStation` | Arquivo JSON de rádio personalizada (ex.: `"radiostation.sub15"`) ou `null` para usar só as estações padrão. |
| `motto` | Frase exibida na tela de entrada. |

### Variáveis de ambiente

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | perfil / `3000` | Porta HTTP; vence o perfil. |
| `OPEN_ACCESS` | — | `1` força acesso aberto. |
| `RADIO_CONFIG` | — | Caminho de um JSON de rádio personalizada. |
| `MIXXX_OSC_PORT` | `9000` | Porta UDP do OSC do Mixxx. |

### Modos de acesso

- **Aberto** (`openAccess`, `--open`, `OPEN_ACCESS=1` ou sem TTY): todos entram direto.
- **Com aprovação** (TTY interativo e sem acesso aberto): o console pergunta `s/n` para usuário, música e acesso admin.
- Músicas também passam por fila de aprovação (`s/n`) quando não é acesso aberto.

---

## Estrutura do projeto

```
resens/
├─ server.js                 # entrada oficial (carrega servercom.sub15 por padrão)
├─ Resen.js                  # servidor Express + Socket.IO + salas + addons + DB
├─ package.json
├─ music.db                  # SQLite (criado/gerenciado pelo servidor)
├─ servercom.sub15           # perfil de instância padrão
├─ radiostation.sub15        # estações de rádio opcionais (opt-in)
├─ partymap.ppl              # mapa de zonas/lineup da festa
├─ vera.xml                  # manifesto da instância (informativo)
├─ ninfa.code                # HEX + tradutor de console (módulo + CLI)
├─ ia-agent-debug.js         # relatório/prompt de debug para IA (módulo + CLI)
│
├─ addons/                   # addons de servidor (carregados automaticamente)
│  ├─ lib/                   # utilidades compartilhadas (NÃO são addons)
│  │  ├─ util.js
│  │  └─ osc.js
│  ├─ addontect.js
│  ├─ audiocapture.js
│  ├─ ia-agent-debug.js
│  ├─ javascript-connect.js
│  ├─ live.js
│  ├─ mixxx.js
│  ├─ mp3.js
│  ├─ ninfa.js
│  ├─ radio.js
│  ├─ spotify.js
│  ├─ themes.js
│  ├─ vibecode.js
│  ├─ visualizer.js
│  └─ client/                # scripts de UI servidos em /addons/client
│     ├─ addontect.js
│     ├─ audiocapture.js
│     ├─ ia-agent-debug.js
│     ├─ javascript-connect.js
│     ├─ live.js
│     ├─ mixxx.js
│     ├─ mp3.js
│     ├─ ninfa.js
│     ├─ radio.js
│     ├─ spotify.js
│     ├─ themes.js
│     ├─ vibecode.js
│     └─ visualizer.js
│
├─ public/                   # front-end servido em /
│  ├─ index.html             # tela de entrada + player + grade de addons
│  ├─ style.css              # estilos base e variáveis de tema
│  ├─ client.js              # player, salas, sync, EQ, neon, API de addons
│  ├─ addons-loader.js       # descobre addons e injeta os clients
│  ├─ admin.html             # painel administrativo
│  ├─ partymap.html          # mapa de salas/lineup
│  ├─ connect.html           # demo do JavaScript Connect
│  ├─ js-connect.js          # SDK ResenConnect
│  └─ skin/                  # skins CSS
│     ├─ baile-funk.css
│     ├─ frevo.css
│     ├─ desande-automotivo.css
│     ├─ ritmo-dos-fluxo.css
│     ├─ baile-noturno.css
│     └─ festa-de-15-anos.css
│
├─ media/                    # arquivos enviados
│  └─ mp3/
└─ playlists/                # persistência das filas
   └─ <sala>/
      ├─ room.json
      └─ 0.json, 1.json, ...
```

### Rotas estáticas

| Caminho | Origem |
| --- | --- |
| `/` | `public/` |
| `/media` | `media/` (áudio enviado) |
| `/addons/client` | `addons/client/` |
| `/socket.io/socket.io.js` | cliente Socket.IO |

> O código-fonte dos addons de **servidor** não é exposto: apenas `addons/client` é servido.

---

## Como usar

1. Abra `http://localhost:3015`.
2. Digite seu **nome**, escolha a **sala** e a **skin** e clique em **Entrar**.
3. Na tela do player:
   - **Adicionar à sala** — cole um link (YouTube, Live, Spotify, MP3, rádio) e clique em **+ Adicionar**.
   - **Fila** — clique numa faixa para tocar; use ⏮ ▶ ⏸ ⏭.
   - **Progresso** — arraste para dar seek (sincroniza a sala).
   - **Equalizador** — ajuste grave/médio/agudo.
   - **Na sala / Chat** — veja quem está online e converse.
   - **Addons** — use os cards abaixo (rádio, MP3, captura, Mixxx, skins, etc.).
4. Crie salas na tela de entrada (`+ Criar`) ou via API.

### Regras de reconhecimento de mídia

Cada tipo tem um resolvedor registrado por addon. A ordem de carregamento é alfabética pelos arquivos em `addons/`; os resolvedores encontrados são: `live`, `mp3`, `radio`, `spotify` e, por fim, o **fallback de YouTube** do núcleo.

| Entrada | Tipo resultante |
| --- | --- |
| `https://youtu.be/ID`, `youtube.com/watch?v=ID`, `shorts/ID`, `embed/ID`, ID de 11 caracteres | `youtube` |
| `youtube.com/live/ID`, `live=1`, prefixo `live:` | `youtube` (com `live: true`) |
| `open.spotify.com/{track,album,playlist,episode,show,artist}/ID` ou `spotify:tipo:ID` | `spotify` |
| `/media/mp3/arquivo.mp3`, `mp3:/caminho`, URLs terminando em áudio | `mp3` |
| `radio:URL`, `.m3u8/.pls/.m3u/.aac/.ogg/.oga`, ou URL contendo `icecast`, `stream`, `radio`, `somafm`, `:8000`, `:8080`, `:9000` | `radio` |
| URL HTTP de áudio sem tipo conhecido | `link` |

---

## Skins

A skin padrão é **Standard (`default`)**. O usuário pode trocar a qualquer momento pelo select no topo da tela do player (ou pelo card de addon **Skins / Temas**). A escolha fica em `localStorage` (`resen.theme`).

| ID | Nome | Paleta |
| --- | --- | --- |
| `default` | Standard (padrão) | vermelho/laranja neon |
| `baile-funk` | Baile Funk | amarelo, verde, preto |
| `frevo` | Frevo | vermelho, amarelo, azul |
| `desande-automotivo` | Desande Automotivo | verde neon, ciano, magenta |
| `ritmo-dos-fluxo` | Ritmo dos Fluxo | rosa, roxo, ciano |
| `baile-noturno` | Baile Noturno | rosa neon, violeta, azul |
| `festa-de-15-anos` | Festa de 15 Anos | rosa, dourado, lilás |

### Como a skin é aplicada

O cliente define `<html data-theme="ID">` e carrega o CSS correspondente em `#theme-link` (ex.: `/skin/baile-funk.css?v=baile-funk`). Os arquivos usam as variáveis CSS de `style.css` (`--bg`, `--panel`, `--accent`, `--neon-hue`, etc.).

### Criar uma skin

1. Crie `public/skin/minha-skin.css` usando o seletor `html[data-theme="minha-skin"]` e sobrescrevendo as variáveis.
2. Registre no catálogo em `addons/themes.js`:
   ```js
   { id: "minha-skin", name: "Minha Skin", file: "/skin/minha-skin.css", colors: ["#ff1e44", "#ff6b00"] }
   ```
3. (Opcional) referencie a skin em uma sala do `partymap.ppl`.

---

## Addons

Um addon é um módulo CommonJS em `addons/*.js` com metadados e uma função `setup(ctx)`. O servidor carrega todos os `.js` da pasta (a subpasta `lib/` é ignorada), em ordem alfabética, e registra rotas HTTP, eventos Socket.IO e resolvedores de mídia.

### Anatomia (servidor)

```js
// addons/meu-addon.js
module.exports = {
  id: "meu-addon",
  name: "Meu Addon",
  version: "1.0.0",
  icon: "✨",
  description: "O que ele faz.",
  features: ["exemplo", "demo"],
  client: "meu-addon.js", // opcional: arquivo em addons/client

  setup(ctx) {
    ctx.app.get("/api/meu-addon/status", (req, res) => {
      res.json({ ok: true });
    });

    ctx.io.on("connection", (socket) => {
      socket.on("meu-addon:ping", () => socket.emit("meu-addon:pong"));
    });

    // resolvedor de mídia opcional
    ctx.media.register({
      id: "meu-addon",
      resolve(input, options) {
        if (!String(input).startsWith("meu:")) return null;
        return { type: "link", url: String(input).slice(4), title: "Meu link" };
      }
    });
  }
};
```

Campos do manifesto: `id`, `name`, `version`, `description`, `icon`, `features`, `client`, `setup(ctx)`. Valores ausentes ganham padrões via `addons/lib/util.js` (`normalizeAddon`).

### Contexto `ctx` disponível no `setup`

| Propriedade | Descrição |
| --- | --- |
| `app`, `io`, `db`, `express` | Instâncias Express, Socket.IO, SQLite e Express. |
| `paths` | `{ root, publicDir, addonsDir, addonsClientDir, mediaDir, mp3Dir, playlistDir }`. |
| `media.register(resolver)` | Registra `{ id, resolve(input, options) }`. |
| `getAddons()`, `getAddonErrors()` | Addons carregados / erros de carregamento. |
| `rooms`, `ensureRoom`, `getRoom` | Estado das salas. |
| `savePlaylist`, `saveRoomMeta` | Persistência. |
| `broadcastState`, `broadcastPlaylist`, `broadcastRooms` | Emissão para as salas. |
| `setPlaying`, `setTrack`, `nextTrack`, `prevTrack` | Controle de reprodução. |
| `currentItem`, `currentPosition`, `buildState` | Leitura do estado. |
| `resolveMedia`, `listRooms` | Resolução de mídia / listagem. |
| `uid`, `clamp`, `extractYouTubeID` | Utilitários. |
| `config` | Perfil da instância (`--config`). |
| `log`, `warn` | Logs do servidor. |

### Anatomia (cliente)

O script em `addons/client/` é injetado numa **slot** (`#addon-slot-<id>`) já criada pelo `addons-loader.js`. Ele deve registrar o mount:

```js
// addons/client/meu-addon.js
(function () {
  window.ResenApp.registerClientAddon("meu-addon", (root, App) => {
    const button = document.createElement("button");
    button.className = "btn addon-btn";
    button.textContent = "Fazer algo";
    button.addEventListener("click", () => {
      App.toast("Funcionou!");
      App.socket.emit("meu-addon:ping", { room: App.room });
    });
    root.appendChild(button);
  });
})();
```

A API do cliente fica em `window.ResenApp` (criada antes do loader):

| Membro | Uso |
| --- | --- |
| `App.socket` | Socket.IO conectado. |
| `App.room`, `App.user`, `App.state` | Sala/usuário/estado atual. |
| `App.addMedia(input, title)` | Adiciona mídia à fila. |
| `App.setTheme(id)` | Troca a skin. |
| `App.toast(msg)` | Notificação. |
| `App.startCapture()` / `App.stopCapture()` | Captura WebRTC. |
| `App.requestCaptureStream()` | Ouvir transmissão da sala. |
| `App.registerAddonRoot(id, el)` | (usado pelo loader) registra a slot. |
| `App.registerClientAddon(id, fn)` | Registra o mount do cliente. |

> As rotas `/api/addons` e `/api/addons/detect` alimentam automaticamente a grade de cards na interface.

### Addons inclusos

| ID | Nome | Versão | Endpoints principais |
| --- | --- | --- | --- |
| `addontect` | Addon Detect | 1.1.0 | `GET /api/addons/detect`, `GET /api/addons/detect/refresh` |
| `audiocapture` | Captura de Áudio do PC | 1.1.0 | `GET /api/capture/info` + sockets WebRTC |
| `ia-agent-debug` | IA Agent Debug | 1.0.0 | `/api/ia-debug/*` |
| `javascript-connect` | ResenJS JavaScript Connect | 1.0.0 | `GET /api/connect/info`, `GET /api/connect/snippet` |
| `live` | YouTube Live | 1.0.0 | `GET /api/live/detect?url=` |
| `mixxx` | Mixxx Connect | 1.2.0 | `/api/mixxx/state`, `POST /api/mixxx/test` + OSC |
| `mp3` | MP3 / Biblioteca Local | 1.1.0 | `/api/media/upload`, `/api/media/list`, `DELETE /api/media/:file` |
| `ninfa` | Ninfa Debug | 1.0.0 | `/api/ninfa/*` |
| `radio` | Rádio Online | 1.0.0 | `GET /api/radio/stations` |
| `spotify` | Spotify + Podcast + Jam | 1.1.0 | `GET /api/spotify/resolve?url=` |
| `themes` | Skins / Temas | 1.0.0 | `GET /api/themes`, `GET /api/themes/:id` |
| `vibecode` | Vibecode Fixer | 1.2.0 | `GET/POST /api/addons/vibecode` |
| `visualizer` | Visualizer / Neon Beat | 1.1.0 | `GET /api/visualizer/info` |

### Dicas para addons

- O `id` do addon de servidor deve ser igual ao `id` usado em `registerClientAddon` para a UI montar no card certo.
- Use `ctx.log` / `ctx.warn` (não `console.log`) para manter o padrão.
- Não exponha segredos em `addons/client/` (é público).
- O **Vibecode** valida: metadados, existência do client, BOM e sintaxe.

---

## Captura de áudio do PC (WebRTC)

Transmite o áudio do computador (tela/aba/janela) para todos da sala — ideal para tocar o **Mixxx** ou qualquer app de áudio.

### Requisitos

- **Chrome ou Edge** (Firefox/Safari têm suporte limitado a "compartilhar áudio").
- **Contexto seguro**: `http://localhost` ou **HTTPS**.
- Marcar **“Compartilhar áudio do computador”** na janela de seleção.

### Passos

1. Entre na sala.
2. No card **Captura de Áudio do PC**, clique em **🎙️ Capturar áudio do PC**.
3. Escolha a tela/janela, marque **Compartilhar áudio do computador** e confirme.
4. Quem estiver na sala vê o banner **AO VIVO** e usa **🔊 Ouvir transmissão**.
5. **⏹ Parar** encerra a transmissão.

### Como funciona

- Apenas **um broadcaster por sala**.
- O broadcaster cria uma oferta WebRTC por ouvinte que pedir (`webrtc:request → offer → answer → ice`).
- O servidor apenas **retransmite** os sinais entre sockets da mesma sala (não passa áudio pelo servidor).
- Ao sair/parar, o servidor limpa o broadcaster e emite `capture:stopped`.

---

## Mixxx (OSC + HTTP)

O addon `mixxx` escuta **OSC em UDP `0.0.0.0:9000`** (configurável por `MIXXX_OSC_PORT`).

### Configurar no Mixxx

Aponte o OSC output do Mixxx para o IP da máquina do ResenJS na porta **9000**. O addon entende endereços com `deck1`/`deck2` e chaves como `play`, `pause`, `title`, `track_title`, `artist`, `track_artist`, `bpm`, `position`, `duration`, `volume`, além de `crossfader`.

### API

```http
GET  /api/mixxx/state      # estado atual (decks, BPM, crossfader, OSC)
POST /api/mixxx/state      # atualiza via HTTP
POST /api/mixxx/test       # carrega decks de teste
```

Exemplo de atualização HTTP:

```bash
curl -X POST http://localhost:3015/api/mixxx/state ^
  -H "Content-Type: application/json" ^
  -d "{\"deck1\":{\"title\":\"Minha Faixa\",\"artist\":\"DJ\",\"bpm\":130,\"playing\":true},\"crossfader\":0.2}"
```

### Enviar o título para a sala

O cliente pode emitir `mixxx:titleToRoom` (`{ room, deck }`) para copiar o título do deck para o "Tocando agora" da sala. O card do addon também tem o botão **“Usar título na sala”**.

---

## Rádio online

Por padrão o ResenJS usa apenas **estações standard** (SomaFM):

| Estação | Gênero |
| --- | --- |
| SomaFM Groove Salad | chill / downtempo |
| SomaFM Secret Agent | lounge / spy |
| SomaFM DEF CON Radio | eletrônico |
| SomaFM Beat Blender | house / deep |

Listagem: `GET /api/radio/stations`.

### Personalizar estações

Crie um JSON (o repositório inclui `radiostation.sub15` como exemplo) e habilite-o no perfil:

```js
// servercom.sub15
module.exports = { /* ... */ radioStation: "radiostation.sub15" };
```

ou via ambiente:

```bash
$env:RADIO_CONFIG="radiostation.sub15"; node server.js
```

Formato do arquivo:

```json
{
  "id": "minha-radio",
  "name": "Minha Rádio",
  "stations": [
    { "name": "Minha Hits", "genre": "pop", "url": "https://exemplo.com/stream" }
  ]
}
```

As estações externas são somadas às standard. Para tocar direto, use o card **Rádio Online** (URL ou `radio:URL`) ou adicione o link à fila.

Formatos aceitos: MP3, AAC, OGG/OGM, HLS (`.m3u8`), PLS/M3U.

---

## MP3 e biblioteca local

### Enviar arquivo

O addon usa upload binário direto (sem `multer`):

```bash
curl -X POST "http://localhost:3015/api/media/upload?name=minha-musica.mp3" ^
  -H "Content-Type: audio/mpeg" ^
  --data-binary "@minha-musica.mp3"
```

Resposta:

```json
{
  "ok": true,
  "url": "/media/mp3/1700000000000-minha-musica.mp3",
  "title": "minha musica",
  "size": 1234567,
  "ext": ".mp3"
}
```

Extensões aceitas: `.mp3`, `.wav`, `.ogg`, `.m4a`, `.aac`, `.flac`, `.webm` (limite de 120 MB).

### Listar / remover

```http
GET    /api/media/list
DELETE /api/media/:file
```

Os arquivos ficam em `media/mp3/` e são servidos em `/media/mp3/...`. Ao tocar, o cliente informa a duração via socket (`media:duration`) para o servidor salvar na fila.

---

## Spotify, YouTube e Live

### YouTube

Cole um link normal (`watch?v=`, `youtu.be`, `shorts`, `embed`) ou um ID de 11 caracteres. O player usa o **IFrame API** do YouTube.

### YouTube Live

Use `youtube.com/live/ID`, `live=1` ou o prefixo `live:`. O addon `live` detecta e marca `live: true`. O estado da sala trata lives como fonte sem duração fixa.

### Spotify

Aceita:

- `https://open.spotify.com/track/ID` (e `album`, `playlist`, `episode`, `show`, `artist`)
- `spotify:track:ID` (e demais tipos)

O servidor resolve para um **embed oficial** (`open.spotify.com/embed/...`) com `jam: true`. Play/pause/seek seguem a sala. Podcasts entram como `episode`/`show`.

> O Spotify toca via embed; para áudio e sincronização completos, o usuário precisa estar logado no Spotify no navegador.

---

## JavaScript Connect SDK

Permite que **outro site** entre na mesma sala, adicionar mídia, mandar chat e acompanhar a jam.

### Incluir no seu site

```html
<script src="http://localhost:3015/socket.io/socket.io.js"></script>
<script src="http://localhost:3015/js-connect.js"></script>
<script>
  const resen = new ResenConnect({
    server: "http://localhost:3015",
    room: "party",
    user: "Meu Site"
  });

  resen.on("state", (state) => {
    console.log("Tocando:", state.item && state.item.title);
  });

  resen.on("message", (msg) => console.log(msg.username, msg.message));

  resen.add("https://www.youtube.com/watch?v=ID");
  resen.chat("Salve!");
</script>
```

### Métodos

| Método | Descrição |
| --- | --- |
| `constructor({ server, room, user, autoConnect })` | Cria a conexão (auto-connect por padrão). |
| `connect()` / `disconnect()` | Abre/fecha a conexão. |
| `join(room, user)` | Entra/troca de sala. |
| `add(input, title)` | Adiciona mídia à fila. |
| `remove(index)` | Remove item da fila. |
| `play()` / `pause()` | Play/pause. |
| `next()` / `prev()` | Próxima/anterior. |
| `seek(seconds)` | Pula para a posição. |
| `playIndex(index)` | Toca um item específico. |
| `chat(message, emoji)` | Envia mensagem. |
| `createRoom(name, description, theme)` | Cria sala. |
| `nowPlaying()` | Item atual em cache. |
| `on(event, handler)` / `off(...)` | Eventos: `connect`, `disconnect`, `error`, `joined`, `denied`, `state`, `playlist`, `rooms`, `users`, `message`, `chatHistory`, `addResult`, `capture`, `captureStopped`, `mixxx`, `roomCreated`. |

Demo pronta em **`/connect.html`**; snippet gerado em **`/api/connect/snippet`**.

---

## Partymap

`partymap.ppl` descreve zonas, skins, lineup e regras do evento. A página **`/partymap.html`** lê e aplica o mapa.

```json
{
  "name": "Partymap ResenJS",
  "version": "1.0.0",
  "defaultRoom": "party",
  "map": [
    {
      "zone": "Pista Principal",
      "room": "party",
      "title": "Pista",
      "skin": "baile-funk",
      "genres": ["funk", "hits"],
      "color": "#ffe600",
      "description": "A pista principal."
    }
  ],
  "lineup": [
    { "time": "22:00", "dj": "DJ Resen", "room": "party", "style": "abertura" }
  ],
  "rules": [
    "Respeite a fila.",
    "Sem spam no chat."
  ]
}
```

Endpoints:

```http
GET  /api/partymap          # lê o partymap.ppl
POST /api/partymap/apply    # cria as salas do mapa (idempotente)
```

O `apply` cria cada sala com a skin indicada, sem apagar as existentes.

---

## Painel Admin

Abra **`/admin.html`**. O painel mostra:

- **Resumo** — músicas no banco, salas, online e addons.
- **Salas** — lista/cria salas e abre cada uma.
- **Addons** — status de carga e botão **Vibecode**.
- **Música no banco** — lista e remove registros.
- **Partymap** — resumo e botão para aplicar.
- **IA Debug** — gera o relatório (`/api/ia-debug/report`).

> Não há senha. O acesso admin é aprovado no console do servidor quando o servidor está em modo com aprovação; em modo aberto, qualquer um acessa. Não exponha o painel publicamente sem proteção.

---

## Ninfa (`ninfa.code`)

Duas funções em um módulo/CLI:

1. **Request/valor → HEX** com dump estilo terminal.
2. **Traduz logs de console** em diagnósticos: tipo, severidade, causa provável e correção.

### CLI

```bash
node ninfa.code --hex "GET /api/rooms"
node ninfa.code --decode "52 65 73 65 6E 4A 53"
node ninfa.code --request request.http
node ninfa.code --log server.log
type server.log | node ninfa.code --log -
node ninfa.code --log server.log --json
node ninfa.code --log server.log --out ninfa-report.md
```

Opções: `--hex`, `--hex-file`, `--decode`, `--request`, `--log`, `--json`, `--width <n>`, `--no-upper`, `--include-hex`, `--out <arquivo>`, `--version`, `--help`.

### Módulo

```js
const ninfa = require("./ninfa.code");

ninfa.toHex("oi");                    // "6F 69"
ninfa.fromHex("6F 69");               // "oi"
ninfa.hexDump(Buffer.from("oi"));     // dump com offsets
ninfa.requestToHex({ method: "GET", url: "/api/rooms", headers: {}, body: "" });
ninfa.translateLog(consoleText);      // { summary, diagnostics, report }
```

### API HTTP (addon `ninfa`)

```http
GET    /api/ninfa/status
POST   /api/ninfa/hex       { "value": "texto" }
POST   /api/ninfa/decode    { "hex": "52 65..." }
POST   /api/ninfa/request   { "method": "GET", "url": "/api/rooms", "headers": {}, "body": "" }
POST   /api/ninfa/capture   (dump do próprio request recebido)
POST   /api/ninfa/log       { "text": "stack/erro" } ou { "logs": [...] }
GET    /api/ninfa/logs?limit=30
DELETE /api/ninfa/logs
```

O addon salva `addons/.ninfa-logs.json` e `addons/.ninfa-last-report.md`. O cliente `ninfa` também captura `console.error`/`console.warn` e envia ao servidor via socket (`ninfa:clientLog`).

---

## IA Agent Debug

Junta tudo o que uma IA precisa para corrigir o projeto:

- versão do Node, plataforma, porta e perfil;
- addons carregados, status e erros;
- **arquivos esperados que estão faltando** (clients, skins, SDKs);
- erros recentes do console do servidor;
- relatório do Vibecode (quando existir);
- logs do Ninfa já traduzidos;
- um **prompt pronto** para colar na IA.

### CLI

```bash
node ia-agent-debug.js
node ia-agent-debug.js --url http://localhost:3015
node ia-agent-debug.js --log server.log
node ia-agent-debug.js --json --out ia-report.json
node ia-agent-debug.js --out ia-report.md
```

### API HTTP (addon `ia-agent-debug`)

```http
GET  /api/ia-debug/status
GET  /api/ia-debug/report?text=&save=1
GET  /api/ia-debug/prompt          # text/markdown
POST /api/ia-debug/analyze         { "text": "erro..." }
POST /api/ia-debug/record          { "level": "error", "text": "..." }
GET  /api/ia-debug/logs
```

Arquivos gerados: `addons/.ia-agent-debug-report.json` e `addons/.ia-agent-debug-report.md`.

### Módulo

```js
const { createAgent } = require("./ia-agent-debug");

const agent = createAgent({ rootDir: process.cwd() });
agent.attach();               // captura console/erros
const report = agent.report(); // { summary, missingFiles, diagnostics, prompt, ... }
console.log(report.prompt);
```

---

## Vibecode

O addon `vibecode` varre os addons e:

- preenche `id`, `name`, `version` e `setup` ausentes;
- remove `client` inexistente do manifesto;
- remove **BOM** de clients;
- valida a **sintaxe** do client e se ele chama `registerClientAddon`;
- aponta arquivos `.js` que não carregaram.

```http
GET  /api/addons/vibecode
POST /api/addons/vibecode
```

Grava `addons/.vibecode-report.json`. Também disponível no painel Admin e no card **Vibecode Fixer**.

---

## API HTTP

### Núcleo

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/health` | `{ ok, uptime }`. |
| `GET` | `/api/config` | Nome, motto, sala/tema padrão, acesso, porta. |
| `GET` | `/api/rooms` | Lista de salas (resumo). |
| `GET` | `/api/rooms/:name` | Sala + playlist + estado + usuários. |
| `POST` | `/api/rooms` | Cria sala `{ name, description, theme }`. |
| `GET` | `/api/addons` | Addons carregados + resumo. |
| `GET` | `/api/partymap` | Conteúdo do `partymap.ppl`. |
| `POST` | `/api/partymap/apply` | Cria as salas do partymap. |
| `GET` | `/api/vera` | Retorna o `vera.xml`. |
| `GET` | `/api/music` | Músicas salvas no SQLite. |
| `PUT` | `/api/music/:id` | Atualiza `{ title, url }`. |
| `DELETE` | `/api/music/:id` | Remove música do banco. |
| `GET` | `/api/stats` | Músicas, salas, online e addons. |

### Addons

| Método | Rota | Addon |
| --- | --- | --- |
| `GET` | `/api/themes` | `themes` |
| `GET` | `/api/themes/:id` | `themes` |
| `GET` | `/api/radio/stations` | `radio` |
| `POST` | `/api/media/upload?name=arquivo.mp3` | `mp3` (corpo binário) |
| `GET` | `/api/media/list` | `mp3` |
| `DELETE` | `/api/media/:file` | `mp3` |
| `GET` | `/api/live/detect?url=` | `live` |
| `GET` | `/api/spotify/resolve?url=` | `spotify` |
| `GET` | `/api/mixxx/state` | `mixxx` |
| `POST` | `/api/mixxx/state` | `mixxx` |
| `POST` | `/api/mixxx/test` | `mixxx` |
| `GET` | `/api/capture/info` | `audiocapture` |
| `GET` | `/api/addons/detect` | `addontect` |
| `GET` | `/api/addons/detect/refresh` | `addontect` |
| `GET`/`POST` | `/api/addons/vibecode` | `vibecode` |
| `GET` | `/api/visualizer/info` | `visualizer` |
| `GET` | `/api/connect/info` | `javascript-connect` |
| `GET` | `/api/connect/snippet` | `javascript-connect` |
| `GET` | `/api/ninfa/status` | `ninfa` |
| `POST` | `/api/ninfa/hex` | `ninfa` |
| `POST` | `/api/ninfa/decode` | `ninfa` |
| `POST` | `/api/ninfa/request` | `ninfa` |
| `POST` | `/api/ninfa/capture` | `ninfa` |
| `POST` | `/api/ninfa/log` | `ninfa` |
| `GET`/`DELETE` | `/api/ninfa/logs` | `ninfa` |
| `GET` | `/api/ia-debug/status` | `ia-agent-debug` |
| `GET` | `/api/ia-debug/report` | `ia-agent-debug` |
| `GET` | `/api/ia-debug/prompt` | `ia-agent-debug` |
| `POST` | `/api/ia-debug/analyze` | `ia-agent-debug` |
| `POST` | `/api/ia-debug/record` | `ia-agent-debug` |
| `GET` | `/api/ia-debug/logs` | `ia-agent-debug` |

### Exemplos

```bash
# criar sala
curl -X POST http://localhost:3015/api/rooms -H "Content-Type: application/json" -d "{\"name\":\"after\",\"theme\":\"baile-noturno\"}"

# estado da sala party
curl http://localhost:3015/api/rooms/party

# resolver um Spotify
curl "http://localhost:3015/api/spotify/resolve?url=https://open.spotify.com/track/ID"

# traduzir um log
curl -X POST http://localhost:3015/api/ninfa/log -H "Content-Type: application/json" -d "{\"text\":\"TypeError: Cannot read properties of undefined\"}"
```

---

## Eventos Socket.IO

### Cliente → Servidor

**Núcleo**

| Evento | Payload |
| --- | --- |
| `requestPermission` | `{ user, room }` |
| `requestAdminPermission` | — |
| `join` | `(room, user)` |
| `add` | `{ room, input\|url, title, user }` |
| `remove` | `{ room, index }` |
| `playIndex` | `{ room, index }` |
| `play` / `pause` | `{ room }` |
| `next` / `prev` | `{ room }` |
| `seek` | `{ room, position }` |
| `ended` | `{ room, uid }` |
| `chatMessage` | `{ room, message, emoji }` |
| `createRoom` | `{ name, description, theme }` |

**Addons**

| Evento | Payload | Addon |
| --- | --- | --- |
| `media:duration` | `{ room, uid, duration }` | `mp3` |
| `capture:start` / `capture:stop` | `{ room }` | `audiocapture` |
| `webrtc:request` | `{ room }` | `audiocapture` |
| `webrtc:offer` | `{ to, room, sdp }` | `audiocapture` |
| `webrtc:answer` | `{ to, room, sdp }` | `audiocapture` |
| `webrtc:ice` | `{ to, room, candidate }` | `audiocapture` |
| `webrtc:stop` | `{ to, room }` | `audiocapture` |
| `mixxx:titleToRoom` | `{ room, deck }` | `mixxx` |
| `ninfa:clientLog` | `{ logs\|text, source, room }` | `ninfa` |
| `ninfa:request` | `{ method, url, headers, body }` | `ninfa` |
| `ia-debug:collect` | `{ text }` | `ia-agent-debug` |

### Servidor → Cliente

**Núcleo**

| Evento | Conteúdo |
| --- | --- |
| `permissionGranted` / `permissionDenied` | Resultado da entrada. |
| `adminPermissionGranted` / `adminPermissionDenied` | Acesso admin. |
| `joined` | `{ room, user, color, openAccess, theme }` |
| `chatHistory` | Mensagens anteriores. |
| `playlist` | Fila completa. |
| `state` | `{ room, item, index, playing, position, duration, mode, broadcaster, serverTime }` |
| `rooms` | Lista de salas. |
| `userList` | Usuários da sala (agrupados por nome). |
| `newMessage` | Nova mensagem de chat. |
| `addResult` | `{ ok, item? , reason? }` |
| `roomCreated` | `{ ok, room }` |

**Addons**

| Evento | Addon |
| --- | --- |
| `capture:live`, `capture:error`, `capture:stopped` | `audiocapture` |
| `webrtc:request`, `webrtc:offer`, `webrtc:answer`, `webrtc:ice`, `webrtc:stop` | `audiocapture` |
| `mixxx:state` | `mixxx` |
| `ninfa:log`, `ninfa:requestResult` | `ninfa` |
| `ia-debug:report` | `ia-agent-debug` |

> O servidor reenvia `state` a cada **5 segundos** para salas com usuários (jam sync), além de imediatamente após qualquer controle.

---

## Banco de dados e persistência

### SQLite (`music.db`)

| Tabela | Colunas |
| --- | --- |
| `music` | `id`, `url`, `videoId`, `title`, `addedBy`, `createdAt` |
| `users` | `id`, `username` (único), `approved`, `createdAt` |
| `admin_access` | `id`, `socketId` (único), `approved`, `requestedAt` |

### Arquivos

| Caminho | Conteúdo |
| --- | --- |
| `playlists/<sala>/<n>.json` | Itens da fila (ordem). |
| `playlists/<sala>/room.json` | Metadados (descrição, tema, criação). |
| `media/mp3/` | Áudios enviados. |
| `addons/.ninfa-logs.json` | Histórico de logs traduzidos. |
| `addons/.ninfa-last-report.md` | Último relatório do Ninfa. |
| `addons/.vibecode-report.json` | Último scan do Vibecode. |
| `addons/.ia-agent-debug-report.{json,md}` | Relatórios de IA. |

As filas são salvas a cada alteração; ao reiniciar, `loadRooms()` reconstrói as salas a partir de `playlists/`.

---

## Segurança e acesso

- **Sem autenticação de usuário**: o nome é livre; a "aprovação" é por sessão (e opcional).
- **Aprovação no console** só funciona com TTY interativo. Em serviço/background o servidor **auto-aprova** (para não travar).
- **CORS liberado** (`origin: "*"`) e Socket.IO aberto — pensado para rede local.
- **Admin sem senha** — proteja com proxy reverso/autenticação antes de expor.
- **Upload** limitado a 120 MB e extensões de áudio; o servidor grava em `media/mp3`.
- Para internet: use **HTTPS** (obrigatório para WebRTC fora de localhost) e coloque atrás de um proxy com autenticação.

---

## Solução de problemas

### `EADDRINUSE` (porta em uso)

Outra instância já está rodando. Feche o processo antigo ou use outra porta:

```powershell
$env:PORT="3016"; node server.js
```

No Windows, para achar o processo:

```powershell
Get-NetTCPConnection -LocalPort 3015 -State Listen | Select-Object OwningProcess
Stop-Process -Id <PID>
```

### O servidor “cai” ao fechar o terminal

Rode em background ou como serviço. No Windows, um processo destacado:

```powershell
Start-Process node -ArgumentList "server.js" -WorkingDirectory "C:\caminho\resens" -WindowStyle Hidden
```

### Addon não aparece / card vermelho

- Veja `/api/addons` e `/api/addons/detect`.
- Rode **Vibecode** (`POST /api/addons/vibecode`).
- Confira se `addons/client/<id>.js` existe e chama `registerClientAddon`.
- O `id` do servidor e do cliente precisam bater.

### Captura de áudio não aparece

- Use **Chrome/Edge**.
- Acesse por **localhost** ou **HTTPS**.
- Marque **“Compartilhar áudio do computador”**.
- Em alguns sistemas é preciso compartilhar a **tela inteira** com áudio do sistema.

### Quem ouve não recebe o áudio

- Apenas **um broadcaster** por sala.
- O ouvinte precisa clicar em **🔊 Ouvir transmissão**.
- Firewalls/rede podem bloquear WebRTC (STUN/TURN); em redes restritas pode ser necessário TURN.

### Neon não reage à música

- YouTube/Spotify/rádio são **cross-origin**: o Web Audio não consegue analisar.
- Nesses casos o neon usa **BPM sintético** (`fallbackBpm`, padrão 128).
- Para análise real, use **MP3 local** ou **captura de áudio** (mesma origem/stream local).

### Spotify não toca

- O embed exige interação e, em muitos casos, login no Spotify.
- Verifique se o link é `track/album/playlist/episode/show/artist`.

### Rádio não toca

- O stream pode exigir HTTPS ou bloquear CORS/Referer.
- Teste a URL direto no navegador; prefira streams MP3/AAC.
- Use `radio:URL` para forçar o tipo rádio.

### Arquivos “faltando” no relatório de IA

Rode `node ia-agent-debug.js` e veja `missingFiles`. O relatório lista apenas arquivos realmente ausentes; se apontar algo que existe, confira maiúsculas/minúsculas e o diretório de execução.

---

## Limitações

- Sincronização é **aproximada** (estado autoritativo + relógio do cliente); latência de rede afeta o alinhamento.
- **Um broadcaster** de captura por sala; não há mixagem de múltiplas fontes ao vivo no servidor.
- O servidor **não** transcodifica áudio; ele apenas coordena e serve arquivos.
- YouTube/Spotify dependem das APIs/embeds dos provedores e de regras de autoplay do navegador.
- Sem contas/senhas; controle de acesso é básico (aprovação no console).
- `ytdl-core` está nas dependências, mas o fluxo principal usa o **IFrame API** do YouTube no cliente.
- O projeto é voltado a uso local/LAN; para produção, adicione HTTPS, autenticação, rate limiting e um proxy reverso.

---

## Licença

Este repositório **não inclui um arquivo de licença**. Antes de distribuir ou usar comercialmente, defina uma licença (por exemplo, MIT, Apache-2.0 ou outra) e adicione o `LICENSE` correspondente.

---

## Créditos

- **ResenJS** — servidor, cliente, addons, skins e ferramentas de debug.
- **SomaFM** — estações de rádio padrão usadas como exemplo.
- Ícones e emojis conforme o sistema operacional/navegador.
- Feito para a resenha: volume alto, preconceito baixo. 🎧
