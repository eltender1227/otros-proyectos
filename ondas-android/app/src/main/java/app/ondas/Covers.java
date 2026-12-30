package app.ondas;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.widget.ImageView;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Carátulas incrustadas en las canciones, leídas en segundo plano. */
final class Covers {
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final Handler main = new Handler(Looper.getMainLooper());
    // 8 MB como mucho, para equipos con poca memoria
    private static final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>(8 * 1024) {
        @Override protected int sizeOf(String key, Bitmap b) { return b.getByteCount() / 1024; }
    };

    static void load(Track t, ImageView view) {
        String key = t.uri.toString();
        view.setTag(key);
        Bitmap known = cache.get(key);
        // setImageBitmap(null) deja un dibujo sin imagen, y pintarlo después cierra la app
        if (known == null) view.setImageDrawable(null); else view.setImageBitmap(known);
        if (known != null || t.video) return;
        worker.execute(() -> {
            if (!key.equals(view.getTag())) return;
            Bitmap b = read(t, view);
            if (b == null) return;
            cache.put(key, b);
            main.post(() -> { if (key.equals(view.getTag())) view.setImageBitmap(b); });
        });
    }

    private static Bitmap read(Track t, ImageView view) {
        MediaMetadataRetriever r = new MediaMetadataRetriever();
        try {
            r.setDataSource(view.getContext(), t.uri);
            byte[] data = r.getEmbeddedPicture();
            if (data == null) return null;
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(data, 0, data.length, o);
            o.inSampleSize = Math.max(1, Math.min(o.outWidth, o.outHeight) / 300);
            o.inJustDecodeBounds = false;
            return BitmapFactory.decodeByteArray(data, 0, data.length, o);
        } catch (RuntimeException e) {
            return null;
        } finally {
            try { r.release(); } catch (Exception ignored) { }
        }
    }
}
