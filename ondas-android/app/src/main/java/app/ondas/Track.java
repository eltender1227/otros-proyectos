package app.ondas;

import android.net.Uri;

final class Track {
    final Uri uri;
    final String title, artist, path;
    final boolean video;
    final char letter;
    /** Android pone «<unknown>» cuando no sabe, y YouTube Music, «Shakira - Topic». */
    static String artist(String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.equalsIgnoreCase("<unknown>")) return "";
        return s.replaceFirst("(?i)\\s+-\\s+Topic$", "");
    }
    Track(Uri uri, String title, String artist, String path, boolean video) {
        this.uri = uri; this.title = title; this.artist = artist(artist); this.path = path; this.video = video;
        letter = Letters.of(title);
    }
}
