<div align="center">

[English](README.md) · **Português (Brasil)**

<img src="assets/icon.png" width="112" alt="O ícone do KanaType: o katakana ka sobre um sol vermelho">

# KanaType

**Aprenda e pratique kana e kanji do JLPT em japonês, um caractere de cada vez.**

Um app limpo e focado em **Hiragana**, **Katakana** e **kanji alinhados ao JLPT**, com seus próprios textos e cartões.<br>
Disponível para **Windows**, **Linux** e **Android**, em **inglês** e **português do Brasil**.

[![Última versão](https://img.shields.io/github/v/release/Rodrigo-Matuz/kanatype?style=flat-square&color=2ea44f)](https://github.com/Rodrigo-Matuz/kanatype/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Rodrigo-Matuz/kanatype/total?style=flat-square&color=blue)](https://github.com/Rodrigo-Matuz/kanatype/releases)
[![Licença: MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-yellow?style=flat-square)](#licença)
![Plataformas](https://img.shields.io/badge/Windows%20%7C%20Linux%20%7C%20Android-lightgrey?style=flat-square)
![Idiomas](https://img.shields.io/badge/EN%20%7C%20PT--BR-informational?style=flat-square)

[**Baixar**](#instalação) ·
[**Recursos**](#recursos) ·
[**Ajude a traduzir**](#ajude-a-traduzir) ·
[**Roteiro**](#roteiro) ·
[**Apoie**](#apoie-o-projeto)

</div>

Feito com **Tauri 2**. A prática, seus textos e cartões e seu progresso funcionam offline e ficam no seu dispositivo: sem contas, sem análises e sem rastreamento. O status opcional no Discord (só no desktop, desligado até você ligar nas Configurações) mostra aos seus contatos do Discord que você está praticando, e nunca compartilha caracteres, respostas, textos ou pontuações.

---

## Pré-visualização

<p align="center">
  <img src="assets/screenshots/desktop-practice-paired-light.png" width="49%" alt="Prática de kana em pares no app para computador: cada hiragana ao lado do seu katakana, tema claro">
  <img src="assets/screenshots/desktop-cards-dark.png" width="49%" alt="Revisão dos seus próprios cartões: uma palavra em katakana respondida corretamente, tema escuro">
</p>
<p align="center">
  <img src="assets/screenshots/desktop-reference-light.png" width="49%" alt="Referência de caracteres com a tabela de kana organizada por consoante, tema claro">
  <img src="assets/screenshots/desktop-settings-dark.png" width="49%" alt="Configurações, agrupadas em Geral, Prática, Seus dados, Assistentes de IA, App para computador e Sobre, tema escuro">
</p>
<p align="center">
  <img src="assets/screenshots/desktop-text-light.png" width="49%" alt="Digitando um dos seus próprios textos, com a parte digitada marcada, tema claro">
  <img src="assets/screenshots/desktop-results-dark.png" width="49%" alt="Resultados: sequência diária, tempo praticado, respostas, digitações de texto, revisões de cartões e um calendário de prática, tema escuro">
</p>
<p align="center">
  <img src="assets/screenshots/mobile-practice-dark.png" width="24%" alt="Prática de digitação de hiragana no celular, tema escuro">
  <img src="assets/screenshots/mobile-choice-pt-light.png" width="24%" alt="Múltipla escolha de kanji em português no celular, tema claro">
  <img src="assets/screenshots/mobile-cards-light.png" width="24%" alt="Revisão dos seus próprios cartões no celular, tema claro">
  <img src="assets/screenshots/mobile-results-dark.png" width="24%" alt="Resultados no celular, tema escuro">
</p>

---

## Download

| Plataforma | Arquivo | Atualizações |
| --- | --- | --- |
| **Windows** | `*-setup.exe` (64 bits) | Dentro do app |
| **Linux** (x86_64) | AppImage | Dentro do app |
| **Linux** (x86_64) | `.deb`, `.rpm` | Aviso quando sai uma nova versão |
| **NixOS** | [Flake / Home Manager](#nixos--home-manager-x86_64-linux) | Aviso quando sai uma nova versão |
| **Android** (7.0 ou mais novo, ARM de 64 bits) | `*_arm64.apk` | Dentro do app |

<p align="center">
  <a href="https://github.com/Rodrigo-Matuz/kanatype/releases/latest">
    <img src="https://img.shields.io/badge/Download-%C3%9Altima%20vers%C3%A3o-2ea44f?style=for-the-badge&logo=github&logoColor=white" alt="Baixar a última versão">
  </a>
</p>

Os passos detalhados estão em [Instalação](#instalação).

---

## Recursos

### Prática

- **Kana e kanji**: Pratique Hiragana, Katakana e Kanji, separados ou combinados; um toque em **Todos** seleciona todos os sistemas de escrita
- **Kana em pares**: Com Hiragana e Katakana ligados, escolha **Em pares** para ver cada hiragana ao lado do seu katakana e responder com a leitura em comum. Um par correto conta para os dois sistemas
- **Dois modos de resposta**: **Digitar** a leitura em romaji de um kana, ou **Escolher** em uma grade 2×2 ou 3×3. Dicas, pulos, contagens e sequências funcionam nos dois
- **Prática adaptativa**: Um pequeno algoritmo anota os caracteres que você erra ou confunde, faz com que voltem com mais frequência até fixarem (a opção **Agressivo** traz um erro de volta quase na hora, até você acertar de primeira) e oferece opções parecidas no modo de escolha. Funciona em silêncio, ao fundo; só uma resposta digitada certa de primeira conta como conhecer de verdade um caractere
- **Respostas de kanji**: Para kanji, um menu **Resposta do kanji** escolhe o que é perguntado: o significado, ou a leitura em romaji, hiragana ou katakana. Funciona igual ao digitar e nas grades 2×2 e 3×3, e leituras não precisam de tradução, então todos os kanji de um nível ficam disponíveis também em português
- **Níveis do JLPT**: Pratique kanji de N5 a N1, um nível por vez (**Somente N3**) ou de forma cumulativa (**Até N3** = N5 + N4 + N3)
- **Medir velocidade**: Ative quando quiser se concentrar, e o que você responde devagar em comparação com o seu próprio tempo habitual volta mais vezes. Vem desligado cada vez que o app abre, e desliga após um minuto sem resposta
- **Tamanho do texto**: Diminua ou aumente o caractere da prática, um cartão ou o trecho digitado com **A−** e **A+**

### Referência e seu próprio conteúdo

- **Referência de caracteres**: Todos os 2.211 kanji mais os kana, com busca por caractere, leitura, significado ou nível N. Toque em um bloco para copiar o caractere ou, com uma opção nas Configurações, também o nível, as leituras e os significados
- **Digite seu próprio texto**: Cole um texto ou importe arquivos `.txt` (UTF-8, UTF-16, Shift_JIS e EUC-JP são reconhecidos) e digite-o de volta uma passagem por vez, com qualquer método de entrada de japonês. Você vê caracteres por minuto, acertos de primeira e os caracteres que mais erra. Uma caixa de busca acha um texto pelo título ou por palavras dentro dele. Há três textos de exemplo para experimentar (só hiragana, só katakana e kanji com kana). Você também pode pedir um texto a uma IA: diga o assunto, escolha o tamanho e quais caracteres ela pode usar (hiragana, katakana, kanji, em qualquer mistura), copie o pedido pronto e cole a resposta de volta
- **Seus próprios cartões**: Crie cartões com uma pergunta e uma resposta, organize-os em pastas, importe-os de um arquivo ou de uma lista colada e revise digitando a resposta ou dizendo se você lembra. A forma como você responde decide quando o cartão volta; não há botão de fácil ou difícil. Você também pode descrever os cartões que quer, copiar um pedido pronto, colar em qualquer assistente de IA e colar a resposta dele de volta. Os 65 cartões de exemplo vêm em inglês ou português. Uma busca na aba **Edição** acha cartões pela pergunta, pela resposta ou pela pasta, e os filtra por etiqueta

### Progresso e privacidade

- **Resultados**: Uma página que mostra só o que foi medido: tempo praticado, precisão, um calendário de prática, resultados por sistema de escrita e modo, velocidade de resposta, seus caracteres mais difíceis, digitações de texto e revisões de cartões, em quatro abas. Números com poucas respostas são marcados em vez de chutados. Precisa da opção **Registrar o histórico de prática**
- **Seus dados são seus**: O histórico de prática vem desligado e fica em um banco de dados local no seu dispositivo; a página Privacidade e seus dados lista cada campo, exporta tudo em JSON e apaga. No computador e no Android você também pode escolher uma pasta para backups automáticos (uma cópia a cada 3 dias, mantendo as 5 mais recentes, gravadas só ali e só depois de você escolher); se o Windows proteger a pasta escolhida (Acesso controlado a pastas), o KanaType explica como liberar e verifica de novo. O app só contata o GitHub para verificar atualizações, e você pode desligar isso. Veja o [inventário de privacidade](docs/PRIVACY_INVENTORY.md) (em inglês)

### Integrações (computador)

- **Assistentes de IA (desligado por padrão)**: Deixe um assistente como Claude, Claude Code, Cursor ou Codex listar, adicionar, editar e apagar seus cartões e seus textos, por uma conexão local (MCP). Cada alteração é confirmada no app (a menos que você ative **Sempre permitir alterações**), e seu histórico e seus resultados nunca são expostos. As Configurações trazem uma mensagem curta para colar no seu assistente ou os passos exatos para cada um. Veja o [modelo de ameaças](docs/MCP_THREAT_MODEL.md) (em inglês)
- **Status no Discord (desligado por padrão)**: Mostra que você está usando o KanaType e o tipo de prática, nunca um caractere, resposta, texto ou pontuação; cada parte pode ser ocultada

### Conforto no dia a dia

- **Inglês / português do Brasil**: Em português, as perguntas de significado de kanji aceitam respostas em português, os kana pequenos têm nome em português (`ya pequeno`) e as contagens ficam corretas (`1 cartão`, `3 cartões`). Respostas de significado e buscas ignoram acentos (`ideia` aceita `idéia`)
- **Aparência**: Escolha a sua cor de destaque, as cores de fundo e dos cartões nos modos claro e escuro, e cantos retos, suaves ou redondos. As cores são ajustadas quando preciso para o texto continuar legível
- **Configurações**: Idioma, tema (claro, escuro ou do sistema), aparência, página inicial, movimento, prática adaptativa, verificação de atualizações, privacidade e seus dados, um jeito de escrever para o desenvolvedor (um e-mail que você lê antes de ser enviado), links do projeto e, no computador, botões da janela, zoom, dicas de teclado e as opções do Discord e dos assistentes de IA, cada uma com uma explicação curta
- **Movimento**: O app anima com a biblioteca [Motion](https://motion.dev): páginas e janelas entrando, a resposta tremendo ou saltando, um cursor que desliza pelo texto que você digita, uma troca suave entre claro e escuro, os cartões da página Apresentação entrando pelo lado em que estão, e mais. As Configurações têm três níveis: **Sem movimento**, **Movimento reduzido** (só o principal, e só com esmaecimento) e **Movimento completo**. Até você escolher, segue a configuração de movimento reduzido do seu sistema
- **Atualizações no app**: O instalador do Windows, o AppImage e o app Android se atualizam sozinhos; as outras instalações recebem um aviso
- **Computador**: Layout em duas colunas em janelas largas (o enunciado à esquerda, a resposta à direita), cinco níveis de zoom (Ctrl e + / −, Ctrl+0 para voltar), segure **Tab** para espiar a dica sem sair do campo, **Shift+Enter** para pular e dicas rotativas no rodapé
- **Celular**: Alvos de toque grandes, cabeçalho em uma linha, e o teclado só abre quando você toca no campo de resposta e depois continua aberto entre as perguntas. No Android o app gira com o celular: na horizontal, o enunciado fica à esquerda e a resposta à direita, também acima do teclado

---

## Tecnologias

| Camada | O que usa |
| --- | --- |
| **Casca do app** | [Tauri 2](https://tauri.app/) com um backend Rust enxuto (estado da janela, detecção do tipo de instalação, atualizador, a conexão local com assistentes e o status no Discord) e pequenos plugins Kotlin no Android (instalador de APK, barras do sistema) |
| **Interface** | React 19 + TypeScript + Vite + Tailwind CSS |
| **Armazenamento** | Um banco SQLite local (`tauri-plugin-sql`) para textos, cartões e o histórico de prática opcional, com migrações versionadas; a versão no navegador os mantém só na memória |
| **Lógica** | Módulos TypeScript puros e reproduzíveis (com semente) para conferir respostas, o modelo adaptativo e as opções de múltipla escolha, compartilhados por todas as plataformas e cobertos por `bun test` |
| **Ferramentas** | Bun, Biome, GitHub Actions (verificações, builds de release assinados, atualizações mensais do dicionário) |

---

## Instalação

### Windows e Linux

Vá à página de [Releases](https://github.com/Rodrigo-Matuz/kanatype/releases/) para baixar o Windows (`*-setup.exe`) e o Linux x86_64 (`.deb`, `.rpm`, AppImage). Para outras plataformas, compile a partir do código-fonte.

O instalador do Windows e o AppImage se atualizam sozinhos de dentro do app. As instalações `.deb`/`.rpm` e Nix mostram um aviso quando sai uma nova versão.

> [!NOTE]
> **"O Windows protegeu seu computador".** O Windows SmartScreen mostra isso para apps novos que não são assinados com um certificado pago. Clique em **Mais informações** → **Executar assim mesmo**. As atualizações instaladas de dentro do app não mostram o aviso de novo.

> [!TIP]
> **Atualizações**: quando sai uma nova versão, o app mostra um aviso com **Conferir** e depois **Atualizar**. Você também pode procurar por conta própria em **Configurações** → **Verificar agora**.

### Android

Baixe `KanaType_<versão>_arm64.apk` da [última versão](https://github.com/Rodrigo-Matuz/kanatype/releases/latest) no seu celular e abra o arquivo (Android 7.0 ou mais novo, ARM de 64 bits, o que cobre quase todo celular dos últimos anos). O Android pede uma vez para permitir que o seu navegador instale apps.

> [!NOTE]
> **Aviso do Google Play Protect pedindo para verificar o app.** O Android mostra isso para apps que não vêm do Google Play e que o Google ainda não viu, o que inclui cada nova versão do KanaType por um tempo depois do lançamento. Não quer dizer que algo foi encontrado. Escolha verificar o app e o Google o analisa, ou instale sem verificar.

> [!WARNING]
> **Aviso "App nocivo bloqueado" do Google Play Protect.** Algumas versões novas do KanaType recebem esse rótulo das verificações automáticas do Google, que podem errar com um app pequeno fora do Google Play. O KanaType pede só duas permissões (internet e instalar as próprias atualizações) e o código é público. Se preferir não tocar em **Instalar mesmo assim**, você pode [compilar o app você mesmo](#compilar-a-partir-do-código-fonte) (para Android também são necessários os [pré-requisitos do Tauri para Android](https://tauri.app/start/prerequisites/#android)), ou enviar o APK ao [VirusTotal](https://www.virustotal.com/) e conferir o resultado antes. Uma versão compilada por você é assinada com a sua chave, então não recebe atualizações das versões oficiais (e a atualização dentro do app não funciona nela): para atualizar, compile de novo.

> [!TIP]
> **As atualizações** acontecem dentro do app: quando o aviso aparecer, escolha **Conferir** e depois **Atualizar** (ou procure em **Configurações** → **Verificar agora**). Na primeira vez, o Android pede que você permita que o KanaType instale apps; seu progresso é mantido.

### NixOS / Home Manager (x86_64 Linux)

<details>
<summary>Mostrar as instruções do Nix</summary>

<br>

Adicione a entrada ao seu `flake.nix`:

```nix
inputs.kanatype.url = "github:Rodrigo-Matuz/kanatype";
```

Depois importe e ative o módulo na sua configuração do Home Manager:

```nix
{ inputs, ... }: {
  imports = [ inputs.kanatype.homeManagerModules.default ];
  programs.kanatype.enable = true;
}
```

Para um flake de Home Manager independente, passe `inputs` com
`home-manager.lib.homeManagerConfiguration { extraSpecialArgs = { inherit inputs; }; ... }`.
Para o NixOS com o Home Manager como módulo, use
`home-manager.extraSpecialArgs = { inherit inputs; };`.
Depois aplique sua configuração habitual do Home Manager ou do NixOS. O pacote instala
`kanatype` e um atalho para o menu de aplicativos. Como alternativa, instale só o pacote com
`nix profile install github:Rodrigo-Matuz/kanatype` (não instale das duas formas).

O flake empacota o `.deb` de Linux publicado mais recente, para x86_64. Ele baixa um
artefato de release fixado com hash verificado, não uma compilação da sua cópia local do
código, e é fixado de novo automaticamente a cada release. Para obter uma versão mais nova,
rode `nix flake update kanatype` e recompile (o app mostra esse comando quando há
uma atualização).

</details>

### Compilar a partir do código-fonte

<details>
<summary>Instruções de compilação</summary>

<br>

Exige [Bun](https://bun.sh/), uma [toolchain Rust](https://rustup.rs/) e os [pré-requisitos do Tauri](https://tauri.app/start/prerequisites/) para o seu sistema.

```bash
git clone https://github.com/Rodrigo-Matuz/kanatype.git
cd kanatype
bun install
bun run tauri build
```

O executável e os instaladores gerados ficam em `src-tauri/target/release/`.

</details>

---

## Executar localmente (modo navegador)

<details>
<summary>Iniciar a prévia no navegador</summary>

<br>

Você pode rodar o app no navegador para desenvolver, sem compilar o app de computador:

```bash
bun run dev
```

Depois abra http://localhost:1420. As mudanças na interface recarregam na hora.

Rode as mesmas verificações do CI com:

```bash
bun run check
bun run check:rust
```

O `check` roda o Biome, as verificações de tipos (app e scripts), a das traduções, os testes e o build.
O `check:rust` roda o Clippy e os testes em Rust; rode depois do `check`, porque o build em Rust precisa do `dist/`.

</details>

---

## Permissões e segurança

O KanaType segue o modelo de permissões por capacidades do **Tauri 2** e só pede o que precisa: controles da janela e zoom, abrir links no seu navegador, seu próprio banco de dados e a exportação dele, e a instalação das próprias atualizações. Você pode conferir as permissões em [`src-tauri/capabilities/default.json`](src-tauri/capabilities/default.json) (computador) e [`src-tauri/capabilities/mobile.json`](src-tauri/capabilities/mobile.json) (Android). O app também roda sob uma política de segurança de conteúdo rígida: não carrega nem executa nada de fora dele mesmo. Para relatar uma vulnerabilidade em particular, veja o [SECURITY.md](SECURITY.md) (em inglês).

As atualizações são assinadas, e o app confere a assinatura (e, no Android, o tamanho e o hash SHA-256 do arquivo) antes de instalar. A única requisição de rede do KanaType é a verificação de atualização no GitHub, que não envia nenhum dado de aprendizado e pode ser desligada nas Configurações. O status no Discord e a conexão com assistentes de IA só falam com programas no seu próprio computador, e ambos estão descritos no [inventário de privacidade](docs/PRIVACY_INVENTORY.md) (em inglês). A prática, o dicionário, seus textos e cartões e seu progresso funcionam todos offline.

---

## Personalizando os conjuntos de dados

Você pode modificar com facilidade os conjuntos de caracteres (Hiragana, Katakana e Kanji) para adequá-los ao seu aprendizado.

Para detalhes sobre os conjuntos atuais e como personalizá-los, veja:

→ **[src/data/README.md](src/data/README.md)** (em inglês)

Esse documento explica os caracteres pequenos, as combinações de yōon, as decisões de projeto e como adicionar ou remover caracteres.

### Currículo de kanji alinhado ao JLPT

Há um corpus de estudo de kanji **não oficial**, gerado e offline, em `src/data/jlpt/curriculum.json`. Suas 2.211 entradas se dividem assim:

| Nível | N5 | N4 | N3 | N2 | N1 |
| --- | :---: | :---: | :---: | :---: | :---: |
| **Kanji** | 79 | 166 | 367 | 367 | 1.232 |

Regenere-o a partir das fontes embutidas e fixadas com `bun scripts/generate-jlpt.ts`. Veja as [fontes de dados, checksums, transformações e atribuições](docs/DATA_SOURCES.md) e o [plano de implementação](docs/JLPT_PLAN.md) (ambos em inglês).

O modo em inglês cobre as 2.211 entradas. O modo em português oferece perguntas de significado para as 1.929 entradas que têm glosas em português no KANJIDIC2 (todas as de N5 a N2 e 950 de N1); as outras 282 continuam disponíveis para consulta na referência, com um rótulo de "sem tradução", e não viram perguntas de prática só em inglês. As perguntas de kana são iguais nos dois idiomas. Respostas de significado e buscas ignoram acentos (então `ideia` aceita `idéia`), enquanto o romaji de um kana continua estrito (a leitura de um kanji também é aceita nas grafias usuais, como `shi` ou `si`, `kyou` ou `kyō`). Esses conjuntos **não** ensinam a leitura de cada caractere em contexto.

> [!IMPORTANT]
> Desde a revisão de 2010, o JLPT [não publica mais listas dos kanji, do vocabulário e da gramática que cobra](https://www.jlpt.jp/e/faq/index.html) (veja "Why is Test Content Specifications no longer available"). Esses níveis são agrupamentos aproximados para estudo, não requisitos da prova nem uma medida de preparo.

Os dados do dicionário são mantidos em dia: uma tarefa mensal do GitHub Actions roda `bun run update:kanjidic`, que baixa o KANJIDIC2 mais recente, valida, regenera os dados do app e abre um pull request para revisão.

### Ajude a traduzir

Você não precisa saber programar para ajudar. A maior parte do trabalho de tradução é editar texto entre aspas. Se algo abaixo ficar confuso, [abra uma issue](https://github.com/Rodrigo-Matuz/kanatype/issues) com as suas traduções coladas nela, e eu coloco tudo no lugar para você. O mesmo guia fica junto dos arquivos, em [`src/i18n/locales/README.md`](src/i18n/locales/README.md) (em inglês).

<details>
<summary><strong>Corrigir ou melhorar uma tradução existente</strong></summary>

<br>

Todo o texto que você vê no app fica em dois arquivos:

- [`src/i18n/locales/en.json`](src/i18n/locales/en.json) — inglês
- [`src/i18n/locales/pt-BR.json`](src/i18n/locales/pt-BR.json) — português (Brasil)

Cada linha tem uma **chave** (à esquerda, nunca mude) e o **texto** (à direita, traduza este):

```json
"practice.title": "Learn one character at a time.",
```

vira, em `pt-BR.json`:

```json
"practice.title": "Aprenda um caractere de cada vez.",
```

As palavras entre chaves são preenchidas pelo app, então mantenha-as exatamente como estão, só movendo-as para onde couberem na sua frase:

```json
"practice.coverage.exact": "N{level} only",      // inglês
"practice.coverage.exact": "Somente N{level}",   // português: {level} mantido
```

(As notas com `// …` acima são só explicações; não as coloque no arquivo.)

</details>

<details>
<summary><strong>Adicionar um idioma novo (exemplo: espanhol)</strong></summary>

<br>

Adicionar um idioma é adicionar arquivos, sem código. O app os encontra sozinho. Use o código do seu idioma nos nomes dos arquivos, por exemplo `es` para espanhol, `fr` para francês, `de` para alemão ou `es-MX` para uma variante regional. O exemplo usa `es`.

**1. Copie o arquivo em inglês e traduza.**
Copie `src/i18n/locales/en.json` para **`src/i18n/locales/es.json`** e traduza cada texto do lado direito (veja "Corrigir ou melhorar" acima). Mantenha todas as chaves, mesmo que um texto continue igual. Traduza também o nome do seu idioma; é o que o seletor de idioma mostra:

```json
"app.language.name": "Español",
```

**2. Significados dos kanji (opcional, mas necessário para praticar kanji no seu idioma).**
O texto da interface e os *significados* dos kanji são separados. Os significados em português ficam em [`src/data/jlpt/pt-meanings.json`](src/data/jlpt/pt-meanings.json). Para o seu idioma, crie um arquivo com o nome dele, por exemplo **`src/data/jlpt/es-meanings.json`**, no mesmo formato: cada kanji, depois seus significados, do mais comum ao menos comum.

```json
{
	"日": ["día", "sol", "Japón"],
	"人": ["persona"],
	"大": ["grande"]
}
```

- Você não precisa cobrir todos os kanji. Kanji sem significado no seu idioma simplesmente não são perguntados nele.
- Use só significados de que tenha certeza, ou de uma fonte cuja licença permita, e cite a fonte no seu pull request. O KANJIDIC2, de onde vêm os significados em português, também tem significados em espanhol e francês; é só pedir que eu os gero para você.
- Um arquivo de significados nomeado só com o idioma base (`es-meanings.json`) também vale para as variantes regionais (`es-MX`).

Enquanto não existir um arquivo de significados, a prática de kana e a interface inteira continuam funcionando no seu idioma.

**3. Confira o seu trabalho (se você puder rodar comandos).**

```sh
bun install
bun run check:translations   # registra seu idioma e confere cada chave e {placeholder}
bun test
bun run dev                   # abra o app e escolha seu idioma
```

O `bun run dev` também detecta arquivos de idioma novos enquanto roda. Se você não puder rodar esses comandos, é só abrir o pull request; as verificações automáticas os rodam e eu ajudo com o que falhar.

<sub>Para desenvolvedores: `scripts/locales.ts` varre `src/i18n/locales/*.json` e `src/data/jlpt/*-meanings.json` e escreve `src/i18n/locales.generated.ts` (faça o commit dele). `bun run dev`, `bun run build` e `bun run check:translations` o atualizam, e um teste falha se ele estiver desatualizado.</sub>

</details>

As respostas em romaji (como `ka` ou `shi`) não são traduzidas: são iguais em todos os idiomas.

---

## Roteiro

- [x] **Atualizações no app**: computador (Windows NSIS, Linux AppImage) e APK do Android, com avisos de atualização para instalações `.deb`, `.rpm` e Nix. Veja o [plano](docs/IN_APP_UPDATER_PLAN.md) (em inglês).
- [x] **Android** (1.5.0): um APK nas Releases do GitHub para celulares ARM de 64 bits (`arm64-v8a`), com atualizações no app.
- [x] **Página de configurações** (1.6.0): idioma, tema, versão e atualizações, botões da janela.
- [x] **2.0**: seus próprios textos e cartões, Resultados, histórico de prática opcional, status no Discord e conexão com assistentes de IA.
- [x] **2.3**: movimento com três níveis, backup automático em uma pasta que você escolhe, restauração de um backup e uma opção de prática adaptativa agressiva.
- [x] **2.4**: suas próprias cores e cantos, medição de velocidade, tamanho de texto ajustável, busca de cartões e uma nova fonte.
- [ ] **Prática de desenho**: planejada para uma versão 2.x futura.
- [ ] **Editor de conjuntos de dados no app**: modificar caracteres, adicionar entradas personalizadas etc.
- [ ] **Mais plataformas sob demanda**: outras versões do Android (celulares antigos de 32 bits, dispositivos x86), Google Play e iOS só serão feitos se houver demanda. Se você usaria alguma delas, ou pode ajudar a compilar ou testar, [abra uma issue](https://github.com/Rodrigo-Matuz/kanatype/issues) para eu saber que há interesse.

---

## Contribuindo

Contribuições são bem-vindas! Fique à vontade para [abrir issues](https://github.com/Rodrigo-Matuz/kanatype/issues) ou enviar pull requests para:

- Novos recursos
- Perguntas contextuais, revisadas editorialmente, de leitura e vocabulário de kanji
- Correção de bugs
- Melhorias de UI/UX
- Traduções (veja [Ajude a traduzir](#ajude-a-traduzir))

Veja o [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês) para configuração, verificações e convenções, e o [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (em inglês) para ver como o código se encaixa.

---

## Créditos

O KanaType se apoia em dados que outras pessoas generosamente compartilharam:

| Dados | Fonte |
| --- | --- |
| **Leituras e significados dos kanji** | [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project), de **Jim Breen** e do [Electronic Dictionary Research and Development Group (EDRDG)](https://www.edrdg.org/), usado sob a [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ([licença](https://www.edrdg.org/edrdg/licence.html)) |
| **Significados dos kanji em português** | Contribuídos ao KANJIDIC por **Markus Pristovsek** e **Wladimir Carvalho**. É por causa deles que o KanaType consegue ensinar kanji em português |
| **Listas de níveis do JLPT** | [Tanos JLPT resources](http://www.tanos.co.uk/jlpt/), compiladas em uma tabela de níveis pelo [KanjiAPI](https://github.com/onlyskin/kanjiapi.dev) |
| **Kanji parecidos** | [similar-kanji](https://github.com/siikamiika/similar-kanji), de **siikamiika** (MIT), usado nas opções de múltipla escolha |
| **Fonte do app** | [Noto Sans JP](https://fonts.google.com/noto/specimen/Noto+Sans+JP) (letras latinas), [SIL Open Font License](public/licences/NotoSansJP-OFL.txt) |

Obrigado a todos. A fonte completa, os checksums e os detalhes de licença estão em [Fontes de dados](docs/DATA_SOURCES.md) (em inglês); nenhuma das partes de origem endossa o KanaType.

---

## Apoie o projeto

Se você acha o **KanaType** útil e quer apoiar o desenvolvimento, considere me apoiar no Ko-fi. Qualquer valor é muito bem-vindo!

<p align="center">
  <a href="https://ko-fi.com/matuz">
    <img src="https://img.shields.io/badge/Me%20apoie%20no-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Me apoie no Ko-fi">
  </a>
</p>

---

## Sobre

Uma ferramenta simples e eficaz para ajudar você a aprender os caracteres japoneses, um de cada vez.

<div align="center">

Feito com ❤️ por [Rodrigo Matuz](https://matuz.me)

</div>

---

## Licença

[MIT](LICENSE) para o código do aplicativo. Os metadados de currículo derivados do KANJIDIC2 incluídos são adaptados sob a [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), com atribuição própria à fonte original e créditos às listas de níveis do Tanos/KanjiAPI em [Fontes de dados](docs/DATA_SOURCES.md). A licença MIT do código não cobre esses metadados adaptados.
