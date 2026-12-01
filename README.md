# Preenche Passageiros

Numa emissão com nove viajantes, a tela "Dados dos viajantes" da Smiles pede nove vezes a mesma coisa: nome, último
sobrenome, CPF, nascimento, gênero, e-mail, telefone. É digitação demorada, feita com o cliente esperando, e
uma letra trocada não fica barata: vira custo de remarcação ou passageiro barrado no embarque. Se a demora for grande,
a sessão cai e o site mostra o "Ops, algo deu errado", e aí é refazer tudo.

A Preenche Passageiros faz essa digitação por você. Você cola os dados como o cliente mandou, confere, e ela preenche
os cartões.

**Manual de uso:** [MANUAL.md](MANUAL.md) (instalação, botões e o modelo de texto que não dá erro).

## O que você pode colar

O texto do jeito que chegou no atendimento, sem arrumar nada:

```
Ana Paula Souza
12/03/1985
CPF: 529.982.247-25

Bruno Lima, 111.444.777-35, 01/01/1990

ana@email.com
(82) 91234-5678
```

Uma pessoa por bloco ou por linha, com ou sem rótulos como `CPF:`. Um e-mail e um telefone soltos valem para todos.
Esse texto é lido ali mesmo, no seu navegador: nada sai do computador.

Se o texto vier bagunçado demais, o painel diz o que faltou ("falta a data de nascimento", "o CPF não confere") para
você corrigir. Se quiser, um botão **Ler com IA** manda esse texto para uma IA (Gemini, Claude ou ChatGPT) **com a sua
chave**. Sem clicar nele, nada sai do computador.

Dá para colar já na **tela de busca**: a extensão conta adultos, crianças e bebês, ajusta a quantidade na Smiles e
guarda a lista para a tela de viajantes.

## Como ela preenche

Ela segue as mesmas regras que a equipe segue à mão:

| Campo | Regra |
|---|---|
| Documento, voo nacional | Tipo **"Outro Documento Oficial"**, com o **CPF** como número. RG nunca é usado |
| Documento, voo internacional | **Passaporte obrigatório**: número, vencimento e país emissor. Passaporte vencido na data da viagem para tudo. A extensão percebe sozinha que a tela é internacional |
| Nome | Separados ("Nome: Joao Exemplo" / "Sobrenome: Teste Ficticio", ou editados no cartão): vão como você informou. Nome corrido: "Nome" leva o primeiro e os do meio, "Último sobrenome" só o último; Junior, Filho e Neto vão junto ("SILVA JUNIOR"). Sem acento, cedilha, apóstrofo ou hífen. Mais de 24 letras: ela avisa |
| Gênero | Pelo primeiro nome, com aviso para conferir. Nome que serve para os dois: você escolhe na lista |
| E-mail e telefone | Obrigatórios. Um só informado vale para todos; ninguém mandou: o contato padrão das opções |
| Datas | Data no futuro é a validade do passaporte, nunca o nascimento |
| Adulto, criança, bebê | Pela idade **no fim da viagem**, como a Smiles pede; se não bater com o lugar, ela recusa |

## Até onde ela vai

Na tela "Dados dos viajantes" aparece um botão laranja, **Passageiros**, no canto de baixo. Ele abre o painel da
extensão: você cola o texto e clica em **Ler dados**. Cada passageiro aparece num cartão para conferir,
com aviso amarelo no que vale olhar duas vezes e vermelho no que está faltando.

Depois, **Preencher todos** preenche todos os "Informar viajante", um depois do outro, mesmo que algum dê problema.
Só no fim ela clica em **Concluir e continuar**, e só nos viajantes em que tudo entrou e o site não reclamou de nada.
Os que ficaram com aviso vermelho você confere e confirma à mão. Quando termina, ela para.

**Ir para pagamento** ela nunca clica. Conferir a reserva inteira e pagar é sempre com você.

## Instalar

A extensão não está na loja do Chrome: você baixa daqui e o navegador carrega a pasta direto do seu computador.
Funciona no Chrome, Brave, Opera, Opera GX e Edge (no Firefox, não).

1. Nesta página, clique no botão verde **Code** → **Download ZIP**. Extraia o ZIP numa pasta fixa, por exemplo em
   Documentos, e não apague nem mova essa pasta depois: o navegador lê a extensão de lá.
2. Abra a página de extensões do navegador: `chrome://extensions`, `brave://extensions`, `opera://extensions` ou
   `edge://extensions`.
3. Ligue o **Modo do desenvolvedor** (chave no canto de cima; no Edge, no menu da esquerda). É ele que libera
   instalar extensões que não vieram da loja.
4. Clique em **Carregar sem compactação** e escolha a pasta extraída, a que tem o arquivo `manifest.json` dentro.

### Opções

Logo depois de instalar, abre a tela de opções. Tudo é opcional:

- **Contato padrão da emissão:** e-mail e telefone para quem veio sem.
- **IA para texto difícil:** escolha Gemini, Claude ou ChatGPT e cole a **sua** chave. Ela testa a chave e mostra
  "Chave salva e testada". Cada pessoa usa a própria chave: não compartilhe a sua nem mande por chat.

### Versão nova

Baixe o ZIP de novo, troque os arquivos da pasta e clique na setinha de recarregar no cartão da extensão, na página de
extensões. O passo a passo completo, para mandar para quem for instalar, está em [COMO-INSTALAR.txt](COMO-INSTALAR.txt).

## Privacidade (LGPD)

- **Texto:** lido só no seu navegador.
- **Passageiros guardados:** só na memória do navegador (`chrome.storage.session`). Somem ao fechar o navegador, depois
  de 3 horas, quando todos forem confirmados ou no botão "Apagar passageiros". Nunca vão para a nuvem.
- **Ler com IA:** só quando você clica. O texto vai para a empresa da IA escolhida, com a sua chave. **No plano grátis
  do Gemini, o Google pode usar o conteúdo enviado para melhorar os produtos dele.** Use só com a ciência de quem é
  dono dos dados.
- A chave fica só no seu navegador (`chrome.storage.local`). Nunca compartilhe a sua chave.
- O registro de cada ação (leitura que falha, erro da IA, preenchimento) fica só no painel, sem dados pessoais: o texto colado aparece só como forma (letras viram A, números viram 9). Nada é baixado sozinho; arquivo só se você clicar em "baixar o registro".
- **Avisar o erro:** só quando você clica. Manda esse mesmo registro e um comentário curto para o servidor dos avisos (`avisos/`, na Cloudflare), que recusa o que parecer dado pessoal e repassa para quem mantém a extensão.
- A extensão só roda em `smiles.com.br` e só fala com a IA que você escolheu.

## Como o código está organizado

| Arquivo | O que faz |
|---|---|
| `leitor.js` | Lê o texto colado e separa os passageiros |
| `regras.js` | Regras de negócio: idade, documento, país emissor, lugares, o que impede preencher |
| `smiles.js` | Tudo o que depende da página da Smiles (campos, listas, busca) |
| `registro.js` | Diário sem dados pessoais |
| `guardados.js` | Passageiros guardados na memória do navegador |
| `painel.js` | A tela do painel |
| `ia.js`, `background.js` | IA à escolha e service worker |
| `avisos/` | Servidor dos avisos de erro (Cloudflare Worker) |

## Testes

Para quem mexe no código: `npm install` e `npm test`. Os testes usam uma página simulada da tela de viajantes e da
busca (estrutura copiada das páginas reais, sem dados) e só dados inventados.
