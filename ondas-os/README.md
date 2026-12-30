# Ondas OS (nombre provisional)

Un sistema operativo que es un reproductor multimedia: se enciende y ya estás en el reproductor. Sin escritorio ni ventanas.

**Estado:** prototipo de interfaz. `index.html` se abre en cualquier navegador; la reproducción es simulada.

## Pantallas

| Pantalla | Para qué |
|---|---|
| Inicio | Seguir donde te quedaste y lo añadido hace poco |
| Música | Canciones de la biblioteca |
| Videos | Videos de la biblioteca |
| USB | Lo que haya en la memoria conectada |
| Ajustes | Sonido, pantalla, red y apagado |
| Ahora suena | Pantalla completa con los controles |

Abajo siempre queda una barra con lo que está sonando.

## Controles

Todo se maneja con pocas teclas, así sirve con teclado o mando.

| Tecla | Acción |
|---|---|
| Flechas | Moverse |
| Enter | Elegir |
| Esc | Volver |
| Espacio | Reproducir o pausar |

El ratón y el dedo también funcionan.

## Cómo va a funcionar (propuesta)

1. **Base:** Linux mínimo (Debian o Buildroot). No escribimos un kernel.
2. **Arranque:** encender, logo, reproductor a pantalla completa.
3. **Interfaz:** esta misma, en un navegador en modo kiosco.
4. **Motor:** `mpv` reproduce audio y video.
5. **Servicio local:** un programa pequeño une la interfaz con `mpv`, escanea la biblioteca y detecta USB.
6. **Entrega:** una imagen para grabar en USB o tarjeta SD.

## Por decidir

- Equipo: PC, Raspberry Pi u otro.
- Si habrá contenido de internet o solo archivos locales.
- Nombre y estilo.
