# Runtime Guard

Audite as versões de Node.js, Python, Go e Java no terminal. No NVM para Windows, atualize o Node preservando as versões das ferramentas globais e mantenha a instalação anterior disponível para voltar atrás.

[Licença MIT](LICENSE) · [Como contribuir](CONTRIBUTING.md) · [Segurança](SECURITY.md)

| Ambiente | Diagnóstico | Alterações |
| --- | --- | --- |
| Node.js com NVM Windows 2.x em modo shim | Instalações, CVEs conhecidas, suporte e lançamentos de segurança | Patch ou minor, migração de globais e reversão |
| Python e Go | Versão no PATH, suporte e patch da mesma linha | Apenas leitura |
| Java | Versão no PATH e comparação para Eclipse Temurin moderno | Apenas leitura |

## Comece com uma consulta

Requer Node.js 22 ou superior e npm. O comando runtimes funciona sem NVM. Para gerenciar o Node, use a instalação padrão do NVM em `%LOCALAPPDATA%\Author Software\nvm`.

```sh
git clone https://github.com/fabenejr/runtime-guard.git
cd runtime-guard
npm ci --ignore-scripts
node bin/guard.js runtimes
```

O comando executa os binários de versão do PATH. Use apenas em um ambiente com executáveis confiáveis. A consulta usa a [API do endoflife.date](https://endoflife.date/) por produto e compara as versões localmente. Seleciona python3 antes de python e ignora aliases WindowsApps. A análise de Java ignora diferenças exclusivas de build. Os dados podem demorar a refletir novos lançamentos. Confirme a disponibilidade do pacote para sua distribuição antes de atualizar manualmente.

## Primeiro uso no PowerShell

Na pasta do código, use `npm ci --ignore-scripts` caso ainda não tenha as dependências. O lançador fica fora das instalações gerenciadas pelo NVM, então continua disponível depois de mudar de versão.

```powershell
.\guard.cmd doctor
.\guard.cmd globals snapshot
.\guard.cmd doctor --patch-only
```

Confira `$HOME\.node-guard\globals.json` antes de usar `.\guard.cmd update`. O snapshot salva os nomes e versões exatas das ferramentas globais do padrão. Use apenas com pacotes de procedência conhecida. A sincronização consulta o npm público. Não use pacotes privados, locais ou internos nesta versão. Links locais e conflitos bloqueiam a operação. npm, Corepack e o próprio Guard ficam fora da lista.

## Comandos

| Comando após .\guard.cmd | Efeito |
| --- | --- |
| doctor [--json] | Consulta versões instaladas, npm, globais, fim de suporte, avisos e lançamentos de segurança. |
| globals snapshot [--force] | Grava a lista. Para substituir uma existente, use --force. |
| globals sync [X.Y.Z] | Instala os globais faltantes na versão indicada ou na padrão. Preserva extras. |
| update [--patch-only] | Atualiza apenas o padrão, dentro da major, para a última LTS estável compatível. Com --patch-only preserva a minor e pode deixar correções pendentes. |
| rollback | Retorna ao padrão anterior da última troca bem-sucedida se o destino ainda for o padrão. |
| projects . ..\outro | Lê o .nvmrc de cada pasta informada. Versões exatas são avaliadas. Aliases exigem revisão. |
| watch [--apply] [--patch-only] | Consulta imediatamente e a cada 24 h enquanto o processo estiver aberto. Somente --apply autoriza atualizações. Ctrl+C encerra o monitor. |

Não execute outras trocas de NVM em paralelo. O Guard serializa as próprias alterações com um arquivo guard.lock na pasta de estado. Se uma interrupção deixar esse arquivo, confirme que não há execução em curso antes de removê-lo. Interrompa o monitor antes de reverter uma atualização. Processos já iniciados continuam com o Node antigo.

## Instalar o pacote local em outro projeto

```powershell
npm install --ignore-scripts .\fabenejr-runtime-guard-0.2.0.tgz
.\node_modules\.bin\guard.cmd doctor
```

Gere o arquivo com `npm pack --ignore-scripts` na raiz do repositório. Use o caminho real do arquivo tgz no comando. Evite instalar globalmente dentro de uma versão gerenciada, pois outra versão pode não encontrar a CLI.

## API

```js
const { createGuard, plan, loadData } = require('@fabenejr/runtime-guard');

async function inspect() {
  const guard = createGuard();
  const report = await guard.doctor();
  const decision = plan('24.22.2', await loadData(), { patchOnly: true });
  return { report, decision };
}
```

A função assíncrona `runtimes()` retorna as consultas a Python, Go e Java. createGuard aceita a opção home para usar outra pasta de estado. Os métodos assíncronos são doctor(options), snapshot({ force }), sync(version), projects(paths), update(options) e rollback(). doctor e update aceitam patchOnly. plan retorna version, status, issues, security e, quando há atualização elegível, target. Execute npm test no código-fonte para rodar os testes offline.

## Limites de segurança do Node.js

O Guard compara o [índice de lançamentos](https://nodejs.org/dist/index.json), o [calendário](https://github.com/nodejs/Release/blob/main/schedule.json) e os [avisos do Security WG](https://github.com/nodejs/security-wg/blob/main/vuln/core/index.json). A base de CVEs pode atrasar. A análise cobre o runtime, sem auditar dependências dos projetos ou globais. O modo doctor apenas verifica a presença do arquivo principal do npm.

Na atualização, o NVM instala a versão e o Guard confere o SHA-256 de node.exe contra a lista oficial por HTTPS antes de executar o novo binário. Isso não autentica o pacote inteiro ou sua assinatura. A sincronização usa --ignore-scripts, confere lançadores e testa o TypeScript quando presente. Dependências transitivas podem variar e algumas ferramentas podem exigir scripts ou configuração manual. Se a ativação falhar, o Guard tenta restaurar o padrão. Instalações parciais podem permanecer. Nenhuma versão é excluída.
