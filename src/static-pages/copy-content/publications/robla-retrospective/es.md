Mientras el recorrido interactivo creció dentro de los scripts de este portafolio, la cadena de autoría quedó acoplada al sitio anfitrión: un número fijo de 30 clips, comprobaciones ligadas a una compilación concreta de `ffmpeg` para `.opus` y pausas de voz antes de cada señal visual por defecto.

Extraer las herramientas al repositorio independiente `rnd-pro/robla` separó el formato ShowMD v1 de los registros propios del sitio:

- **Formato y compilación:** las escenas Markdown (`NNN-id/main.show.md`) se compilan en una línea temporal determinista con `speechWait: explicit`, ejecutando gestos y resaltados en paralelo a la narración salvo cuando se solicita una pausa explícita.
- **Alineación de audio:** las locuciones `.mp3` u `.opus` se alinean por palabra mediante OpenRouter (`elevenlabs/scribe-v2`) en archivos `workspace-aligned-sequence-v3` junto a un `manifest.json` autoverificable.
- **Revisión estática de ritmo:** antes de abrir el navegador, `robla rhythm` señala ventanas cortas entre gestos, tramos largos sin eventos, anclas en palabras vacías y retrocesos en la página.

El portafolio consume ahora `robla` como paquete externo y aporta únicamente su propio registro de destinos (`projects/*`, `directions/*`, bloques de artículo y catálogo multimedia).
