# Sonara para Android y Android TV

Versión de prueba (0.35). Android 5.0 o posterior.

- Música y videos que ya están en el equipo.
- Debajo de cada canción va su artista, y los nombres que no caben se deslizan.
- La **lupa** busca canciones y videos por título o artista, sin importar acentos ni mayúsculas.
- Música y videos van agrupados por letra, con una barra A-Z a la derecha para saltar.
- **Ecualizador** de cinco bandas con siete ajustes listos y **sonido 3D** (el de Android; no es Dolby Atmos), para música y videos (en Configuración y en "Ahora suena").
- **ANTI-TOUCH** (en "Ahora suena"), para caminar con el celular en la bolsa: ignora los toques y, si hay sensor de proximidad, apaga la pantalla al guardarlo. Se quita deslizando el candado. El volumen y los audífonos siguen funcionando.
- La música sigue sonando con la pantalla apagada; responde a controles, mandos y auriculares Bluetooth.
- **Android Auto**: canciones, artistas y playlist en la pantalla del auto, con carátulas, canción al azar, repetir y búsqueda por voz. Si la canción trae letra con tiempos, la línea que suena sale debajo de «canción · artista» (con un botón para quitarla); la letra completa y los videos no, porque Android Auto no los permite a apps de música. Ver abajo cómo activarlo.
- En Android TV se llama **Sonara TV**: aparece en la pantalla de inicio y se maneja con el control remoto.

## Letra

Aparece en la pantalla "Ahora suena":

1. Archivo `.lrc` con el mismo nombre que la canción, en la misma carpeta. Se va marcando la línea que suena.
2. Si no, la letra incrustada en el MP3 (`USLT`) o M4A (`©lyr`), que es como la guarda YTLoader para Android.

En Android 11 o posterior el sistema puede impedir leer el `.lrc`; la letra incrustada sí funciona. No se busca letra en internet.

## Pasar la música a la tele

Botón **A la tele**: marca las carpetas que la tele puede ver y pulsa **Compartir mi música**. Todas empiezan sin marcar, las subcarpetas se marcan aparte y los videos nunca se comparten. En una tele Samsung con Sonara (ver `ondas-tizen`), en **Del celular**, se escriben la dirección y el código. La música suena desde el celular, que debe seguir en el mismo Wi-Fi: no se copia a la tele. Mientras compartes, la pantalla muestra **quién está conectado** y permite **expulsarlo**: se le corta al momento y no puede volver, aunque sepa el código, hasta que lo dejes entrar o compartas de nuevo (cada vez el código es otro). No va cifrada, así que úsalo solo en el Wi-Fi de casa.

## Android Auto

Como el APK no viene de Play Store, hay que permitirlo una vez:

1. Abre Sonara en el celular y dale permiso para ver la música.
2. En los ajustes del celular busca **Android Auto**; abajo, toca **Versión** varias veces hasta activar el modo desarrollador.
3. En el menú de los tres puntos, **Configuración para desarrolladores**, activa **Fuentes desconocidas**.
4. En **Personalizar selector de aplicaciones**, marca Sonara, y vuelve a conectar el auto.

## Compilar

Con el SDK de Android 34 y Gradle 8.9 o posterior: `gradle assembleDebug`. El APK queda en `app/build/outputs/apk/debug/`.

## Pendiente

Conectarse al celular desde Android TV, y DVD (ver `ondas-os`).
