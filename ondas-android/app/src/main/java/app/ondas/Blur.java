package app.ondas;

import android.graphics.Bitmap;

/** Difuminado sencillo (promedio de vecinos) sobre una imagen pequeña. */
final class Blur {
    static Bitmap soften(Bitmap b, int radius, int passes) {
        int w = b.getWidth(), h = b.getHeight();
        int[] a = new int[w * h], out = new int[w * h];
        b.getPixels(a, 0, w, 0, 0, w, h);
        for (int p = 0; p < passes; p++) {
            line(a, out, w, h, radius, true);
            line(out, a, w, h, radius, false);
        }
        Bitmap result = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        result.setPixels(a, 0, w, 0, 0, w, h);
        return result;
    }

    private static void line(int[] in, int[] out, int w, int h, int radius, boolean across) {
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int r = 0, g = 0, bl = 0, n = 0;
                for (int d = -radius; d <= radius; d++) {
                    int i = across ? x + d : y + d;
                    if (i < 0 || i >= (across ? w : h)) continue;
                    int c = in[across ? y * w + i : i * w + x];
                    r += (c >> 16) & 255;
                    g += (c >> 8) & 255;
                    bl += c & 255;
                    n++;
                }
                out[y * w + x] = 0xff000000 | (r / n) << 16 | (g / n) << 8 | bl / n;
            }
        }
    }
}
