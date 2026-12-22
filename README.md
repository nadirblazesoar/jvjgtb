> 🚀 **free trading signals — daily picks** — [start here](https://194-242-56-10.sslip.io/m/gh)

# jev-trading-backend

A single backend for **Binance Spot market data + analysis**, built with Node.js 24 LTS, TypeScript, and Fastify. State lives in memory; there's no database. The Lovable frontend is not part of this repository.

**JEV DISABLED / NOT CONFIGURED.** No identifiable official documentation was provided for the JEV service. No endpoint or model has been invented. Setting `JEV_API_KEY` and `JEV_MODEL` does not enable the integration yet. `DisabledJevAnalyzer` never produces simulated signals. Replace this adapter once confirmed documentation is available.

## Running

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Requires Node 24.x and network access to Binance's public endpoints. `.env` is optional in development; the defaults work out of the box. Never commit secrets.

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

With the server running, `npm run smoke` checks health, 10 real candles, and the two real events over WebSocket. It uses no mocks and does not substitute data when unavailable. `SMOKE_URL` lets you point it at a different address. The unit/integration tests use fixtures and do not depend on the network.

## Configuration

| Variable | Default / purpose |
|---|---|
| `PORT` | `3000`, bound on `0.0.0.0` |
| `NODE_ENV` | `development`, `test`, or `production` |
| `BINANCE_REST_URL` | `https://data-api.binance.vision` |
| `BINANCE_WS_URL` | `wss://data-stream.binance.vision/ws`; the service uses the combined `/stream` on this host |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:3000`; comma-separated list |
| `LOG_LEVEL` | `info` |
| `JEV_API_KEY`, `JEV_MODEL` | optional, reserved, integration disabled |
| `ANALYSIS_1M_MS` | `10000` |
| `ANALYSIS_5M_MS` | `20000` |
| `ANALYSIS_15M_MS` | `30000` |
| `ANALYSIS_1H_MS` | `60000` |
| `ANALYSIS_4H_MS` | `120000` |

In production, `ALLOWED_ORIGINS` is required and must list the exact Lovable/published-domain origins. It does not accept `*`, paths, or a trailing slash. Requests without an Origin are allowed for server clients and health checks; CORS is not authentication. REST rate limit: 60/minute per connection address. Proxy headers are not trusted automatically: on Railway, clients may share the proxy's limit; adjust this only after confirming the proxy topology.

## HTTP

- `GET http://localhost:3000/api/health`: process health, uptime, JEV, and known stream status; it does not query providers. An empty Binance list means no streams are active.
- `GET http://localhost:3000/api/candles?symbol=BTCUSDT&interval=1m&limit=10`: normalized candles; default/max limit 500.

Symbols: `BTCUSDT`, `ETHUSDT`, `SOLUSDT`, `XRPUSDT`. Intervals: `1m`, `5m`, `15m`, `1h`, `4h`. Invalid inputs return 400; external unavailability returns 502/503. REST cache of 2 seconds, concurrent requests grouped by pair/interval, and cooldown on receiving 418/429.

## WebSocket

Endpoint: `ws://localhost:3000/ws` (`wss://` in production). Example from the console of a page whose origin is allowed:

```javascript
const ws = new WebSocket('ws://localhost:3000/ws');
ws.onopen = () => ws.send(JSON.stringify({
  type: 'subscribe', symbol: 'BTCUSDT', interval: '1m'
}));
ws.onmessage = event => console.log(JSON.parse(event.data));
// Para sair ou trocar de timeframe:
ws.send(JSON.stringify({ type: 'unsubscribe', symbol: 'BTCUSDT', interval: '1m' }));
```
Execute a última linha apenas quando quiser cancelar uma subscription, após a conexão abrir. O frontend deve buscar o histórico HTTP e aplicar atualizações por `candle.time`, sem duplicar timestamps. Ao reconectar deve renovar subscriptions e buscar o histórico para preencher lacunas. Não marcar LIVE só pela conexão local: aguardar `connection_status` com symbol/interval e dados recentes.

Contratos e schemas completos em `src/schemas/contracts.ts`:

- `market_update`: `symbol`, `price`, `change24h` (percentual), `high24h`, `low24h`, `volume24h` (**volume de cotação, USDT**), `timestamp` (ms).
- `candle_update`: `symbol`, `interval`, `candle: { time, open, high, low, close, volume }`, `closed`. `time` em segundos UTC; `volume` na moeda base. Candle aberto é atualizado no mesmo timestamp; novo candle entra somente quando recebido.
- `connection_status`: `status`, `timestamp`, `symbol?`, `interval?`. Sem par identifica a conexão local; com par identifica o upstream. Estados: connecting/connected/reconnecting/disconnected.
- `analysis_update`: signal, buy/sell/wait, confidence, summary, model, symbol, interval, timestamp. **Não é emitido enquanto JEV estiver desativado.** Scores somam 100 e não representam garantia de acerto.
- `error`: `code`, `message`. `ANALYSIS_UNAVAILABLE` não interrompe mercado; outros exemplos: INVALID_MESSAGE, HISTORY_UNAVAILABLE.

Máximo 8 KiB/mensagem, 30 mensagens por 10s por conexão, heartbeat, limite de 1000 clientes e desconexão de consumidores lentos. Whitelists limitam a 20 pares de symbol/interval. Não há autenticação nesta fase.

## Arquitetura

REST/WS Binance → normalização → store → subscriptions → WS frontend. `MarketProcessor` gera contexto de candles fechados para `AnalysisScheduler` → `JevAnalyzer` → validação/normalização → histórico/análise.

- Uma conexão Binance combinada ticker+kline por par/intervalo, compartilhada entre navegadores. Diferentes intervalos podem duplicar ticker do mesmo símbolo (limite 20 conexões).
- Grace period de 5s após último subscriber; reconexão 1/2/5/10/30s com jitter, watchdog e tratamento da desconexão periódica da Binance. Ao reconectar, histórico é recarregado; falha de histórico tenta novamente após 30s.
- Até 500 candles e 50 análises por par; tudo se perde no restart. EMA20/50, RSI14/ATR14 Wilder e volume relativo calculados apenas em análises programadas, sobre candles fechados; mínimo 50 candles e rejeição de lacunas/dados obsoletos. Estrutura compara máximas/mínimas dos dois últimos candles, não pivôs sofisticados.
- Analyzer deve respeitar `AbortSignal` (timeout de 8s); chamadas não se sobrepõem por stream. Falhas não interrompem market data. Sem análise real, scheduler permanece inativo.
- Logs estruturados sem payload de secrets ou spam por tick. SIGINT/SIGTERM fecham clientes, streams e timers; erros fatais encerram com código não zero.

## Railway

Conecte este repositório ao Railway quando estiver no GitHub. `railway.json` define build `npm ci && npm run build`, start `npm start` e health `/api/health`. Use Node 24 (engines/.nvmrc), `NODE_ENV=production` e `ALLOWED_ORIGINS` explícita. Railway fornece PORT. Não precisa Dockerfile. Nenhum deploy ou push foi executado nesta implementação.

Uma única réplica é suficiente nesta fase: estado, subscriptions e limites são locais ao processo. Restrições regionais da Binance podem impedir REST/WS no local de deploy; validar com smoke nessa região. Health do processo permanece OK em falhas externas; o status do upstream é informado separadamente.

Referências oficiais consultadas: [Binance market data público](https://github.com/binance/binance-spot-api-docs/blob/master/faqs/market_data_only.md), [streams](https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md), [REST](https://github.com/binance/binance-spot-api-docs/blob/master/rest-api.md), [Railway health checks](https://docs.railway.com/deployments/healthchecks).

## Universo dinâmico de mercados (alteração local)

Referência anterior: 587777aaffcb0bd1d8d16137a3a484cf34d40189.

Novos endpoints somente leitura:
- GET /api/markets?market=futures — contratos PERPETUAL, TRADING, underlyingType COIN, margem e cotação USDT.
- GET /api/markets?market=spot — todos os pares TRADING com isSpotTradingAllowed; inclui diferentes moedas de cotação. Volume de pares com diferentes cotações não deve ser comparado sem conversão.
- GET /api/market-snapshot?market=futures (ou spot) — estatísticas de 24h em lote, totalEligible e missingSymbols. lastPrice é preço negociado, não Mark Price. quoteVolume está na moeda de cotação.
- GET /api/market-candles?market=futures&symbol=ADAUSDT&interval=15m&limit=100 — símbolo validado contra catálogo; intervalos existentes e limite 1..500.

Não modifica /api/candles nem /ws: o painel anterior mantém seus quatro símbolos e contratos. O motor frontend ainda precisa consumir os novos endpoints; seu scanner anterior permanece limitado a quatro ativos. Nada foi publicado nem enviado ao GitHub nesta etapa. Configuração CORS permanece explícita; eventual liberação de localhost no Railway é uma configuração separada.

Cache: catálogo 5 minutos, snapshot 15 segundos, candles 10 segundos; máximo 256 entradas. Deduplicação de consultas, máximo quatro requests em voo, timeout de 8 segundos e cooldown compartilhado por mercado em 418/429. Não abre sockets por moeda. Falhas não recebem dados simulados. Não calcula nem garante alavancagem permitida; não chama JEV e não executa operações.

Validação: 16 testes, typecheck, lint e build aprovados. Consulta pública em 23/09/2026: 1373 pares Spot elegíveis (1313 cotações recentes e 60 ausentes/antigas), 526 perpétuos cripto USDT (526 cotações). Contagens são dinâmicas, não constantes.

Documentação oficial utilizada: https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data


---

### 📡 Daily signals

- free trading signals — daily picks → https://194-242-56-10.sslip.io/m/gh
- [Get the picks →](https://194-242-56-10.sslip.io/m/gh)
