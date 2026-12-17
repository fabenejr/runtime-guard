# Segurança

A linha 0.2.x recebe correções. Para relatar uma vulnerabilidade, use o [canal privado do GitHub](https://github.com/fabenejr/runtime-guard/security/advisories/new). Inclua versão, plataforma, impacto e uma reprodução mínima com dados fictícios. Evite publicar detalhes sensíveis em issues.

A atualização do Node é experimental. Os testes automatizados simulam a troca pelo NVM. Valide em ambiente descartável antes de ativar o monitor com escrita. Mantenha o diretório de estado sob controle do usuário e revise globals.json antes de sincronizar. O inventário de globais não registra a origem dos pacotes. Não sincronize snapshots de pacotes privados.

O diagnóstico de runtimes consulta os executáveis do PATH. Não rode a CLI como administrador ou em pastas com ferramentas não confiáveis. Não compartilhe relatórios sem revisar nomes de pacotes e caminhos locais.
