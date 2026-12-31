package app.ondas;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Buscador: sin mayúsculas ni acentos, así «cancion» encuentra «Canción». */
final class Search {
    static String plain(String s) {
        return s == null ? "" : Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
    }

    /** Las que tienen todas las palabras en el título o el artista; primero, las que empiezan por lo escrito. */
    static List<Track> find(List<Track> all, String text) {
        List<Track> first = new ArrayList<>(), rest = new ArrayList<>();
        String query = plain(text).trim();
        if (query.isEmpty()) return first;
        String[] words = query.split("\\s+");
        for (Track t : all) {
            String title = plain(t.title), where = title + " " + plain(t.artist);
            boolean every = true;
            for (String w : words) every &= where.contains(w);
            if (every) (title.startsWith(words[0]) ? first : rest).add(t);
        }
        first.addAll(rest);
        return first;
    }
}
