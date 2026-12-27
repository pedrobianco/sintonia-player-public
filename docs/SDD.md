# SDD: Sintonia, canais, filmes e séries por lista na TV Samsung

**Estado:** versão 1.3.0, em uso numa TV de 2017 (Tizen 3.0). Canais, reconexão após queda de internet e instalação foram conferidos na TV; os demais itens, com testes automáticos, servidor e player simulados.
**[PROVAR]** marca o que depende do comportamento da TV e tem um plano B automático ([seção 16](#adaptação-automática)). Reprodução só conta como aceita na TV real.

Índice: [1 Objetivo](#1-objetivo) · [2 Escopo](#2-escopo) · [3 Ambiente](#3-ambiente) · [4 Requisitos](#4-requisitos-funcionais) · [5 Qualidade](#5-requisitos-não-funcionais) · [6 Arquitetura](#6-arquitetura) · [7 Dados](#7-dados) · [8 Leitura da lista](#8-leitura-da-lista) · [9 Reprodução](#9-reprodução) · [10 Telas](#10-telas) · [11 Controle](#11-controle-remoto) · [12 Erros](#12-erros) · [13 Segurança](#13-segurança-e-privacidade) · [14 Pacote](#14-pacote-tizen) · [15 Testes](#15-testes) · [16 Fases](#16-fases-e-estimativa) · [17 Riscos](#17-riscos) · [18 Decisões](#18-decisões-de-arquitetura) · [19 Produto](#19-decisões-de-produto)

## 1. Objetivo

Um player de listas IPTV para a TV: abrir o app, escolher entre Canais, Filmes e Séries e assistir, só com o controle. O conteúdo vem do endereço da lista, informado uma vez. **Prioridade: ele se recupera sozinho quando trava.**

**Deu certo se:**
- depois do primeiro cadastro, o app abre direto no início, sem digitar nada;
- quem nunca usou o app encontra tudo sem explicação;
- um travamento se resolve sem fechar o app nem reiniciar a TV;
- o app continua rápido depois de horas aberto;
- todo erro diz o que houve e o que fazer.

## 2. Escopo

| Recurso | Como funciona |
|---|---|
| Início | Canais, Filmes e Séries |
| Canais | Categorias à esquerda, itens no meio, prévia e guia à direita |
| Filmes e séries | Capas, ficha, temporadas, episódios e semelhantes |
| Favoritos, recentes e busca | Em cada seção, sem a faixa "continuar assistindo" |
| Várias listas | Adicionar, trocar e atualizar |
| Dados da conta | Validade e conexões, com lista Xtream |
| Controle dos pais | Por senha |
| Cadastro | Endereço digitado na TV (ADR-02) ou enviado pelo PC (ADR-12) |

**Fora:** loja da Samsung, outras marcas, celular, gravação, voltar no tempo no canal (catchup), DRM, cobrança, contornar bloqueios.

## 3. Ambiente

| Item | Valor |
|---|---|
| TV de destino | Samsung de 2017, Tizen 3.0, Chromium 47 |
| Mínimo aceito | 2017, Tizen 3.0, Chromium 47. TVs de 2016 ou antes não servem |
| Tecnologia | App web Tizen: HTML, CSS e JavaScript puros, sem framework nem bibliotecas |
| Vídeo | AVPlay |
| Servidor | Nenhum |
| PC | Só para desenvolver e instalar |

**Limite do código:** Chromium 47. Sem variáveis de CSS (`var()`), desestruturação, parâmetro com valor padrão, `NodeList.forEach`, `KeyboardEvent.key` e `getAll`/`getAllKeys` do IndexedDB sem alternativa por cursor. Também sem CSS Grid, `gap`, `aspect-ratio`, `inset`, `?.`, `??`, spread de objeto, `padStart`, `flat`, `finally`, `AbortController` e módulos ES. O `checar-compat.js` confere.

## 4. Requisitos funcionais

A coluna Fase diz quando cada item é entregue (seção [16](#16-fases-e-estimativa)).

| ID | Fase | Requisito | Aceite |
|---|---|---|---|
| RF01 | 1 | Cadastrar lista | Por endereço, ou por servidor, usuário e senha (Xtream). Nome é opcional. Aceita `http` e `https`. Sem esquema, usa `http://` |
| RF02 | 1 | Cadastro sem digitar | Com `lista-inicial.json` no pacote, a primeira abertura já carrega a lista. Sem o arquivo, abre o cadastro |
| RF03 | 2 | Várias listas | Adicionar, editar, trocar, atualizar e remover. Remover pede confirmação e apaga canais e favoritos dela |
| RF04 | 1 | Ler M3U | Todos os casos da seção [8](#8-leitura-da-lista) passam |
| RF05 | 1 | Progresso da carga | Mostra quantos canais, filmes e séries já leu e permite cancelar. A tela não trava |
| RF06 | 1 | Cópia local | Com cópia salva, a lista aparece em até 3 s, mesmo sem internet. Atualiza em segundo plano se tiver mais de 12 h |
| RF07 | 1 | Atualização segura | Download que falha, vem vazio ou incompleto nunca substitui a cópia boa |
| RF08 | 2 | Categorias | "Favoritos", "Recentes" e as da lista, na ordem dela. Em Canais há também "Todos"; em Filmes e Séries não, porque a lista inteira não cabe na memória: a busca cobre isso. Item sem categoria vai para "Outros". Em "Recentes", todo canal aberto (OK, CH+/CH-, número) vai para o topo, sem repetir, e a ordem muda na hora; em tela cheia, a ordem usada pelo CH+/CH- só muda ao voltar para a lista |
| RF09 | 2 | Lista de canais | Número, logo e nome. Com 20.000 canais, a tecla segurada rola sem engasgo |
| RF10 | 2 | Busca | Por palavras do nome, dentro da seção, em qualquer ordem, pelo começo de cada palavra. Acento, maiúscula, hífen, dois-pontos e outros sinais não contam, e "&" vale "e". O nome mais parecido vem primeiro, até 300. Categoria que falhar é tentada de novo e, se falhar outra vez, a tela avisa. A tela inicial tem o botão "Buscar canal", que já abre o teclado. Canais: até 300 ms. Filmes e séries: primeiros resultados em até 1 s |
| RF11 | 2 | Favoritos | Marcar e desmarcar na lista. Sobrevivem a atualização da lista e a troca de senha no endereço |
| RF12 | 3 | Assistir | OK abre em tela cheia. Primeira imagem em até 5 s com o servidor de teste |
| RF13 | 3 | Trocar de canal | CH+/CH− ou cima/baixo. Segurar a tecla percorre os nomes e só abre o último |
| RF14 | 3 | Ir pelo número | Dígitos aparecem na tela; abre 1,5 s após o último ou com OK. Número inexistente avisa e mantém o canal |
| RF15 | 3 | Lista sobre o vídeo | OK durante o vídeo mostra a lista sem parar o canal |
| RF16 | 3 | Faixa de informação | Ao trocar: número, nome, categoria e estado. Some em 4 s |
| RF17 | 3 | Canal anterior | Tecla "canal anterior", ou esquerda no vídeo, alterna entre os dois últimos |
| RF18 | 3 | Reconectar | Queda ou congelamento tenta de novo em 1, 2, 4, 8 e 15 s; depois a cada 30 s, por 10 min, com o erro na tela. Depois disso, OK tenta de novo |
| RF19 | 3 | Uma conexão por vez | O canal anterior é fechado antes de abrir o próximo. O servidor de teste nunca vê duas conexões de vídeo |
| RF20 | 3 | User-Agent do canal | Valor de `#EXTVLCOPT` ou depois de `\|` é enviado ao servidor **[PROVAR]** |
| RF21 | 3 | Formato alternativo | Canal Xtream em `.ts` que falha é tentado em `.m3u8`, e o contrário. O que funcionou fica memorizado por lista |
| RF22 | 2 | Continuar | Cada seção abre com foco no último item visto. Opção "Abrir já no último canal", desligada por padrão |
| RF23 | 3 | Segundo plano | Sair do app fecha o canal; voltar reabre em até 5 s |
| RF24 | 2 | Sair | Voltar na tela inicial pergunta antes de sair |
| RF25 | 2 | Configurações | Listas, abrir já tocando, apagar todos os dados, versão, diagnóstico |
| RF26 | 3 | Diagnóstico | Últimos 50 eventos (hora, canal, estado, erro), sem usuário nem senha |
| RF27 | 5 | Guia | Programa atual e próximos ao lado da lista, para o canal em foco, e na faixa, do Xtream ou de XMLTV. Sem guia, nada quebra |
| RF28 | 1 | Lista Xtream | Endereço `get.php` usa `player_api.php` e carrega uma categoria por vez; se falhar, lê o M3U **[PROVAR]** |
| RF29 | 4 | Áudio e legenda | Trocar entre as faixas do canal ou do filme, sem sair dele |
| RF30 | 5 | Formato da tela | Ajustar ou preencher, memorizado por canal |
| RF31 | 2 | Início | Três blocos grandes, Canais, Filmes e Séries, mais Listas, Conta, Atualizar e Configurações |
| RF32 | 3 | Prévia do canal | Primeiro OK toca na janela à direita, com o guia embaixo; segundo OK abre em tela cheia sem recomeçar **[PROVAR]** |
| RF33 | 4 | Filmes | Grade de capas por categoria e ficha com o que a lista trouxer (ano, nota, sinopse, duração) |
| RF34 | 4 | Séries | Capa, temporadas, episódios em ordem e marca de visto |
| RF35 | 4 | Controles de filme | Play, pausa, ±10 s, avanço progressivo e barra de tempo |
| RF36 | 4 | Continuar de onde parou | Grava a cada 10 s, na pausa e na saída. Acima de 95% conta como visto |
| RF37 | 4 | Próximo episódio | Começa sozinho, sem aviso nem pergunta, inclusive na temporada seguinte. Enquanto o app estiver aberto, nada interrompe a reprodução para perguntar se ainda há alguém assistindo |
| RF38 | 2 | Conta | Validade, situação e conexões em uso e permitidas, só com Xtream |
| RF39 | 5 | Controle dos pais | Senha de 4 dígitos trava as categorias escolhidas, inclusive na busca, nos recentes e nos favoritos |
| RF40 | 3 | Vigia do vídeo | Congelamento é percebido em até 8 s e, com o servidor bom, a imagem volta em até 15 s, sem tocar no controle |
| RF41 | 3 | Recuperação em etapas | Segue os níveis do [controle de travamentos](#controle-de-travamentos), do mais leve ao mais pesado |
| RF42 | 3 | Folga que se ajusta | Canal que trava 2 vezes em 5 min reabre com reserva maior: 4, 8 e até 12 s |
| RF43 | 3 | Recarregar à mão | Opção "Recarregar" no vídeo reabre o canal ou o filme no mesmo ponto |
| RF44 | 3 | Causa do travamento | A tela e o diagnóstico dizem se a falha é da internet, do servidor, da conta, do canal ou do app |
| RF45 | 2 | Telas sempre leves | Memória e quantidade de elementos têm teto. Horas navegando não deixam a lista lenta |
| RF48 | 4 | Semelhantes | A ficha do filme e a da série mostram até 20 títulos parecidos: primeiro os do mesmo nome (continuações), de qualquer categoria, depois os da mesma categoria, com ano mais próximo. Não repete o título aberto nem versões dele. Respeita o controle dos pais. Não atrasa a ficha nem o vídeo: para ao sair da tela |
| RF47 | 3 | Trocar a lista pelo PC | Um programa no PC troca a lista, gera o pacote e instala por cima. Na abertura seguinte o app usa a lista nova, mantendo favoritos e histórico. Cada envio vale uma vez: o que for editado depois na TV fica |
| RF46 | 3 | Reinício de emergência | Se nada resolver, o app se recarrega e volta ao mesmo canal. No máximo 1 vez a cada 10 min |

## 5. Requisitos não funcionais

Os números são metas de projeto. A Fase 0 mede e, se preciso, corrige.

| ID | Requisito | Meta |
|---|---|---|
| RNF01 | Abertura | Primeira tela em até 3 s (a Samsung exige 10 s) |
| RNF02 | Lista grande | 20.000 canais e 100.000 filmes e episódios, arquivo de até 100 MB, sem fechar o app |
| RNF03 | Fluidez | Nenhum bloqueio acima de 100 ms durante a carga |
| RNF04 | Estabilidade | 8 h no mesmo canal com 20 quedas provocadas, todas recuperadas; 200 trocas seguidas sem travar |
| RNF11 | Memória estável | Depois de abrir 500 categorias, a memória cresce no máximo 20% sobre a medida após as 50 primeiras |
| RNF12 | Resposta ao controle | Foco reage em até 100 ms, inclusive após 8 h de uso |
| RNF05 | Legibilidade | 1920x1080, texto mínimo de 24 px, margem de 5%, foco sempre visível |
| RNF06 | Privacidade | O app só fala com o endereço da lista e com os que ela traz |
| RNF07 | Independência | Funciona com o PC desligado |
| RNF08 | Tamanho | Pacote abaixo de 1 MB |
| RNF09 | Idioma | Português do Brasil |
| RNF10 | Rede caída | Aviso na tela; volta sozinho quando a rede retorna |

## 6. Arquitetura

```
Endereço ─► Baixador ─┬─ FonteM3u ────┬─► Acervo ─► Telas ◄─ Controle remoto
                      └─ FonteXtream ─┘     │          │
                                     IndexedDB e       ▼
                                     localStorage   Reprodutor ─► Player ─► AVPlay ─► servidor
                                                       ▲
                                          Vigia (vídeo, rede, memória)
```

O vídeo não passa pelo JavaScript: o AVPlay busca direto no servidor.

| Módulo | Responsabilidade | Origem |
|---|---|---|
| `baixador.js` | Baixa em partes, decodifica texto, cancela, limita tamanho | novo |
| `fonte-m3u.js` | Texto para canais, filmes e episódios. Sem rede nem tela, testável em Node | novo |
| `fonte-xtream.js` | Mesma saída, a partir do `player_api.php` | novo |
| `episodios.js` | Agrupa "Série S01E02" em série, temporada e episódio | porte de `Episodio.java` |
| `guia.js` | Guia curto do Xtream e XMLTV | novo |
| `acervo.js` | Listas, seções, categorias, busca, favoritos, recentes e progresso | novo |
| `memoria.js` | Única parte que toca IndexedDB e `localStorage` | novo; prefs adaptadas |
| `player.js` | Única parte que toca o AVPlay | adaptado de app anterior |
| `reprodutor.js` | Item atual, espera na troca, reconexão, formato alternativo | novo |
| `vigia.js` | Percebe travamento, acha a causa e manda o reprodutor agir. Cuida da memória | novo |
| `lista-virtual.js` | Desenha só as linhas visíveis | adaptado da grade |
| `ui.js` | Foco, telas e diálogos | adaptado |
| `tela-*.js` | Cadastro, início, canais, filmes, séries, ficha, player, configurações | novas e adaptadas |
| `diario.js` | Diagnóstico com segredos mascarados | novo |
| `main.js` | Teclas, ciclo de vida, início | adaptado |

**Regras**
- Telas não chamam AVPlay, rede nem armazenamento.
- O `vigia` percebe, o `reprodutor` decide, o `player` executa.
- As telas não sabem se a lista é M3U ou Xtream.
- Toda operação demorada carrega um número de geração. Resposta de geração antiga é descartada, o que evita que um canal atrasado apareça por cima do novo.

### Contratos

```
Baixador.baixar(url, {aoPedaco(texto), aoFim(resumo), aoErro(codigo)}) → {cancelar()}
FonteM3u.criar({aoLote(itens[]), aoCabecalho({guias[]})}) → {receber(texto), terminar() → resumo}
FonteXtream.categorias(secao) | itens(secao, categoria) | serie(id) | filme(id) | conta() → Promise
Acervo.categorias(secao) | itens(secao, categoria) → Promise
Acervo.atualizar(listaId, {aoProgresso, aoFim, aoErro}) → {cancelar()}
Acervo.buscar(secao, texto, aoAchar) → {cancelar()}     Acervo.favoritar(chave) → boolean
Reprodutor.ir(item, {posicao}) | vizinho(+1|-1) | anterior() | recarregar() | parar() | aoMudar(estado)
Vigia.observar(item) | parar() | aoTravar({causa, nivel}) | resumo()
Player.abrir(url, {agente, reserva, posicao}, eventos) | fechar() | saltar(ms) | faixas() | janela(x,y,l,a)
```

Resumo da leitura: `{canais, filmes, episodios, invalidos, categorias, codificacao, completo}`.

### Estrutura de pastas

```
app/          config.xml, index.html, icone-player.png, css/, js/
scripts/      simular.js, simulador.js, servidor-teste.js, checar-compat.js, empacotar.js
kit/          instalador para a TV
pc/           programa que troca a lista
testes/       *.test.js (node --test testes/*.test.js, sem dependências)
docs/         SDD.md
```

## 7. Dados

Tudo fica na TV. Desinstalar apaga tudo.

| Onde | Chave | Conteúdo |
|---|---|---|
| IndexedDB `itens` | `listaId, versao, secao, categoria, bloco` | Blocos de 200 itens, gravados durante a leitura |
| IndexedDB `guia` | `listaId, guiaId` | Programas de 2 h atrás até 24 h à frente |
| `localStorage` `listas` | | `[{id, nome, url, versao, atualizadaEm, total, formato}]` |
| `localStorage` `favoritos:<listaId>` | | Lista de chaves de canal |
| `localStorage` `recentes:<listaId>` | | Últimos 30 de cada seção |
| `localStorage` `progresso:<listaId>` | | Posição, duração e visto, dos últimos 500 filmes e episódios |
| `localStorage` `prefs` | | `{listaAtual, abrirTocando, senhaDosPais, travadas}` |

**Na memória** ficam os canais da lista (até 20.000), as categorias e só **uma** categoria de filmes ou séries por vez. O resto fica no disco da TV.

**Item** (canal, filme ou episódio)

| Campo | Exemplo | Regra |
|---|---|---|
| `chave` | `um.br\|canal um\|1` | `tvg-id` + nome normalizado + ordem entre repetidos. **Não usa o endereço**, que contém a senha e muda |
| `numero` | 1 | `tvg-chno` se for inteiro e livre; senão, o próximo número livre na ordem da lista |
| `nome` | Canal Um | Texto depois da vírgula; vazio usa `tvg-name`, depois "Canal N" |
| `grupos` | `["Abertos","HD"]` | `group-title` separado por `;`; senão `#EXTGRP`; senão "Outros" |
| `url`, `logo`, `guiaId`, `agente` | | `logo` só com `http` ou `https` |
| `exigeReferer`, `drm` | falso | Só para explicar uma falha |
| `secao` | `canais`, `filmes`, `series` | Ver seção 8 |
| `serie`, `temporada`, `episodio` | Nome, 1, 2 | Só em episódio |
| `extensao` | mkv | Só em filme e episódio |

**Troca de versão:** grava os blocos da versão nova → confere o total de blocos → muda `versao` em `listas` → apaga a antiga. Se o app morrer no meio, vale a antiga, e as sobras são limpas na próxima abertura.

**Sem espaço:** a lista funciona só na memória e o app avisa que baixará de novo na próxima vez.

## 8. Leitura da lista

### Processo
1. `fetch` lido em pedaços; plano B em [ADR-03](#18-decisões-de-arquitetura).
2. Codificação: charset do servidor, se houver; senão UTF-8, e Windows-1252 se os primeiros 64 KB não forem UTF-8 válido.
3. Junta o pedaço com a sobra da linha anterior e processa linha a linha.
4. A cada 500 canais ou 30 ms, devolve o controle à tela.
5. Cada item vai para o bloco da sua categoria; bloco cheio é gravado e sai da memória.

### Regras
| Linha | Ação |
|---|---|
| `#EXTM3U` | Guarda `url-tvg` ou `x-tvg-url`. Se faltar, aceita desde que haja `#EXTINF` |
| `#EXTINF:` | Lê atributos `chave="valor"`. O nome começa na primeira vírgula fora de aspas; com aspas quebradas, usa a última vírgula |
| `#EXTGRP:` | Categoria, se não houver `group-title` |
| `#EXTVLCOPT:` | `http-user-agent` e `http-referrer` |
| `#KODIPROP:` | Marca `drm` se citar licença |
| Outra `#` ou vazia | Ignora |
| Endereço | Fecha o canal. Separa o que vem depois de `\|` como cabeçalhos |

**Como separar no M3U**, nesta ordem:
1. Caminho com `/series/`, ou arquivo de vídeo cujo nome tem `S01E02`, `1x02` ou `T1 E2`: **episódio**. As séries são agrupadas pelo nome antes do número.
2. Caminho com `/movie/`, ou final `.mp4`, `.mkv`, `.avi`, `.mov`, `.wmv`, `.flv` ou `.m4v`: **filme**.
3. O resto: **canal**.

O M3U não traz sinopse nem elenco. A capa é o `tvg-logo`; sem ela, o app desenha uma com o título.

### Lista Xtream
Reconhecida por `get.php?username=...&password=...`. A interface não é oficial, e as respostas variam entre provedores **[PROVAR]**.

| Preciso de | Ação do `player_api.php` | Quando |
|---|---|---|
| Conta | sem ação | Ao abrir e ao investigar travamento |
| Categorias | `get_live_categories`, `get_vod_categories`, `get_series_categories` | Ao abrir a seção |
| Itens | `get_live_streams`, `get_vod_streams`, `get_series`, com `category_id` | Ao abrir a categoria; guarda por 12 h |
| Ficha | `get_vod_info`, `get_series_info` | Ao abrir o filme ou a série |
| Guia | `get_short_epg` | Canal em foco ou tocando |

- Endereços: `/live/U/S/id.ts` ou `.m3u8`, `/movie/U/S/id.ext`, `/series/U/S/id.ext`.
- Um pedido por vez, com limite de 20 s. Número pode vir como texto, e lista vazia como objeto: a leitura tolera os dois.
- Canais são carregados todos no início, em segundo plano. A busca de filmes e séries percorre uma categoria por vez e mostra os resultados conforme chegam; o que foi baixado fica guardado por 12 h.
- Se a API falhar, usa o M3U do mesmo endereço.

### Casos obrigatórios
| ID | Entrada | Resultado |
|---|---|---|
| L01 | Lista simples | Canais na ordem, todos os campos |
| L02 | Quebra de linha do Windows e marca BOM no início | Igual a L01 |
| L03 | Pedaços cortados no meio de linha e de letra acentuada | Igual a L01 |
| L04 | Windows-1252 | Acentos corretos |
| L05 | Vírgula dentro de aspas e dentro do nome | Nome inteiro |
| L06 | Aspas sem fechar | Canal aproveitado |
| L07 | `#EXTINF` sem endereço, ou dois seguidos | O incompleto conta como inválido; o próximo é lido |
| L08 | Endereço sem `#EXTINF` | Canal com nome tirado do endereço |
| L09 | Categoria com `;`, vazia ou ausente | Várias, "Outros", "Outros" |
| L10 | Canais repetidos | Chaves diferentes e estáveis |
| L11 | Filmes e séries misturados | Cada um na sua seção |
| L12 | `rtmp://`, `rtsp://`, `udp://` | Contados como não suportados, fora da lista |
| L13 | Página HTML no lugar da lista | Erro E04 |
| L14 | Arquivo vazio | Erro E05 |
| L15 | O endereço já é um canal HLS (`#EXT-X-`) | Lista com um canal só |
| L16 | Nome com `<script>` | Aparece como texto |
| L17 | 20.000 canais e 100.000 filmes | Dentro de RNF02 e RNF03 |
| L18 | Conexão cai na metade | `completo = false`; mantém a cópia anterior |
| L19 | Endereços com senha nova | Mesmas chaves; favoritos mantidos |
| L20 | `tvg-chno` repetido ou inválido | Números únicos |
| L21 | `S01E02`, `1x02`, `T1 E2`, com e sem ano | Série, temporada e episódio certos |
| L22 | Canal com nome "Canal 1x2" e endereço ao vivo | Continua canal |
| L23 | Xtream com números em texto, campos ausentes e `[]` no lugar de objeto | Lê sem quebrar |
| L24 | Xtream com conta vencida | Erro E14 |
| L25 | Xtream sem `player_api.php` | Usa o M3U |

**Queda na metade:** se o servidor informou o tamanho, compara. Sem tamanho, uma lista nova com menos da metade dos canais da anterior pede confirmação antes de substituir.

## 9. Reprodução

### Abrir um canal
```
fechar o anterior (stop, close)
open(url)
setListener
setStreamingProperty USER_AGENT, se o canal pedir
setBufferingParam: reserva atual do canal (4, 8 ou 12 s)
setDisplayRect (prévia ou tela cheia) e setDisplayMethod LETTER_BOX
prepareAsync → seekTo, se for retomar filme → play → protetor de tela desligado
```

Passar da prévia para a tela cheia só muda o `setDisplayRect`; o canal não é reaberto.

### Estados do reprodutor
| Estado | Entra quando | Sai para |
|---|---|---|
| `parado` | Início, saída do vídeo, segundo plano | `escolhendo` |
| `escolhendo` | Tecla de troca. Mostra o nome; o canal anterior segue tocando | `abrindo` após 450 ms sem tecla. OK na lista abre na hora |
| `abrindo` | Fecha o anterior e abre o novo. Limite de 15 s | `tocando`, `reconectando` |
| `tocando` | Tempo do vídeo avançando | `esperando`, `reconectando`, `escolhendo` |
| `esperando` | O player avisa que está carregando | `tocando`; `reconectando` após 8 s |
| `reconectando` | Erro, fim inesperado ou congelamento | `abrindo` após a espera; `falhou` após 10 min |
| `pausado` | Pausa, só em filme e episódio. O vigia não conta | `tocando` |
| `falhou` | Tentativas esgotadas ou erro definitivo | `escolhendo`, ou `abrindo` com "Tentar de novo" |

- **"Fim" em canal ao vivo é queda**, não fim. Em filme, só é fim se faltar menos de 2% da duração; antes disso, é queda.
- Filme e episódio reabrem na última posição.
- Tentativas zeram após 60 s de vídeo contínuo.
- Formato alternativo (RF21): usado na 2ª tentativa, só se o caminho for `/live/usuario/senha/numero`.
- Erro de formato não suportado tenta o alternativo uma vez e falha, sem repetir cinco vezes.
- Troca de canal durante a reconexão cancela tudo que está pendente.

### Controle de travamentos

A reprodução pode travar depois de um tempo, por causas diferentes. O app trata cada uma e mostra qual foi.

| Causa | Como o app percebe | O que faz |
|---|---|---|
| O servidor parou de mandar dados | O tempo do vídeo não avança | Reabre o canal |
| O player da TV travou sem avisar | Idem, e reabrir não basta | Troca o formato; recria o player |
| Internet da casa oscilou | O sistema avisa, ou nenhum servidor responde | Espera a rede e reabre |
| Rede lenta | Várias esperas curtas | Aumenta a reserva do canal |
| Conta em uso em outro aparelho, ou vencida | Consulta a conta (Xtream) | Avisa; não insiste se venceu |
| Memória cheia após horas de uso | Medição a cada 60 s | Limpa capas e categorias; ver prevenção |

**Vigia.** A cada segundo compara o tempo do vídeo. Sem avanço por 8 s, fora de pausa ou de salto, é travamento. Abertura tem limite próprio de 15 s. O vigia só se arma depois de ver o tempo andar: se nessa TV o tempo de canal ao vivo não andar, ele fica de fora, em vez de derrubar um canal bom.

**Recuperação, do mais leve ao mais pesado**

| Nível | Ação | Quando |
|---|---|---|
| 1 | Fechar e reabrir o mesmo endereço | 1ª tentativa |
| 2 | Formato alternativo (`.ts` ou `.m3u8`), se houver | 2ª |
| 3 | Reserva maior e nova consulta à conta | 3ª |
| 4 | Remover e recriar o objeto do AVPlay **[PROVAR]** | 4ª e 5ª |
| 5 | Recarregar o app e voltar ao mesmo canal | Só com sinal de defeito no player: 3 erros internos dele, ou 3 canais diferentes falhando com o servidor respondendo. 1 vez a cada 10 min |

Depois do nível 4, segue tentando a cada 30 s, por 10 min, com botões na tela. A última imagem não fica parada em silêncio: após 3 s aparece "Reconectando".

**Prevenção, para a lista e as telas não travarem**
- Só as linhas e capas visíveis existem na tela: no máximo 60 elementos de lista e 40 imagens.
- Uma categoria de filmes ou séries na memória; ao sair, é solta.
- Capa que sai da tela é descartada, e no máximo 4 baixam ao mesmo tempo.
- Lista não é baixada enquanto há vídeo: a atualização é cancelada e refeita depois.
- Trabalho pesado é fatiado em até 30 ms.
- Um só relógio central. Toda tela cancela o que iniciou ao fechar.
- Se a memória passar do limite medido na Fase 0, limpa as sobras. Se continuar alta, recarrega o app **só na tela inicial e parado há 5 min**, nunca durante um vídeo.

**Limites honestos**
- Se o servidor da lista cair ou estiver sobrecarregado, nenhum app resolve. Este insiste e diz a causa.
- Se a imagem congelar mas o tempo continuar andando, o app não tem como ver. Para isso existe "Recarregar" (RF43).
- Se a TV travar por inteiro, só reiniciando a TV.

### Ciclo de vida
| Evento | Ação |
|---|---|
| App sai da tela | `stop` e `close`; guarda o canal. Libera a conexão do provedor |
| App volta | Confere a rede e reabre o canal, se havia um |
| Rede cai | Aviso; suspende as tentativas |
| Rede volta | Reabre o canal com a contagem zerada |
| App fecha | `stop`, `close`, protetor de tela ligado |

## 10. Telas

```
Cadastro ─► Carregando ─► Início ─┬─► Canais (com prévia) ─► Tela cheia
                                  ├─► Filmes ─► Ficha ─────► Tela cheia
                                  ├─► Séries ─► Temporadas ► Tela cheia
                                  └─► Listas, Conta, Configurações, Diagnóstico
```

**Início**
```
┌────────────────────────────────────────────────────────────────┐
│ Sintonia                              Minha lista        20:45 │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐        │
│  │   CANAIS     │   │   FILMES     │   │   SÉRIES     │        │
│  │    1.240     │   │    8.310     │   │     742      │        │
│  └──────────────┘   └──────────────┘   └──────────────┘        │
│  Listas    Conta    Atualizar    Configurações                 │
└────────────────────────────────────────────────────────────────┘
```

**Canais**
```
┌───────────────┬──────────────────────────┬─────────────────────┐
│ Buscar        │ 001 [logo] Canal Um    ★ │ ┌─────────────────┐ │
│ Todos    1240 │▐002 [logo] Canal Dois  ▌ │ │     prévia      │ │
│ Favoritos  12 │ 003 [logo] Canal Três    │ └─────────────────┘ │
│ Recentes   30 │ 004 [logo] Canal Quatro  │ 20:00 Agora  ▓▓▓░░  │
│ Abertos    34 │ 005 [logo] Canal Cinco   │ 21:00 A seguir      │
│ Esportes   58 │                          │ 22:30 Depois        │
└───────────────┴──────────────────────────┴─────────────────────┘
```

| Tela | Detalhes |
|---|---|
| Cadastro | Campos Endereço e Nome, botão Carregar. Dica: "Dá para digitar pelo celular, no app SmartThings". Endereço visível só enquanto é editado |
| Carregando | Contadores e Cancelar |
| Canais | Categorias, canais, prévia e guia. A prévia começa com OK, não com o foco |
| Filmes, Séries | Categorias à esquerda, grade de capas 2:3 à direita. Capa carrega com o foco parado por 200 ms |
| Ficha do filme | Capa, dados, Assistir, Continuar, Favorito |
| Série | Capa, temporadas em abas, episódios com marca de visto |
| Tela cheia | Fundo da página transparente. Canal: faixa por 4 s; OK abre a lista. Filme: barra de tempo e painel de áudio e legenda. Nos dois, opção Recarregar |
| Vazio | "Nenhum favorito. Aperte a seta direita num canal para marcar." ou "Nada encontrado para X" |
| Diagnóstico | Travamentos por canal e causa, tempo de recuperação, memória, últimos eventos, versão |

**Visual:** fundo quase preto `#0B0F14`, painel `#17202A`, texto `#F2F5F7`, texto fraco `#A3B1BF`, destaque `#FFB020`, texto sobre destaque `#1A1200`. Foco é fundo na cor de destaque e tamanho maior, sem depender só da cor. Sem animações longas, que pesam na TV.

## 11. Controle remoto

| Tecla (código) | Canais | Canal em tela cheia | Lista sobre o vídeo |
|---|---|---|---|
| Cima, baixo (38, 40) | Move | Canal vizinho | Move |
| Esquerda (37) | Vai às categorias | Canal anterior | Vai às categorias |
| Direita (39) | Entra nos canais; no canal, favorita | Opções: Recarregar, Favorito, Áudio, Legenda, Tela | Igual a Canais |
| OK (13) | Prévia; de novo, tela cheia | Abre a lista | Troca de canal |
| Voltar (10009) | Categorias; depois Início | Volta para Canais, com a prévia tocando | Fecha a lista |
| CH+, CH− (427, 428) | Pula uma página | Canal vizinho | Pula uma página |
| 0 a 9 (48 a 57) | Vai ao número | Vai ao número | Vai ao número |
| Canal anterior (10190) | | Canal anterior | |
| Info (457) | | Mostra a faixa | |
| Parar (413) | | Volta para Canais | |

**Filme e episódio:** OK pausa; esquerda e direita saltam 10 s; cima mostra a barra; baixo abre áudio, legenda e Recarregar; Voltar salva a posição e sai. Play, Pausa, Avançar (417) e Retroceder (412) também funcionam.

- Na tela Início, Voltar pergunta antes de sair (RF24). Sair de Canais para o Início fecha a prévia.
- Só setas, OK e Voltar chegam sem registro. As outras usam `registerKey`, uma a uma, tolerando controle que não as tenha.
- Tudo funciona só com setas, OK e Voltar.
- "Vizinho" segue a categoria aberta. CH+ sobe o número, e cima faz o mesmo.
- Sair com toque longo é do sistema. A Samsung proíbe interceptar.
- **Teclado da tela:** `type="url"`. Confirmar é 65376 e cancelar é 65385; nos dois, tira o foco do campo. Não bloquear essas teclas com `preventDefault`.

## 12. Erros

Toda mensagem tem causa e ação. O código vai para o diagnóstico.

| Código | Situação | Mensagem | Ações |
|---|---|---|---|
| E01 | TV sem rede | A TV está sem internet. | Tentar de novo |
| E02 | Servidor da lista não responde em 20 s | O servidor da lista não respondeu. | Tentar de novo, Editar endereço |
| E03 | HTTP 401, 403 ou 404 | O servidor recusou o endereço (código N). Confira usuário, senha ou validade. | Editar endereço |
| E04 | Não é M3U | O endereço abriu, mas não é uma lista de canais. | Editar endereço |
| E05 | Lista vazia | A lista não tem canais, filmes nem séries. | Editar endereço |
| E06 | Acima de 100 MB | A lista é grande demais para a TV. | Usar o que já foi lido, Cancelar |
| E07 | Atualização falhou, há cópia | Não deu para atualizar. Usando a lista de DD/MM. | Nenhuma, aviso curto |
| E08 | Sem espaço | A TV não tem espaço para guardar a lista. | Continuar |
| E10 | Não conecta, mas a internet funciona | Fora do ar ou bloqueado pelo servidor. | Tentar de novo, Próximo |
| E11 | Formato não suportado | A TV não toca o formato deste vídeo. | Próximo |
| E12 | Limite de conexões: pela conta (Xtream) ou por 403 e 429, quando o código chega | O servidor recusou. A lista pode estar em uso em outro aparelho. | Tentar de novo |
| E13 | Falha com `exigeReferer` ou `drm` | Este canal exige um recurso que a TV não oferece a apps. | Próximo canal |
| E14 | Conta vencida ou desativada (Xtream) | Sua lista venceu em DD/MM. Fale com o provedor. | Editar endereço |
| E15 | Travamento em recuperação | Reconectando… (causa) | Trocar de canal a qualquer momento |

| Erro do AVPlay | Vira |
|---|---|
| `PLAYER_ERROR_CONNECTION_FAILED`, `InvalidAccessError` | Reconectar; depois E10, ou E12 se vier o código HTTP |
| `PLAYER_ERROR_NOT_SUPPORTED_FILE`, `_FORMAT` | Formato alternativo; depois E11 |
| `PLAYER_ERROR_NO_SUCH_FILE`, `PLAYER_ERROR_INVALID_URI` | E10, sem reconectar |
| `PLAYER_ERROR_INVALID_OPERATION`, `_STATE` | Fechar e reabrir uma vez; é defeito nosso e vai para o diagnóstico |
| Qualquer outro | Reconectar; depois E10 com o nome técnico |

## 13. Segurança e privacidade

- **O endereço da lista é uma senha.** Muitos trazem usuário e senha no texto. A tela mostra só o nome e o servidor, e o diagnóstico troca o resto por `***`, inclusive `/live/usuario/senha/`.
- Fica guardado na TV sem criptografia. Quem tiver a TV em modo desenvolvedor e o certificado pode alcançá-lo. Aceito para uso em casa.
- Com `http`, o endereço viaja aberto na rede. O app usa o que a lista der e não troca `https` por `http` sozinho.
- Conteúdo da lista entra na tela só por `textContent`. Nada é interpretado como HTML.
- Só `http` e `https` são aceitos em canais, logos e guias.
- Logos são buscados em servidores de terceiros, que veem o IP da casa.
- Sem telemetria, anúncio ou servidor nosso.
- `lista-inicial.json` fica fora do Git, com o certificado e o `.wgt`. **Um `.wgt` gerado com ela contém a senha da lista: não deve ser repassado.** O script de pacote avisa.
- O app vem sem lista. O uso é responsabilidade de quem cadastra, que precisa ter direito de acesso ao conteúdo.

## 14. Pacote Tizen

| Item | Valor |
|---|---|
| Identificador | `SintoniaTv.app`, pacote `SintoniaTv` (10 caracteres) |
| `required_version` | 3.0 |
| Rede | `<access origin="*" subdomains="true"/>` |
| CSP | Nenhuma: o app conecta por HTTP sem ela, e uma política errada bloquearia tudo |
| Privilégios | `internet`, `tv.inputdevice`, `network.public` |
| Plano B do download | `download`, `filesystem.read`, `filesystem.write` (só para apagar o arquivo temporário) |
| Opções | Paisagem, `hwkey-event` ligado, sem suporte a segundo plano |
| Certificado | Samsung, com o DUID da TV; o perfil é informado em `--perfil` |

**Instalação:** TV em modo desenvolvedor, PC na mesma rede, e o kit gerado por `node scripts/empacotar.js`. Renovar o certificado exige instalar de novo; com o mesmo certificado de autor, os dados devem ser mantidos, por ser uma atualização do mesmo app.

## 15. Testes

| Nível | Cobre | Onde |
|---|---|---|
| Unidade | L01 a L25, chaves, busca, numeração, máscara de segredos | Node |
| Reprodutor e vigia | Todas as transições, causas e níveis da seção 9, com player e relógio falsos | Node |
| Resistência | 500 categorias abertas e 2.000 trocas, medindo memória e elementos | Navegador |
| Tela | Navegação completa só com o teclado, 20.000 canais, todos os erros | Navegador, AVPlay simulado |
| Compatibilidade | Chromium 47 | `checar-compat.js` |
| **Aceite** | RF e RNF, com roteiro | **TV real** |

**Servidor de teste** (`servidor-teste.js`, no PC): simula um provedor inteiro, sem depender de lista de terceiros. Os vídeos são bytes de mentira: provam conexão, queda e congelamento, não imagem.

| Rota simulada | Prova |
|---|---|
| Lista sem CORS | Baixar a lista |
| Canal TS contínuo e canal HLS | Os dois formatos |
| Redirecionamento 302 | Provedores que redirecionam |
| Exige User-Agent | RF20 |
| Cai após 20 s; congela sem cair; fica lento; volta após 1 min; quedas ao acaso por 8 h | RF18, RF40 a RF44, RNF04 |
| Xtream completo: conta boa, vencida, em uso; respostas malformadas | RF28, RF38, L23 a L25 |
| Filme e episódio com salto (`Range`) e queda no meio | RF35, RF36 |
| Recusa segunda conexão | RF19 |
| 401, 403, 404, HTML, vazio, pela metade, lento | Seção 12 |
| 20.000 canais e 100.000 filmes | RNF02 |

**Roteiro de aceite na TV**
1. Cadastrar pela tela, fechar e abrir: canais em até 3 s (RF01, RF06).
2. Trocar 200 vezes, incluindo tecla segurada; o servidor registra no máximo uma conexão (RF13, RF19, RNF04).
3. Digitar números existentes e inexistentes (RF14).
4. Tirar o cabo ou o Wi-Fi por 10 s e por 2 min (RF18, RNF10).
5. Ir para outro app e voltar; desligar e ligar a TV (RF23).
6. Favoritar, trocar a senha no endereço, atualizar (RF11).
7. Deixar 8 h num canal com quedas provocadas; depois navegar pela lista e conferir se segue rápida (RF40, RF41, RNF04, RNF11, RNF12).
8. Repetir 1 a 3 com o PC desligado e uma lista real (RNF07).
9. Filme: parar no meio, fechar o app, continuar; derrubar o servidor durante o filme (RF36, RF41).
10. Série: terminar um episódio e passar ao próximo (RF37).
11. Deixar uma noite num canal instável e conferir o diagnóstico (RF44).
12. Conferir que usuário e senha não aparecem no diagnóstico (RF26).

## 16. Fases e estimativa

| Fase | Entrega | Aceite |
|---|---|---|
| 1. Base | Leitura M3U e Xtream, acervo, memória | Testes no PC |
| 2. Telas | Cadastro, início, canais, busca, favoritos, conta | Simulador |
| 3. Canais e travamentos | Player, prévia, reconexão, vigia, diagnóstico | Testes no PC; **confirmação só na TV** |
| 4. Filmes e séries | Capas, ficha, temporadas, retomar, próximo episódio | Idem |
| 5. Guia e extras | Guia, controle dos pais, formato da tela | Idem |
| 6. Entrega | Pacote e instalador | Instalar na TV |

**Caminho até a TV:** o instalador mostra o modelo e o código (DUID) → o código entra no certificado e o pacote é gerado → o instalador roda de novo.

### Adaptação automática
Sem prova prévia na TV, cada dúvida tem um plano B que o app escolhe sozinho. A tela Diagnóstico mostra o que foi usado.

| ID | Dúvida | O que o app faz se falhar |
|---|---|---|
| P1 | Baixar lista sem CORS | `fetch` → XHR → `tizen.download` |
| P2 | TS contínuo ou HLS | Troca o formato na 2ª tentativa e memoriza |
| P3 | Redirecionamento | Mesma troca de formato; se persistir, mensagem |
| P4 | Nome da propriedade de User-Agent | Tenta `USER_AGENT` e depois `USERAGENT` |
| P5 | Código HTTP do player | Usa a consulta à conta; em M3U comum, mensagem genérica |
| P6 | 1080i, MP2, HEVC, AC3 | Erro E11 |
| P7 | Lista enorme | Limite de 100 MB e gravação em blocos |
| P8 | `fetch` em partes | XHR |
| P9 | Certificado | Perfil com o código da TV incluído |
| P10 | Prévia em janela | Opção "Prévia" em Configurações, para desligar |
| P11 | Tempo não avança em canal ao vivo | O vigia não se arma; valem os avisos do player |
| P12 | Recriar o AVPlay | Se falhar, segue com o objeto atual |
| P13 | Medir memória | Sem medição, valem os tetos fixos |
| P14 | `player_api.php` | Usa o M3U |

## 17. Riscos

| Risco | Chance | Efeito | Resposta |
|---|---|---|---|
| Lista bloqueada por CORS | Baixa | Alto | P1 antes de tudo; dois planos B |
| TS contínuo instável no AVPlay | Média | Alto | RF21, reconexão, P2 |
| Lista enorme fecha o app | Média | Alto | Xtream por categoria; no M3U, gravação em blocos e limite |
| O travamento vir do servidor da lista | Média | Alto | O app reconecta e mostra a causa, mas não conserta o servidor |
| Vigia reabrir canal que só estava lento | Média | Médio | 8 s de tolerância, reserva que cresce |
| M3U mal organizado mistura filmes, séries e canais | Média | Médio | Regras da seção 8; Xtream evita |
| Provedor exige Referer | Baixa | Médio | Sem solução no AVPlay; E13 explica |
| Conta com uma conexão recusa a troca rápida | Média | Médio | Fechar antes de abrir; a espera da reconexão dá tempo ao servidor |
| Erros genéricos confundem | Alta | Baixo | Diagnóstico e mensagens cuidadosas |
| Digitar endereço longo cansa | Certa | Baixo | SmartThings, RF02 |
| Certificado de distribuidor vence | Certa | Médio | Renovar e reinstalar |
| Atualização da TV muda o AVPlay | Baixa | Médio | Só `player.js` fala com ele |

## 18. Decisões de arquitetura

**ADR-01: app web com AVPlay, sem servidor.** É simples e usa o player da própria TV. Um servidor no PC resolveria CORS e Referer, mas obrigaria o PC a ficar ligado. *Rejeitado:* reproduzir por JavaScript em `<video>`, que gasta mais processador e precisa de CORS também nos segmentos.

**ADR-02: endereço digitado na TV, sem site de cadastro.** Um site de cadastro exigiria servidor público guardando senhas de terceiros. *Custo:* digitar uma vez. Cadastro por QR code exigiria um servidor dentro da TV; fica no backlog.

**ADR-03: baixar por `fetch` em pedaços.** Permite gravar em blocos sem guardar o arquivo inteiro na memória. *Plano B:* XHR, que acumula o texto. *Plano C:* `tizen.download` para arquivo e leitura em partes.

**ADR-04: canais, filmes e séries, com canais primeiro.** *Substitui* a decisão da revisão 1, que só tinha canais. O app cobre os três tipos de conteúdo que as listas trazem. *Custo:* mais telas e memória. Os canais ficam prontos na Fase 3, para uso enquanto o resto é feito.

**ADR-05: prévia com OK, não com o foco.** *Substitui* a revisão 1, que não tinha prévia. Abrir a cada foco gastaria uma conexão por linha e faria provedores recusarem. A Samsung não documenta tamanho mínimo da janela, por isso P10.

**ADR-06: chave do canal sem o endereço.** Favoritos sobrevivem à troca de senha e de servidor. *Custo:* se o provedor renomear o canal, o favorito se perde.

**ADR-07: fechar em segundo plano, em vez de suspender.** Em transmissão ao vivo não há posição a guardar, e libera a conexão. *Custo:* alguns segundos ao voltar.

**ADR-08: repositório próprio.** Partes vieram de um app anterior do mesmo autor, copiadas em vez de compartilhadas: um app não prende o outro.

**ADR-09: Xtream preferido ao M3U quando o endereço permite.** Carrega por categoria, traz capa, sinopse e situação da conta. *Custo:* interface não oficial, com variações; o M3U continua como reserva.

**ADR-10: recuperação em etapas, com recarga do app por último.** Reabrir resolve a maioria das quedas sem o usuário notar muito; recarregar logo de início esconderia defeitos nossos. Toda recuperação é registrada.

**ADR-11: aceitar Tizen 3.0.** *Substitui* o mínimo de 2018, porque a TV de destino é de 2017. *Custo:* cores escritas direto no CSS, sem variáveis, e leitura do banco por cursor quando não há `getAll`. A reprodução de canais foi confirmada numa TV de 2017.

**ADR-12: trocar a lista reinstalando o pacote.** Usa o que já existe (certificado, `empacotar.js`, `instalar.ps1`), sem servidor e sem abrir porta na TV. *Custo:* só funciona no PC que tem o certificado, na mesma rede e com o modo desenvolvedor ligado.

**Backlog:** cadastro por QR code, catchup, grade completa de programação, exportar favoritos, ordenar canais.

## 19. Decisões de produto

| # | Pergunta | Decisão |
|---|---|---|
| D1 | O que tratar como travamento: a imagem do canal ou a lista e o menu? | Os dois |
| D2 | M3U comum ou `get.php?username=`? | Os dois funcionam |
| D3 | Quais recursos entram? | Tabela da seção 2 |
| D4 | Qual a TV mais antiga aceita? | 2017 (Tizen 3.0) |
| D5 | Nome | Sintonia Player (nome na TV; o identificador é `SintoniaTv.app`) |

**Convenções:** textos em português; se a realidade contradisser a spec, a spec muda primeiro; nada fora do escopo; commits pequenos citando o requisito.
