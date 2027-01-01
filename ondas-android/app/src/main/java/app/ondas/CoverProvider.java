package app.ondas;

import android.content.ContentProvider;
import android.content.ContentUris;
import android.content.ContentValues;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/** Le da las carátulas a Android Auto, que no puede abrir las canciones por su cuenta. Solo lectura. */
public final class CoverProvider extends ContentProvider {
    static Uri of(Track t) { return Uri.parse("content://app.ondas.covers/" + ContentUris.parseId(t.uri)); }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return "image/jpeg"; }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("Solo lectura");
        long id;
        try { id = ContentUris.parseId(uri); } catch (RuntimeException e) { throw new FileNotFoundException(uri.toString()); }
        File folder = new File(getContext().getCacheDir(), "covers"), cover = new File(folder, id + ".jpg");
        if (!cover.exists()) {
            Bitmap b = Covers.read(getContext(), ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id));
            if (b == null) throw new FileNotFoundException("Sin carátula");
            try {
                folder.mkdirs();
                File part = File.createTempFile("cover", null, folder);
                try (FileOutputStream out = new FileOutputStream(part)) { b.compress(Bitmap.CompressFormat.JPEG, 85, out); }
                if (!part.renameTo(cover)) throw new FileNotFoundException("Sin espacio");
            } catch (IOException e) {
                throw new FileNotFoundException(e.getMessage());
            }
        }
        return ParcelFileDescriptor.open(cover, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
