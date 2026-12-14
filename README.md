# BoldUp Cifras — V0.2.0

Aplicativo Web Progressivo (**PWA**) pessoal, mobile-first, 100% gratuito, sem propagandas, sem rastreamento e com funcionamento completo **offline** para organização de cifras, ensaios, cultos e apresentações ao vivo.

- **Endereço de produção (GitHub Pages):** https://theusrock97-art.github.io/boldup-cifras/
- **Identidade visual:** Preto, Branco e Vermelho BoldUp (Modo Escuro padrão + Modo Claro)
- **Tecnologia:** HTML5, CSS3 e JavaScript ES Modules puros (zero dependências externas em runtime, zero servidor remoto)

---

## Principais Funcionalidades (V0.2.0)

### Biblioteca & Organização
- Cadastro, edição, **duplicação** e **exclusão segura para Lixeira** (com restauração de favoritos e vínculos de repertórios).
- **Importação inteligente** de texto copiado da web, arquivos `.txt` e **ChordPro** (`.cho`/`.chordpro`), com limpeza segura de ruídos de interface, preservação de alinhamento/tablaturas e prévia editável.
- **Detecção de duplicidades** (normalização de maiúsculas, acentos e espaços) com opções de abrir existente, substituir com confirmação ou salvar como versão alternativa.
- **Filtros avançados**: busca textual, favoritas, **recentes (histórico local)**, gênero e **tonalidade** (maior, menor, tom original ou preferido, com equivalência enarmônica `C# = Db`).
- **Backup JSON datado** (`boldup-cifras-backup-AAAA-MM-DD-HHMMSS.json`) com mesclagem ou substituição segura e compatibilidade integral com backups da V0.1.0.

### Execução & Apresentação
- **Transposição + Capotraste (0–12)** com exibição de tom original, tom sonoro e tonalidade executada, sem dupla transposição.
- **Tom preferido** e **velocidade de rolagem** salvos individualmente por música.
- Reconhecimento e renderização interativa de acordes em linhas inline como `[Intro] Am7 G F Dm E`, `[Solo]`, `[Ponte]` e `[Final]`.
- **Três modos de visualização**: Cifra completa, Somente acordes e Somente letra.
- **Anotações pessoais** independentes da cifra e links opcionais de referência no YouTube (uso externo, requer internet).
- **Modo Culto / Apresentação** sem distrações com Wake Lock, controles ocultáveis, navegação de repertório, metrônomo rápido e suporte a retrato/paisagem.

### Central de Ferramentas Musicais
- **Afinador cromático e de violão (Web Audio API + YIN)**: local, calibração A4 (padrão 440 Hz), 8 afinações (Padrão, Drop D, ½ tom abaixo, 1 tom abaixo, DADGAD, Open D, Open G e Personalizada), trava manual de cordas e liberação imediata do microfone ao sair.
- **Metrônomo de alta precisão**: 30–300 BPM, Tap Tempo, compassos `2/4`, `3/4`, `4/4`, `6/8`, subdivisões `1x`–`4x`, volume, acento no 1º tempo e modo visual silencioso.
- **Diagramas de acordes** diferenciados entre afinação padrão e afinações alternativas.
- **Escalas (7) e Campos Harmônicos (Maior e Menor Natural)** com graus, intervalos, funções harmônicas e braço do violão em SVG.
- **Batidas e padrões rítmicos** personalizáveis (`↓`, `↑`, `✕`, `·`) associáveis às músicas.

### Exportação, Compartilhamento & Personalização
- **PDF Personalizado BoldUp (A4, offline)**: retrato/paisagem, 1–2 colunas, cor dos acordes, diagramas, anotações, BPM, batida, tablaturas e capotraste.
- **Compartilhamento**: texto simples, `.txt`, `.cho` (ChordPro), PDF e Web Share API com anotações pessoais opt-in.
- **Personalização visual** (cor dos acordes, cor da letra, fonte, espaçamento de linhas e seções, modo claro/escuro e restauração do padrão BoldUp).

---

## Estrutura do Repositório

```text
.
├── index.html
├── manifest.webmanifest
├── sw.js
├── .nojekyll
├── css/styles.css
├── icons/
├── js/
│   ├── app.js          # Orquestração da UI, navegação, modais e SW
│   ├── audio.js        # Afinador YIN (Web Audio API), 8 afinações e Metrônomo
│   ├── chords.js       # Diagramas SVG (padrão + afinações alternativas)
│   ├── export.js       # Gerador de PDF A4 BoldUp offline e compartilhamento
│   ├── icons.js        # Biblioteca de ícones SVG inline
│   ├── music.js        # Parser, transposição, capotraste, importação e duplicidade
│   ├── rhythms.js      # Padrões rítmicos e batidas
│   ├── seed.js         # Exemplos originais e domínio público
│   ├── storage.js      # IndexedDB v1, migração V0.1.0->V0.2.0, lixeira, histórico e backup
│   ├── theory.js       # Escalas, campos harmônicos e braço SVG
│   └── tools-ui.js     # Interface da aba Ferramentas Musicais
├── docs/
│   ├── MIGRATION_AND_ROLLBACK.md
│   └── TECHNICAL_V0.2.0.md
├── tests/              # Suíte automatizada (Node built-in test runner, zero deps)
├── CHANGELOG.md
└── README.md
```

---

## Execução Local e Testes

```bash
# Executar suíte completa de testes automatizados (Node.js >= 20)
node --test tests/*.test.mjs

# Servir localmente para prévia
python3 -m http.server 8765 --bind 127.0.0.1
```

## Privacidade e Segurança

- Todos os dados residem exclusivamente no dispositivo do usuário (IndexedDB + fallback `localStorage`).
- Nenhum áudio do afinador é gravado, salvo ou transmitido.
- Nenhuma telemetria, analytics, conta de usuário ou serviço pago é utilizado.
