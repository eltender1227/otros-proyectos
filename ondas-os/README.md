# Sonara Box (nombre provisional)

Un sistema operativo que es un reproductor multimedia: se enciende y ya estás en el reproductor. Sin escritorio ni ventanas.

**Estado:** ya hay una versión que arranca de verdad en una PC: ver [`sistema/`](sistema/README.md). Además, `index.html` es el prototipo de interfaz; se abre en cualquier navegador y su reproducción es simulada.

## Pantallas

| Pantalla | Para qué |
|---|---|
| Inicio | Seguir donde te quedaste y lo añadido hace poco |
| Música | Canciones de la biblioteca |
| Videos | Videos de la biblioteca |
| Canales | Ver la guía y grabar programas |
| DVD | Reproducir el disco, capítulos, audio, subtítulos y expulsar |
| USB | Lo que haya en la memoria conectada |
| Recibir | Pasar música por Wi-Fi, sin USB |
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

### Bluetooth

Se emparejan desde Ajustes (con BlueZ, el Bluetooth de Linux).

| Control | Cómo responde |
|---|---|
| Teclado o control remoto | Envían teclas: flechas, Enter, Esc y reproducir/pausa |
| Mando de juego | Cruceta para moverse, A elegir, B volver, Start pausa |

## Cómo va a funcionar (propuesta)

1. **Base:** kernel Linux (decidido) con lo mínimo alrededor: arranque, drivers, sonido, video y esta interfaz. No escribimos un kernel propio.
2. **Arranque:** encender, logo, reproductor a pantalla completa.
3. **Interfaz:** esta misma, en un navegador en modo kiosco.
4. **Motor:** `mpv` reproduce audio y video.
5. **Servicio local:** un programa pequeño une la interfaz con `mpv`, escanea la biblioteca y detecta USB.
6. **Entrega:** una imagen para grabar en USB o tarjeta SD.

## Equipo

Mini PC con Intel Atom. Hay que cuidar:

- Que el video se decodifique con la gráfica (VA-API), según lo que soporte el chip.
- Que la interfaz sea ligera; si el navegador pesa demasiado, se cambia por algo nativo.
- Que algunos mini PC con Atom arrancan con UEFI de 32 bits aunque el procesador sea de 64.

## DVD

- Hace falta una lectora; si el mini PC no trae, una externa por USB.
- `mpv` reproduce el disco, pero sin los menús del DVD. Para tener menús habría que usar VLC en esta parte.
- Las películas comerciales suelen venir cifradas y necesitan `libdvdcss`, cuya legalidad depende del país. No iría incluida sin decidirlo antes.

## Recibir música sin USB

- Sonara muestra una dirección y un código en la pantalla.
- Desde el celular o la PC, en el mismo Wi-Fi, se abre esa dirección en el navegador y se eligen las canciones. No hay que instalar nada.
- Solo funciona dentro de la red de casa y pide el código, para que nadie más suba archivos.
- AirDrop como tal no se usa: es un sistema propio de Apple.

## TV y grabación

- Hace falta un sintonizador USB del estándar del país (ATSC, ISDB-T o DVB-T2), compatible con Linux, y una antena.
- `Tvheadend` sintoniza, trae la guía y graba, al momento o programado.
- Las grabaciones van a un disco USB con su propia alimentación; una hora en alta definición puede ocupar varios gigas.
- Solo canales abiertos o sin cifrar.

## Por decidir

- Modelo exacto del Atom y memoria RAM.
- Si habrá contenido de internet o solo archivos locales.
- Nombre y estilo.
