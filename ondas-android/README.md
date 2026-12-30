# Ondas para Android y Android TV

Versión de prueba (0.2). Android 5.0 o posterior.

- Música y videos que ya están en el equipo.
- La música sigue sonando con la pantalla apagada; responde a controles, mandos y auriculares Bluetooth.
- En Android TV aparece en la pantalla de inicio y se maneja con el control remoto.

## Letra

Aparece en la pantalla "Ahora suena":

1. Archivo `.lrc` con el mismo nombre que la canción, en la misma carpeta. Se va marcando la línea que suena.
2. Si no, la letra incrustada en el MP3 (`USLT`) o M4A (`©lyr`), que es como la guarda YTLoader para Android.

En Android 11 o posterior el sistema puede impedir leer el `.lrc`; la letra incrustada sí funciona. No se busca letra en internet.

## Compilar

Con el SDK de Android 34 y Gradle 8.9 o posterior: `gradle assembleDebug`. El APK queda en `app/build/outputs/apk/debug/`.

## Pendiente

Recibir música por Wi-Fi y DVD (ver `ondas-os`).
