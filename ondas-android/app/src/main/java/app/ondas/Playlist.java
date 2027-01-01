package app.ondas;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** La playlist del usuario: las canciones elegidas, en el orden en que se añadieron. */
final class Playlist {
    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("playlist", Context.MODE_PRIVATE);
    }

    static List<String> songs(Context c) {
        String saved = prefs(c).getString("songs", "");
        return new ArrayList<>(saved.isEmpty() ? new ArrayList<String>() : Arrays.asList(saved.split("\n")));
    }

    static boolean has(Context c, Track t) { return songs(c).contains(t.uri.toString()); }

    /** Añade la canción, o la quita si ya estaba. Devuelve true si quedó dentro. */
    static boolean toggle(Context c, Track t) {
        List<String> songs = songs(c);
        boolean added = !songs.remove(t.uri.toString());
        if (added) songs.add(t.uri.toString());
        StringBuilder text = new StringBuilder();
        for (String s : songs) text.append(s).append('\n');
        prefs(c).edit().putString("songs", text.toString().trim()).apply();
        if (PlayerService.current != null) PlayerService.current.notifyChildrenChanged(Car.LIST);
        return added;
    }
}
