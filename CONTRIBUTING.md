# Como contribuir

Use Node.js 22 ou superior. A partir da raiz, instale as dependências com `npm ci --ignore-scripts` e execute `npm test`. Os testes usam dados locais e um adaptador simulado para as trocas de Node.

Para corrigir um erro, inclua um teste que reproduza o problema. Para incluir um runtime, documente a origem dos dados, a regra de comparação de versões e o comportamento quando o executável ou o serviço estiver indisponível. Mantenha consultas em modo de leitura por padrão e execute binários sem shell.

No pull request, descreva o cenário, os comandos testados e os sistemas operacionais usados. Remova caminhos pessoais, nomes de pacotes privados e credenciais dos exemplos. Para relatos sensíveis, siga [SECURITY.md](SECURITY.md).
