# Manual da Preenche Passageiros

A extensão lê o texto dos passageiros que o cliente mandou e preenche a tela **"Dados dos viajantes"** da Smiles.
Você confere, ela digita. **Pagar é sempre com você**: ela nunca clica em "Ir para pagamento".

> Todos os dados deste manual são **inventados**.

---

## 1. Instalar (uma vez por computador)

1. Abra o **PowerShell** (menu Iniciar → digite "PowerShell") e cole esta linha:
   ```
   irm https://preenche-passageiros-atualizacao.kalepbaptista.workers.dev/instalar.ps1 | iex
   ```
2. No Chrome, abra `chrome://extensions`, ligue o **Modo do desenvolvedor** (canto de cima).
3. Se houver uma Preenche Passageiros antiga, clique em **Remover** nela.
4. Clique em **Carregar sem compactação** e cole a pasta que o instalador mostrou (ela já fica copiada).

Pronto. Daqui para frente ela **se atualiza sozinha** (a cada 30 minutos) e se recarrega quando você não estiver
usando a Smiles.

## 2. Opções (uma vez, opcional)

Clique no ícone da extensão (quebra-cabeça → Preenche Passageiros):

- **Contato padrão da emissão:** e-mail e telefone usados quando o cliente não mandar (por exemplo, os da agência).
- **IA para texto difícil:** escolha Gemini, Claude ou ChatGPT e cole a **sua** chave. Só é usada quando você clica em
  "Ler com IA". Sem chave, tudo o mais funciona.

## 3. Usar no dia a dia

### Na tela de busca (opcional, adianta)
1. Clique no botão laranja **Passageiros** (canto de baixo, à direita).
2. Cole o texto do cliente e clique em **Ler dados**.
3. Clique em **Ajustar quantidade na busca**: ela acerta adultos, crianças e bebês.
4. Escolha as datas e clique em **Buscar** você mesmo.

### Na tela "Dados dos viajantes"
1. O painel **Passageiros** abre sozinho nesta tela. Se você colou na busca, a lista já está lá. Se não, cole e clique em **Ler dados**.
2. Confira cada cartão de passageiro:
   - **Amarelo** = vale olhar de novo (ex.: gênero adivinhado pelo nome, país emissor que não veio).
   - **Vermelho** = falta algo; corrija no cartão antes de preencher.
   - **Sexo** e **País emissor** são listas: só aceitam o que a Smiles aceita.
3. Clique em **Preencher todos**. Ela preenche todos os viajantes e, no fim, clica em **Concluir e continuar** só nos
   que ficaram sem nenhum problema. Os que ficarem com aviso vermelho, confira e confirme você.
4. Confira a reserva inteira e vá para o pagamento **você**.

**Outros botões**
- **Preencher** (dentro de um cartão): preenche só aquele passageiro, sem confirmar.
- **Preencher no viajante N**: escolhe em qual lugar da Smiles aquele passageiro entra (o tipo — adulto, criança,
  bebê — tem que bater com a idade).
- **Apagar passageiros**: tira a lista da memória do navegador.
- **Ler com IA**: só aparece quando o texto não deu para ler; manda o texto para a IA escolhida, com a sua chave.

## 4. O texto ideal (não dá erro)

Um passageiro por bloco, com **linha em branco** entre eles, um dado por linha e com o rótulo na frente.
E-mail e telefone que valem para todos vão **soltos no fim**.

### Voo nacional

```texto
Nome: Ana Paula
Sobrenome: Souza Lima
Nascimento: 12/03/1985
CPF: 529.982.247-25
Sexo: F

Nome: Bruno
Sobrenome: Lima Neto
Nascimento: 01/01/1990
CPF: 111.444.777-35
Sexo: M

Nome: Pedro
Sobrenome: Souza Lima
Nascimento: 12/05/2018
CPF: 123.456.789-09
Sexo: M

contato@exemplo.com
(82) 91234-5678
```

### Voo internacional

```texto
Nome: Ana Paula
Sobrenome: Souza Lima
Nascimento: 12/03/1985
Passaporte: FX123456
Validade: 01/01/2031
Nacionalidade: Brasileira
Sexo: F

Nome: Carlos
Sobrenome: Mendez
Nascimento: 01/02/1980
Passaporte: AB123456
Validade: 10/10/2030
Nacionalidade: Venezuelana
Sexo: M

contato@exemplo.com
(82) 91234-5678
```

### Também funciona (forma curta)

Uma pessoa por linha, separando com vírgula:

```texto
Ana Paula Souza Lima, 529.982.247-25, 12/03/1985
Bruno Lima Neto, 111.444.777-35, 01/01/1990

contato@exemplo.com
(82) 91234-5678
```

### Regras que a extensão segue

| Dado | Como escrever | O que ela faz |
|---|---|---|
| Nome e sobrenome | Separados com `Nome:` e `Sobrenome:` (melhor) ou o nome completo numa linha | Nome completo numa linha: o "Último sobrenome" da Smiles fica com a última palavra (Junior, Filho, Neto vão junto: "SILVA JUNIOR"). Tira acentos, cedilha, apóstrofo e hífen. Com `Nome:` e `Sobrenome:` separados, vai **exatamente como veio** (no internacional tem que bater com o passaporte). Só no nome completo numa linha: se o Nome passar de 24 letras, as últimas palavras passam para o Último sobrenome ("dos Santos" vai junto), com aviso amarelo — mesma regra do Central MP |
| Nascimento | `DD/MM/AAAA`, ano com 4 números | Adulto, criança ou bebê pela idade **no fim da viagem**, como a Smiles pede |
| CPF | Com ou sem pontos | CPF que não confere (número trocado) é recusado e avisa |
| Passaporte | `Passaporte: AB123456` | Obrigatório em voo internacional |
| Validade | `Validade:` ou `Val.` | Data no futuro sem rótulo também vira validade. Vencido na data da viagem: não confirma |
| Nacionalidade | `Nacionalidade: Brasileira` ou só `Brasileiro` | Vira o país emissor. Sem nacionalidade: **Brasil**, com aviso amarelo |
| Sexo | `Sexo: F` / `Sexo: M` | Sem isso, ela adivinha pelo nome (aviso amarelo); nome que serve para os dois fica para você escolher |
| E-mail e telefone | Soltos no fim do texto | Um só vale para todos. Ninguém mandou: usa o contato padrão das opções |

### O que costuma dar erro (e como evitar)

- **Ano com 2 números** (`12/03/85`): escreva `12/03/1985`.
- **CPF com número trocado:** ela avisa "o CPF não confere"; peça de novo ao cliente.
- **Nome grande demais** (nem passando palavras de um campo para o outro cabe em 24 letras): abrevie os nomes do meio.
- **Telefone colado no meio da pessoa sem rótulo** quando o CPF também não tem rótulo: use `CPF:` e `Tel:`.
- **Mais passageiros do que viajantes na página:** refaça a busca com a quantidade certa.

## 5. Deu erro? Avise

Depois de cada leitura que falha e de cada preenchimento, aparece **Avisar o erro**. Escreva, se quiser, o que deu
errado (**sem dados do cliente**) e clique. Vai só o registro da ação, **sem dados pessoais** (nomes e números viram
"Aaaa" e "9999"). A correção chega sozinha pelo atualizador.

Sem internet? Use **baixar o registro** e mande o arquivo.

## 6. Privacidade (LGPD)

- O texto é lido **no seu navegador**; nada sai do computador, a não ser que você clique em "Ler com IA".
- A lista de passageiros fica só na memória do navegador e some ao fechar o navegador, em 3 horas ou quando todos forem
  confirmados.
- Nada é baixado no computador sem você pedir.
- O "Avisar o erro" nunca leva nome, documento, e-mail ou telefone.
