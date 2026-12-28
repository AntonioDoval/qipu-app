# Guía de uso

Qipu es un solo lugar para todo el trabajo de leer y escribir en la investigación: guardar bibliografía, leerla y resaltarla, trabajar con tu propio material (notas de campo, entrevistas, documentos), tomar notas y escribir. Esta guía explica cómo funciona cada parte y sugiere buenas maneras de usarla.

> Qipu tiene dos versiones. La **versión online** funciona en el navegador y guarda tus archivos en tu Google Drive. La **versión de escritorio** (muy pronto) funciona en tu computadora, sin conexión, y guarda tus archivos en una carpeta de ella. Todo lo de esta guía funciona igual en las dos, salvo donde se aclara.

## La idea: tus archivos son tuyos

Todo lo que hacés en Qipu existe también como un archivo común y abierto, que es tuyo y que podés abrir con otros programas, incluso sin Qipu:

- tus **PDF** quedan como están, nunca se modifican;
- tus **notas** son archivos **Markdown** (`.md`), que abre cualquier editor de texto, Obsidian, Zettlr o Pandoc;
- tus **resaltados** se pueden escribir en una copia del PDF como anotaciones estándar, que leen Acrobat, Vista Previa o Zotero;
- tu **biblioteca** se guarda en **CSL-JSON** y **BibTeX**, los formatos que entiende cualquier gestor de referencias.

Qipu es una manera de trabajar sobre esos archivos. Si algún día dejás de usarlo, tu trabajo sigue siendo tuyo.

## Para empezar

La primera vez que entrás, Qipu te ofrece una vuelta rápida: cinco tarjetas cortas sobre tu propia pantalla (con **Saltar** salís cuando quieras). Después, **Primeros pasos**, una lista corta en el panel izquierdo, te acompaña en tu primer texto, tu primer resaltado, tu primera nota y tu primera cita. Cada paso se marca solo cuando lo hacés, y un clic te lleva a donde se hace. La **×** oculta la lista. Para ver cualquiera de los dos de nuevo: *Configuración → Ayuda y sugerencias*. Qipu lo recuerda en tu cuenta, así que lo ves una sola vez, no una por computadora.

1. **Entrá.** Online, con tu cuenta de Google. La versión de escritorio no va a necesitar cuenta.
2. **Elegí dónde van tus archivos.** Online, Qipu pide una carpeta de tu Google Drive (crea `Qipu/` de forma predeterminada). Qipu solo ve los archivos que crea ahí o los que le elegís, nunca el resto de tu Drive.
3. **Traé lo que ya tenés.** Con **+ Agregar → Bibliografía → Importar biblioteca** podés importar una biblioteca entera desde Paperpile (su exportación JSON, la más completa) o desde cualquier gestor de referencias en **BibTeX**, junto con los PDF. Antes de importar, Qipu muestra lo que encontró; hacé clic en el título de una referencia para revisar o corregir sus datos en la pantalla de datos de siempre. Lo que no abrís se importa tal como viene. Las referencias con estrella en Paperpile reciben la etiqueta **⭐**.
4. **O empezá a agregar de a uno** con **+ Agregar**, o soltando PDF en cualquier parte de la pantalla. Mientras tu biblioteca está vacía, te muestra cuatro formas de empezar en el medio: **Agregar bibliografía**, **Agregar una fuente**, **Importar tu biblioteca** y **Crear una nota**.

## Tres clases de cosas

Todo lo que hay en tu biblioteca es un **ítem**, de una de tres clases, cada una con su color:

- **Bibliografía:** lo publicado (artículos, libros, capítulos, tesis, informes…). Qipu completa sus datos (autores, año, revista…) desde catálogos públicos.
- **Fuentes:** tu propio material de investigación: notas de campo, entrevistas, documentos de archivo, páginas web, publicaciones en redes. Podés crear tus propios tipos (por ejemplo "Lista de precios"). **Las fuentes nunca se buscan en línea ni se envían a otros servicios: quedan en tu biblioteca de Qipu y en tu propio Google Drive.**
- **Creaciones:** lo que hacés vos: notas de texto, **matrices** (tablas para el análisis) y **pizarras** (tableros de tarjetas y flechas).

## Tu biblioteca

- **La lista** muestra todo junto. Elegí las columnas, hacé clic en el título de una columna para ordenar, y hacé clic en cualquier etiqueta, proyecto o ítem para filtrar por él o abrirlo.
- **Autores:** hacé clic en el nombre de un autor, en la lista o en *Info*, para ver todo lo que escribió o editó en tu biblioteca. Cuando son más de dos, *et al.* los muestra a todos. El filtro aparece como una insignia sobre la lista; su **×** solo quita el filtro. Si la misma persona está escrita de distintas maneras (*Mauss, M.* y *Mauss, Marcel*), una línea amarilla ofrece **Revisar nombres**: una ventana con los nombres que pueden ser ese autor, donde decís si son la **misma persona** o **personas distintas**, deshacés una respuesta o unís vos otros dos nombres. Los nombres que solo cambian en tildes, mayúsculas o puntuación se unen solos. Para revisar todos los nombres de tu biblioteca de una vez, abrí **Filtrar → Revisar nombres** sin ningún autor elegido. Tus referencias siempre conservan los nombres como están escritos.
- **Seleccioná** ítems con sus casillas (Shift selecciona un rango; la casilla de arriba los selecciona todos). La barra sobre la lista actúa sobre todos a la vez; sus botones son íconos y su nombre aparece cuando pasás el puntero por encima: **Hacer** (el lápiz), **Etiquetar**, **Agregar a proyecto**, **Exportar** (copiar sus referencias, descargar sus archivos, con o sin anotaciones, o un archivo BibTeX o RIS, para otros gestores de referencias) y **Eliminar** (van a la papelera, después de preguntarte dos veces). Mientras no hay nada seleccionado, la barra queda ahí, en gris. A su derecha están los filtros y la búsqueda que estás usando, como pequeñas etiquetas que podés quitar de a una; cuando no entran, **+N** muestra las demás.
- **Hacer una nota, matriz o pizarra con la lista:** el lápiz de esa barra hace una con los ítems marcados y los pasajes que se ven debajo de cada uno (para usar todo lo que muestra la lista, marcá la casilla de arriba). Una **nota** cita cada ítem y copia sus pasajes, cada uno con su página; una **pizarra** tiene una tarjeta por ítem con sus pasajes debajo; una **matriz** tiene los ítems como filas y la búsqueda como columna (o agrega la búsqueda como columna de una matriz que ya tenés). Con más de 50 ítems te pregunta antes; una nota o pizarra de más de 300 no se hace (acotá la búsqueda o marcá menos).
- **El gráfico:** el ícono a la derecha de la barra de búsqueda (una lista o un gráfico; pasá el puntero para leer «Cambiar a vista de gráfico» / «Cambiar a vista de lista») cambia la biblioteca entre la lista y un mapa de los mismos ítems. Cada ítem es un punto, del color de su tipo (referencia, fuente, nota) y más grande cuanto más conectado esté; una línea continua es una cita (una nota que cita una referencia con `@`) y una línea de trazos, un `[[enlace]]` entre notas. Tu búsqueda y tus filtros también valen para el gráfico. Pasá el puntero por un punto para ver su título e iluminar a sus vecinos, hacé clic para seleccionarlo (el gráfico se centra en él y sus detalles aparecen en el panel derecho, como en la lista; para abrirlo, hacé clic en su título ahí o doble clic en el punto; hacé clic en un espacio vacío para deseleccionar), arrastrá un punto para moverlo, arrastrá el fondo para desplazarte y usá la rueda (o el gesto de pellizco) para acercar y alejar. Tu elección (lista o gráfico) se recuerda en este dispositivo. La tarjeta **Opciones**, flotando en la esquina superior izquierda del gráfico (hacé clic en su título para ocultarla o mostrarla), elige qué mostrar: qué líneas (`[[enlaces]]`, citas, ítems de una misma pizarra), las etiquetas y los proyectos como puntos extra unidos a sus ítems (al hacer clic en uno se filtra la biblioteca por él) y si se ocultan los ítems sin líneas. Tus elecciones se recuerdan en este dispositivo. El punto de una referencia lleva el nombre *apellido, año* (*Malinowski, 1922*). Funciona igual en la versión en línea y en la de escritorio.
- **Quién cita a quién:** Qipu puede leer el texto de tus PDFs y encontrar dónde un ítem de tu biblioteca cita a otro, en cualquier parte del texto (una bibliografía, una nota al pie, el cuerpo): por su DOI o ISBN, o por su título junto a su autor. Todo pasa en tu propia computadora; no se envía nada a ningún lado. En la tarjeta **Opciones** del gráfico, **Buscar citas** lee los ítems que todavía no leyó (y **Leer todo de nuevo** empieza de cero). Te pide confirmación y después una ventana cubre la app mientras lee, con una barra de progreso y la cantidad de citas encontradas; dejá la pestaña abierta, y podés **Detenerlo** cuando quieras (lo ya leído queda guardado). Después de la primera lectura, lo que agregues se lee solo unos segundos más tarde (hasta 10 ítems de una vez; una importación más grande espera al botón). El resultado es una línea nueva en el gráfico, **Citas entre obras (→)**, una flecha desde el ítem que cita hacia el citado, que podés apagar en la misma tarjeta. Solo se dibujan las seguras y las confirmadas. En el panel derecho de un ítem, **Citas** las lista con la página, en **Cita a** y **Citado por** (las primeras cuatro; **Ver más** para el resto), y una línea amarilla dice cuántas **posibles** esperan revisión. Una cita por autor y año (“Geertz 1973”) es una de ellas, y solo cuenta cuando un único ítem de tu biblioteca coincide. **Revisar** muestra los pasajes del texto del ítem que citan algo, con una tarjeta por obra: verde está confirmada, amarillo espera tu **Sí, es esta**, rojo no está en tu biblioteca (**Agregar a la biblioteca**). La **×** la quita para siempre; seleccioná texto para marcar una cita que se le escapó (**Ver todo el texto** para llegar a cualquier pasaje); **Guardar** registra tus decisiones y nunca modifica el PDF. **Buscar citas** ahí vuelve a leer toda la biblioteca, después de preguntarte, y **Copiar como BibTeX** copia las referencias que cita. Los PDFs escaneados sin texto no se pueden leer.
- **El panel derecho** muestra los datos de lo seleccionado (hacé clic en su título ahí para abrirlo): su información, comentario, etiquetas, palabras clave, proyectos y las notas que lo usan. Bajo el título, unos botones con ícono editan sus datos, abren su archivo en tu Google Drive, lo descargan (lo exportan, si es una nota) y lo mandan a la papelera; pasá el puntero por encima para ver su nombre.
- **El menú ⋯** de cada fila edita sus datos, lo abre o lo manda a la papelera.
- **Moverte:** lo que abrís reemplaza a la lista en el mismo lugar. **← Atrás**, en la barra de arriba, vuelve a lo que abriste antes, paso a paso (una nota → el texto que cita → otra nota…); en el primer ítem dice **← Biblioteca**. El **logo de Qipu** siempre te lleva a la biblioteca, que conserva tu búsqueda, filtros y selección. Al lado del botón ves qué tenés abierto: *autor, año: “título”* si es un texto, el título si es una creación (dejá el puntero encima para leerlo entero). La pestaña del navegador muestra *autor, año* en la bibliografía y el título en lo demás. Cuando abrir o crear algo tarda un momento, una tarjetita te dice qué está pasando (**Abriendo…** y el nombre del ítem, **Creando nota…**); volver a una página que visitaste hace poco es instantáneo.
- **La papelera** guarda lo que borrás hasta que la vaciás, y desde ahí podés restaurar cualquier cosa. Al vaciarla, los archivos van a la papelera de tu Drive, donde quedan 30 días.

## Agregar bibliografía y fuentes

- **Una sola pantalla de datos.** Venga como venga una referencia (un PDF de tu computadora o de Drive, un DOI o ISBN, a mano, o de una biblioteca importada), sus datos se revisan en la misma pantalla y con los mismos campos. A mano empieza vacía; si no, muestra lo que ya se sabe y completás o cambiás el resto. Los campos siguen lo que piden los estilos de cita para cada tipo: un capítulo tiene el título y los editores del libro, una tesis su tipo (doctoral, de maestría…) y la universidad, etc. Los campos menos usados (ISSN, idioma, resumen, fecha de consulta…) están en **Más campos**.
- **+ Agregar → Bibliografía** o **Fuentes:** elegí PDF de tu computadora o de Google Drive (también Google Docs). Para una fuente también podés **pegar un texto**, o guardar **una página web o publicación desde su enlace**; en Bibliografía también podés agregar **una referencia sin PDF** o **importar una biblioteca entera** (al final de la ventana).
- **Páginas web y publicaciones en redes:** para guardar una página como está hoy, abrila en tu navegador y elegí **Imprimir → Guardar como PDF**. Después agregá ese PDF como fuente y elegí el tipo *Página web* o *Publicación en redes*. El formulario te pide el sitio (o la plataforma: Facebook, Instagram, TikTok…), el enlace y la fecha en que la consultaste (hoy, ya puesta); una publicación también pide el usuario de quien la escribió (@…), la hora en que se publicó, qué es (Foto, Video, Actualización de estado, Comentario…) y el **texto de la publicación**: copialo tal cual, con sus hashtags, enlaces y emojis. El título se completa solo con las primeras 20 palabras, como piden los estilos de cita (lo podés cambiar), y la búsqueda de la biblioteca encuentra palabras del texto. Si todavía no tenés el PDF, usá **+ Agregar → Fuente → Una página web o publicación, desde su enlace**: se guarda con sus datos y su enlace, y el PDF lo adjuntás después con **Adjuntar PDF**. Si el enlace ya está en tu biblioteca, el formulario te avisa. Una publicación también puede guardar una captura de pantalla en vez de un PDF (mirá *Imágenes*, más abajo). En las citas, una publicación se ve así en APA: *Gates, B. [@BillGates]. (2020, May 3). … [Post]. X.*, y (Gates, 2020) en el texto.
- **Imágenes (fotos, capturas de pantalla):** agregá archivos JPG, PNG o WebP con **+ Agregar → Fuentes**, o soltalos en cualquier lugar. Una imagen siempre es una fuente de tipo *Imagen*; el formulario pide el autor o fotógrafo/a, la fecha, el lugar y el soporte (fotografía, captura de pantalla…). El archivo queda tal cual en tu carpeta de Qipu, con un nombre armado con sus datos. Abrila para hacer zoom y marcarla con las mismas herramientas que un PDF: cuadrados, círculos, estrellas, lápiz, comentarios y los cinco colores, con etiquetas, notas y *Descargar PDF anotado*. Una imagen no tiene texto, así que no hay búsqueda adentro ni número de página. Las fotos del iPhone (HEIC) todavía no se pueden agregar: exportalas antes como JPG.
  - **En una nota:** soltá una imagen en una nota y, cuando guardás sus datos, la foto aparece donde la soltaste. En el Markdown de la nota es una imagen estándar, `![Título](../Archivo.jpg)`, que Obsidian y Pandoc también muestran; si cambiás los datos de la imagen, la nota la sigue. **Las exportaciones a Word y Google Docs** incluyen la foto.
  - **En una pizarra:** la tarjeta de una imagen muestra la foto.
  - **La captura de una publicación:** a una publicación en redes guardada desde su enlace le podés dar una captura de pantalla en vez de un PDF: abrila y soltá la imagen (JPG, PNG o WebP) en su área para adjuntar.
  - **Descargar → con anotaciones**, en la biblioteca, da una imagen con marcas como un PDF con la foto y tus marcas.
- **Pegar un texto** (una entrevista, notas de campo, un documento): completá sus datos y pegá el texto, y Qipu lo convierte en un **PDF** en tu carpeta de Qipu, con el mismo tipo de nombre que tus otros PDF. Se arma en tu propia computadora y queda en tu biblioteca de Qipu y en tu Drive. Desde ahí es un PDF como cualquier otro: lo podés resaltar, anotar, buscar, citar con número de página y descargar anotado. El PDF lleva arriba el título, el autor o el alias de la persona entrevistada y la fecha, tiene las páginas numeradas y respeta tus párrafos y saltos de línea; el Markdown, como `# título`, `**negrita**`, `*cursiva*`, listas (`- `) y citas (`> `), se ve con formato. Los textos que pegaste antes de este cambio quedan como estaban, en la vista de texto.
- Cuando llega un PDF, Qipu **lo lee** en tu navegador o tu computadora: el texto de cada página (para poder buscarlo) y cualquier DOI o ISBN que tenga.
- **Solo para la bibliografía,** Qipu busca los datos a partir de ese DOI, ISBN o título y te muestra un formulario para revisarlos antes de guardar. Revisalos: las citas y los nombres de archivo se arman con ellos.
- Abajo en esa ventana, **Guardar** guarda el PDF y cierra la ventana (con varios PDF, primero pasa al siguiente). Si salís antes de guardarlos todos (**Cancelar**, **×** o un clic afuera), Qipu te pregunta: **Conservar, completar después** los deja en tu biblioteca para terminarlos con ⋯ → Editar datos; **Quitarlos** los saca de tu biblioteca, y sus copias en tu carpeta de Qipu van a la papelera de tu Drive.
- **Una referencia sin PDF:** elegí **+ Agregar → Bibliografía → Agregar a mano**. En la ventana que se abre, escribí o pegá un **DOI, ISBN o enlace** en la caja de arriba y tocá **Buscar** (o Enter): Qipu busca los datos y completa el formulario de abajo, para que lo revises y lo guardes. Una etiqueta chiquita dice qué reconoció Qipu (DOI, ISBN, ISSN, Enlace…). A los catálogos públicos solo se manda el DOI o el ISBN.
  - El enlace a la página de un artículo suele tener su DOI, y Qipu lo usa. Para cualquier otra página web, el enlace queda puesto en el formulario y completás el resto (la extensión de Qipu para el navegador, más abajo, sí lee la página). Si la página ya está en tu biblioteca, Qipu te avisa, aunque el enlace esté escrito un poco distinto (con o sin `www.` o `https`, una `/` al final, o agregados de seguimiento como `?utm_source=…`).
  - Un **ISSN** identifica una revista, no un artículo ni un libro: escribí el DOI del artículo o el ISBN del libro.
  - Si no se encuentra nada (o no tenés conexión), el formulario conserva lo que escribiste; completá el resto a mano.
  - Si la referencia **ya está en tu biblioteca**, Qipu te avisa y te ofrece abrirla o agregarla igual.
  - **Sin DOI ni ISBN,** dejá la caja vacía y escribí los datos en el formulario. Cuando ya hay un título, **Buscar por el título** lo busca en línea (solo se manda el título) y muestra lo que encuentra: tocá **Usar** en el correcto, si está.
  - Funciona igual en línea y en la versión de escritorio; buscar los datos necesita conexión a internet.
- **Desde el navegador, con la extensión de Qipu** (primera versión, a prueba; para Chrome, Edge y Brave, con la versión en línea): en la página de un artículo, tocá el botón de Qipu al lado de la barra de direcciones. Qipu lee los datos que da la página (título, autores, año, revista, DOI…), completados con los catálogos públicos cuando hay un DOI o ISBN. La ventana muestra solo el título, los autores y el año: abrí **Ver detalles** para revisar o corregir todo, y para elegir un proyecto y etiquetas (también podés hacerlo apenas la agregás). Después tocá **Agregar**.
  - Si Qipu no está abierto, se abre en una pestaña detrás de la página que estás leyendo y guarda la referencia solo. Si te pide iniciar sesión, hacelo: mientras tanto no se pierde nada. El número sobre el botón dice cuántas están esperando.
  - Si la obra **ya está en tu biblioteca** o en la papelera, te avisa primero y te ofrece abrirla o restaurarla; igual podés agregarla como una entrada nueva. **Deshacer** manda a la papelera de Qipu lo que acabás de guardar.
  - Si la página no dice qué obra es, quedan puestos su título y su enlace, y completás el resto.
  - **También guarda el PDF** cuando la página ofrece uno y tu acceso lo permite (el de tu universidad, por ejemplo): queda adjunto en Qipu y copiado en tu Drive. La primera vez pide permiso al navegador para traer archivos de los sitios de las revistas; el navegador lo llama acceso a todos los sitios web, pero Qipu lo usa solo para lo que guardás. Si elegís *Solo las referencias*, se guardan sin su PDF; para cambiarlo, tocá el botón de Qipu en una página de resultados de Google Scholar y después **Traer los PDF…**.
  - Si el sitio no da el PDF, Qipu te dice qué respondió. Abrí la página del artículo, o su PDF, y tocá ahí el botón de Qipu: algunos sitios solo les responden a sus visitantes, no a una lista de resultados. Si el PDF se descarga en vez de abrirse, agregalo con **Adjuntar PDF** (más abajo).
  - **Cuando hay un PDF**, en la página de un artículo o abierto en el navegador, elegís: **Agregar con PDF**, **Agregar sin PDF** o **Agregar el PDF a un ítem que ya tenés…**. Si Qipu ve que la obra ya está en tu biblioteca sin su PDF, te sugiere primero **Agregarle el PDF**; si no se da cuenta, buscala con ese último botón, por título, autor o año. Una referencia que ya tiene su archivo no se puede elegir: nada se reemplaza. Un PDF pocas veces dice qué obra es, así que cuando Qipu no está seguro te pide que revises los datos.
  - **Una flechita verde** en el botón de Qipu quiere decir que la página parece tener un PDF para guardar. Es una pista: algunos sitios tienen uno y la flecha no aparece, y a veces el PDF pide una suscripción. La muestra el propio navegador: Qipu no se entera de qué páginas visitás.
  - La extensión solo lee una página cuando tocás su botón ahí, salvo las listas de Google Scholar, SciELO, Redalyc, Dialnet y JSTOR, donde pone sus botones sola. Guarda solo lo que tocás, y no tiene acceso a tu Google Drive.
  - **En Google Scholar**, cada resultado tiene a la derecha un botón **+ Qipu**: un clic la guarda. El botón dice cómo está: **✓** ya está en tu biblioteca (un clic la abre; *PDF* quiere decir que tiene su PDF), **!** está guardada pero conviene revisar sus datos, **↺** está en la papelera de Qipu (un clic la restaura), **…** está esperando a que se abra Qipu.
  - **En otras listas**, el botón **+ Qipu** va debajo de cada título. En SciELO, Redalyc, Dialnet y JSTOR aparece solo. En el número de una revista, un repositorio universitario o el buscador de otro sitio, tocá el botón de Qipu en la barra del navegador y aparecen los botones; si la página no es en realidad una lista, tocá **Guardar la página misma** en la ventanita. Si en una lista no aparecen, abrí el artículo y guardalo desde ahí.
  - Después de guardar, una tarjeta chica abajo a la izquierda te deja elegir un proyecto y etiquetas, deshacer, o abrirla en Qipu. Qipu toma los datos de los catálogos públicos cuando coinciden título, autor y año; si no, de lo que muestra la lista, que puede abreviar los nombres y puede tener errores: eso es el **!**.
- Los archivos se renombran `Apellido_Año.pdf` en tu carpeta.
- Si agregás **el mismo PDF dos veces**, Qipu se da cuenta y te ofrece abrir el que ya tenés.
- **Adjuntar un PDF después** a una referencia que no tiene (una agregada por DOI, ISBN o a mano, o importada sin su archivo): abrila y **soltá el PDF** en el recuadro de su página, hacé clic para **elegirlo de tu computadora**, o tocá **Elegir de Google Drive**. También podés usar **Adjuntar PDF…** en el menú ⋯ de la fila o en el panel Info, o directamente **soltar el PDF sobre la fila de la referencia** en la biblioteca. El PDF va a tu carpeta de Qipu con el nombre de la referencia (`Apellido_Año.pdf`), se lee para la búsqueda, y si ya trae resaltados te ofrece importarlos eligiendo los colores. La referencia conserva todo: sus datos, clave de cita, etiquetas, proyectos, notas y citas; su página pasa a ser el lector.
  - Si el DOI o el ISBN del PDF no es el de la referencia, Qipu te avisa: *Este PDF parece ser otra obra*; si el mismo PDF ya es otro ítem, te lo dice y te ofrece abrirlo. Podés **Adjuntar igual** o **Cancelar**.
  - El archivo original no se toca: Qipu lo copia a su carpeta. Funciona igual en la versión en línea y en la de escritorio.

## Leer y resaltar

- **Resaltar:** seleccioná texto y apretá una tecla del **1 al 5** (o hacé clic en un punto de color). Cada número es un color.
- **Ponele nombre a tus colores** ("1 = argumento central", "2 = desacuerdo"…) desde *Editar colores*: se vuelven una manera liviana de codificar lo que leés. Cambiar un color cambia todos los resaltados que lo usan.
- **Continuá un resaltado** en otra línea o página: queda como una sola cita, unida con "(…)".
- **Formas y lápiz** (cuadrado, círculo, estrella, a mano alzada) y **comentarios** en la página están en la barra de herramientas. **⌘Z** (Ctrl+Z) deshace.
- **Hacé clic en un resaltado** (o en su **⋯** en la pestaña *Anotaciones*) para cambiarle el color, etiquetarlo, copiarlo con su cita, hacer una nota con él o borrarlo.
- **Varios resaltados a la vez:** marcalos en la pestaña *Anotaciones* (la casilla al principio de la barra marca todos los que se ven, después de la búsqueda y el filtro de color) y usá los tres botones de la barra que está bajo los filtros de color (sus nombres aparecen al pasar el mouse): el lápiz, **Crear**, hace una **nota** o una **pizarra** con ellos; la etiqueta, **Agregar etiqueta**; y el tacho, **Eliminar**. Borrar resaltados te pregunta una sola vez.
- **Números de página:** las citas usan la página **impresa** ("p. 17"), no el número de página del PDF. Si no coinciden, hacé clic en el número de página del lector e indicá en qué página impresa empieza el PDF.
- **Donde lo dejaste:** al volver a abrir un PDF, volvés a la página en la que estabas, y en un texto pegado o un Google Doc, a donde habías bajado. Se recuerda en cada computadora o navegador por separado (en la versión online, borrar los datos del navegador lo olvida). Si abrís un resaltado, un resultado de búsqueda o una cita, va a ese lugar.
- **El panel derecho** se abre en *Info* (siempre la primera pestaña, acá y en notas y pizarras; una matriz tiene solo *Info*); al lado están *Anotaciones* y *Buscar*. Info termina con **Citas** y **Creaciones**: tus notas sobre el texto, y después las pizarras y matrices en las que está, con **+ Nueva nota** para escribir otra. Las listas largas muestran los primeros; hacé clic en **más** para verlos todos. En la biblioteca, al seleccionar una nota ves ahí el comienzo de su texto, en un recuadro de color; para editarla, abrila.
- **Los resaltados hechos en otro lado** (Acrobat, Vista Previa, Zotero…) se encuentran cuando agregás el PDF (al subirlo, al importarlo con tu biblioteca o al adjuntarlo a una referencia): Qipu te dice cuántos hay y te deja elegir sus colores antes de traerlos. Pasa solo en ese momento: *Procesar* vuelve a leer el texto de un PDF pero no trae sus resaltados. El PDF en sí nunca cambia.
- **Descargar PDF anotado** te da una copia con todos tus resaltados como anotaciones PDF estándar. El original nunca se toca.

## Notas

- Una nota es **Markdown** que se lee como texto con formato: los símbolos se esconden salvo en la línea que estás escribiendo.
- **Listas:** empezá una línea con `- ` o `1. ` (o usá los botones). Un ítem largo que ocupa varias líneas queda alineado bajo su propio texto, también en los niveles anidados; el Markdown no cambia.
- Escribí `#` para agregar una **etiqueta** (`#andes/ayni`) y `[[` para **enlazar** otra nota. Si renombrás una nota, se actualizan todos los enlaces a ella.
- **Soltá un PDF en una nota** y primero se agrega a tu biblioteca, con el formulario de datos de siempre; cuando lo guardás, su cita (`[@clave]`) aparece donde lo soltaste. Una nota nunca guarda una copia de un archivo: todo vive en tu biblioteca.
- **Hacer una nota con resaltados:** marcalos en la pestaña *Anotaciones*, hacé clic en el lápiz (*Crear*) y elegí **Nota**, o hacé clic en uno y elegí *Hacer nota*: cada cita llega con su referencia, enlazada a su lugar en el texto.
- **Exportá** una nota a **Word** o **Google Docs** (con citas y lista de referencias), o descargá su Markdown.

## Citar mientras escribís

- Escribí `@` en una nota (o usá el botón @) y buscá por autor, título o clave. **Enter** inserta la cita; para un resaltado, inserta la cita textual con su referencia. **Shift+Enter** inserta la **referencia completa** de la obra, como en una lista de referencias (útil para un programa de materia o una lista de lecturas); para un resaltado, inserta solo la cita.
- Las citas se escriben en la forma estándar de Pandoc, `[@mauss1925, p. 81]`, así tus archivos `.md` también funcionan en Pandoc, Quarto, Zettlr y Obsidian. En Qipu se leen en tu estilo: "(Mauss, 1925, p. 81)".
- Hacé clic en una cita para ver la referencia completa, cambiar la página, abrir el texto en ese lugar o cambiar cómo se lee: **(Mauss, 1925)**, **Mauss (1925)**, **(1925)** o la **Referencia completa**. Una referencia completa se guarda como `[@mauss1925]{.full}`; otras apps la leen como una cita común. Al exportar, aparece completa en el texto, y la obra también va en la lista de referencias.
- Elegí tu **estilo de citas** en *Configuración → Citas*: APA, Chicago, MLA, Harvard, AAA, o cualquier otro estilo como archivo `.csl`. Las citas siguen el idioma que elijas en *Configuración → Idioma* (español, inglés o portugués): “y”, “and” o “e”, “comunicación personal”, etc.
- **Revisar citas** (el botón sobre el texto de una nota) encuentra las citas que escribiste a mano o en otra app: autor y año como *(Mauss 1925: 12)* o *Mauss (1925)*, varias obras o años juntos, *Ibíd.*, referencias completas en notas al pie o listas, y DOI. Una ventana muestra tu nota con cada una resaltada, y a la derecha una tarjeta por cita. **Verde** está lista; **amarillo** necesita que elijas o confirmes (coinciden varios ítems, el nombre puede ser un lugar, o remite a la cita anterior); **rojo** no está en tu biblioteca. Hacé clic en una tarjeta o en un resaltado para cambiar el ítem o la página; **×** la quita de la lista. Para agregar una que se le escapó, o para estirar o achicar un resaltado, seleccioná el texto y tocá **Marcar como cita**. **Aplicar** convierte las verdes en citas de Qipu, que siguen tu estilo de cita; las amarillas y rojas quedan como las escribiste, y ⌘Z deshace todo junto. Para una obra que no está en tu biblioteca, **Agregar a la biblioteca** abre el formulario de referencia nueva con lo que dice la nota y la busca en catálogos públicos: con el DOI o ISBN si lo hay, y si no con el título. No se envía nada más de tu nota. Un autor y año sueltos pueden no alcanzar para encontrar la obra.

## Matrices

Una matriz muestra un tema a lo largo de tus fuentes: **una fila por fuente** y **una columna por búsqueda** (palabras, etiquetas de resaltado, o las dos). Cada celda tiene los resaltados que coinciden, y cada uno abre el texto en su lugar. Se actualiza sola: etiquetá un resaltado nuevo y aparece. Las celdas vacías quedan a la vista, porque la ausencia también es un dato.

Creá una desde una búsqueda de la biblioteca (el lápiz sobre la lista → **Matriz**; marcá fuentes antes para que sean las filas) o desde **+ Agregar → Creaciones → Matriz**.

- **Qué fuentes son filas:** hacé clic en **Editar filas**, en el encabezado de la primera columna. Tiene los filtros de la biblioteca (clases, proyecto, etiquetas, años…), las fuentes que agregaste a mano y las que sacaste. Las filas siguen estos filtros: una fuente nueva que los cumple aparece sola.
- **Columnas:** hacé clic en el encabezado de una columna para cambiar sus palabras o etiquetas, moverla o quitarla; **+ columna** agrega una. Con varias etiquetas, elegí **cualquiera** o **todas a la vez** (donde los códigos se cruzan).
- **Las celdas muestran** *Solo anotaciones* o *Anotaciones + texto*: el selector al principio de la barra vale para toda la matriz, y una columna puede elegir lo suyo (en su encabezado). Una columna con etiquetas se queda en las anotaciones.
- El título y las propiedades quedan fijos cuando movés la tabla hacia los costados.

## Pizarras

Una pizarra es un tablero para pensar con el espacio: **tarjetas** de texto unidas por **flechas**. Usalo para mapear conceptos, bosquejar la estructura de un capítulo o mostrar cómo se relacionan tus fuentes.

- Creá una desde **+ Agregar → Creaciones → Pizarra**, o con los resaltados de un texto: marcalos en la pestaña *Anotaciones* del lector, hacé clic en el lápiz (*Crear*) y elegí **Pizarra**. La pizarra nueva tiene arriba la tarjeta del texto y, debajo, una tarjeta por resaltado, en orden de lectura, lista para acomodar.
- Hacé **doble clic** en cualquier lugar del tablero para agregar algo ahí: **texto libre** (palabras en la pizarra, sin tarjeta alrededor), una **tarjeta de texto**, o algo **de tu biblioteca** (buscalo y hacé clic). **+ Tarjeta** agrega una tarjeta de texto directamente. Escribí en Markdown. Hacé doble clic en una tarjeta (o elegila y apretá **Enter**) para volver a escribir en ella; **Escape** termina.
- **Flechas:** arrastrá desde el punto en el borde de una tarjeta hasta otra. Si la soltás en un lugar vacío, aparece una tarjeta nueva al final de la flecha. Hacé doble clic en una flecha para ponerle una **etiqueta**.
- Arrastrá las tarjetas para moverlas, y sus esquinas para cambiar su tamaño. Desplazate para moverte por el tablero; pellizcá (o ⌘/Ctrl + rueda) y usá los botones de zoom para acercar y alejar.
- Elegí una tarjeta o una flecha y apretá **Suprimir** o **Borrar** (o su ×) para sacarla; **Deshacer** la trae de vuelta.
- La búsqueda de la biblioteca encuentra las palabras escritas en las tarjetas.
- Se guarda como archivo **`.canvas`** en `Notas/` ([JSON Canvas](https://jsoncanvas.org), el formato abierto que usa Obsidian), así que Obsidian también lo abre. *Descargar*, en el panel de la derecha, da el mismo archivo.
- **Tu biblioteca en la pizarra:** hacé doble clic en el tablero y elegí **De tu biblioteca**. Escribí para buscar en títulos, autores y el texto de tus resaltados; **›** muestra los resaltados de un ítem. Hacé clic en uno para ponerlo donde hiciste doble clic. Una tilde muestra lo que ya está en la pizarra.
- El panel derecho tiene **Info** y **Buscar**. Buscar encuentra palabras en las tarjetas (y los títulos y autores de los ítems); hacé clic en un resultado, o apretá Enter, para ver su tarjeta.
- Una **tarjeta de resaltado** muestra el resaltado en su color, con "Autor Año, p. N", y siempre como está ahora: si cambiás el resaltado en el lector, la tarjeta lo sigue. Hacé **doble clic** en una tarjeta para abrir la referencia, fuente o nota, o el texto en ese resaltado; el botón Atrás del navegador te devuelve a la pizarra.
- Una referencia, fuente o nota que está en una pizarra la muestra en su **Información**, en *Creaciones* (*Mencionada en*, si es una nota).
- En el archivo `.canvas`, una tarjeta de resaltado guarda la cita y su referencia (`[@clave, p. 12]`), y una tarjeta de referencia apunta a su archivo `@clave.md`, así Obsidian también las muestra.
- Las tarjetas de referencias, fuentes y notas son breves: ícono, tipo, título, autor y año, con un tinte del color de su clase. Mantienen su tamaño y su color. Las tarjetas de resaltado muestran la cita entera; si es larga, muestran el comienzo y **Mostrar todo**.
- **Grupos:** elegí algunas tarjetas (**Mayúscula** + clic suma una más, o Mayúscula + arrastrar un recuadro alrededor) y hacé clic en **Grupo**: aparece un marco alrededor; escribí su nombre. Al arrastrar el grupo se mueven las tarjetas que tiene adentro. Sin nada elegido, **Grupo** hace uno vacío. Borrar un grupo deja sus tarjetas.
- **Colores:** elegí una tarjeta de texto, un texto libre, un grupo o una flecha y hacé clic en la paleta de su barrita. Las tarjetas de resaltado mantienen el color de su resaltado.
- **Puntas de flecha:** una flecha elegida tiene un botón que pasa de un sentido a ambos sentidos y a ninguna punta.
- **Enlaces web:** **pegá** una dirección en la pizarra y se hace una tarjeta de texto con el enlace, que abrís con un clic en una pestaña nueva (como un enlace en un Google Doc). También podés escribir un enlace en cualquier tarjeta de texto. Si esa página ya está en tu biblioteca, Qipu te avisa y te ofrece **Usar su tarjeta**, para mostrar el ítem de la biblioteca en su lugar. Si pegás cualquier otro texto, se hace una tarjeta de texto. (Las tarjetas de enlace hechas en Obsidian aparecen como tarjetas de texto con su enlace.)
- **Soltá un archivo en la pizarra** (un PDF) y primero se agrega a tu biblioteca, con el formulario de datos de siempre; cuando lo guardás, su tarjeta aparece donde lo soltaste.

## Ordenar: etiquetas, proyectos y palabras clave

- **Los proyectos** son aquello en lo que estás trabajando (un capítulo de la tesis, un artículo, un curso). Son carpetas que pueden tener subproyectos, y un ítem puede estar en varios proyectos a la vez.
- **Las etiquetas** son de qué tratan las cosas (temas, conceptos, lugares, personas). Se pueden anidar con `/` (`andes/ayni`), cada una tiene un color, y los resaltados también tienen sus propias etiquetas.
- **Las palabras clave** son del documento (de la editorial o del PDF), no tuyas. Se pueden buscar, y con un clic una palabra clave se convierte en etiqueta.

**Arrastrar y soltar** (con mouse o trackpad): arrastrá una etiqueta sobre ítems de la lista para etiquetarlos; arrastrá ítems sobre una etiqueta o un proyecto del panel izquierdo; arrastrá un proyecto o una etiqueta sobre otro para ponerlo adentro; arrastrá ítems a la papelera. Mantené **⌥ Opción** (Alt) al soltar en un proyecto para *mover* los ítems fuera del proyecto que estás viendo. Todo se puede deshacer.

## Buscar

- **Elegí dónde buscar**, al lado del buscador:
  - **Datos** (lo que viene elegido): títulos, autores, citekeys, palabras clave y comentarios.
  - **Texto**: los datos y el texto de adentro: cada página de los PDF, las notas y los textos pegados.
  - **Anotaciones**: solo tus resaltados, comentarios y formas. Sin palabras, las muestra todas (o las que tienen las etiquetas que elijas).
  - **Todo**: datos, texto y anotaciones.
- **Escribir** en el buscador filtra por título y autor mientras escribís (no cuando buscás en Anotaciones). **Enter** busca en lo que elegiste. Cada resultado muestra sus pasajes abajo; hacé clic en uno para abrir el texto justo ahí.
- No importan los acentos ni las mayúsculas. Usá `"frase exacta"`, `deud*` para cualquier terminación, `;` entre alternativas y `-palabra` para dejar una palabra afuera.
- **Los filtros** limitan en qué ítems buscar (clases, proyectos, autor, etiquetas, años, con o sin PDF o anotaciones). Podés elegir varias etiquetas: **cualquiera** o **todas a la vez**.
- **Las etiquetas eligen aquello en lo que están:** buscando en Datos o Texto, eligen ítems (por las etiquetas que les pusiste a los ítems); buscando en Anotaciones, eligen anotaciones (por las etiquetas de cada anotación); buscando en Todo, las dos cosas. Por ejemplo: elegí *Anotaciones* y la etiqueta *deuda* para ver cada pasaje que codificaste como deuda. *Sin las etiquetas* deja afuera los ítems y las anotaciones que las tienen.

## Ir a cualquier cosa

Apretá **⌘O** (Ctrl+O en Windows y Linux) en cualquier pantalla, incluso mientras escribís una nota, para abrir **Ir a**:

- Sin escribir nada, muestra los **últimos ítems que abriste**, así volver a un texto son dos teclas.
- Escribí parte de un **título, autor o citekey** (no importan tildes ni mayúsculas) para encontrar cualquier ítem; los **proyectos** y **etiquetas** que coinciden muestran la biblioteca filtrada por ellos.
- También hace algunas **acciones**: nueva nota, matriz o pizarra, agregar una fuente o bibliografía, importar una biblioteca, Configuración y Papelera.
- **↑ ↓** para moverte, **Enter** para abrir, **⌘Enter** (Ctrl+Enter) para abrir en una pestaña nueva del navegador, **Escape** para cerrar y volver a lo que estabas haciendo.

Dentro de una nota, **⌘K** sigue creando un enlace. En la versión online, ⌘O reemplaza el "Abrir archivo" del navegador mientras Qipu está adelante; la versión de escritorio funciona igual.

## Dónde están tus archivos

Online, en tu carpeta de Google Drive (en el escritorio: en una carpeta de tu computadora):

- los **PDF**, renombrados `Apellido_Año.pdf`;
- `Notas/`: cada nota como archivo Markdown (una pizarra, como archivo `.canvas`);
- `Referencias/`: un archivo Markdown por referencia o fuente, con sus resaltados y comentarios;
- `textoplano/`: el texto de cada PDF;
- `library.json`: toda la biblioteca en CSL-JSON;
- `Backup (browser)/`: las copias de seguridad diarias;
- `Sync/`: lo que cada uno de tus dispositivos les pasa a los otros (dos archivos cada uno; dejalos ahí);
- `Exportaciones/` y `Papelera/`.

Online, podés mover archivos a otras carpetas dentro de Drive: Qipu los encuentra por una etiqueta invisible. Borrá las cosas desde la papelera de Qipu, no directamente en Drive.

Si Qipu dice que **no tiene acceso a tus archivos de Drive**, andá a *Configuración → Sincronización*, hacé clic en **Conectar Drive** y, en la pantalla de Google, **marcá la casilla de los archivos de Drive**. Qipu solo ve los archivos que crea o que vos elegís, nunca el resto de tu Drive.

Tu **biblioteca** (datos, resaltados, notas, etiquetas, proyectos y el texto de tus PDF) se guarda **en el navegador que usás**, no en los servidores de Qipu, y es la misma en todos tus dispositivos (más abajo). Abajo en el panel izquierdo, Qipu te dice si tu trabajo también está en Drive:

- **Todo está en Drive:** está todo bien.
- **Guardando los últimos cambios en Drive…:** tu trabajo está guardado en el navegador y llega a Drive en unos segundos.
- **Trayendo lo que hiciste en iPhone…:** está llegando algo que hiciste en otro dispositivo.
- Un **recuadro rojo:** Drive está desconectado (Google lo pide cada tanto), no hay carpeta o no se pudo guardar. Podés seguir trabajando, pero lo nuevo está solo en este navegador hasta que hagas clic en el botón del recuadro. Si el panel izquierdo está oculto, aparece un punto rojo en el botón que lo abre.

Cuando **cerrás sesión**, Qipu primero guarda lo que falta y después te pregunta qué hacer con la biblioteca de este navegador: **dejarla** (va a estar ahí cuando vuelvas) o **borrarla**, para computadoras compartidas o prestadas. Tu Drive nunca se toca, y una biblioteca borrada vuelve desde ahí cuando entrás de nuevo.

## La misma biblioteca en todos tus dispositivos

Online, abrí Qipu con la misma cuenta en otra computadora o teléfono, y tu biblioteca llega sola. Desde ahí, lo que hacés en uno llega a los otros a través de tu Drive.

- **Cuándo:** cada cambio se manda unos segundos después de hacerlo, y Qipu busca los cambios de los otros cuando lo abrís, cuando volvés a él y una vez por minuto mientras está en pantalla. Mientras escribís, lo que llega espera a que hagas una pausa. Para hacerlo ya: *Configuración → Sincronización → Sincronizar ahora*. Antes de cerrar un dispositivo, dale más o menos medio minuto.
- **Sin conexión** podés seguir trabajando. Todo se junta cuando vuelve la conexión. Mientras Qipu se abre, ves solo su nombre. Si no puede comprobar tu cuenta, dice *Sin conexión* y se abre solo apenas pueda.
- **Los cambios distintos se combinan:** un resaltado acá y una etiqueta allá quedan los dos. Si cambiaste el mismo dato en los dos, queda el cambio más reciente.
- **La misma nota escrita en los dos** antes de que pudieran encontrarse: Qipu guarda las dos versiones y te avisa. La más reciente queda en la nota, y la otra está al lado con el nombre de su dispositivo: *Kula (iPhone)*. Hacé clic en **Comparar** para verlas una junto a la otra, con lo que cambia marcado. Dejá una, dejá la otra, dejá las dos como notas separadas, o marcá los pasajes que quieras y combinalos en una sola nota. Lo que no dejes va a la papelera de Qipu, y **Deshacer** lo trae de vuelta. Una pizarra o una matriz no se puede combinar: dejá una o las dos.
- **Lo que borrás del todo** se borra en todos, salvo que hayas estado trabajando en eso en otro dispositivo sin saberlo: entonces se queda.
- **Para buscar dentro de tus PDF**, su texto tiene que estar en el dispositivo. En una computadora, el texto de todos llega solo, de fondo. En un teléfono o una tableta, el texto de cada PDF llega cuando lo abrís ahí: cuando buscás en *Texto* o en *Todo*, Qipu te dice en cuántos está buscando, y un botón trae el texto de los otros.
- **Tus dispositivos** están en *Configuración → Sincronización*, con la última vez que se sincronizó cada uno. Ahí podés ponerle nombre a este, y **quitar** uno que ya no uses: lo que hiciste en él queda en tu biblioteca, y vuelve a la lista si usás Qipu ahí de nuevo.
- **Lo que queda en cada dispositivo:** las versiones anteriores de las notas, las citas encontradas entre textos, el idioma y el tema.
- La primera vez que se juntan dos bibliotecas que ya tienen cosas, Qipu hace antes una **copia de seguridad** de cada una.
- Usá **la misma dirección de Qipu** en todos. Si uno dice que otro tiene una **versión más nueva**, recargá la página.

## Copias de seguridad y mudar tu biblioteca

- Todos los días Qipu guarda una **copia de seguridad** en `Backup (browser)/`, y la actualiza cada pocos minutos mientras trabajás: la biblioteca entera (`qipu.json`), más `library.json` y `library.bib`. Se conservan las 14 más nuevas. También podés elegir *Hacer una copia ahora* en *Configuración → Sincronización*.
- **Restaurar** trae lo que falta desde una copia, sin cambiar nada de lo que ya está. Las copias no incluyen las versiones anteriores de las notas, las citas encontradas entre textos ni el texto de tus PDF (seleccionalos y elegí *Procesar* para volver a buscar adentro).
- Una copia de seguridad también es la manera de **mudar una biblioteca** entre la versión online y la de escritorio.

## En tu teléfono

Abrí Qipu en el navegador del teléfono, en la misma dirección, y toma la forma del teléfono: una barra abajo con tres íconos: **Biblioteca** (las hojas apiladas), **Agregar** (**+**) y **Explorar** (la carpeta: tus proyectos, tus etiquetas y la papelera). Está pensado para leer, buscar y anotar cosas lejos del escritorio.

- **Tu biblioteca, en un teléfono nuevo.** Entrá con la misma cuenta y tu biblioteca llega sola. Si no llega, abrí Qipu en tu computadora, esperá a que diga *Todo está en Drive* y volvé al teléfono.

> Lo que hacés en el teléfono llega a la computadora, y al revés: mirá *La misma biblioteca en todos tus dispositivos*.

- **Leer.** Mové la página con un dedo y acercala con dos. Abajo, el ícono de la hoja (**Página**) muestra el PDF tal cual, y la **T** (**Texto**) muestra las mismas palabras en un tamaño cómodo; **Aa** las agranda o las achica. No aparece en imágenes ni en escaneos sin texto.
- **Resaltar.** Mantené el dedo sobre una palabra, estirá la selección y tocá un color. Funciona igual en **Página** y en **Texto**, y el resaltado se ve en las dos. Desde ahí también podés copiar el pasaje con su cita (las dos hojas), o comentarlo (el globo). Tocá un resaltado para cambiarlo, etiquetarlo o hacer una nota con él.
- **Comentar.** Tocá el globo y después el lugar de la página. Los comentarios se ven en **Página** y en la lista de anotaciones (el resaltador), no en **Texto**.
- **Escribir.** Los botones de títulos, negrita, listas, citas, etiquetas y enlaces están arriba del teclado. El botón de la cámara pone una foto en la nota. Mientras escribís, la barra de arriba se esconde para dejarle más lugar al texto; cerrá el teclado para que vuelva. Si la nota no se puede guardar, se queda y te avisa.
- **Sacar una foto.** Con **+ → Sacar una foto**, una página, un cartel o un objeto queda guardado como imagen, entre tus fuentes.
- **Detalles.** **⋯** al lado de un texto en la lista, o **ⓘ**, abajo a la derecha, cuando está abierto.
- **Configuración.** Tu foto, arriba a la derecha, en la biblioteca y en cualquier texto abierto.
- **Las matrices y las pizarras** se pueden mirar pero no cambiar. Una matriz muestra una columna por vez; en una pizarra, tocá una tarjeta para abrir su texto. Para empezarlas o cambiarlas, o para importar una biblioteca, usá una computadora.

## Configuración

Hacé clic en tu foto y tu nombre, abajo en el panel izquierdo. La configuración tiene: **Cuenta** (cerrar sesión), **Idioma** (Español, English o Português), **Tema** (**Claro**, **Oscuro** o **Sistema**, que sigue a tu computadora; se recuerda en cada dispositivo), **Sincronización** (tu carpeta de Drive y las copias de seguridad), **Citas** (tu estilo de citas), **Atajos de teclado** y **Ayuda y sugerencias** (el recorrido, esta guía y un formulario para escribirnos).

## Atajos de teclado

- **1–5:** resaltar el texto seleccionado con ese color.
- **⌘Z** (Ctrl+Z): deshacer en el lector.
- **⌘O** (Ctrl+O): ir a cualquier ítem, proyecto, etiqueta o acción.
- **⌘F** (Ctrl+F): buscar dentro del PDF, la nota o la pizarra que tenés abierta (en una imagen, en sus anotaciones). **Enter** va a la siguiente coincidencia; en una nota, **Escape** vuelve al texto.
- **⌃⌘S** (Ctrl+Alt+S): mostrar u ocultar el panel izquierdo.
- **⌃⌘I** (Ctrl+Alt+I): mostrar u ocultar el panel derecho.
- **Enter** en el buscador: buscar en lo que elegiste (Datos, Texto, Anotaciones o Todo).
- En la búsqueda **@** de una nota: **Enter** inserta la cita, **Shift+Enter** la referencia completa.
- **Escape:** cerrar una ventana o un menú.

## Buenas prácticas

- **Proyectos para lo que estás haciendo, etiquetas para de qué trata.** Un texto puede servir a varios capítulos; igual trata de las mismas cosas.
- **Pocas etiquetas, y anidadas.** Decidí una forma (singular, minúsculas, un solo idioma) para que la misma idea no termine bajo tres nombres.
- **Dale un significado a cada color y mantenelo** en todos los textos que leés. Escribí ese significado como nombre del color.
- **Revisá los datos al agregar una referencia.** El autor y el año arman su clave, su nombre de archivo y cada cita.
- **Indicá la página impresa** cuando la numeración de un PDF no coincide, antes de empezar a resaltar, así cada cita lleva la página correcta.
- **Usá seudónimos en entrevistas y notas de campo**, nunca nombres reales. Las fuentes quedan privadas, pero tus notas y exportaciones pueden circular.
- **Citá mientras escribís** con `@`: así tus notas se exportan a Word o Google Docs con la lista de referencias ya hecha.
- **Una idea por nota, enlazadas con `[[ ]]`**: las notas chicas son más fáciles de encontrar, reusar y combinar que las largas.
- **Hacé una copia antes de cambios grandes** (una importación, una restauración, una gran reorganización).

## Ayuda y sugerencias

¿Encontraste un problema o tenés una idea? Escribinos desde *Configuración → Ayuda y sugerencias*. El nombre y el email son opcionales.
