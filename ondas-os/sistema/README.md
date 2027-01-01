# Sonara OS

Un Linux que al encender abre Sonara a pantalla completa. Versión de prueba 0.7, para PC de 64 bits (BIOS o UEFI, también con
arranque seguro) y Raspberry Pi 4. **Falta probarla en una Raspberry de verdad**; en QEMU arranca.

- El ISO arranca y pregunta si quieres **instalar en el disco** o **probar sin instalar**. Instalar borra el disco que elijas.
- **Drivers**: al instalar mira qué piezas tiene el equipo y baja de Ubuntu lo que falte (video, sonido, red, Bluetooth), revisando la
  huella de cada archivo. Sin internet sigue instalando y los busca cuando haya. También está en *Configuración → Drivers*. Si lo que
  falta es el driver del Wi-Fi, hace falta un cable de red o el celular compartiendo internet por USB. Son solo drivers libres:
  no trae el propio de NVIDIA (usa nouveau) ni el `wl` de Broadcom.
- La primera vez pide el Wi-Fi y su clave; después recuerda la red.
- Muestra títulos y letras en cualquier idioma (chino, japonés, coreano, árabe, tailandés, hindi…) con Noto Sans.
- Cada canción muestra su artista; los nombres que no caben se deslizan.
- **Apps** junta los programas: YouTube, YTLoader y la terminal. YTLoader solo abre si hay mouse y teclado conectados.
- **YouTube** en su versión para teles, con flechas y OK. Se entra con la cuenta desde el celular. Mantener **Esc** (o la tecla
  Inicio) vuelve a Sonara. No es una app oficial: YouTube podría dejar de abrirla.
- Reproduce lo que haya en una memoria USB (solo lectura), lo que llegue con **Del celular** y lo que bajes con **YTLoader**, que viene incluido.
- Abre grabaciones **.camrec** de Camtasia Studio 8 y anteriores, como hace [REDcania](https://github.com/eltender1227/REDcania):
  la primera vez prepara una copia MP4 y guarda las cinco últimas.
- **Bluetooth**: controles de juego, audífonos, parlantes, teclados y mouse. En el control, la cruceta mueve, A elige, B vuelve,
  Start pausa y los gatillos de arriba cambian de canción.
- **Teclado**: español de Latinoamérica al encender; en *Configuración → Teclado* se cambia al de España o al inglés. También se puede
  cambiar al escribir la clave del Wi-Fi.
- **Pantalla**: resolución (si no se confirma en 15 segundos vuelve la anterior) y zona segura, para teles que cortan los bordes.
- **Configuración** es un panel a la derecha, con flechas y OK: red, Bluetooth, teclado, pantalla, sonido, letra, almacenamiento, información y apagar.
- `Ctrl + Alt + F2` (o `Ctrl + Alt + T`) abre **TERMINAL DEBUG SONARA OS**, una terminal de root **sin clave**: quien tenga el teclado
  manda en el equipo. Se cierra con `exit`. Sonara y YTLoader corren con un usuario normal.
- Mantener **R** cuatro segundos provoca un kernel panic de verdad. El equipo se reinicia solo y al encender cuenta qué falló.
  Desde el ISO sin instalar también se reinicia, pero no recuerda nada.
- En la Raspberry, si el procesador pasa cinco segundos seguidos a 80 °C o más sale **SOBRECALENTAMIENTO**, con una cuenta de 60 segundos y un pitido de 1 bit, y el
  equipo se apaga. A 90 °C o más se corta en el acto, sin guardar nada. Si
  después de eso se enciende sin haber bajado de 40 °C, avisa y se apaga en 5 segundos (al tercer intento basta con menos de 60 °C). En una PC no se activa solo,
  porque ahí esa temperatura es normal al trabajar; se prueba con `sonara-calor 82` en la terminal.

## Probar en VirtualBox

Máquina nueva, tipo Linux / Ubuntu (64-bit), 2048 MB de memoria o más, 2 procesadores y un disco de 10 GB, con el ISO puesto y
**sin instalación desatendida**. Dentro de una máquina virtual aparece un Wi-Fi de mentira, **Sonara de práctica** (clave `sonara123`).

## Raspberry Pi 4 (ARM64)

`Sonara-Box-Raspberry-Pi-4.img` se graba en una microSD de 8 GB o más y arranca directo, sin instalar; la primera vez ocupa toda la
tarjeta. La misma imagen se abre en una PC con QEMU (`raspberry/`), muy lento porque imita otro procesador. No busca drivers: ya los lleva.

Comprobado en QEMU: en la máquina `virt` abre Sonara y suena música; en `raspi4b` arranca desde la microSD y levanta los servicios.
Sin comprobar, porque QEMU no lo imita: pantalla, sonido por HDMI, Wi-Fi y Bluetooth de la placa.

## Construir (Linux, como root)

```
./1-base.sh CARPETA                                  # baja Ubuntu mínimo
./2-imagen.sh CARPETA ELECTRON_LINUX YTLOADER        # Sonara-OS.iso
VIRTUAL=1 ./2-imagen.sh CARPETA ELECTRON_LINUX YTLOADER   # Sonara-OS-VirtualBox.iso, con los drivers justos
```

Para la Raspberry, con Electron de linux-arm64 (en una PC hace falta `qemu-user-static`):

```
RASPBERRY=1 ./1-base.sh CARPETA_PI
RASPBERRY=1 ./2-imagen.sh CARPETA_PI ELECTRON_ARM64 YTLOADER   # Sonara-Box-Raspberry-Pi-4.img
```

`3-catalogo.py` lo llama `2-imagen.sh`: hace la lista de qué driver usa cada pieza y en qué paquete de Ubuntu viene.
`ELECTRON_LINUX` es Electron para linux-x64 descomprimido y `YTLOADER`, el código de [YTLoader](https://github.com/eltender1227/YTLoader).
`app/` es lo propio del sistema sobre la app de `ondas-windows`; `archivos/` se copia tal cual.

## Falta

- Actualizaciones: por ahora hay que instalar de nuevo, y eso borra el disco.
- DVD y canales del prototipo.
- Probar la imagen en una Raspberry Pi 4 de verdad.
