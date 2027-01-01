package app.ondas;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.provider.MediaStore;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Las canciones o los videos del equipo, en orden de la A a la Z. Sin permiso, ninguno. */
final class Library {
    static List<Track> read(Context context, boolean videos) {
        List<Track> found = new ArrayList<>();
        Uri base = videos ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] cols = videos ? new String[] {"_id", "title", "_data"} : new String[] {"_id", "title", "_data", "artist"};
        try (Cursor c = context.getContentResolver().query(base, cols, videos ? null : "is_music != 0", null,
                "title COLLATE NOCASE")) {
            while (c != null && c.moveToNext())
                found.add(new Track(ContentUris.withAppendedId(base, c.getLong(0)), c.getString(1) == null ? "" : c.getString(1),
                        videos ? null : c.getString(3), c.getString(2), videos));
        } catch (SecurityException e) {
            found.clear();
        }
        Collections.sort(found, Letters.order());
        return found;
    }
}
