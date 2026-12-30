package app.ondas;

import android.net.Uri;

final class Track {
    final Uri uri;
    final String title, artist, path;
    Track(Uri uri, String title, String artist, String path) {
        this.uri = uri; this.title = title; this.artist = artist; this.path = path;
    }
    @Override public String toString() { return artist == null ? title : title + "\n" + artist; }
}
