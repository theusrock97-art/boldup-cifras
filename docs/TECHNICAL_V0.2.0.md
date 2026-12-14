# Documentação Técnica — BoldUp Cifras V0.2.0

## 1. Arquitetura Modular (ES Modules puros, Offline-First)

Para evoluir a V0.1.0 sem quebrar compatibilidade nem sobrecarregar `js/app.js`, as novas capacidades foram isoladas em módulos coesos sem dependências externas:

| Módulo | Responsabilidade |
|---|---|
| `js/storage.js` | Persistência IndexedDB (`boldup_cifras_db` v1 / `state` / `app_data`) + `localStorage`, migração aditiva idempotente (`migrateAppData`), lixeira (`moveSongToTrash`, `restoreSongFromTrash`), histórico local e backup JSON datado (`AAAA-MM-DD-HHMMSS`) retrocompatível com V0.1.0. |
| `js/music.js` | Parser de acordes e linhas mistas (`parseSectionWithChordsLine` para `[Intro] Am7 G F Dm E`, `[Solo]`, `[Ponte]`, `[Final]`), preservação de tablaturas (`isTabLine`), matemática de capotraste sem dupla transposição (`computeCapoState`), limpeza inteligente na importação (`smartImportCifra`), detecção normalizada de duplicidades (`findDuplicateSongs`), equivalência enarmônica (`keysAreEquivalent`) e filtro visual (`transformContentForViewMode`). |
| `js/audio.js` | Afinador local com algoritmo **YIN** (`detectPitchYIN`), conversão frequência→nota/cents (`frequencyToPitchInfo`), catálogo de 8 afinações (`TUNING_PRESETS`), gestão rigorosa de microfone (`ChromaticTuner`) e metrônomo com agendamento lookahead Web Audio (`PrecisionMetronome` + `TapTempoTracker`). |
| `js/chords.js` | Biblioteca padrão (53 acordes) + biblioteca diferenciada para afinações alternativas (`ALTERNATE_CHORD_LIBRARIES` e `lookupChordForTuning`), garantindo que fôrmas da afinação padrão nunca sejam apresentadas como válidas para afinações incompatíveis. |
| `js/theory.js` | 7 escalas musicais, 2 campos harmônicos (tríades, tétrades, graus, intervalos e funções harmônicas) e gerador de braço do violão em SVG (`renderScaleFretboardSVG`). |
| `js/rhythms.js` | Padrões rítmicos (`D`, `U`, `X`, `-`), exemplos didáticos originais, editor interativo e faixa compacta de execução. |
| `js/export.js` | Gerador local/offline de folha A4 PDF BoldUp (`buildBoldUpPdfHtml`, `triggerLocalPdfPrint`) com proteção contra quebras de par acorde+letra (`break-inside: avoid`) e utilitários de compartilhamento (`shareContent`, `buildPlainTextShare`, `buildChordProShare`) com anotações estritamente opt-in. |
| `js/tools-ui.js` | Renderização da aba **Ferramentas Musicais** (Afinador, Metrônomo, Acordes, Escalas, Campos Harmônicos e Batidas). |
| `js/app.js` | Orquestração da interface, delegação de eventos, modais, Modo Apresentação, personalização via variáveis CSS e atualização segura do Service Worker. |

## 2. Matemática Musical do Capotraste (Sem Dupla Transposição)

Dada uma cifra escrita no tom original $K_0$, com deslocamento sonoro desejado $\Delta \in [0, 11]$ e capotraste na casa $c \in [0, 12]$:

- **Tonalidade Sonora**: $K_{\text{son}} = (K_0 + \Delta) \bmod 12$
- **Passo único de renderização das fôrmas**: $s = (\Delta - c) \bmod 12$
- **Tonalidade das Fôrmas Executadas**: $K_{\text{exec}} = (K_0 + s) \bmod 12$

A função `transposeContent` aplica **somente** $s$ sobre o conteúdo original imutável `song.content`, eliminando qualquer possibilidade de dupla transposição ao alternar o capotraste ou o tom preferido.

## 3. Detecção de Frequência (Algoritmo YIN) e Segurança do Microfone

- **RMS Gate**: quadros com amplitude RMS $< 0.012$ são descartados imediatamente (silêncio/ruído ambiente).
- **CMNDF**: função de diferença normalizada acumulada com limiar absoluto $0.15$ e interpolação parabólica para precisão sub-amostra entre $55\text{ Hz}$ e $1200\text{ Hz}$.
- **Estabilização**: filtro de mediana móvel de 5 quadros e limiar de dispersão ($< 4\%$) para evitar oscilações bruscas na agulha.
- **Privacidade e Hardware**: `getUserMedia` só é chamado sob ação explícita do usuário; `stopTunerSafely()` encerra todos os `MediaStreamTrack`s imediatamente ao clicar em parar, trocar de aba/ferramenta, abrir uma cifra ou em eventos `visibilitychange`/`pagehide`.

## 4. Agendamento do Metrônomo

- Utiliza **lookahead scheduler** sobre o relógio de hardware `AudioContext.currentTime` (`scheduleAheadTime = 120ms`, intervalo de verificação `25ms`), minimizando jitter de temporizadores JS.
- Síntese local leve via oscilador triangular curto (`45ms`) com acento diferenciado no tempo 1 (`1280 Hz` vs `880 Hz` vs `620 Hz` para subdivisões).
- No modo visual silencioso, utiliza agendamento leve sem criar áudio, cancelando todos os timers pendentes em `stop()`.

## 5. Exportação PDF Offline BoldUp

- Em vez de depender de bibliotecas externas pesadas ou serviços online, gera um documento HTML A4 autossuficiente com `@page { size: A4 portrait|landscape; margin: 12mm 13mm; }`, `column-count: 1|2` e blocos `.pdf-pair { break-inside: avoid; }`.
- Renderiza prévia interativa via `iframe[srcdoc]` e dispara impressão nativa do sistema (no Android Chrome: *Imprimir → Salvar como PDF*), oferecendo também download da folha HTML como contingência.

## 6. Atualização Segura do PWA (`sw.js`)

- Cache versionado `boldup-cifras-v0.2.0-r1` contendo todos os 20 arquivos estáticos da V0.2.0.
- Quando há um Service Worker anterior controlando a página (ex: usuário atualizando da V0.1.0), o novo SW aguarda em estado `waiting` e exibe um banner discreto no topo (**"Nova versão disponível — Atualizar"**).
- O recarregamento é bloqueado enquanto `state.isEditingSong` ou `state.stageMode` estiverem ativos.
- O evento `activate` remove exclusivamente caches de versões anteriores (`key !== CACHE_NAME`), sem tocar em IndexedDB ou `localStorage`.
