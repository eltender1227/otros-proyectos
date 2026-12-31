package app.ondas;

import android.net.Uri;

final class Track {
    final Uri uri;
    final String title, artist, path;
    final boolean video;
    final char letter;
    Track(Uri uri, String title, String artist, String path, boolean video) {
        this.uri = uri; this.title = title; this.artist = artist; this.path = path; this.video = video;
        letter = Letters.of(title);
    }
}
