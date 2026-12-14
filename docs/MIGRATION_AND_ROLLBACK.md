# Estratégia de Migração, Atualização e Rollback — BoldUp Cifras (V0.1.0 → V0.2.0)

## 1. Estado Atual (V0.1.0)

- **Commit em produção (`main`)**: `d014b37` (tag de segurança: `v0.1.0`)
- **Endereço de produção**: `https://theusrock97-art.github.io/boldup-cifras/`
- **Escopo PWA**: `./` (`id: "./index.html"`, `start_url: "./index.html"`)
- **Armazenamento local**:
  - **IndexedDB**: banco `boldup_cifras_db`, versão `1`, object store `state`, chave `app_data`.
  - **Fallback `localStorage`**: chave `boldup_cifras_state_v010`.
  - **Service Worker**: cache estático `boldup-cifras-v0.1.0-r2`.
- **Estrutura de dados V0.1.0**:
  ```json
  {
    "version": "0.1.0",
    "songs": [
      { "id", "title", "artist", "genre", "key", "content", "favorite", "createdAt", "updatedAt" }
    ],
    "repertoires": [
      { "id", "name", "description", "songIds", "createdAt", "updatedAt" }
    ],
    "settings": {
      "theme", "fontSize", "scrollSpeed", "accidentalMode", "showChordStrip"
    }
  }
  ```

## 2. Estratégia de Migração Não Destrutiva (V0.1.0 → V0.2.0)

A migração foi projetada para ser **100% aditiva, idempotente e retrocompatível**:

1. **Sem alteração estrutural destrutiva do IndexedDB**:
   - Mantém-se o mesmo banco (`boldup_cifras_db`), mesma versão (`1`), mesmo object store (`state`) e mesma chave (`app_data`).
   - Evita-se qualquer erro de `VersionError` ou bloqueio entre abas ao atualizar ou realizar rollback.
2. **Enriquecimento aditivo e idempotente (`migrateAppData`)**:
   - Todos os campos existentes de `songs`, `repertoires` e `settings` são preservados intactos.
   - Campos novos de topo (`schemaVersion: 2`, `trash: []`, `history: []`, `rhythms: [...]`) são inicializados somente se ausentes.
   - Campos novos por música (`composer`, `tuning`, `capo`, `bpm`, `preferredKey`, `scrollSpeed`, `notes`, `youtubeUrl`, `rhythmId`, `viewMode`) recebem valores padrão seguros (`null`/`''`/`0`/`'standard'`/`'full'`) sem sobrescrever nada já cadastrado.
   - Campos novos em `settings` (cores de acordes/letra, espaçamento de linhas/seções, afinador A4, metrônomo, preferências de apresentação/PDF) são mesclados via `{ ...DEFAULT_SETTINGS, ...saved.settings }`.
   - Executar `migrateAppData()` múltiplas vezes produz exatamente o mesmo resultado (idempotência).
3. **Compatibilidade de backups JSON**:
   - Backups exportados pela V0.1.0 são reconhecidos e importados integralmente na V0.2.0 (mesclar ou substituir).
   - Backups da V0.2.0 incluem `app`, `version`, `schemaVersion`, `exportedAt` e todos os blocos (`songs`, `repertoires`, `settings`, `trash`, `history`, `rhythms`), preservando também a estrutura `data.songs`, `data.repertoires` e `data.settings` para compatibilidade reversa.

## 3. Estratégia de Atualização Segura do PWA (Sem Reinstalar)

1. O `manifest.webmanifest` mantém `id: "./index.html"`, `start_url: "./index.html"`, `scope: "./"` e nome `BoldUp Cifras`, garantindo atualização in-place no Android sem perda de ícone nem de dados.
2. O `sw.js` da V0.2.0 utiliza um novo cache estático versionado (`boldup-cifras-v0.2.0-r1`) contendo todos os arquivos necessários offline.
3. O novo Service Worker **não limpa IndexedDB nem localStorage**.
4. **Atualização controlada sem misturar versões**:
   - O novo SW aguarda em estado `waiting` quando já existe um controller ativo (não força `skipWaiting()` no meio de uma edição ou apresentação).
   - O app detecta `updatefound` → `installed` e exibe um banner discreto: *"Nova versão V0.2.0 disponível — Atualizar"*.
   - Se o usuário estiver editando uma cifra ou no Modo Apresentação, o recarregamento automático é bloqueado até que o usuário confirme fora desses estados.
   - Ao clicar em **Atualizar**, o app envia `{ type: 'SKIP_WAITING' }` ao SW em espera, ativa a V0.2.0, limpa somente caches antigos (`boldup-cifras-v0.1.0-*`) e recarrega com todos os ativos coerentes da V0.2.0.

## 4. Estratégia de Rollback Seguro (V0.2.0 → V0.1.0)

Como `DB_NAME`, `DB_VERSION = 1`, `STORE_NAME = 'state'`, `STATE_KEY = 'app_data'` e `LS_FALLBACK_KEY = 'boldup_cifras_state_v010'` são preservados e todos os novos campos são apenas propriedades adicionais:

1. **Compatibilidade de dados no rollback**:
   - A V0.1.0 lê `songs`, `repertoires` e `settings` diretamente de `app_data` e ignora propriedades adicionais sem erros.
   - Músicas ativas, favoritos, repertórios e preferências base continuam acessíveis.
   - **Ressalva documentada**: itens movidos para a **Lixeira** (`trash`) da V0.2.0 ficam fora da lista ativa `songs` enquanto estiverem na lixeira; caso faça rollback antes de restaurá-los, eles permanecem preservados em `app_data.trash` (não são apagados), porém só voltarão a ficar visíveis na V0.2.0 ou via backup JSON.
2. **Procedimento de rollback no GitHub Pages**:
   - **Opção A (via Git — recomendada)**:
     ```bash
     git checkout main
     git reset --hard v0.1.0
     git push --force-with-lease origin main
     ```
     *(Ou criar um commit de revert sobre o merge da V0.2.0 em `main`, preservando histórico linear).*
   - **Opção B (via Backup ZIP)**:
     Restaurar os 16 arquivos originais de `boldup-cifras-v0.1.0-backup.zip` na branch `main` e publicar.
3. **Recuperação pelo usuário**:
   - Antes de atualizar ou reverter, recomenda-se exportar um backup JSON em **Ajustes → Exportar backup completo**.
