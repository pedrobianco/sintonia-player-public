# Sintonia Player

App de TV Samsung (Tizen) que toca canais ao vivo, filmes e séries a partir do endereço de uma lista IPTV. Você cadastra a lista uma vez e usa só o controle remoto. Quando um canal trava, o app tenta se recuperar sozinho.

> [!WARNING]
> - **Fora da loja da Samsung:** por enquanto, o app não está na loja oficial e precisa ser instalado manualmente.
> - **Listas:** o app é só um player. Ele não inclui, fornece nem indica canais, filmes ou listas, e não nos responsabilizamos pelas listas usadas nem pelo conteúdo delas.
> - **Pirataria:** não incentivamos a pirataria. Use apenas listas e conteúdos que você tem o direito de acessar.

**Versão atual:** 1.3.0, em uso numa TV Samsung de 2017 (Tizen 3.0).

## O que ele faz

**Canais**
- Prévia ao lado da lista e tela cheia sem reabrir o canal
- Guia de programação, quando a lista oferece
- Troca por CH+/CH−, pelo número ou voltando ao canal anterior
- Favoritos, recentes e busca

**Filmes e séries**
- Capas por categoria e ficha com sinopse, elenco, nota e duração
- Títulos semelhantes, por nome e categoria
- Continua de onde parou, e o próximo episódio começa sozinho
- Busca por palavras, em qualquer ordem, sem depender de acentos ou hífens

**Geral**
- Listas M3U e Xtream, com mais de uma lista cadastrada
- Reconexão automática quando o vídeo trava ou a internet cai
- Troca de áudio e legenda, e ajuste do formato da tela
- Controle dos pais com senha de 4 dígitos
- Dados da conta (validade e conexões), nas listas Xtream
- Tela de diagnóstico que não mostra usuário nem senha

## Controle remoto

| Tecla | Na lista de canais | Canal em tela cheia | Filme ou episódio |
|---|---|---|---|
| OK | Abre a prévia; de novo, tela cheia | Mostra a lista | Pausa e continua |
| Cima e baixo | Move | Troca de canal | Barra de tempo e opções |
| Esquerda | Vai às categorias | Canal anterior | Volta 10 s |
| Direita | Favorita o canal | Opções | Avança 10 s |
| CH+ e CH− | Pula uma página | Troca de canal | |
| 0 a 9 | Vai ao número | Vai ao número | |
| Voltar | Categorias e depois Início | Volta à lista | Salva a posição e sai |

## Testar no PC

Só precisa do [Node.js](https://nodejs.org) 18 ou mais novo. Não há dependências para instalar.

```powershell
node scripts/simular.js
```

Abra http://localhost:8110. O simulador usa um provedor e um player de mentira, então não toca vídeo de verdade. Para testar, cadastre a lista `http://127.0.0.1:8120/lista.m3u`.

No teclado: setas, Enter (OK), Esc (Voltar) e PgUp/PgDn (CH+/CH−).

## Instalar na TV

**Você precisa de:**
- TV Samsung de 2017 ou mais nova (Tizen 3.0+), na mesma rede do PC
- Windows com Node.js e [Tizen Studio](https://samsungtizenos.com/), com a extensão de certificado da Samsung
- Um JDK, com a variável `JAVA_HOME` apontando para ele
- Uma conta Samsung, para criar o certificado

**1. Ligue o modo desenvolvedor.** Na TV, abra **Apps**, digite `12345`, ative o **Developer mode** e informe o IP do PC. Depois, segure o botão de desligar do controle até a TV reiniciar.

**2. Descubra o código da TV (DUID).**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File kit\instalar.ps1 -SoCodigo
```

**3. Crie o certificado.** No Certificate Manager do Tizen Studio, crie um perfil do tipo Samsung chamado `sintonia` e inclua o DUID da TV. Guarde uma cópia do certificado: sem ele, para atualizar o app é preciso desinstalá-lo antes.

**4. Embuta a lista, se quiser.** Crie `lista-inicial.json` na raiz do projeto. Sem esse arquivo, a lista é digitada na TV.

```json
{ "nome": "Minha lista", "url": "http://servidor/get.php?username=USUARIO&password=SENHA&type=m3u_plus" }
```

**5. Gere o pacote e instale.** Se o Tizen Studio não estiver em `C:\tizen-studio`, aponte a variável `TIZEN_STUDIO` para a pasta dele.

```powershell
node scripts/empacotar.js --perfil sintonia
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File kit\instalar.ps1 -Pacote build\Sintonia.wgt
```

Se houver mais de uma TV na rede, acrescente `-TV` e o IP dela.

## Trocar a lista pelo PC

Abra `Trocar lista.cmd`, cole o endereço novo, clique em **Testar** e depois em **Enviar para a TV**. Os favoritos e o histórico são mantidos.

A TV precisa estar ligada, na mesma rede e em modo desenvolvedor, e o certificado `sintonia` precisa estar neste PC.

## Desenvolvimento

O app é HTML, CSS e JavaScript puros, sem framework nem compilação. O vídeo usa o AVPlay, o player da própria Samsung.

| Pasta | Conteúdo |
|---|---|
| `app/` | O app que vai para a TV |
| `docs/` | Requisitos e arquitetura ([SDD](docs/SDD.md)) |
| `kit/` | Instalador para a TV |
| `pc/` | Programa que troca a lista |
| `scripts/` | Empacotamento, simulador e verificação de compatibilidade |
| `testes/` | Testes automáticos |

Antes de gerar uma versão, rode os testes e a verificação:

```powershell
node --test testes/leitura.test.js testes/reprodutor.test.js
```

```powershell
node scripts/checar-compat.js
```

**Compatibilidade:** a TV de 2017 usa o Chromium 47. Por isso, o código em `app/` não pode ter recursos mais novos, como CSS Grid, `var()`, `gap`, `async`, `?.` ou `??`.

**Nova versão:** altere o número em `app/config.xml` e em `app/js/main.js`.

## Segurança

O endereço da lista contém usuário e senha, e o pacote `.wgt` leva esse endereço, os dados do certificado e o código da TV. **Não publique nem envie esses arquivos a ninguém.** O `.gitignore` já deixa de fora `lista-inicial.json`, `build/`, `*.wgt`, `*.p12` e `SamsungCertificate/`.

## Licença

Código aberto sob a [licença MIT](LICENSE). Ela vale só para o código deste projeto, não para listas nem conteúdos de terceiros.
