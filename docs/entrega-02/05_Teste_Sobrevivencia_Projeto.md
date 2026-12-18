# D4SP — Teste de Sobrevivência do Projeto

**Unidade curricular:** Sistemas de Apoio à Decisão — ISPGAYA, 2026/2027
**Entrega:** 2.º momento de avaliação (18/12/2026)
**Objetivo:** confirmar que alguém consegue obter o projeto do repositório, instalá-lo, pô-lo a funcionar e usar as funções principais (pesquisar um parque, simular e exportar), e que a base de dados pode ser reconstruída de raiz. Tudo é feito numa cópia isolada, só com a documentação do repositório.

---

## 1. Ambiente

| Item | Valor |
|---|---|
| Sistema operativo | Windows 11 Home 10.0.26300 |
| Node.js / npm | v24.14.0 / 11.9.0 |
| Python | 3.14.7 (só para reconstruir `database/`) |
| Browser | Google Chrome 158.0.8127.108 (modo headless, usado nos testes da interface) |
| Shell | Git Bash |
| Commit testado | `d668398` (branch `mauro-dev`, com a mesma árvore que `origin/main` `e52b823`) |
| Data de execução | Noite de 17/12/2026 para 18/12/2026 (horas indicadas abaixo) |

## 2. Isolamento

- O repositório foi **clonado para uma pasta temporária**, fora da pasta do projeto. Todas as escritas (instalação, build, base de dados do servidor, simulações) foram feitas nessa cópia.
- O servidor da cópia correu na **porta 3901**, para não interferir com uma instância de desenvolvimento que estava a correr nas portas habituais.
- A geolocalização externa (Photon) foi **desligada** com `D4SP_PHOTON_URL=http://127.0.0.1:9/`, para que o teste não dependesse da rede nem enviasse moradas para fora.
- A base `database/d4sp.db` original **não foi aberta para escrita**. A reconstrução foi feita para um ficheiro novo com `--out`, e a opção `--force` nunca foi usada.
- No fim confirmou-se que:
  - o hash SHA-256 de `database/d4sp.db` não mudou (`ece47656…0c9a57`);
  - o `git status` da pasta do projeto ficou igual ao do início.
- Os scripts de teste temporários ficaram fora do repositório e fora desta entrega.

## 3. Passos e resultados

| # | Passo | Comando | Hora | Resultado | Estado |
|---|---|---|---|---|---|
| 1 | Obter o código | `git clone <repositório> sad_program` e `git checkout d668398` | 17/12, antes das 23:59 | Cópia criada a partir do repositório local, no commit indicado | OK |
| 2 | Instalar dependências | `npm ci` | 23:59:10 | 182 pacotes em 21 s. Não houve erros | OK |
| 3 | Testes unitários | `npm test` | 23:59 | **Falhou:** `'D4SP_DB' is not recognized as an internal or external command`. O script usa sintaxe POSIX (ver documento 04, R05) | **FALHOU** |
| 3b | Testes unitários (alternativa) | Em bash, na pasta `server`: `D4SP_DB=:memory: node --disable-warning=ExperimentalWarning --import tsx --test src/*.test.ts` | 23:59 | 14/14 testes aprovados: AHP 6, geocode 3, store 5 | OK |
| 4 | Verificação de tipos | `npm run typecheck` | 23:59 | Sem erros nos dois pacotes | OK |
| 5 | Build do cliente | `npm run build` | 23:59:34 | 92 módulos. JS com 463,7 kB (141,4 kB gzip) | OK |
| 6 | Arrancar a aplicação | `API_PORT=3901 D4SP_PHOTON_URL=http://127.0.0.1:9/ npm start` | 18/12 00:00 | Mensagem "D4SP API a correr em http://localhost:3901". `GET /` devolve HTTP 200 (interface servida) | OK |
| 7 | Testes da API | 36 pedidos HTTP à API da cópia | 00:00:45 | 30 aprovados e 6 reprovados (ver documento 02) | OK (a aplicação responde) |
| 8 | Repor os dados de demonstração | `POST /api/parks/reset` **na cópia** | 00:04 | 9 parques do seed | OK |
| 9 | Pesquisar um parque pela interface | Separador Conhecer, pesquisa "porto" | 00:04:42 | Só aparece UPTEC (evidência `ui-02-pesquisa-porto.png`) | OK |
| 10 | Simular pela interface | Separador Simular: 5 parques, 80 m², 24 meses, critérios todos com a mesma importância | 00:04:42–00:05:02 | UPTEC 34,2% > TECMAIA 20,1% > Avepark 17,7% > Sanjotec 14,1% > IPN 13,8%. RC = 0. Custo do vencedor: 960 €/mês, 23 040 € no total (`ui-07`, `ui-08`) | OK |
| 11 | Exportar pela interface | Separador Partilhar: CSV, JSON e TXT | 00:05:02 | 3 ficheiros transferidos (`evidencias/exportacoes/`) | OK |
| 12 | Comparar com a API | `POST /api/ahp/evaluate` com os mesmos dados | 00:05 | Ranking e percentagens iguais aos da interface (COD-05) | OK |
| 13 | Reconstruir a BD `database/` | `python database/build_database.py --out <pasta temporária>/rebuild_d4sp.db` | 00:05:35 | 28 tabelas, 14 vistas, 12 triggers, pesquisa FTS5 | OK |
| 14 | Integridade da BD reconstruída | `PRAGMA integrity_check` e `PRAGMA foreign_key_check` | 00:05:35 | `ok`. Não há violações de chaves estrangeiras | OK |
| 15 | Conteúdo da BD reconstruída | Consultas de verificação | 00:05:35 | Proveniência dos 90 valores: 5 oficiais, 1 de listagem, 11 avaliações da equipa, 73 estimativas. A FTS com "guimaraes" encontra avepark. As 2 simulações de exemplo reproduzem-se: UPTEC 37,21%, Taguspark 36,57%; RC 0 e 0,009 | OK |
| 16 | Restrições da BD reconstruída | 13 verificações diretas (CHECK, UNIQUE, FK, triggers) | 00:06:24 | 13/13 de acordo com o esperado (ver documento 02, camada Base de dados) | OK |
| 17 | Integridade da BD do servidor no commit | `git show d668398:server/data/d4sp.db` (e `-wal`), seguido de `PRAGMA integrity_check` | 18/12 | `ok`. 9 parques com coordenadas e 9 simulações de 17/12 | OK |
| 18 | Limpeza | Parar o servidor da cópia (porta 3901). Repor `server/data` da cópia. Verificar o hash e o `git status` do original | 18/12 | Porta livre. Original sem alterações | OK |

### 3.1 O que não foi testado

| Item | Razão | Estado |
|---|---|---|
| Imprimir ou guardar em PDF pela interface (UI-RF7-04) | Abre o diálogo de impressão do sistema, que não pode ser controlado em modo headless | Não executado |
| Mapa e geolocalização com o serviço Photon (UI-RF3-03) | Desligado de propósito para isolar o teste. O mapa mostrou "0 de 1 no mapa" | Não executado |
| Outros sistemas operativos (macOS, Linux) e outros browsers | Não estavam disponíveis | Não executado |
| Login e dashboard | Não existem na aplicação (RF1 e RF2) | Bloqueado / Reprovado (documento 02) |

## 4. Conclusão

O projeto **sobrevive** ao teste no essencial. Uma pessoa com Node 24 consegue instalar, compilar, arrancar e usar a aplicação: pesquisar, simular e exportar. Consegue também reconstruir a base de `database/` sem erros de integridade.

Os problemas encontrados foram estes:

1. `npm test` falha em Windows. É preciso usar o comando alternativo ou corrigir o script (R05).
2. O mapa depende de um serviço externo na Internet.
3. A base usada pela aplicação está no Git com os dados só no ficheiro WAL (R04). Um clone que não traga os três ficheiros fica sem dados, e é preciso correr `npm run db:reset -w server`.
4. A base `database/` reconstrói-se, mas a aplicação não a usa (R03).
5. O README indica o requisito do Node (≥ 22.13, por causa do `node:sqlite`) só na secção da base de dados. Convém destacá-lo nos pré-requisitos de instalação. O teste foi feito em Node 24.

## 5. Como repetir

**Pré-requisitos:** Git, Node.js ≥ 22.13 (testado com a versão 24), Python 3 (só para `database/`) e um browser.

### Git Bash / Linux / macOS

```bash
git clone https://github.com/Fevereiro2/sad_program.git d4sp-teste
cd d4sp-teste
git checkout d668398
npm ci
(cd server && D4SP_DB=:memory: node --disable-warning=ExperimentalWarning --import tsx --test src/*.test.ts)
npm run typecheck
npm run build
API_PORT=3901 D4SP_PHOTON_URL=http://127.0.0.1:9/ npm start
# abrir http://localhost:3901 no browser
# reconstruir a BD para um ficheiro novo (nunca usar --force sobre o original)
python database/build_database.py --out /tmp/d4sp_rebuild.db
```

### PowerShell

```powershell
git clone https://github.com/Fevereiro2/sad_program.git d4sp-teste
cd d4sp-teste
git checkout d668398
npm ci
cd server; $env:D4SP_DB=':memory:'; node --disable-warning=ExperimentalWarning --import tsx --test (Get-ChildItem src\*.test.ts).FullName; Remove-Item Env:D4SP_DB; cd ..
npm run typecheck
npm run build
$env:API_PORT='3901'; $env:D4SP_PHOTON_URL='http://127.0.0.1:9/'; npm start
python database\build_database.py --out $env:TEMP\d4sp_rebuild.db
```

**Notas:**

- Retirar `D4SP_PHOTON_URL` para testar o mapa com o serviço real (requer Internet).
- Só usar `POST /api/parks/reset` e `npm run db:reset -w server` numa cópia, porque substituem os dados da base do servidor.
- `build_database.py` recusa-se a escrever por cima de um ficheiro que já existe. Esta proteção não deve ser contornada com `--force` sobre `database/d4sp.db`.
