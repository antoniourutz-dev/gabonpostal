# Gabon Studio

Editor de postales navideñas para familias y aulas. Elige entre 52 plantillas, empieza desde cero o abre uno de los talleres. La portada permite buscar por estilo, guardar favoritas y cambiar entre castellano, euskera e inglés. Algunos controles avanzados están disponibles solo en castellano.

![Portada con talleres y galería de postales](docs/galeria.webp)

## Crea tu primera postal

- **Modo peques**. Elige una plantilla y usa los botones grandes para dibujar, poner pegatinas, encender luces, añadir nieve o escribir una dedicatoria. Puedes pasar al editor completo sin perder el dibujo.
- **Editor completo**. Abre «Acebo y oro» y modifica las tres líneas de la felicitación en «Personaliza tu mensaje». Selecciona un elemento para ajustar su tamaño, posición y animación. Puedes componer en formato postal 4:3, cuadrado, historia vertical 9:16 o A5.
- **Con tu foto**. En una plantilla con varios marcos, selecciona el que quieras llenar antes de añadir la foto. Si no eliges uno, la imagen ocupa el primero libre. Ajusta el encuadre y el zoom después de insertarla.

![Editor con el diseño Acebo y oro y sus tres textos editables](docs/editor.webp)

## Imprime una serie para la clase

1. Abre una plantilla con texto y elige **Exportar → PDF Impresión → Personalizar en serie**.
2. Elige el texto que cambiará en cada copia. Escribe entre 1 y 30 dedicatorias, una por línea.
3. Descarga el PDF. Cada dedicatoria ocupa su propia página A5 y el texto del proyecto original se conserva.

Para compartir una sola imagen usa PNG o JPEG. El GIF guarda la animación sin sonido. Para incluir audio, utiliza una de las opciones de vídeo que admita el navegador, WebM o MP4.

## Guarda una copia editable

**Mis proyectos** conserva las postales en IndexedDB, en el navegador y dispositivo actuales. Espera al indicador de guardado antes de cerrar. Para cambiar de dispositivo o antes de borrar los datos del navegador, exporta el proyecto en JSON. La copia incluye las fotos y grabaciones que hayas añadido. Al importarla, se crea un proyecto independiente.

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
