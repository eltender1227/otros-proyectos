# Sonara para Windows

Versión de prueba 0.7. Windows 10 u 11 de 64 bits.

Usa la misma interfaz de `ondas-tizen`, ajustada a la ventana. Busca canciones y videos en las carpetas Música y Videos;
con **Elegir carpeta** se añaden otras. También recibe la música del celular (**Del celular**).

- Abre en pantalla completa. F11 o el botón de arriba la pasa a ventana; al lado están minimizar y cerrar.
- Espacio: pausa. Esc: volver. Funcionan las teclas multimedia.
- **Del celular**: al conectarse, las canciones del celular salen ahí. **Extraer** o **Extraer todas** las copia, con su letra,
  a `Música\Sonara`; no reemplaza archivos que ya existan.
- Quitar una carpeta solo la saca de la lista; no borra archivos.

## Usar

Descomprime la carpeta `Sonara` y abre `Sonara.exe`. No está firmado: Windows puede avisar la primera vez.

## Crear el programa

```
npm install
npm start        # probar
npm run build    # deja la app en dist/
```
