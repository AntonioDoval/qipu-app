# Qipu — Blueprint

> **Para qué es este documento.** Describe qué es Qipu, cómo está pensado y cómo está construido hoy (diciembre de 2026), con el detalle suficiente para que alguien que no vio el código —por ejemplo, una nueva conversación con Claude— pueda entenderlo y discutir a partir de ahí. El objetivo de esa conversación será pensar una **versión de escritorio que funcione offline**, con la base de datos y los archivos locales, sin depender de Google Drive ni de ninguna plataforma (y, quizá más adelante, compatible con almacenamiento en la nube). Este documento **no propone** esa versión: describe lo que existe y las decisiones tomadas.
>
> Fuente de verdad del producto: `docs/ui-spec.md` (en inglés). Reglas de trabajo: `CLAUDE.md`. Código: repositorio `AntonioDoval/qipu-app`, rama `develop`.

---

## 1. Qué es Qipu

**Qipu es un único lugar para todo el proceso académico de lectura y escritura**: encontrar bibliografía → guardarla → leerla → leer y trabajar fuentes propias (notas de campo, entrevistas, documentos) → tomar notas → escribir trabajos.

- **Para quién:** investigadoras/es en ciencias sociales y humanidades. La primera usuaria es un doctorando en antropología (Argentina) con una biblioteca de ~555 referencias en Paperpile, PDFs en Google Drive, y material de campo propio.
- **Qué reemplaza o une:** un gestor de referencias (Paperpile, Zotero), un lector de PDF con resaltados, y un espacio de notas enlazadas tipo Obsidian. La idea es que todo eso viva junto: un resaltado de una entrevista y uno de un libro pueden terminar en la misma nota, con su cita, filtrados por el mismo tema.
- **Nombre:** el *quipu* (khipu) andino, cuerdas con nudos para registrar información.
- **Idiomas:** español e inglés desde el principio (toda la interfaz está en dos archivos de textos).
- **Principio de propiedad:** los archivos del usuario son del usuario (hoy viven en su Google Drive, en una carpeta que él elige). Qipu nunca borra un archivo del usuario si no se le pide explícitamente.

### Las tres clases de ítems
Todo lo que hay en Qipu es un **ítem**, de una de tres clases (`kind`):

| Clase | Qué es | Tipos |
|---|---|---|
| **Bibliografía** (`bibliography`) | Literatura publicada: artículos, libros, capítulos, tesis, informes… | Tipos CSL fijos (`article-journal`, `book`, `chapter`, `thesis`, `report`, `paper-conference`…) |
| **Fuente** (`source`) | Material propio de investigación: notas de campo, entrevistas, documentos de archivo, páginas web, imágenes | Tipos incorporados (`interview`, `document`, `archival`, `webpage`, `image`) + tipos que crea el usuario («Lista de precios») |
| **Nota** (`note`) | Texto propio en Markdown, enlazado (estilo Obsidian) | `note` |

Bibliografía y fuentes pueden tener un PDF (o, más adelante, texto pegado). Las notas son Markdown con `#etiquetas` y `[[enlaces]]`.

---

## 2. Principios y decisiones de diseño

Estas decisiones atraviesan todo y conviene respetarlas en cualquier versión:

1. **Capa de datos única.** Las pantallas **nunca** llaman directamente a la base de datos ni a Google Drive. Todo pasa por un contrato TypeScript (`QipuData`, en `src/data/repository.ts`) con operaciones de dominio: `createItem`, `saveNote`, `createAnnotation`, `storeFile`, `search`… Hoy hay dos implementaciones: **Supabase + Drive** (la real) y **en memoria** (biblioteca de ejemplo para desarrollo y pruebas). Esto se decidió explícitamente pensando en una futura versión de escritorio: «otra implementación de la misma capa de datos».
2. **La lógica corre en el navegador.** Lectura de PDFs, extracción de texto, búsqueda dentro del PDF, resaltados, exportación del PDF anotado, importación de bibliotecas, búsqueda de metadatos: todo en el cliente. El servidor solo hace tareas pequeñas que necesitan secretos (renovar el acceso a Google).
3. **IDs generados por Qipu (UUID).** Los enlaces entre cosas se guardan por ID, nunca por nombre.
4. **Las notas son Markdown plano.** Una carpeta de notas podría funcionar como una bóveda de Obsidian.
5. **Formatos estándar:** referencias en **CSL-JSON** (el formato de los estilos de cita), importación/exportación **BibTeX**, anotaciones de PDF **estándar** al exportar.
6. **Privacidad:** las **fuentes** (material de campo) **nunca** se envían a ningún servicio externo. Solo para Bibliografía se mandan pistas bibliográficas (DOI, ISBN, título) a servicios públicos para completar datos. En entrevistas se usan **alias**, nunca nombres reales.
7. **Colores y textos centralizados:** todos los colores salen de `src/lib/tokens.ts`; todos los textos de la interfaz de `src/messages/es.json` y `en.json`.
8. **Pasos chicos y reversibles:** papelera de 30 días, «Deshacer» en casi todo, doble confirmación para borrar etiquetas, proyectos y anotaciones.

---

## 3. Modelo conceptual (cómo se organiza la información)

### 3.1 Ítems
Cada ítem tiene: `id`, `kind`, `type`, `title`, `citekey` (solo Bibliografía), `csl` (datos bibliográficos en CSL-JSON), `metadata` (datos extra de Qipu), `body` (texto, para notas), origen del contenido (`none` | `drive_pdf` | `pasted`), datos del archivo (id en Drive, nombre, tamaño, hash), `pageCount`, `hasTextLayer` (false = PDF escaneado), `anchorItemId` (para notas sobre un texto), y campos derivados del CSL: `year`, `date_precision`, `creators_text`, `sort_creator`. Además `revision` (para detectar dos pestañas editando lo mismo), `deleted_at` (papelera), `created_at`, `updated_at`.

- **CSL-JSON**: autores como `{family, given}` o `{literal}` (organizaciones, alias), fecha `issued: {"date-parts": [[año, mes, día]]}` (fechas parciales permitidas), `container-title`, `publisher`, `publisher-place`, `volume`, `issue`, `page`, `DOI`, `ISBN`, `URL`, `abstract`, `keyword`… Las fuentes usan el mismo formato (autor/creador, fecha de la fuente) más campos propios en `metadata` (entrevistado/a como alias, entrevistador/a, lugar, idioma, duración, fecha de consulta).
- **Citekey**: clave estable `apellidoaño` en minúsculas y sin acentos (`malinowski1922`), con letra si se repite (`malinowski1922b`; nunca `a`). Se recalcula si cambian autor o año.
- **Metadata de Qipu** (ejemplos): `detected` (lo que se encontró al procesar el PDF: DOIs, ISBNs, título probable, título/autor/palabras clave internos del PDF), `plainText` (la copia en texto plano en Drive), `fileNamePlain`, `importKey` (clave del gestor de origen, para no importar dos veces), `firstPage` (página impresa de la página 1 del PDF), `keywords_auto` (reservado).

### 3.2 Etiquetas (tags) — capa del usuario
- Jerárquicas como rutas: `andes/ayni`. Los padres existen implícitamente.
- Sin espacios en el almacenamiento (en una nota, `#etiqueta` termina en el primer espacio): el espacio se guarda como `_` y se **muestra** como espacio («Tesis grado» ↔ `Tesis_grado`).
- **Color** por etiqueta (paleta de 12 en `tokens.ts`), con texto negro o blanco según contraste; las subetiquetas **heredan** el color del padre si no tienen propio.
- En las **notas**, las etiquetas salen del texto (`#tag`); en los demás ítems se asignan a mano.
- Operaciones: renombrar, mover (anidar o sacar al nivel superior), color, eliminar (doble confirmación; en las notas `#tag` queda como palabra sin `#`). Renombrar reescribe las notas que la usan.

### 3.3 Palabras clave — capa silenciosa
- Son **del documento**, no del usuario: vienen del export (campo `keywords`), de CrossRef (`subject`) o de las propiedades del PDF. Se guardan en `csl.keyword`.
- **No** se muestran como etiquetas; se ven chiquitas en el panel de detalles, se pueden buscar, filtrar y **convertir en etiqueta** con un clic.
- Reservado: `metadata.keywords_auto` para palabras clave generadas automáticamente (todavía no existe; idea: términos distintivos de cada PDF comparado con la biblioteca, calculados localmente).

### 3.4 Proyectos
- Árbol de carpetas (proyecto → subproyectos), sin colores visibles (ícono de carpeta). Un ítem puede estar en varios proyectos.
- Operaciones: crear, renombrar, mover, eliminar (solo el proyecto: sus ítems quedan, sus subproyectos suben un nivel).

### 3.5 Anotaciones
Todo lo que se marca sobre un PDF:
- **Tipos:** `highlight` (resaltado de texto), `square`, `circle`, `star`, `ink` (lápiz).
- **Color por ranura** 1–5 (no por valor hex): cambiar el color de la ranura recolorea todo. Paleta por usuario, con **nombres opcionales** que funcionan como codificación temática liviana («1 = Argumento clave»). Por defecto, colores Okabe–Ito (distinguibles con daltonismo).
- **Dos anclas:**
  - posición en **puntos PDF** (no píxeles): rectángulos por línea para resaltados, una caja para formas, trazos para el lápiz;
  - texto citado estilo W3C: `exact` + `prefix` + `suffix` (+ offsets).
- **Resaltados continuados:** un resaltado puede tener varios fragmentos (incluso en páginas distintas): el primero en `position.rects`, los demás en `position.more`. Es una sola anotación; el texto se une con «(…)» y el localizador pasa a «pp. 30–31».
- **Localizador** («p. 17»): página impresa, no página del PDF. Orden de prioridad: la que fijó el usuario para ese PDF → las etiquetas de página del propio PDF → el campo de páginas de los datos («17-32» → página 1 = 17; si el PDF tiene una página de más, es una portada) → número de página del PDF.
- **Etiquetas propias + heredadas:** un resaltado hereda las etiquetas de su ítem (una entrevista etiquetada `feria` hace que sus resaltados cuenten como `feria`); en la base esto es una vista (`annotation_tags_effective`).
- **Notas sobre resaltados:** una nota puede estar unida a uno o varios resaltados (tabla `note_annotations`) o a todo el texto (`anchor_item_id`).

### 3.6 Notas
- Markdown con `#etiquetas` y `[[enlaces]]` a cualquier ítem; los enlaces se guardan por ID (`item_links`) y al renombrar algo se reescribe el texto `[[...]]` en las notas que lo enlazan.
- Guardado automático (800 ms después de dejar de escribir), detección de conflicto si otra pestaña cambió la nota (`revision`), historial de versiones en la base (`note_versions`, una instantánea cada ≥10 min; todavía sin pantalla).
- **Notas de lectura**: nacen en el lector, sobre todo el texto o sobre resaltados; arrancan con las citas como bloques (`> texto — Mauss 1925, p. 81`).

### 3.7 Citas
- Hoy: autor–año con página impresa: «Mauss 1925, p. 81»; «Alberti & Mayer 1974»; «Mayer et al. 2002».
- Decidido (sin construir): un **estilo de cita** elegido en Configuración (APA 6, APA 7, Chicago, MLA… cualquier estilo CSL, con citeproc) que se aplica en todos lados.

---

## 4. Qué hace la app hoy (pantallas y funciones)

### 4.1 Estructura general
- **Barra superior**: botón del panel izquierdo, logo, título corto del ítem abierto, botón del panel derecho. Atajos ⌃⌘S / ⌃⌘I para paneles (por tecla física, para teclados latinoamericanos).
- **Panel izquierdo (navegador, igual en todas partes):** búsqueda en todo; «Todos los ítems» (A–Z); **Proyectos** (árbol con sus ítems, menú «⋯»); **Etiquetas** (insignias de color, árbol, menú «⋯»); **Papelera**; **Configuración** (idioma, conexión con Drive y carpeta de Qipu, atajos, cerrar sesión).
- **Panel derecho**: detalles del ítem seleccionado (o pestañas del lector).

### 4.2 Biblioteca
- Una sola lista con las tres clases. Columnas configurables: tipo, título, autores, año, creado, modificado, etiquetas, «tiene» (anotaciones, notas, PDF procesado o no). Anchos fijos; se ocultan en orden al achicar.
- **Densidad** con un control deslizante (5 pasos; por defecto compacto).
- **Búsqueda rápida** (título, autor, clave, palabras clave; sin acentos) y **búsqueda en texto completo** con Enter (títulos, autores, notas, palabras clave y **texto de cada página de los PDFs**, con el fragmento y la página).
- **Filtros:** clase, proyecto, etiqueta, palabra clave, «tiene PDF / anotaciones / notas». Insignias removibles.
- **Selección múltiple** (casillas, Shift para rangos): etiquetar, agregar a proyecto, procesar PDFs, exportar BibTeX, papelera / restaurar.
- **Menú «⋯» por fila:** editar datos, abrir, procesar, papelera.
- **Panel de detalles:** datos bibliográficos, contenido (PDF n páginas / escaneado / sin procesar), etiquetas (quitar con ×), palabras clave, proyectos, notas sobre el texto, fechas, editar datos, papelera.

### 4.3 Agregar PDFs (subida)
1. Elegir archivos. La primera vez: elegir **nombre y ubicación de la carpeta de Qipu** en Drive (por defecto «Qipu» en Mi unidad; siempre crea una carpeta nueva, nunca reutiliza ni sobrescribe).
2. «¿Bibliografía o Fuentes?» (antes de enviar nada a ningún servicio).
3. Cada PDF se sube a Drive (subida reanudable con progreso), se crea el ítem, y se **procesa**: pdf.js extrae el texto de cada página (se guarda para búsqueda), detecta si es escaneado, busca DOI/ISBN/título probable, y guarda una **copia en texto plano** en Drive (`Qipu/textoplano/…txt`, con marcas «— p. N —»).
4. Solo para Bibliografía: **búsqueda de datos** desde el navegador — DOI → CrossRef; ISBN → OpenLibrary, luego Google Books; si no, búsqueda por título en CrossRef; siempre se ofrece también lo que dice el propio PDF.
5. **Ventana de revisión** con un formulario por archivo (clase, tipo, título, autores, fecha, campos del tipo; para fuentes, campos propios). Guardar actualiza el citekey y **renombra el archivo en Drive**: `Apellido_Año.pdf`, `Alberti-Mayer_1974.pdf`, `Alberti-etal_1974.pdf`, `Mayer_2002b.pdf`; fuentes: `Título_Año.pdf`. Acentos se conservan; se guarda también una versión ASCII.

### 4.4 Importar una biblioteca
- Entrada: **JSON de Paperpile** (recomendado: trae carpetas, etiquetas, palabras clave separadas, nombres completos, fecha de alta, y el **ID de Drive** de cada PDF) o **BibTeX** de cualquier gestor (lector propio; no se usa código de Zotero, que es AGPL).
- PDFs: elegidos en Google Drive (se **copian** dentro de Drive sin descargarlos) o desde una carpeta de la computadora (se suben).
- **Emparejamiento** referencia ↔ PDF, del indicio más seguro al menos: ID de Drive → ruta del archivo → nombre estilo Paperpile («Autor Año - Título.pdf») → DOI o título dentro del PDF.
- **Revisión antes de guardar:** emparejados · dudosos (elegir) · referencias sin PDF · PDFs sin referencia (datos desde el nombre) · ya en la biblioteca (se agrega el PDF si le falta; nunca se duplica).
- Carpetas → **proyectos** con su jerarquía (preguntando cuando una «/» puede ser parte del nombre); etiquetas → etiquetas; fecha de alta conservada. Se puede detener y retomar (lo ya importado se reconoce).

### 4.5 Lector de PDF
- Visor basado en el de **pdf.js** (solo dibuja las páginas visibles; capa de texto seleccionable). Zoom, ajustar al ancho, página impresa / página del PDF (clic para fijar la numeración).
- **Resaltar:** seleccionar texto → teclas 1–5 o puntos de color. **Continuar resaltado** con otro fragmento. Clic en un resaltado: color, etiquetas (propias y heredadas), nota, copiar con cita, eliminar. ⌘Z deshace.
- **Formas y lápiz:** cuadrado, círculo, estrella, lápiz (eventos de puntero, listo para lápiz óptico), borrador; Esc vuelve a seleccionar; 1–5 elige el color de dibujo.
- **Panel derecho, pestañas:** Info · **Anotaciones** (lista en orden de lectura, filtro por color, búsqueda, ver todo / menos, borrar con confirmación, selección múltiple → nota o borrar; notas de lectura) · **Buscar** (todas las coincidencias agrupadas por página con contexto; clic va y selecciona; marcas celestes, la actual en azul).
- **Descargar PDF anotado:** copia con anotaciones PDF estándar y editables (Highlight, Square, Circle, Polygon, Ink), colores exactos y apariencia propia; asunto = nombre del color; comentario = notas y etiquetas. El original no se toca.
- Los PDFs abiertos se guardan en la **caché del navegador** (Cache Storage) para no volver a bajarlos; se borran al cerrar sesión.

### 4.6 Notas (básico)
Editor de título + Markdown con guardado automático, conflicto entre pestañas, `#etiquetas` y `[[enlaces]]` reconocidos al guardar. También en versión compacta dentro del panel del lector.

---

## 5. Arquitectura técnica actual

### 5.1 Stack
- **Next.js 16** (App Router), **React 19**, **TypeScript**, **Tailwind 3** (colores generados desde `tokens.ts` como variables CSS), **next-intl** (ES/EN en el cliente).
- **Supabase**: Postgres + autenticación + API REST (PostgREST) + funciones RPC; **seguridad por fila (RLS)** en todas las tablas.
- **Google**: inicio de sesión con Google (OAuth vía Supabase), **Drive API** con permiso `drive.file` (Qipu solo ve los archivos que creó o que el usuario eligió en el selector de Google), **Google Picker**.
- **pdf.js** (`pdfjs-dist` 6.5): ver PDFs y extraer texto. **pdf-lib** 1.17: escribir el PDF anotado.
- **Netlify**: `main` = producción, `develop` = staging. **GitHub Actions**: verificación (lint, tipos, pruebas, build, migraciones sobre un Postgres descartable, pruebas de la capa de datos contra PostgREST) y un flujo manual para aplicar migraciones.
- Dependencias de ejecución (todas con versión exacta): `@supabase/ssr`, `@supabase/supabase-js`, `lucide-react`, `next`, `next-intl`, `pdf-lib`, `pdfjs-dist`, `react`, `react-dom`.

### 5.2 Estructura de carpetas (lo importante)
```
src/
  app/                      rutas: /, /library, /item/[id], /auth/callback, /api/google/token
  proxy.ts                  protección de rutas (sesión)
  data/                     LA CAPA DE DATOS
    repository.ts           contrato QipuData (todas las operaciones)
    types.ts                tipos de dominio (Item, Annotation, Tag, Project, CslData…)
    supabase.ts             implementación Supabase + Drive
    memory.ts / sample.ts   implementación en memoria + biblioteca de ejemplo
    drive.ts                llamadas a la API de Drive (crear carpeta, subir, copiar, renombrar, bajar)
    derive.ts               año/autores/citekey calculados (igual que el trigger SQL)
    details.ts              guardar datos de un ítem (citekey + renombrar archivos)
  lib/
    pdf/                    extract (texto por página), process (procesar), identifiers (DOI/ISBN),
                            annotatedExport (pdf-lib), fileCache (caché del navegador)
    import/                 bibtex (lector), paperpile (JSON), match (emparejar), run (importar)
    export/bibtex.ts        escritor BibTeX
    lookup/                 CrossRef / OpenLibrary / Google Books
    fileName.ts, keywords.ts, tags.ts, notes.ts, libraryQuery.ts, format.ts, tokens.ts, color.ts
    google/                 driveAuth (token de acceso), picker
    server/                 cifrado de tokens, OAuth de Google (solo servidor)
  components/
    shell/                  barra superior, panel izquierdo, menús de proyectos, configuración
    library/                lista, filtros, panel de detalles, acciones en lote
    upload/, import/, details/   subida, importación, formulario de datos
    reader/                 Reader, PdfView (visor), geometry (puntos PDF), paletas, popovers
    note/, tags/, ui/       editor de notas, insignias/menú de etiquetas, modales/popover/avisos
  messages/es.json, en.json textos de la interfaz
supabase/migrations/        001–006 (SQL)
supabase/tests/             pruebas SQL de las migraciones
docs/ui-spec.md             especificación del producto
```

### 5.3 El contrato de datos (`QipuData`)
Es la frontera a respetar. Operaciones actuales:
- **Perfil:** `getProfile`, `updatePalette`, `addSourceType`.
- **Archivos:** `createStorageFolder(nombre, ubicación)`, `storeFile(blob, nombre, progreso)`, `readFile`, `storeTextCopy` (copia .txt en la subcarpeta textoplano/plaintext), `copyIntoStorage` (copiar un archivo elegido), `renameStoredFile`.
- **Ítems:** `listItems({trash})`, `getItem`, `createItem`, `updateItem(patch, revisiónEsperada)`, `renameItem` (reescribe `[[...]]`), `trashItems`, `restoreItems`, `freeCitekey`.
- **Notas:** `saveNote(id, {title, body}, revisión)` (sincroniza etiquetas y enlaces desde el texto), `listNoteVersions`.
- **Etiquetas:** `listTags`, `listItemTags`, `setItemTags`, `addTagToItems`, `renameTag`, `setTagColor`, `setTagColorByPath`, `deleteTag`.
- **Proyectos:** `listProjects`, `createProject`, `updateProject`, `deleteProject`, `listItemProjects`, `setItemProjects`, `addItemsToProject`.
- **Enlaces:** `listLinks`, `addLink`, `removeLink`.
- **Anotaciones:** `listAnnotations(itemId?)`, `createAnnotation`, `updateAnnotation`, `deleteAnnotation`, `restoreAnnotation`, `listAnnotationTags` (propias + heredadas), `setAnnotationTags`, `attachNoteToAnnotations`, `listNoteAnnotations`.
- **Texto y búsqueda:** `savePageTexts(itemId, páginas)`, `search(consulta)` → resultados con fragmento y página.
- **Recientes:** `markOpened`, `listRecent`.

Las pantallas obtienen la implementación con `getData()`; en modo ejemplo (`npm run preview:sample`) es la de memoria.

### 5.4 Base de datos (Postgres en Supabase)
Tablas principales: `profiles` (idioma, paleta, tipos de fuente propios, carpeta de Drive), `items`, `item_pages` (texto por página con índice de búsqueda), `tags`, `item_tags`, `projects` (árbol, con trigger que impide ciclos), `item_projects`, `item_links`, `annotations`, `annotation_tags`, `note_annotations`, `note_versions`, `item_activity` (recientes), `private.google_credentials` (token de Google cifrado; solo el servidor lo lee).

Lógica en la base:
- `items_derive` (trigger): calcula año, precisión de fecha, texto de autores y clave de orden desde el CSL; asigna citekey al crear (`next_citekey`).
- `items_touch`: `updated_at` y `revision + 1` en cada cambio. `items_keep_version`: guarda versiones de notas.
- **Búsqueda**: configuración de texto propia `public.qipu` (sin acentos, sin raíces, sirve para cualquier idioma); columna generada `search_vector` en `items` (título, citekey, autores, palabras clave, texto de notas) y en `item_pages`; función `search_library(q)` que devuelve ítem, página, ranking y fragmento.
- Vista `annotation_tags_effective` (herencia de etiquetas).
- `purge_trash()` (borra lo que lleva más de 30 días en la papelera; pensada para una tarea programada).
- **Seguridad**: RLS en todas las tablas; las tablas intermedias verifican la propiedad de **ambos** lados; permisos explícitos (`authenticated` para la app, `service_role` para el servidor, nada para `anon`).
- Migraciones: `001` (inicial, superada), `002` (modelo central), `003` (permisos), `004` (credenciales de Google), `005` (carpeta de Drive en el perfil), `006` (palabras clave en la búsqueda).

### 5.5 Cosas que dependen de servicios externos (inventario)
| Pieza | Hoy depende de | Para qué |
|---|---|---|
| Inicio de sesión | Google OAuth vía Supabase Auth | Identidad del usuario |
| Base de datos, permisos | Supabase (Postgres + RLS + PostgREST) | Todos los datos |
| Archivos (PDFs, copias .txt) | Google Drive API (`drive.file`) + Google Picker | Guardar, copiar, renombrar, leer |
| Acceso a Drive sostenido | Ruta de servidor `/api/google/token` + clave `QIPU_TOKEN_KEY` (AES-256-GCM) | Renovar el token de Google |
| Hosting | Netlify | Servir la app |
| Datos bibliográficos (opcional) | CrossRef, OpenLibrary, Google Books | Completar datos de Bibliografía |
| Todo lo demás | Nada (corre en el navegador) | Lectura de PDF, texto, resaltados, exportaciones, importación, BibTeX |

Notas: la app de Google está en modo «prueba» (el acceso a Drive vence cada 7 días y se reconecta desde Configuración); publicarla requiere página de privacidad y datos de marca. Hay una sola base de Supabase compartida por staging y producción (sin datos reales todavía); antes de cargar datos reales hace falta una base de staging separada.

---

## 6. Flujos clave, paso a paso

**Abrir y resaltar un PDF:** clic en el título → `readFile` (caché local o Drive) → pdf.js lo muestra → el usuario selecciona texto → se calculan rectángulos por línea en puntos PDF, el texto (con espacios en los saltos de línea), prefijo/sufijo y la página impresa → tecla 1–5 → `createAnnotation`. Al dibujar, se convierten puntos PDF → porcentajes de la página, así no depende del zoom.

**Procesar un PDF:** `extractPdf` (texto por página, ¿tiene texto?, DOIs/ISBNs en las primeras y últimas páginas, título probable = texto más grande de la página 1, propiedades del PDF) → `savePageTexts` → `storeTextCopy` → `updateItem` (páginas, `hasTextLayer`, `metadata.detected`, palabras clave del PDF si no tenía).

**Guardar datos de un ítem:** `renameItem` si cambió el título (reescribe enlaces en notas) → citekey nuevo si cambiaron autor/año (`freeCitekey`) → renombrar el PDF y su copia .txt en Drive → `updateItem`.

**Importar Paperpile (JSON):** leer el JSON → elegir PDFs → emparejar → revisar → por cada fila: `createItem` (con `createdAt` original y `importKey`) → etiquetas → proyectos (creados según la jerarquía) → subir o copiar el PDF con nombre `Autor_Año` → procesar.

---

## 7. Pendiente y hoja de ruta

Construido: pasos 1–6 del plan (base de datos, capa de datos, biblioteca, subida con datos automáticos, importación, lector con resaltados, formas, lápiz, notas de lectura y PDF anotado).

Pendiente, en orden aproximado:
- **Importar anotaciones** de PDFs ya anotados (por ejemplo, los resaltados hechos en Paperpile, que viven dentro de los PDFs).
- **Paso 7 — editor de notas completo:** modo lectura (Markdown renderizado), sugerencias al escribir `[[` y `#`, Cmd+K, historial de versiones con restauración.
- **Paso 8 — vista de Anotaciones en la Biblioteca:** una fila por cita (de toda la biblioteca), filtrable por etiqueta (con herencia), color, fuente/bibliografía; copiar con citas; **juntar en una nota** (cada cita como bloque con su referencia y vínculo al pasaje).
- **Estilos de cita** (citeproc + CSL), «Copiar citas» desde la biblioteca.
- **Copias espejo de las notas en Markdown** en `Qipu/Notes/` (con encabezado: ID, fechas, proyectos, anclaje) y **copias de seguridad** periódicas (CSL-JSON + BibTeX, anotaciones, proyectos, etiquetas) en `Qipu/Backups/`.
- Agregar referencia a mano / por DOI / por enlace; pegar texto como fuente (solo lectura); arrastrar y soltar archivos.
- OCR para PDFs escaneados. Palabras clave automáticas. Versión para tablet.
- Antes del uso real: base de staging separada; publicar la app de Google.

### Direcciones futuras ya pensadas (de la especificación)
- **Escritorio offline con archivos locales:** no como proyecto aparte, siempre que se respeten cuatro reglas que el código ya sigue — (1) las pantallas solo usan la capa de datos (hoy Supabase + Drive; después una base local + una carpeta local); (2) la lógica corre en el navegador (un contenedor de escritorio, probablemente **Tauri**, ejecuta ese mismo código); (3) IDs de Qipu y notas en Markdown (una carpeta local funciona como bóveda de Obsidian); (4) PDF, resaltado y exportación en el navegador.
- **Extensión de navegador** para capturar referencias (lee las etiquetas estándar de las páginas académicas, título/autores/DOI/PDF; puede guardar una página como fuente). Con la versión de escritorio hablaría con una pequeña conexión local dentro de Qipu. No copiar traductores de Zotero (AGPL).

---

## 8. Glosario rápido
- **Ítem**: cualquier cosa de la biblioteca (bibliografía, fuente o nota).
- **CSL-JSON**: formato estándar de datos bibliográficos usado por los estilos de cita.
- **Citekey**: clave corta y estable de una referencia (`mayer2002b`).
- **Procesar**: leer el texto de un PDF para buscar dentro y detectar identificadores.
- **Página impresa / localizador**: el número de página que se cita («p. 17»), no el del PDF.
- **Ranura de color**: los 5 colores de resaltado (1–5), con nombre opcional.
- **Etiqueta heredada**: etiqueta que un resaltado tiene por pertenecer a un ítem etiquetado.
- **Palabra clave**: término del propio documento (capa silenciosa, no es una etiqueta).
- **Capa de datos**: el contrato `QipuData`; la única puerta entre la interfaz y el almacenamiento.
