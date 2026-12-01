# HOT POTATO — Arena Multiplayer P2P

Jogo multiplayer caótico 100% executado no navegador com **HTML5, CSS, JavaScript vanilla, Canvas 2D, Web Audio API, WebRTC DataChannels e PeerJS**, em arquitetura **P2P em topologia estrela com anfitrião autoritativo** — sem backend dedicado, sem banco de dados e sem etapa de build.

## Arquitetura P2P

- **Topologia Estrela (`js/online.js`)**: o anfitrião mantém conexões WebRTC independentes com cada convidado usando o prefixo exclusivo `hot-potato-v1-`. O PeerJS (`1.5.4`) é carregado sob demanda apenas ao criar/entrar em sala ou abrir um link `?sala=XXXX`.
- **Host Autoritativo (`js/physics.js`)**: simulação em passo fixo de **60 Hz** desacoplada da renderização e da rede. O anfitrião controla física, armas, projéteis, recuo, transferência da bomba, temporizador, explosões, eventos aleatórios e redução da arena.
- **Netcode (`js/netcode.js`)**:
  - Canal não confiável (`fast`) para inputs (até 60 Hz) e snapshots compactos (30 Hz padrão, configurável para 60 Hz), com descarte de pacotes antigos e descarte sob congestionamento (`bufferedAmount`).
  - Canal confiável (`reliable`) com ACK/reenvio explícito para mensagens críticas (`join`, `welcome`, `lobby`, `start`, `bomb_xfer`, `result`, `back_lobby`).
  - Predição local no cliente + reconciliação suave independente da taxa de atualização (`blendPos`) + interpolação dos jogadores remotos com extrapolação limitada.
  - Deduplicação de eventos audiovisuais por ID único.

> **Nota sobre redes restritivas (NAT simétrico/firewall):** O jogo utiliza servidores STUN públicos gratuitos por padrão. Caso dois jogadores estejam atrás de NAT simétrico ou firewall corporativo/escolar restritivo e a conexão WebRTC expire, um servidor TURN poderá ser necessário.

## Controles

| Ação | Tecla / Mouse |
| --- | --- |
| Mover | `A` / `D` ou `←` / `→` |
| Pular / Descer plataforma | `W` / `Espaço` / `↑` (`S` + `Espaço` desce) |
| Dash | `Shift` (ou `K`) |
| Atirar | `Clique Esquerdo` (ou `J`) |
| Empurrão corporal | `Clique Direito` ou `F` (ou `L`) |
| Pegar / Trocar arma | `E` (também pega automaticamente se estiver de mãos vazias) |
| Arremessar arma | `Q` |

## Rodar localmente

Qualquer servidor HTTP estático serve o jogo diretamente da raiz:

```bash
# Usando Python 3
python -m http.server 8080

# Ou usando Node.js (npx serve)
npx serve -l 8080 .
```

Abra `http://localhost:8080` em duas ou mais abas (ou navegadores diferentes) para testar salas P2P localmente.

## Executar testes automatizados

Os testes usam o test runner nativo do Node.js (sem dependências externas):

```bash
node --test tests/p2p_netcode.test.mjs
```

## Deploy estático na Vercel (via GitHub)

A Vercel hospeda apenas os arquivos estáticos do jogo (nenhuma Vercel Function é usada).

1. **Criar um repositório no GitHub**: acesse `github.com/new`, crie um repositório (público ou privado) chamado por exemplo `hot-potato`.
2. **Enviar o projeto**:
   ```bash
   git init
   git add .
   git commit -m "HOT POTATO P2P"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/hot-potato.git
   git push -u origin main
   ```
3. **Importar o repositório na Vercel**: acesse `vercel.com`, clique em **Add New → Project** e importe o repositório `hot-potato`.
4. **Selecionar a configuração estática**:
   - **Framework Preset**: `Other`
   - **Root Directory**: `./` (raiz do projeto)
   - **Build Command**: *(deixe vazio)*
   - **Output Directory**: *(deixe vazio / raiz do projeto)*
   - **Environment Variables**: nenhuma obrigatória
5. **Realizar o deploy**: clique em **Deploy** e aguarde a publicação estática.
6. **Acessar a URL pública**: abra a URL gerada (ex: `https://hot-potato.vercel.app`).
7. **Criar uma sala**: informe seu apelido e clique em **Criar Sala Online**.
8. **Compartilhar o convite**: clique em **COPIAR LINK** (`https://sua-url.vercel.app/?sala=ABCD`) e envie aos amigos.
9. **Publicar atualizações**: basta fazer `git commit` e `git push` na branch `main` que a Vercel atualiza automaticamente.
