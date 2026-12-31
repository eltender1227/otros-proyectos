# Sonara TV para Tizen (teles Samsung)

Versión de prueba 0.25. **No se ha probado en una tele.**

Reproduce la música y los videos de una memoria USB, con el control remoto y la letra en pantalla
(archivo `.lrc` junto a la canción, o la incrustada en MP3 y M4A como la guarda YTLoader).
Muestra la carátula incrustada en MP3, M4A y FLAC; si la canción no trae, queda un color.
Debajo del título va el artista (MP3, M4A, FLAC, OGG y Opus). Los nombres que no caben se deslizan al elegir la canción y mientras suena.

Todo va agrupado por letra, con una barra A-Z a la derecha para saltar. La **lupa** busca por título o artista, sin importar acentos ni mayúsculas, en la memoria USB y en lo del celular.

## Ecualizador

En **Configuración** o en el botón de la barra: cinco bandas, siete ajustes listos y **sonido 3D**, que abre el estéreo (en canciones en mono no cambia nada; no es Dolby Atmos). Si la tele deja sin sonido lo ecualizado, la app lo nota a los pocos segundos, lo apaga y se abre de nuevo.

## Música del celular

En el celular (app Sonara para Android): **A la tele** → **Compartir mi música**. En la tele: **Del celular**, escribe la dirección y el código. Las canciones salen en esa misma sección. Suena desde el celular, sin copiarse a la tele.

## Instalar

Samsung solo instala apps firmadas con un certificado tuyo, así que hay que firmarla en tu PC:

1. Instala Tizen Studio con las extensiones de TV y de certificados Samsung.
2. En la tele: Apps, teclea 12345, activa el modo desarrollador y pon la IP de tu PC. Reinicia la tele.
3. En Certificate Manager crea un certificado **Samsung** (pide tu cuenta Samsung) con la tele conectada.
4. Desde esta carpeta:

```
sdb connect IP_DE_LA_TELE
tizen package -t wgt -s TU_PERFIL -- .
tizen install -n "Sonara TV.wgt" -t NOMBRE_DE_LA_TELE
```

## Probar el lector de letras

`node pruebas/lyrics.test.js [archivos.mp3 archivos.m4a]`

## Probar el lector de carátulas

`node pruebas/covers.test.js imagen.jpg canción.mp3...` (canciones con esa misma imagen incrustada)
