# Gabon Studio

Diseña postales navideñas en el navegador. Elige entre 58 plantillas, empieza desde cero o abre uno de los talleres. La galería, las seis postales con interior y la experiencia de envío están disponibles en castellano, euskera e inglés. Algunos controles avanzados y textos de las plantillas clásicas siguen en castellano.

![Inicio, talleres y galería de postales](docs/galeria.webp)

## Crea una invitación en dos páginas

1. En **Plantillas → Con interior**, abre la vista rápida de **Cena de Nochebuena** con el botón del ojo. Escribe la hora en la portada y usa la flecha para pasar a la dedicatoria.
2. Elige el formato y pulsa **Personalizar en el editor**. Puedes cambiar el formato más tarde desde la barra superior. Se aplica a todas las páginas.
3. Pulsa una miniatura para cambiar de página. Puedes añadir una página en blanco, duplicar la actual, moverla o eliminarla. En una postal de una página, **Añadir dedicatoria** crea un interior editable.
4. Ajusta la duración de cada página. **Vista previa** reproduce la postal desde la portada con una banda sonora común.

![Editor con la invitación, los estilos y las miniaturas de portada e interior](docs/editor.webp)

## Personaliza el diseño

- **Texto y color**. Selecciona un texto para cambiar su fuente, tamaño, color y alineación. Sin selección puedes aplicar combinaciones de fuentes y paletas a los textos editables de la página.
- **Fotos**. Importa una foto desde el panel, arrástrala al editor o pégala desde el portapapeles. Selecciona un marco antes de importar para llenarlo. Si lo dejas sin seleccionar, se ocupará el primero libre. Para cambiar una foto conservando el marco y los filtros, selecciónala y pulsa **Fotos → Reemplazar foto seleccionada**.
- **Plantillas**. Elige si añades las páginas al proyecto actual, sustituyes la página activa o empiezas otro proyecto.
- **Modo peques**. Dibuja, pon pegatinas, enciende luces o escribe un mensaje. Puedes pasar al editor completo sin perder lo que has hecho.

## Envía la postal

**Compartir** crea un enlace a una copia de la postal. Quien lo recibe puede abrir el sobre, reproducir la felicitación y reenviarla. Los cambios posteriores requieren otro enlace. El contenido visible está comprimido en el propio enlace y puede leerlo cualquiera que lo tenga. El destinatario necesita acceso al sitio donde se creó el enlace.

<img src="docs/sobre.webp" alt="Sobre de Navidad en un móvil" width="270">

Los enlaces admiten hasta 12 páginas y 5.500 caracteres de datos codificados. Para enlaces de hasta 2.850 caracteres también se genera un QR. Los diseños grandes o con fotos, voz o audio propio se envían como archivos desde **Exportar**.

| Formato | Resultado |
| --- | --- |
| PNG o JPEG | Una imagen o un ZIP con las páginas numeradas |
| GIF | Animación sin sonido |
| WebM o MP4 | Vídeo con audio opcional, según los códecs del navegador |
| PDF | Una página A5 por cada página seleccionada |

### Imprime una serie para la clase

1. Abre la página con el texto que quieres cambiar. Elige **Exportar → PDF Impresión** y selecciona la página actual o todas las páginas.
2. En **Personalizar en serie** elige el campo de texto y escribe de 1 a 30 dedicatorias, una por línea.
3. Descarga el PDF. Con dos destinatarios y dos páginas por postal obtendrás cuatro páginas A5, agrupadas por destinatario. El texto del proyecto original se conserva.

## Guarda una copia editable

La portada muestra los proyectos recientes. **Mis proyectos** permite buscar, ordenar, duplicar y exportar diseños. Los datos se guardan en IndexedDB, en el navegador y dispositivo actuales. Espera al indicador de guardado antes de cerrar. Para cambiar de dispositivo, exporta el proyecto en JSON. La copia incluye las fotos y grabaciones que hayas añadido. Al importarla, se crea un proyecto independiente.

## Desarrollo

Usa Bun para instalar las dependencias y Node.js 22.12 o posterior para las herramientas de desarrollo y pruebas.

```sh
bun install --frozen-lockfile
bun run dev
```

Abre [localhost en el puerto 3000](http://localhost:3000). Para comprobar tipos, ejecutar las pruebas y generar la versión estática en `dist/`, ejecuta los siguientes comandos.

```sh
bun run lint
bun run test
bun run build
bun run preview
```

Los fondos ilustrados, la portada y los iconos de talleres se generaron con IA y se distribuyen en WebP en `public/art/`. Los textos de las 12 plantillas ilustradas son capas editables. Las fuentes se empaquetan con Fontsource desde `src/fonts.css`. Los diseños y sus traducciones están en `src/templates/`.
