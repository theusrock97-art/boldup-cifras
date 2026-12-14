# Changelog — BoldUp Cifras

Todas as alterações relevantes do projeto **BoldUp Cifras** são documentadas neste arquivo.

## [0.2.0] — 2026-12-14 (Em prévia na branch `develop/v0.2.0`)

### Etapa 0 — Segurança, Versionamento e Migração
- Criada tag de segurança `v0.1.0` no commit estável `d014b37` e gerado backup ZIP completo da versão anterior.
- Implementada migração não destrutiva, idempotente e retrocompatível (`schemaVersion: 2`) preservando `boldup_cifras_db` v1 (`state` / `app_data`) e fallback `localStorage`.
- Documentada estratégia completa de migração, atualização PWA e rollback em `docs/MIGRATION_AND_ROLLBACK.md`.

### Etapa 1 — Correções, Segurança e Organização
- **Exclusão segura com Lixeira**: botão vermelho de exclusão com ícone de lixeira na tela de edição da música, confirmação exibindo o nome da música e envio para a lixeira sem perda permanente imediata.
- **Seção Lixeira nos Ajustes**: visualização de cifras excluídas com data/hora, restauração completa (incluindo estado de favorita e vínculos aos repertórios existentes), exclusão permanente individual e esvaziamento mediante confirmação explícita.
- **Limpeza inteligente na importação**: extração automática de título, artista, compositor, tom, afinação, capotraste e BPM; remoção segura de ruídos de navegação/UI; preservação integral de letras, acordes, alinhamento horizontal, tablaturas e créditos autorais; prévia editável antes de confirmar.
- **Correção de acordes na introdução e seções inline**: reconhecimento, coloração, clique para diagramas e transposição em linhas como `[Intro] Am7 G F Dm E`, `[Solo] ...`, `[Ponte] ...` e `[Final] ...`, evitando falsos positivos em letras comuns.
- **Detecção de músicas duplicadas**: comparação normalizada (sem acentos, case-insensitive, espaços normalizados) com opções para abrir existente, substituir mediante confirmação, salvar como versão alternativa ou cancelar.
- **Backup JSON datado**: exportação com nome padronizado `boldup-cifras-backup-AAAA-MM-DD-HHMMSS.json` contendo versão do app, `schemaVersion`, data, músicas, favoritos, repertórios, configurações, anotações, histórico, batidas e lixeira; retrocompatível com backups da V0.1.0.

### Etapa 2 — Ferramentas Musicais
- **Capotraste (0 a 12)**: exibição clara de tom original, tom sonoro, tonalidade das fôrmas executadas e posição do capotraste, alterando a posição do capo mantendo o tom sonoro sem dupla transposição.
- **Afinador cromático e de violão (Web Audio API + YIN)**: detecção local de frequência fundamental, nota, Hz, cents, indicador visual baixa/afinada/alta, calibração de referência A4 (padrão 440 Hz), seleção manual de cordas, ativação sob demanda e liberação imediata do microfone ao sair/fechar.
- **Afinações alternativas**: Padrão, Drop D, Meio tom abaixo, Um tom abaixo, DADGAD, Open D, Open G e Personalizada; diferenciação rigorosa de diagramas entre afinação padrão e afinações alternativas.
- **Metrônomo integrado**: agendamento local Web Audio (30 a 300 BPM), Tap Tempo, pulsação visual, volume, acento no 1º tempo, compassos `2/4`, `3/4`, `4/4` e `6/8`, subdivisões `1x`–`4x` e modo visual silencioso.
- **BPM individual por música**: edição, abertura direta no metrônomo e salvamento explícito durante a execução.
- **Batidas e ritmos**: padrões visuais (`↓`, `↑`, `✕`, `·`), exemplos didáticos originais, cadastro/edição personalizada e faixa compacta na tela da música.
- **Escalas e Campos Harmônicos**: 7 escalas (Maior, Menor Natural, Menor Harmônica, Menor Melódica, Pentatônica Maior, Pentatônica Menor e Blues), 2 campos harmônicos (Maior e Menor Natural) com tríades, tétrades, graus, intervalos, funções harmônicas e braço do violão em SVG.

### Etapa 3 — Experiência de Uso e Apresentação
- **Modo Culto / Apresentação aprimorado**: Wake Lock, controles ocultáveis, navegação de repertório, exibição opcional de metadados e anotações, acesso rápido ao metrônomo e adaptação para retrato/paisagem e áreas seguras do Android.
- **Histórico local de músicas tocadas**: filtro "Recentes" na biblioteca com data/hora da última execução e opção de limpar histórico.
- **Anotações pessoais**: campo independente do texto da cifra, editável e opcional no modo apresentação.
- **Tom preferido por música**: salvo separadamente sem alterar destrutivamente o tom original.
- **Velocidade de rolagem individual por música** com fallback para o padrão global.
- **Duplicar cifra** com novo ID único preservando todos os metadados e configurações.
- **Links opcionais do YouTube** (abertura externa sem rastreadores/downloads e aviso de dependência de internet).
- **Três modos de visualização**: Cifra completa, Somente acordes e Somente letra (apenas visual).
- **Personalização visual**: cor dos acordes, cor da letra, fonte, espaçamento de linhas e seções, modo escuro/claro e restauração do padrão BoldUp.
- **Filtros por tonalidade**: maior, menor, original ou preferida, com equivalência enarmônica (`C#` = `Db`).

### Etapa 4 — Exportação e Compartilhamento
- **PDF Personalizado BoldUp (A4, offline)**: identidade BoldUp, fundo branco, acordes vermelhos (personalizável), retrato/paisagem, 1 ou 2 colunas, proteção contra quebra entre acorde e letra, toggles para diagramas, anotações, BPM, batidas, tablaturas e capotraste, e prévia ao vivo.
- **Compartilhamento**: texto simples, `.txt`, ChordPro (`.cho`), PDF e Web Share API com fallbacks de cópia/download e inclusão opcional (opt-in) de anotações pessoais.

### Etapa 5 — Organização da Interface e PWA V0.2.0
- Navegação principal reorganizada em 4 abas: **Músicas**, **Repertórios**, **Ferramentas** e **Ajustes**.
- Menu contextual (`⋮`) na tela da cifra para manter a leitura limpa e sem poluição visual.
- Atualização segura do Service Worker (`boldup-cifras-v0.2.0-r1`) com banner discreto de confirmação, evitando recarregar durante edição ou apresentação e preservando IndexedDB/localStorage.

---

## [0.1.0] — 2026-12-13
- Lançamento inicial do BoldUp Cifras PWA (offline-first, biblioteca de músicas, repertórios, transposição, rolagem automática, dicionário de acordes padrão, modo apresentação, importação Texto/ChordPro e backup JSON).
