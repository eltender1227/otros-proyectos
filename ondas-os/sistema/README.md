# Sonara OS

Un Linux que al encender abre Sonara a pantalla completa: sin escritorio ni ventanas. Versión de prueba 0.1, para PC de 64 bits
(BIOS o UEFI, también con arranque seguro). **La imagen para Raspberry Pi todavía no existe.**

- La primera vez saluda, pide el Wi-Fi y su clave; después recuerda la red y entra directo.
- Reproduce lo que haya en una memoria USB (FAT, exFAT, NTFS o ext4, en solo lectura) y lo que llegue con **Del celular**.
- En Configuración: Wi-Fi, volumen, reiniciar y apagar. También sirven las teclas de volumen, `+` y `-`.
- Si quitas la etiqueta de abajo, explota mágicamente (en la pantalla) y se vuelve a armar.

## Probar en VirtualBox

Descomprime `Sonara-OS-VirtualBox.7z` y abre `Sonara OS.vbox`. Dentro de una máquina virtual aparece un Wi-Fi de mentira,
**Sonara de práctica** (clave `sonara123`), para probar la bienvenida; internet sale por la computadora.

## Probar en una PC de verdad

Graba `Sonara-OS-usb.img.xz` en una memoria USB de 4 GB o más con Rufus. **Borra todo lo que tenga esa memoria.**
Luego arranca la PC desde ella. Sonara OS no instala nada ni toca el disco de la PC.

## Construir (Linux, como root)

```
./1-base.sh CARPETA                     # baja Ubuntu mínimo
./2-imagen.sh CARPETA ELECTRON_LINUX    # disco que arranca; ELECTRON_LINUX: Electron para linux-x64 descomprimido
./3-empaquetar.sh CARPETA usb           # Sonara-OS-usb.img.xz

# para VirtualBox, más liviana porque no lleva controladores de equipos reales:
VIRTUAL=1 ./2-imagen.sh CARPETA ELECTRON_LINUX && ./3-empaquetar.sh CARPETA virtualbox
```

`app/` es lo propio del sistema sobre la app de `ondas-windows`; `archivos/` se copia tal cual al disco.

## Falta

- Actualizaciones: por ahora hay que grabar la imagen de nuevo.
- Bluetooth, DVD y canales del prototipo.
- Imagen para Raspberry Pi 4.
