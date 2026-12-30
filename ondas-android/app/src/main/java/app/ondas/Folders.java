package app.ondas;

import android.content.Context;
import android.database.Cursor;
import android.provider.MediaStore;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** Qué carpetas pueden verse en la tele. Nada se comparte si no está marcado. */
final class Folders {
    private static final String PREFS = "share", KEY = "folders";

    /** La carpeta exacta del archivo: marcar una no incluye sus subcarpetas. */
    static String of(String path) {
        int cut = path == null ? -1 : path.lastIndexOf('/');
        return cut > 0 ? path.substring(0, cut) : null;
    }

    static Set<String> chosen(Context c) {
        return new HashSet<>(c.getSharedPreferences(PREFS, 0).getStringSet(KEY, new HashSet<String>()));
    }

    static void save(Context c, Set<String> folders) {
        c.getSharedPreferences(PREFS, 0).edit().putStringSet(KEY, new HashSet<>(folders)).apply();
    }

    /** Carpetas que tienen música, con cuántas canciones hay en cada una. */
    static Map<String, Integer> withMusic(Context c) {
        Map<String, Integer> found = new TreeMap<>();
        try (Cursor q = c.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                new String[] {"_data"}, "is_music != 0", null, null)) {
            while (q != null && q.moveToNext()) {
                String folder = of(q.getString(0));
                if (folder == null) continue;
                Integer n = found.get(folder);
                found.put(folder, n == null ? 1 : n + 1);
            }
        } catch (SecurityException e) {
            // sin permiso no hay carpetas que ofrecer
        }
        return found;
    }
}
