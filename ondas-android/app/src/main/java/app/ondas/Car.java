package app.ondas;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.media.MediaDescription;
import android.media.browse.MediaBrowser.MediaItem;
import android.net.Uri;
import android.os.Bundle;
import android.os.Process;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/** Lo que ve Android Auto: las listas de canciones. La pantalla la dibuja el auto. */
final class Car {
    static final String ROOT = "raiz", ALL = "todo", ARTISTS = "artistas", LIST = "playlist", SHUFFLE = "azar";
    private static final String ARTIST = "artista:", NOBODY = "Artista desconocido";
    private static final Set<String> KNOWN = new HashSet<>(Arrays.asList("com.google.android.projection.gearhead",
            "com.google.android.googlequicksearchbox", "com.google.android.carassistant", "com.google.android.wearable.app"));

    /** Solo pueden mirar la música el sistema, Android Auto y el asistente; no cualquier app instalada. */
    static boolean allowed(Context c, String name, int uid) {
        if (uid == Process.myUid() || uid == Process.SYSTEM_UID) return true;
        try {
            ApplicationInfo app = c.getPackageManager().getApplicationInfo(name, 0);
            return app.uid == uid && ((app.flags & ApplicationInfo.FLAG_SYSTEM) != 0 || KNOWN.contains(name));
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static List<MediaItem> children(Context c, String parent) {
        List<MediaItem> items = new ArrayList<>();
        if (parent.equals(ROOT)) {
            items.add(folder(c, ALL, "Canciones", "ic_note"));
            items.add(folder(c, ARTISTS, "Artistas", "ic_artist"));
            items.add(folder(c, LIST, "Playlist", "ic_list"));
            return items;
        }
        if (parent.equals(ARTISTS)) {
            Map<String, String> names = new TreeMap<>(java.text.Collator.getInstance(new java.util.Locale("es")));
            for (Track t : Library.read(c, false)) names.put(who(t), ARTIST + who(t));
            for (Map.Entry<String, String> e : names.entrySet()) items.add(folder(c, e.getValue(), e.getKey(), null));
            return items;
        }
        List<Track> songs = songs(c, parent);
        if (songs.size() > 1) items.add(new MediaItem(new MediaDescription.Builder().setMediaId(SHUFFLE + "|" + parent)
                .setTitle("Reproducir al azar").setIconUri(icon(c, "ic_shuffle")).build(), MediaItem.FLAG_PLAYABLE));
        for (Track t : songs) {
            Bundle more = new Bundle();
            // el auto pone la letra como título de cada grupo
            if (parent.equals(ALL)) more.putString("android.media.browse.CONTENT_STYLE_GROUP_TITLE_HINT", String.valueOf(t.letter));
            items.add(new MediaItem(new MediaDescription.Builder().setMediaId(parent + "|" + t.uri).setTitle(t.title)
                    .setSubtitle(who(t)).setIconUri(CoverProvider.of(t)).setExtras(more).build(), MediaItem.FLAG_PLAYABLE));
        }
        return items;
    }

    static List<Track> songs(Context c, String parent) {
        List<Track> all = Library.read(c, false), some = new ArrayList<>();
        if (parent.equals(ALL)) return all;
        if (parent.equals(LIST)) {
            for (String uri : Playlist.songs(c)) for (Track t : all) if (t.uri.toString().equals(uri)) some.add(t);
        } else if (parent.startsWith(ARTIST)) {
            for (Track t : all) if (who(t).equals(parent.substring(ARTIST.length()))) some.add(t);
        }
        return some;
    }

    /** La cola para lo elegido: la lista donde estaba, con esa canción primero en sonar. */
    static List<Track> queue(Context c, String id) {
        int cut = id.lastIndexOf('|');
        if (cut < 0) return new ArrayList<>();
        if (!id.startsWith(SHUFFLE + "|")) return songs(c, id.substring(0, cut));
        List<Track> songs = songs(c, id.substring(cut + 1));
        Collections.shuffle(songs);
        return songs;
    }

    static Track chosen(List<Track> queue, String id) {
        for (Track t : queue) if (id.endsWith("|" + t.uri)) return t;
        return queue.isEmpty() ? null : queue.get(0);
    }

    private static String who(Track t) { return t.artist.isEmpty() ? NOBODY : t.artist; }

    private static MediaItem folder(Context c, String id, String title, String icon) {
        MediaDescription.Builder b = new MediaDescription.Builder().setMediaId(id).setTitle(title);
        if (icon != null) b.setIconUri(icon(c, icon));
        return new MediaItem(b.build(), MediaItem.FLAG_BROWSABLE);
    }

    private static Uri icon(Context c, String name) {
        return Uri.parse("android.resource://" + c.getPackageName() + "/drawable/" + name);
    }
}
