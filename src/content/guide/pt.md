# Guia de uso

O Qipu é um só lugar para todo o trabalho de ler e escrever na pesquisa: guardar bibliografia, lê-la e destacá-la, trabalhar com o seu próprio material (cadernos de campo, entrevistas, documentos), fazer anotações e escrever. Este guia explica como cada parte funciona e sugere boas maneiras de usá-la.

> O Qipu tem duas versões. A **versão online** funciona no navegador e guarda seus arquivos no seu Google Drive. A **versão para computador** (em breve) funciona no seu computador, sem internet, e guarda seus arquivos em uma pasta dele. Tudo neste guia funciona igual nas duas, exceto onde se diz o contrário.

## A ideia: seus arquivos são seus

Tudo o que você faz no Qipu existe também como um arquivo comum e aberto, que é seu e que você pode abrir com outros programas, mesmo sem o Qipu:

- seus **PDFs** ficam como estão, nunca são alterados;
- suas **notas** são arquivos **Markdown** (`.md`), que qualquer editor de texto, Obsidian, Zettlr ou Pandoc abre;
- seus **destaques** podem ser gravados em uma cópia do PDF como anotações padrão, que Acrobat, Pré-Visualização ou Zotero leem;
- sua **biblioteca** é salva em **CSL-JSON** e **BibTeX**, os formatos que todo gerenciador de referências entende.

O Qipu é uma maneira de trabalhar sobre esses arquivos. Se um dia você deixar de usá-lo, seu trabalho continua com você.

## Para começar

Na primeira vez que você entra, o Qipu oferece um tour rápido: cinco cartões curtos na sua própria tela (com **Pular** você sai quando quiser). Depois, **Primeiros passos**, uma lista curta no painel esquerdo, acompanha você no primeiro texto, no primeiro destaque, na primeira nota e na primeira citação. Cada passo se marca sozinho quando você o faz, e um clique leva você até o lugar certo. O **×** oculta a lista. Para ver qualquer um dos dois de novo: *Configurações → Ajuda e sugestões*. O Qipu lembra disso na sua conta, então você vê uma vez só, não uma por computador.

1. **Entre.** Online, com a sua conta do Google. A versão para computador não vai precisar de conta.
2. **Escolha para onde vão seus arquivos.** Online, o Qipu pede uma pasta do seu Google Drive (por padrão, ele cria `Qipu/`). O Qipu só vê os arquivos que cria ali ou os que você escolhe para ele, nunca o resto do seu Drive.
3. **Traga o que você já tem.** Com **+ Adicionar → Bibliografia → Importar biblioteca** você pode importar uma biblioteca inteira do Paperpile (a exportação JSON dele, a mais completa) ou de qualquer gerenciador de referências em **BibTeX**, junto com os PDFs. Antes de importar, o Qipu mostra o que encontrou; clique no título de uma referência para conferir ou corrigir os dados dela na tela de dados de sempre. O que você não abrir é importado como vem. As referências com estrela no Paperpile recebem a tag **⭐**.
4. **Ou comece a adicionar um por um** com **+ Adicionar**, ou soltando PDFs em qualquer parte da tela. Enquanto a sua biblioteca está vazia, ela mostra quatro formas de começar bem no meio: **Adicionar bibliografia**, **Adicionar uma fonte**, **Importar sua biblioteca** e **Criar uma nota**.

## Três tipos de coisas

Tudo o que está na sua biblioteca é um **item**, de um de três tipos, cada um com a sua cor:

- **Bibliografia:** o que foi publicado (artigos, livros, capítulos, teses, relatórios…). O Qipu preenche os detalhes (autores, ano, periódico…) a partir de catálogos públicos.
- **Fontes:** o seu próprio material de pesquisa: cadernos de campo, entrevistas, documentos de arquivo, páginas web, publicações em redes sociais. Você pode criar seus próprios tipos (por exemplo "Lista de preços"). **As fontes nunca são pesquisadas na internet nem enviadas a outros serviços: ficam na sua biblioteca do Qipu e no seu próprio Google Drive.**
- **Criações:** o que você mesmo faz: notas de texto, **matrizes** (tabelas para a análise) e **quadros** (espaços de cartões e setas).

## Sua biblioteca

- **A lista** mostra tudo junto. Escolha as colunas, clique no título de uma coluna para ordenar e clique em qualquer tag, projeto ou item para filtrar por ele ou abri-lo.
- **Autores:** clique no nome de um autor, na lista ou em *Info*, para ver tudo o que essa pessoa escreveu ou organizou na sua biblioteca. Quando são mais de dois, *et al.* mostra todos. O filtro aparece como um selo acima da lista; o **×** só desliga o filtro. Se a mesma pessoa está escrita de maneiras diferentes (*Mauss, M.* e *Mauss, Marcel*), uma linha amarela oferece **Revisar nomes**: uma janela com os nomes que podem ser esse autor, onde você diz se são a **mesma pessoa** ou **pessoas diferentes**, desfaz uma resposta ou une outros dois nomes. Nomes que só mudam em acentos, maiúsculas ou pontuação são unidos automaticamente. Para revisar todos os nomes da biblioteca de uma vez, abra **Filtrar → Revisar nomes** sem nenhum autor escolhido. Suas referências sempre mantêm os nomes como estão escritos.
- **Selecione** itens com as caixinhas (Shift seleciona um intervalo; a caixinha de cima seleciona todos). A barra acima da lista age sobre todos de uma vez; os botões são ícones, e o nome aparece quando você passa o ponteiro por cima: **Fazer** (o lápis), **Tag**, **Adicionar a um projeto**, **Exportar** (copiar as referências, baixar os arquivos, com ou sem anotações, ou um arquivo BibTeX ou RIS, para outros gerenciadores de referências) e **Excluir** (vão para a lixeira, depois de perguntar duas vezes). Enquanto nada está selecionado, a barra continua ali, em cinza. À direita ficam os filtros e a busca que você está usando, como pequenas etiquetas que você pode tirar uma a uma; quando não cabem, **+N** mostra as outras.
- **Fazer uma nota, matriz ou quadro com a lista:** o lápis dessa barra faz um com os itens marcados e as passagens que aparecem abaixo de cada um (para usar tudo o que a lista mostra, marque a caixa do topo). Uma **nota** cita cada item e copia suas passagens, cada uma com sua página; um **quadro** tem um cartão por item com suas passagens abaixo; uma **matriz** tem os itens como linhas e a busca como coluna (ou adiciona a busca como coluna de uma matriz que você já tem). Com mais de 50 itens, pergunta antes; uma nota ou quadro de mais de 300 não é feito (restrinja a busca ou marque menos).
- **O grafo:** o ícone à direita da barra de busca (uma lista ou um grafo; passe o ponteiro para ler “Mudar para a visão de grafo” / “Mudar para a visão de lista”) alterna a biblioteca entre a lista e um mapa dos mesmos itens. Cada item é um ponto, da cor do seu tipo (referência, fonte, nota) e maior quanto mais conectado; uma linha contínua é uma citação (uma nota que cita uma referência com `@`) e uma linha tracejada, um `[[link]]` entre notas. Sua busca e seus filtros também valem para o grafo. Passe o cursor sobre um ponto para ver o título e destacar seus vizinhos, clique para selecioná-lo (o grafo se centraliza nele e os detalhes aparecem no painel direito, como na lista; para abri-lo, clique no título ali ou dê um duplo clique no ponto; clique num espaço vazio para desmarcar), arraste um ponto para movê-lo, arraste o fundo para deslocar e use a roda (ou o gesto de pinça) para aproximar e afastar. Sua escolha (lista ou grafo) fica lembrada neste dispositivo. O cartão **Opções**, flutuando no canto superior esquerdo do grafo (clique no título para ocultá-lo ou mostrá-lo), escolhe o que mostrar: quais linhas (`[[links]]`, citações, itens do mesmo quadro), as tags e os projetos como pontos extras ligados aos seus itens (clicar em um filtra a biblioteca por ele) e se os itens sem linhas ficam ocultos. Suas escolhas ficam lembradas neste dispositivo. O ponto de uma referência leva o nome *sobrenome, ano* (*Malinowski, 1922*). Funciona igual na versão online e na de desktop.
- **Quem cita quem:** o Qipu pode ler o texto dos seus PDFs e encontrar onde um item da sua biblioteca cita outro, em qualquer parte do texto (uma bibliografia, uma nota de rodapé, o corpo): pelo DOI ou ISBN, ou pelo título junto ao autor. Tudo acontece no seu próprio computador; nada é enviado para lugar nenhum. No cartão **Opções** do grafo, **Buscar citações** lê os itens que ainda não leu (e **Ler tudo de novo** recomeça do zero). Ele pede confirmação e depois uma janela cobre o app enquanto lê, com uma barra de progresso e o número de citações encontradas; deixe a aba aberta, e você pode **Parar** quando quiser (o que já foi lido fica guardado). Depois da primeira leitura, o que você adicionar é lido sozinho alguns segundos mais tarde (até 10 itens de uma vez; uma importação maior espera o botão). O resultado é uma linha nova no grafo, **Citações entre obras (→)**, uma seta do item que cita para o citado, que você pode desligar no mesmo cartão. Só os seguros e os confirmados são desenhados. No painel direito de um item, **Citações** os lista com a página, em **Cita** e **Citado por** (os quatro primeiros; **Ver mais** para o resto), e uma linha amarela diz quantos **possíveis** esperam revisão. Uma citação por autor e ano (“Geertz 1973”) é um deles, e só conta quando um único item da sua biblioteca corresponde. **Revisar** mostra os trechos do texto do item que citam algo, com um cartão por obra: verde está confirmada, amarelo espera o seu **Sim, é esta**, vermelho não está na sua biblioteca (**Adicionar à biblioteca**). O **×** a remove de vez; selecione um trecho para marcar uma citação que escapou (**Ver o texto completo** para chegar a qualquer trecho); **Salvar** registra as suas decisões e nunca modifica o PDF. **Buscar citações** ali lê toda a biblioteca de novo, depois de perguntar, e **Copiar como BibTeX** copia as referências que ele cita. PDFs escaneados sem texto não podem ser lidos.
- **O painel direito** mostra os detalhes do que está selecionado (clique no título ali para abri-lo): informações, comentário, tags, palavras-chave, projetos e as notas que o usam. Abaixo do título, pequenos botões com ícone editam os detalhes, abrem o arquivo no seu Google Drive, baixam o item (exportam, se for uma nota) e o movem para a lixeira; passe o ponteiro por cima para ver o nome.
- **O menu ⋯** de cada linha edita os detalhes, abre o item ou o manda para a lixeira.
- **Navegar:** o que você abre substitui a lista no mesmo lugar. **← Voltar**, na barra de cima, volta ao que você abriu antes, passo a passo (uma nota → o texto que ela cita → outra nota…); no primeiro item aparece **← Biblioteca**. O **logo do Qipu** sempre leva você à biblioteca, que mantém sua busca, filtros e seleção. Ao lado do botão você vê o que está aberto: *autor, ano: “título”* se for um texto, o título se for uma criação (deixe o ponteiro em cima para ler inteiro). A aba do navegador mostra *autor, ano* na bibliografia e o título no resto. Quando abrir ou criar algo leva um momento, um pequeno cartão diz o que está acontecendo (**Abrindo…** e o nome do item, **Criando nota…**); voltar a uma página que você visitou há pouco é instantâneo.
- **A lixeira** guarda o que você exclui até você esvaziá-la, e dali você pode restaurar qualquer coisa. Ao esvaziá-la, os arquivos vão para a lixeira do seu Drive, onde ficam 30 dias.

## Adicionar bibliografia e fontes

- **Uma só tela de dados.** Venha como vier uma referência (um PDF do seu computador ou do Drive, um DOI ou ISBN, à mão, ou de uma biblioteca importada), os dados dela são conferidos na mesma tela e com os mesmos campos. À mão ela começa vazia; senão, mostra o que já se sabe e você completa ou muda o resto. Os campos seguem o que os estilos de citação pedem para cada tipo: um capítulo tem o título e os organizadores do livro, uma tese o seu tipo (doutorado, mestrado…) e a universidade, etc. Os campos menos usados (ISSN, idioma, resumo, data de acesso…) ficam em **Mais campos**.
- **+ Adicionar → Bibliografia** ou **Fontes:** escolha PDFs do seu computador ou do Google Drive (Google Docs também). Para uma fonte, você também pode **colar um texto**, ou salvar **uma página web ou publicação pelo link**; em Bibliografia você também pode adicionar **uma referência sem PDF** ou **importar uma biblioteca inteira** (no fim da janela).
- **Páginas web e publicações em redes sociais:** para guardar uma página como está hoje, abra-a no seu navegador e escolha **Imprimir → Salvar como PDF**. Depois adicione esse PDF como fonte e escolha o tipo *Página web* ou *Publicação em rede social*. O formulário pede o site (ou a plataforma: Facebook, Instagram, TikTok…), o link e a data em que você a consultou (hoje, já preenchida); uma publicação também pede o usuário de quem a escreveu (@…), a hora em que foi publicada, o que é (Foto, Vídeo, Atualização de status, Comentário…) e o **texto da publicação**: copie-o exatamente, com hashtags, links e emojis. O título se preenche sozinho com as primeiras 20 palavras, como pedem os estilos de citação (você pode mudá-lo), e a busca da biblioteca encontra palavras do texto. Se você ainda não tem o PDF, use **+ Adicionar → Fonte → Uma página web ou publicação, pelo link**: ela é salva com os dados e o link, e você anexa o PDF depois com **Anexar PDF**. Se o link já está na sua biblioteca, o formulário avisa. Uma publicação também pode guardar uma captura de tela em vez de um PDF (veja *Imagens*, mais abaixo). Nas citações, uma publicação fica assim em APA: *Gates, B. [@BillGates]. (2020, May 3). … [Post]. X.*, e (Gates, 2020) no texto.
- **Imagens (fotos, capturas de tela):** adicione arquivos JPG, PNG ou WebP com **+ Adicionar → Fontes**, ou solte-os em qualquer lugar. Uma imagem é sempre uma fonte do tipo *Imagem*; o formulário pede o autor ou fotógrafo/a, a data, o local e o suporte (fotografia, captura de tela…). O arquivo fica como está na sua pasta do Qipu, com um nome feito a partir dos dados. Abra-a para dar zoom e marcá-la com as mesmas ferramentas de um PDF: quadrados, círculos, estrelas, caneta, comentários e as cinco cores, com tags, notas e *Baixar PDF anotado*. Uma imagem não tem texto, então não há busca dentro dela nem número de página. Fotos do iPhone (HEIC) ainda não podem ser adicionadas: exporte-as antes como JPG.
  - **Em uma nota:** solte uma imagem em uma nota e, quando você salvar os dados, a foto aparece onde você a soltou. No Markdown da nota é uma imagem padrão, `![Título](../Arquivo.jpg)`, que o Obsidian e o Pandoc também mostram; se você mudar os dados da imagem, a nota acompanha. **As exportações para Word e Google Docs** incluem a foto.
  - **Em um quadro:** o cartão de uma imagem mostra a foto.
  - **A captura de uma publicação:** a uma publicação em rede social salva pelo link você pode dar uma captura de tela em vez de um PDF: abra-a e solte a imagem (JPG, PNG ou WebP) na área para anexar.
  - **Baixar → com anotações**, na biblioteca, dá uma imagem com marcas como um PDF com a foto e as suas marcas.
- **Colar um texto** (uma entrevista, notas de campo, um documento): preencha os dados e cole o texto, e o Qipu o transforma em um **PDF** na sua pasta do Qipu, com o mesmo tipo de nome dos seus outros PDFs. Ele é feito no seu próprio computador e fica na sua biblioteca do Qipu e no seu Drive. A partir daí é um PDF como qualquer outro: você pode destacar, anotar, buscar, citar com número de página e baixar anotado. O PDF traz no topo o título, o autor ou o alias da pessoa entrevistada e a data, tem as páginas numeradas e mantém seus parágrafos e quebras de linha; Markdown como `# título`, `**negrito**`, `*itálico*`, listas (`- `) e citações (`> `) aparece formatado. Os textos colados antes desta mudança ficam como estavam, na visualização de texto.
- Quando um PDF chega, o Qipu **o lê** no seu navegador ou computador: o texto de cada página (para que você possa buscar nele) e qualquer DOI ou ISBN que ele tenha.
- **Só para a bibliografia,** o Qipu busca os detalhes a partir desse DOI, ISBN ou título e mostra um formulário para você conferi-los antes de salvar. Confira: as citações e os nomes dos arquivos são feitos com eles.
- Embaixo nessa janela, **Salvar** salva o PDF e fecha a janela (com vários PDFs, primeiro passa para o próximo). Se você sair antes de salvar todos (**Cancelar**, **×** ou um clique fora), o Qipu pergunta: **Manter, completar depois** os deixa na sua biblioteca para terminar com ⋯ → Editar detalhes; **Remover** os tira da sua biblioteca, e as cópias na sua pasta do Qipu vão para a lixeira do seu Drive.
- **Uma referência sem PDF:** escolha **+ Adicionar → Bibliografia → Adicionar à mão**. Na janela que abre, digite ou cole um **DOI, ISBN ou link** na caixa de cima e clique em **Buscar** (ou Enter): o Qipu busca os detalhes e preenche o formulário abaixo, para você conferir e salvar. Uma pequena etiqueta diz o que o Qipu reconheceu (DOI, ISBN, ISSN, Link…). Só o DOI ou o ISBN é enviado aos catálogos públicos.
  - O link da página de um artigo costuma conter o DOI, e o Qipu o usa. Para qualquer outra página web, o link fica preenchido no formulário e você completa o resto (a extensão do Qipu para o navegador, mais abaixo, lê a página). Se a página já está na sua biblioteca, o Qipu avisa, mesmo quando o link está escrito um pouco diferente (com ou sem `www.` ou `https`, uma `/` no final, ou trechos de rastreamento como `?utm_source=…`).
  - Um **ISSN** identifica uma revista, não um artigo nem um livro: digite o DOI do artigo ou o ISBN do livro.
  - Se nada for encontrado (ou você estiver sem conexão), o formulário mantém o que você digitou; complete o resto à mão.
  - Se a referência **já estiver na sua biblioteca**, o Qipu avisa e oferece abri-la ou adicioná-la mesmo assim.
  - **Sem DOI nem ISBN,** deixe a caixa vazia e escreva os dados no formulário. Quando já houver um título, **Buscar pelo título** procura por ele na internet (só o título é enviado) e mostra o que encontra: clique em **Usar** no certo, se estiver lá.
  - Funciona igual on-line e na versão para computador; buscar os detalhes precisa de conexão com a internet.
- **Pelo navegador, com a extensão do Qipu** (primeira versão, em teste; para Chrome, Edge e Brave, com a versão online): na página de um artigo, clique no botão do Qipu ao lado da barra de endereços. O Qipu lê os detalhes que a página dá (título, autores, ano, revista, DOI…), completados pelos catálogos públicos quando há um DOI ou ISBN. A janela mostra só o título, os autores e o ano: abra **Ver detalhes** para conferir ou corrigir tudo, e para escolher um projeto e tags (você também pode fazer isso logo depois de adicioná-la). Depois clique em **Adicionar**.
  - Se o Qipu não estiver aberto, ele abre em uma aba atrás da página que você está lendo e salva a referência sozinho. Se ele pedir para entrar, entre: enquanto isso, nada se perde. O número sobre o botão diz quantas estão esperando.
  - Se a obra **já estiver na sua biblioteca** ou na lixeira, ele avisa primeiro e oferece abri-la ou restaurá-la; você ainda pode adicioná-la como uma nova entrada. **Desfazer** manda para a lixeira do Qipu o que você acabou de salvar.
  - Se a página não diz que obra é, o título e o link já vêm preenchidos, e você completa o resto.
  - **Ela também salva o PDF** quando a página oferece um e o seu acesso permite (o da sua universidade, por exemplo): ele fica anexado no Qipu e copiado no seu Drive. Na primeira vez, ela pede permissão ao navegador para buscar arquivos nos sites das revistas; o navegador a chama de acesso a todos os sites, mas o Qipu a usa só para o que você salva. Se você escolher *Só as referências*, elas são salvas sem o PDF; para mudar isso, clique no botão do Qipu em uma página de resultados do Google Acadêmico e depois em **Buscar os PDFs…**.
  - Se o site não der o PDF, o Qipu diz o que ele respondeu. Abra a página do artigo, ou o PDF, e clique ali no botão do Qipu: alguns sites só respondem aos seus visitantes, não a uma lista de resultados. Se o PDF for baixado em vez de abrir, adicione-o com **Anexar PDF** (mais abaixo).
  - **Quando há um PDF**, na página de um artigo ou aberto no navegador, você escolhe: **Adicionar com PDF**, **Adicionar sem PDF** ou **Adicionar o PDF a um item que você já tem…**. Se o Qipu vê que a obra já está na sua biblioteca sem o PDF, ele sugere primeiro **Adicionar o PDF**; se ele não perceber, encontre-a com esse último botão, por título, autor ou ano. Uma referência que já tem o arquivo não pode ser escolhida: nada é substituído. Um PDF raramente diz que obra é, então, quando o Qipu não tem certeza, ele pede que você confira os detalhes.
  - **Uma setinha verde** no botão do Qipu quer dizer que a página parece ter um PDF para salvar. É uma pista: alguns sites têm um e a seta não aparece, e às vezes o PDF exige assinatura. Quem a mostra é o próprio navegador: o Qipu não fica sabendo que páginas você visita.
  - A extensão só lê uma página quando você clica no botão dela ali, exceto as listas do Google Acadêmico, SciELO, Redalyc, Dialnet e JSTOR, onde ela põe os botões sozinha. Ela salva só aquilo em que você clica, e não tem acesso ao seu Google Drive.
  - **No Google Acadêmico**, cada resultado tem à direita um botão **+ Qipu**: um clique a salva. O botão diz como ela está: **✓** já está na sua biblioteca (um clique a abre; *PDF* quer dizer que tem o PDF), **!** está salva, mas convém conferir os detalhes, **↺** está na lixeira do Qipu (um clique a restaura), **…** está esperando o Qipu abrir.
  - **Em outras listas**, o botão **+ Qipu** fica embaixo de cada título. Na SciELO, Redalyc, Dialnet e JSTOR ele aparece sozinho. No número de uma revista, em um repositório universitário ou na busca de outro site, clique no botão do Qipu na barra do navegador e os botões aparecem; se a página não for mesmo uma lista, clique em **Salvar a própria página** na janelinha. Se em uma lista eles não aparecerem, abra o artigo e salve de lá.
  - Depois de salvar, um cartão pequeno embaixo à esquerda permite escolher um projeto e tags, desfazer ou abri-la no Qipu. O Qipu pega os detalhes dos catálogos públicos quando título, autor e ano coincidem; se não, do que a lista mostra, que pode abreviar os nomes e pode ter erros: é isso o **!**.
- Os arquivos são renomeados `Sobrenome_Ano.pdf` na sua pasta.
- Se você adicionar **o mesmo PDF duas vezes**, o Qipu percebe e oferece abrir o que você já tem.
- **Anexar um PDF depois** a uma referência que não tem (uma adicionada por DOI, ISBN ou à mão, ou importada sem o arquivo): abra-a e **solte o PDF** na área da página dela, clique para **escolhê-lo do seu computador**, ou use **Escolher do Google Drive**. Você também pode usar **Anexar PDF…** no menu ⋯ da linha ou no painel Info, ou simplesmente **soltar o PDF sobre a linha da referência** na biblioteca. O PDF vai para a sua pasta do Qipu com o nome da referência (`Sobrenome_Ano.pdf`), é lido para a pesquisa, e se já tiver destaques o Qipu oferece importá-los escolhendo as cores. A referência mantém tudo: dados, chave de citação, etiquetas, projetos, notas e citações; a página dela passa a ser o leitor.
  - Se o DOI ou o ISBN do PDF não for o da referência, o Qipu avisa: *Este PDF parece ser outra obra*; se o mesmo PDF já for outro item, ele diz e oferece abri-lo. Você pode **Anexar mesmo assim** ou **Cancelar**.
  - O arquivo original não é alterado: o Qipu o copia para a pasta dele. Funciona do mesmo jeito na versão online e na versão para computador.

## Ler e destacar

- **Destacar:** selecione um texto e aperte uma tecla de **1 a 5** (ou clique em um ponto de cor). Cada número é uma cor.
- **Dê nomes às suas cores** ("1 = argumento central", "2 = discordância"…) em *Editar cores*: elas viram uma forma leve de codificar o que você lê. Mudar uma cor muda todos os destaques que a usam.
- **Continue um destaque** em outra linha ou página: ele vira uma só citação, unida com "(…)".
- **Formas e caneta** (quadrado, círculo, estrela, à mão livre) e **comentários** na página ficam na barra de ferramentas. **⌘Z** (Ctrl+Z) desfaz.
- **Clique em um destaque** (ou no seu **⋯** na aba *Anotações*) para mudar a cor, adicionar tags, copiá-lo com a citação, criar uma nota a partir dele ou excluí-lo.
- **Vários destaques de uma vez:** marque-os na aba *Anotações* (a caixinha no início da barra marca todos os que aparecem, depois da busca e do filtro de cor) e use os três botões da barra que fica abaixo dos filtros de cor (os nomes aparecem ao passar o mouse): o lápis, **Criar**, faz uma **nota** ou um **quadro** com eles; a etiqueta, **Adicionar tag**; e a lixeira, **Excluir**. Excluir destaques pergunta uma só vez.
- **Números de página:** as citações usam a página **impressa** ("p. 17"), não o número de página do PDF. Se não coincidirem, clique no número da página no leitor e diga em que página impressa o PDF começa.
- **Onde você parou:** ao reabrir um PDF, você volta para a página em que estava, e num texto colado ou Google Doc, para onde tinha rolado. Isso fica guardado em cada computador ou navegador separadamente (na versão online, limpar os dados do navegador apaga). Se você abre um destaque, um resultado de busca ou uma citação, vai para esse lugar.
- **O painel da direita** abre em *Info* (sempre a primeira aba, aqui e em notas e quadros; uma matriz tem só *Info*); ao lado ficam *Anotações* e *Buscar*. Info termina com **Citações** e **Criações**: as suas notas sobre o texto e, depois, os quadros e matrizes em que ele está, com **+ Nova nota** para escrever outra. As listas longas mostram os primeiros; clique em **mais** para ver todos. Na biblioteca, ao selecionar uma nota você vê ali o começo do texto dela, em uma caixa colorida; para editá-la, abra a nota.
- **Destaques feitos em outros lugares** (Acrobat, Pré-Visualização, Zotero…) são encontrados quando você adiciona o PDF (ao enviá-lo, ao importá-lo com a sua biblioteca ou ao anexá-lo a uma referência): o Qipu diz quantos há e deixa você escolher as cores antes de trazê-los. Isso acontece só nesse momento: *Processar* lê de novo o texto de um PDF, mas não traz os destaques dele. O PDF em si nunca muda.
- **Baixar o PDF anotado** dá a você uma cópia com todos os seus destaques como anotações de PDF padrão. O original nunca é tocado.

## Notas

- Uma nota é **Markdown** que se lê como texto formatado: os símbolos ficam ocultos, menos na linha em que você está escrevendo.
- **Listas:** comece uma linha com `- ` ou `1. ` (ou use os botões). Um item longo que ocupa várias linhas fica alinhado sob o próprio texto, também nos níveis aninhados; o Markdown não muda.
- Digite `#` para adicionar uma **tag** (`#andes/ayni`) e `[[` para **vincular** outra nota. Renomear uma nota atualiza todos os vínculos para ela.
- **Solte um PDF em uma nota** e ele é adicionado primeiro à sua biblioteca, com o formulário de detalhes de sempre; quando você salva, a citação dele (`[@chave]`) aparece onde você o soltou. Uma nota nunca guarda uma cópia de um arquivo: tudo vive na sua biblioteca.
- **Crie uma nota a partir de destaques:** marque-os na aba *Anotações*, clique no lápis (*Criar*) e escolha **Nota**, ou clique em um e escolha *Criar nota*: cada trecho chega com a sua citação, vinculado ao seu lugar no texto.
- **Exporte** uma nota para **Word** ou **Google Docs** (com citações e lista de referências), ou baixe o Markdown dela.

## Citar enquanto você escreve

- Digite `@` em uma nota (ou use o botão @) e busque por autor, título ou chave. **Enter** insere a citação; para um destaque, insere o trecho com a citação. **Shift+Enter** insere a **referência completa** da obra, como em uma lista de referências (útil para um programa de disciplina ou uma lista de leituras); para um destaque, insere só a citação.
- As citações são escritas na forma padrão do Pandoc, `[@mauss1925, p. 81]`, então seus arquivos `.md` também funcionam no Pandoc, Quarto, Zettlr e Obsidian. No Qipu elas aparecem no seu estilo: "(Mauss, 1925, p. 81)".
- Clique em uma citação para ver a referência completa, mudar a página, abrir o texto naquele lugar ou mudar como ela aparece: **(Mauss, 1925)**, **Mauss (1925)**, **(1925)** ou a **Referência completa**. Uma referência completa é salva como `[@mauss1925]{.full}`; outros apps a leem como uma citação comum. Ao exportar, ela aparece completa no texto, e a obra também entra na lista de referências.
- Escolha seu **estilo de citação** em *Configurações → Citações*: APA, Chicago, MLA, Harvard, AAA, ou qualquer outro estilo como arquivo `.csl`. As citações seguem o idioma que você escolher em *Configurações → Idioma* (espanhol, inglês ou português): “y”, “and” ou “e”, “comunicação pessoal” e assim por diante.
- **Revisar citações** (o botão acima do texto de uma nota) encontra as citações que você escreveu à mão ou em outro app: autor e ano como *(Mauss 1925: 12)* ou *Mauss (1925)*, várias obras ou anos juntos, *Ibid.*, referências completas em notas de rodapé ou listas, e DOI. Uma janela mostra a sua nota com cada uma destacada, e à direita um cartão por citação. **Verde** está pronta; **amarelo** precisa que você escolha ou confirme (vários itens correspondem, o nome pode ser um lugar, ou ela remete à citação anterior); **vermelho** não está na sua biblioteca. Clique em um cartão ou em um destaque para mudar o item ou a página; **×** tira a citação da lista. Para adicionar uma que escapou, ou para esticar ou encurtar um destaque, selecione o texto e toque em **Marcar como citação**. **Aplicar** transforma as verdes em citações do Qipu, que seguem o seu estilo de citação; as amarelas e vermelhas ficam como você escreveu, e ⌘Z desfaz tudo de uma vez. Para uma obra que não está na sua biblioteca, **Adicionar à biblioteca** abre o formulário de referência nova com o que a nota diz e a procura em catálogos públicos: pelo DOI ou ISBN, se houver, senão pelo título. Nada mais da sua nota é enviado. Um autor e ano soltos podem não bastar para encontrar a obra.

## Matrizes

Uma matriz mostra um tema ao longo das suas fontes: **uma linha por fonte** e **uma coluna por busca** (palavras, tags de destaques, ou as duas). Cada célula guarda os destaques que correspondem, e cada um abre o texto no seu lugar. Ela se atualiza sozinha: marque um novo destaque com uma tag e ele aparece. As células vazias continuam visíveis, porque a ausência também é um dado.

Crie uma a partir de uma busca na biblioteca (o lápis acima da lista → **Matriz**; marque fontes antes para que sejam as linhas) ou em **+ Adicionar → Criações → Matriz**.

- **Quais fontes são linhas:** clique em **Editar linhas**, no cabeçalho da primeira coluna. Ali estão os filtros da biblioteca (tipos, projeto, tags, anos…), as fontes que você adicionou à mão e as que tirou. As linhas continuam seguindo esses filtros: uma fonte nova que passa por eles aparece sozinha.
- **Colunas:** clique no cabeçalho de uma coluna para mudar suas palavras ou tags, movê-la ou removê-la; **+ coluna** adiciona uma. Com várias tags, escolha **qualquer uma** ou **todas ao mesmo tempo** (onde os códigos se cruzam).
- **As células mostram** *Só anotações* ou *Anotações + texto*: a escolha no começo da barra vale para a matriz toda, e uma coluna pode escolher do seu jeito (no cabeçalho dela). Uma coluna com tags fica nas anotações.
- O título e as propriedades ficam no lugar quando você rola a tabela para os lados.

## Quadros

Um quadro é um espaço para pensar visualmente: **cartões** de texto ligados por **setas**. Use-o para mapear conceitos, esboçar a estrutura de um capítulo ou mostrar como suas fontes se relacionam.

- Crie um em **+ Adicionar → Criações → Quadro**, ou a partir dos destaques de um texto: marque-os na aba *Anotações* do leitor, clique no lápis (*Criar*) e escolha **Quadro**. O quadro novo tem no alto o cartão do texto e, abaixo, um cartão para cada destaque, na ordem de leitura, pronto para organizar.
- Dê um **duplo clique** em qualquer lugar do quadro para adicionar algo ali: **texto livre** (palavras no quadro, sem cartão em volta), um **cartão de texto**, ou algo **da sua biblioteca** (busque e clique). **+ Cartão** adiciona um cartão de texto direto. Escreva em Markdown. Dê um duplo clique em um cartão (ou escolha-o e aperte **Enter**) para voltar a escrever nele; **Esc** termina.
- **Setas:** arraste do ponto na borda de um cartão até outro. Se soltar em um espaço vazio, aparece um cartão novo no fim da seta. Dê um duplo clique em uma seta para dar a ela um **rótulo**.
- Arraste os cartões para movê-los, e os cantos para mudar o tamanho. Role para se mover pelo quadro; faça pinça (ou ⌘/Ctrl + rolagem) e use os botões de zoom para aproximar e afastar.
- Escolha um cartão ou uma seta e aperte **Delete** (ou o ×) para removê-lo; **Desfazer** o traz de volta.
- A busca da biblioteca encontra as palavras escritas nos cartões.
- É salvo como arquivo **`.canvas`** em `Notas/` ([JSON Canvas](https://jsoncanvas.org), o formato aberto que o Obsidian usa), então o Obsidian também o abre. *Baixar*, no painel da direita, dá o mesmo arquivo.
- **Sua biblioteca no quadro:** dê um duplo clique no quadro e escolha **Da sua biblioteca**. Digite para buscar em títulos, autores e no texto dos seus destaques; **›** mostra os destaques de um item. Clique em um para colocá-lo onde você deu o duplo clique. Um sinal de visto mostra o que já está no quadro.
- O painel da direita tem **Info** e **Buscar**. Buscar encontra palavras nos cartões (e os títulos e autores dos itens); clique em um resultado, ou aperte Enter, para ver o cartão.
- Um **cartão de destaque** mostra o destaque na sua cor, com "Autor Ano, p. N", e sempre como ele está agora: se você mudar o destaque no leitor, o cartão acompanha. Dê um **duplo clique** em um cartão para abrir a referência, fonte ou nota, ou o texto nesse destaque; o botão Voltar do navegador leva de volta ao quadro.
- Uma referência, fonte ou nota que está em um quadro mostra isso nas suas **Informações**, em *Criações* (*Mencionada em*, se for uma nota).
- No arquivo `.canvas`, um cartão de destaque guarda a citação e sua referência (`[@chave, p. 12]`), e um cartão de referência aponta para o arquivo `@chave.md`, então o Obsidian também os mostra.
- Os cartões de referências, fontes e notas são curtos: ícone, tipo, título, autor e ano, com um tom da cor do seu tipo. Mantêm seu tamanho e sua cor. Os cartões de destaque mostram a citação inteira; se for longa, mostram o começo e **Mostrar tudo**.
- **Grupos:** escolha alguns cartões (**Shift** + clique adiciona mais um, ou Shift + arrastar uma caixa em volta deles) e clique em **Grupo**: aparece uma moldura em volta; digite o nome. Arrastar o grupo move os cartões dentro dele. Sem nada escolhido, **Grupo** cria um vazio. Excluir um grupo deixa os seus cartões.
- **Cores:** escolha um cartão de texto, um texto livre, um grupo ou uma seta e clique na paleta da sua pequena barra. Os cartões de destaque mantêm a cor do seu destaque.
- **Pontas de seta:** uma seta escolhida tem um botão que passa de um sentido para os dois sentidos e para nenhuma ponta.
- **Links da web:** **cole** um endereço no quadro e ele vira um cartão de texto com o link, que você abre com um clique em uma nova aba (como um link em um Google Doc). Você também pode escrever um link em qualquer cartão de texto. Se essa página já está na sua biblioteca, o Qipu avisa e oferece **Usar o cartão dela**, para mostrar o item da biblioteca no lugar. Colar qualquer outro texto cria um cartão de texto. (Cartões de link feitos no Obsidian aparecem como cartões de texto com o link.)
- **Solte um arquivo no quadro** (um PDF) e ele é adicionado primeiro à sua biblioteca, com o formulário de detalhes de sempre; quando você salva, o cartão dele aparece onde você o soltou.

## Organizar: tags, projetos e palavras-chave

- **Projetos** são aquilo em que você está trabalhando (um capítulo da tese, um artigo, uma disciplina). São pastas que podem ter subprojetos, e um item pode estar em vários projetos ao mesmo tempo.
- **Tags** dizem do que as coisas tratam (temas, conceitos, lugares, pessoas). Podem ser aninhadas com `/` (`andes/ayni`), cada uma tem uma cor, e os destaques também têm suas próprias tags.
- **Palavras-chave** pertencem ao próprio documento (vêm da editora ou do PDF), não a você. Podem ser buscadas, e um clique transforma uma palavra-chave em tag.

**Arrastar e soltar** (com mouse ou trackpad): arraste uma tag sobre itens da lista para marcá-los; arraste itens sobre uma tag ou projeto no painel esquerdo; arraste um projeto ou tag sobre outro para colocá-lo dentro; arraste itens para a lixeira. Segure **⌥ Option** (Alt) ao soltar em um projeto para *mover* os itens para fora do projeto que você está vendo. Tudo o que você solta pode ser desfeito.

## Buscar

- **Escolha onde buscar**, ao lado da caixa de busca:
  - **Dados** (o padrão): títulos, autores, citekeys, palavras-chave e comentários.
  - **Texto**: os dados e o texto de dentro: cada página dos PDFs, as notas e os textos colados.
  - **Anotações**: só seus destaques, comentários e formas. Sem palavras, mostra todos (ou os que têm as tags que você escolher).
  - **Tudo**: dados, texto e anotações.
- **Digitar** na caixa de busca filtra por título e autor enquanto você digita (não quando você busca em Anotações). **Enter** busca no que você escolheu. Cada resultado mostra seus trechos embaixo; clique em um para abrir o texto ali mesmo.
- Acentos e maiúsculas não importam. Use `"frase exata"`, `dívid*` para qualquer terminação, `;` entre alternativas e `-palavra` para deixar uma palavra de fora.
- Os **filtros** limitam em quais itens procurar (tipos, projetos, autor, tags, anos, com ou sem PDF ou anotações). Você pode escolher várias tags: **qualquer uma** ou **todas ao mesmo tempo**.
- **As tags escolhem aquilo em que estão:** buscando em Dados ou Texto, escolhem itens (pelas tags que você deu aos itens); buscando em Anotações, escolhem anotações (pelas tags de cada anotação); buscando em Tudo, as duas coisas. Por exemplo: escolha *Anotações* e a tag *dívida* para ver cada trecho que você codificou como dívida. *Sem as tags* deixa de fora os itens e as anotações que as têm.

## Ir para qualquer coisa

Aperte **⌘O** (Ctrl+O no Windows e no Linux) em qualquer tela, mesmo enquanto você escreve uma nota, para abrir **Ir para**:

- Sem digitar nada, mostra os **últimos itens que você abriu**, então voltar a um texto leva duas teclas.
- Digite parte de um **título, autor ou citekey** (acentos e maiúsculas não importam) para encontrar qualquer item; os **projetos** e **tags** que coincidem mostram a biblioteca filtrada por eles.
- Também faz algumas **ações**: nova nota, matriz ou quadro, adicionar uma fonte ou bibliografia, importar uma biblioteca, Configurações e Lixeira.
- **↑ ↓** para se mover, **Enter** para abrir, **⌘Enter** (Ctrl+Enter) para abrir em uma nova aba do navegador, **Escape** para fechar e voltar ao que você estava fazendo.

Dentro de uma nota, **⌘K** continua criando um link. Na versão online, ⌘O substitui o "Abrir arquivo" do navegador enquanto o Qipu está na frente; a versão para desktop funciona do mesmo jeito.

## Onde ficam seus arquivos

Online, na sua pasta do Google Drive (no computador: em uma pasta do seu computador):

- os **PDFs**, renomeados `Sobrenome_Ano.pdf`;
- `Notas/`: cada nota como arquivo Markdown (um quadro, como arquivo `.canvas`);
- `Referências/`: um arquivo Markdown por referência ou fonte, com seus destaques e comentários;
- `textosimples/`: o texto de cada PDF;
- `library.json`: a biblioteca inteira em CSL-JSON;
- `Backup (browser)/`: cópias de segurança diárias;
- `Sync/`: o que cada um dos seus dispositivos passa para os outros (dois arquivos cada um; deixe-os lá);
- `Exportações/` e `Lixeira/`.

Online, você pode mover arquivos para outras pastas dentro do Drive: o Qipu os encontra por uma etiqueta invisível. Exclua as coisas pela lixeira do Qipu, não diretamente no Drive.

Se o Qipu disser que **não tem acesso aos seus arquivos do Drive**, vá em *Configurações → Sincronização*, clique em **Conectar o Drive** e, na tela do Google, **marque a caixa dos arquivos do Drive**. O Qipu só vê os arquivos que ele cria ou que você escolhe, nunca o resto do seu Drive.

Sua **biblioteca** (detalhes, destaques, notas, tags, projetos e o texto dos seus PDFs) fica guardada **no navegador que você usa**, não nos servidores do Qipu, e é a mesma em todos os seus dispositivos (mais abaixo). Embaixo no painel esquerdo, o Qipu diz se o seu trabalho também está no Drive:

- **Tudo está no Drive:** está tudo bem.
- **Salvando as últimas alterações no Drive…:** seu trabalho está salvo no navegador e chega ao Drive em alguns segundos.
- **Trazendo o que você fez em iPhone…:** está chegando algo que você fez em outro dispositivo.
- Uma **caixa vermelha:** o Drive está desconectado (o Google pede isso de vez em quando), não há pasta ou não foi possível salvar. Você pode continuar trabalhando, mas o trabalho novo fica só neste navegador até você clicar no botão da caixa. Se o painel esquerdo estiver escondido, aparece um ponto vermelho no botão que o abre.

Quando você **sai**, o Qipu primeiro salva o que falta e depois pergunta o que fazer com a biblioteca deste navegador: **deixá-la** (ela vai estar ali quando você voltar) ou **apagá-la**, para computadores compartilhados ou emprestados. Seu Drive nunca é tocado, e uma biblioteca apagada volta de lá quando você entra de novo.

## A mesma biblioteca em todos os seus dispositivos

Online, abra o Qipu com a mesma conta em outro computador ou celular, e sua biblioteca chega sozinha. A partir daí, o que você faz em um chega aos outros pelo seu Drive.

- **Quando:** cada mudança é enviada alguns segundos depois de você fazê-la, e o Qipu procura as mudanças dos outros quando você o abre, quando volta a ele e uma vez por minuto enquanto está na tela. Enquanto você digita, o que chega espera uma pausa. Para fazer na hora: *Configurações → Sincronização → Sincronizar agora*. Antes de fechar um dispositivo, dê a ele cerca de meio minuto.
- **Sem conexão** você pode continuar trabalhando. Tudo se junta quando a conexão volta. Enquanto o Qipu abre, você vê só o nome dele. Se não conseguir verificar sua conta, ele diz *Sem conexão* e abre sozinho assim que puder.
- **Mudanças diferentes se combinam:** um destaque aqui e uma tag ali ficam os dois. Se você mudou o mesmo detalhe nos dois, fica a mudança mais recente.
- **A mesma nota escrita nos dois** antes que pudessem se encontrar: o Qipu guarda as duas versões e avisa você. A mais recente fica na nota, e a outra fica ao lado com o nome do dispositivo dela: *Kula (iPhone)*. Clique em **Comparar** para vê-las lado a lado, com o que muda marcado. Fique com uma, com a outra, com as duas como notas separadas, ou marque os trechos que quiser e combine-os em uma só nota. O que você não escolher vai para a lixeira do Qipu, e **Desfazer** traz de volta. Um quadro ou uma matriz não pode ser combinado: fique com um ou com os dois.
- **O que você exclui definitivamente** é excluído em todos, a não ser que você estivesse trabalhando naquilo em outro dispositivo sem saber: então fica.
- **Para buscar dentro dos seus PDFs**, o texto deles precisa estar no dispositivo. Em um computador, o texto de todos chega sozinho, em segundo plano. Em um celular ou tablet, o texto de cada PDF chega quando você o abre ali: quando você busca em *Texto* ou em *Tudo*, o Qipu diz em quantos está buscando, e um botão traz o texto dos outros.
- **Seus dispositivos** estão em *Configurações → Sincronização*, com a última vez que cada um sincronizou. Ali você pode dar um nome a este e **remover** um que não usa mais: o que você fez nele fica na sua biblioteca, e ele volta para a lista se você usar o Qipu ali de novo.
- **O que fica em cada dispositivo:** as versões anteriores das notas, as citações encontradas entre textos, o idioma e o tema.
- Na primeira vez que duas bibliotecas que já têm coisas se juntam, o Qipu faz antes uma **cópia de segurança** de cada uma.
- Use **o mesmo endereço do Qipu** em todos. Se um disser que outro tem uma **versão mais nova**, recarregue a página.

## Cópias de segurança e mudar sua biblioteca de lugar

- Todo dia o Qipu salva uma **cópia de segurança** em `Backup (browser)/`, e a atualiza a cada poucos minutos enquanto você trabalha: a biblioteca inteira (`qipu.json`), mais `library.json` e `library.bib`. As 14 mais recentes são mantidas. Você também pode escolher *Fazer uma cópia agora* em *Configurações → Sincronização*.
- **Restaurar** traz de volta o que falta a partir de uma cópia de segurança, sem mudar nada do que já está lá. As cópias não incluem versões anteriores das notas, as citações encontradas entre textos nem o texto dos seus PDFs (selecione-os e escolha *Processar* para voltar a buscar dentro deles).
- Uma cópia de segurança também é como você vai **levar uma biblioteca** da versão online para a versão para computador e vice-versa.

## No seu celular

Abra o Qipu no navegador do celular, no mesmo endereço, e ele toma a forma do celular: uma barra embaixo com três ícones: **Biblioteca** (as folhas empilhadas), **Adicionar** (**+**) e **Explorar** (a pasta: seus projetos, suas tags e a lixeira). Foi pensado para ler, buscar e anotar coisas longe da mesa.

- **Sua biblioteca, em um celular novo.** Entre com a mesma conta e sua biblioteca chega sozinha. Se não chegar, abra o Qipu no seu computador, espere até ele dizer *Tudo está no Drive* e volte ao celular.

> O que você faz no celular chega ao computador, e vice-versa: veja *A mesma biblioteca em todos os seus dispositivos*.

- **Ler.** Mova a página com um dedo e aproxime com dois. Embaixo, o ícone da folha (**Página**) mostra o PDF como ele é, e o **T** (**Texto**) mostra as mesmas palavras em um tamanho confortável; **Aa** aumenta ou diminui. Não aparece em imagens nem em digitalizações sem texto.
- **Destacar.** Segure o dedo sobre uma palavra, estique a seleção e toque em uma cor. Funciona igual em **Página** e em **Texto**, e o destaque aparece nas duas. Dali você também pode copiar o trecho com a citação (as duas folhas), ou comentá-lo (o balão). Toque em um destaque para mudá-lo, colocar tags ou criar uma nota com ele.
- **Comentar.** Toque no balão e depois no lugar da página. Os comentários aparecem em **Página** e na lista de anotações (o marcador), não em **Texto**.
- **Escrever.** Os botões de títulos, negrito, listas, citações, tags e links ficam acima do teclado. O botão da câmera põe uma foto na nota. Enquanto você escreve, a barra de cima se esconde para deixar mais espaço para o texto; feche o teclado para ela voltar. Se a nota não puder ser salva, ela fica e avisa você.
- **Tirar uma foto.** Com **+ → Tirar uma foto**, uma página, uma placa ou um objeto fica salvo como imagem, entre as suas fontes.
- **Detalhes.** **⋯** ao lado de um texto na lista, ou **ⓘ**, embaixo à direita, quando ele está aberto.
- **Configurações.** Sua foto, no alto à direita, na biblioteca e em qualquer texto aberto.
- **As matrizes e os quadros** podem ser vistos, mas não mudados. Uma matriz mostra uma coluna por vez; em um quadro, toque em um cartão para abrir o texto. Para começá-los ou mudá-los, ou para importar uma biblioteca, use um computador.

## Configurações

Clique na sua foto e no seu nome, embaixo no painel esquerdo. As configurações têm: **Conta** (sair), **Idioma** (Español, English ou Português), **Tema** (**Claro**, **Escuro** ou **Sistema**, que segue o seu computador; lembrado em cada dispositivo), **Sincronização** (sua pasta do Drive e as cópias de segurança), **Citações** (seu estilo de citação), **Atalhos de teclado** e **Ajuda e sugestões** (o tour, este guia e um formulário para escrever para nós).

## Atalhos de teclado

- **1–5:** destacar o texto selecionado com essa cor.
- **⌘Z** (Ctrl+Z): desfazer no leitor.
- **⌘O** (Ctrl+O): ir para qualquer item, projeto, tag ou ação.
- **⌘F** (Ctrl+F): buscar dentro do PDF, da nota ou do quadro que está aberto (em uma imagem, nas anotações dela). **Enter** vai para a próxima ocorrência; em uma nota, **Escape** volta ao texto.
- **⌃⌘S** (Ctrl+Alt+S): mostrar ou ocultar o painel esquerdo.
- **⌃⌘I** (Ctrl+Alt+I): mostrar ou ocultar o painel direito.
- **Enter** na caixa de busca: buscar no que você escolheu (Dados, Texto, Anotações ou Tudo).
- Na busca **@** de uma nota: **Enter** insere a citação, **Shift+Enter** a referência completa.
- **Escape:** fechar uma janela ou menu.

## Boas práticas

- **Projetos para o que você está fazendo, tags para aquilo de que se trata.** Um texto pode servir a vários capítulos; ele continua tratando das mesmas coisas.
- **Tenha poucas tags e aninhe-as.** Combine consigo mesmo uma forma (singular, minúsculas, um só idioma) para que a mesma ideia não acabe com três nomes.
- **Dê um significado às suas cores e mantenha-o** em todos os textos que você lê. Escreva o significado como nome da cor.
- **Confira os detalhes ao adicionar uma referência.** O autor e o ano formam a chave dela, o nome do arquivo e cada citação.
- **Defina a página impressa** quando a numeração de um PDF não coincidir, antes de começar a destacar, para que cada trecho cite a página certa.
- **Use pseudônimos em entrevistas e cadernos de campo**, nunca nomes reais. As fontes continuam privadas, mas suas notas e exportações podem circular.
- **Cite enquanto escreve** com `@`: assim suas notas são exportadas para Word ou Google Docs com a lista de referências já pronta.
- **Uma ideia por nota, vinculada com `[[ ]]`**: notas pequenas são mais fáceis de encontrar, reutilizar e recombinar do que as longas.
- **Faça uma cópia de segurança antes de grandes mudanças** (uma importação, uma restauração, uma grande reorganização).

## Ajuda e sugestões

Encontrou um problema ou tem uma ideia? Escreva para nós em *Configurações → Ajuda e sugestões*. Nome e e-mail são opcionais.
