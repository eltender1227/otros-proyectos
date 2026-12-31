package app.ondas;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.audiofx.Equalizer;
import android.media.audiofx.Virtualizer;
import java.util.HashMap;
import java.util.Map;

/** Ecualizador de cinco bandas y sonido envolvente para la música y los videos. Apagado, el sonido no pasa por él. */
final class Eq {
    static final int MAX = 12; // decibelios
    static final int[] HZ = {60, 230, 910, 3600, 14000};
    static final String[] NAMES = {"60 Hz", "230 Hz", "910 Hz", "3,6 kHz", "14 kHz"};
    static final String[] PRESETS = {"Plano", "Graves", "Agudos", "Voz", "Rock", "Pop", "Reguetón"};
    static final int[][] VALUES = {{0, 0, 0, 0, 0}, {8, 4, 0, 0, 0}, {0, 0, 0, 4, 8}, {-4, 0, 4, 4, 0},
            {6, 2, -2, 4, 6}, {-2, 2, 4, 2, -2}, {8, 4, -2, 2, 4}};
    /** El de cada reproductor abierto, según su sesión de audio; null si está apagado. */
    private static final Map<Integer, Equalizer> open = new HashMap<>();
    private static final Map<Integer, Virtualizer> spaces = new HashMap<>();
    static boolean failed, wideFailed; // este equipo no lo permite

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("player", Context.MODE_PRIVATE); }
    static boolean on(Context c) { return prefs(c).getBoolean("eq", false); }

    static boolean wide(Context c) { return prefs(c).getBoolean("wide", false); }

    static void setWide(Context c, boolean yes) {
        prefs(c).edit().putBoolean("wide", yes).apply();
        for (int session : open.keySet().toArray(new Integer[0])) widen(c, session);
    }

    /** El envolvente es el del propio Android; muchos equipos solo lo aplican con audífonos. */
    private static void widen(Context c, int session) {
        Virtualizer v = spaces.get(session);
        if (!wide(c)) {
            if (v != null) v.release();
            spaces.remove(session);
            return;
        }
        try {
            if (v == null) v = new Virtualizer(0, session);
            spaces.put(session, v);
            if (v.getStrengthSupported()) v.setStrength((short) 800);
            v.setEnabled(true);
            wideFailed = false;
        } catch (RuntimeException e) {
            if (v != null) v.release();
            spaces.remove(session);
            wideFailed = true;
        }
    }

    static int[] gains(Context c) {
        int[] g = new int[HZ.length];
        for (int i = 0; i < g.length; i++) g[i] = prefs(c).getInt("eq" + i, 0);
        return g;
    }

    static void set(Context c, boolean on, int[] gains) {
        SharedPreferences.Editor e = prefs(c).edit().putBoolean("eq", on);
        for (int i = 0; i < HZ.length; i++) e.putInt("eq" + i, Math.max(-MAX, Math.min(MAX, gains[i])));
        e.apply();
        for (int session : open.keySet().toArray(new Integer[0])) tune(c, session);
    }

    static void attach(Context c, int session) {
        tune(c, session);
        widen(c, session);
    }

    private static void tune(Context c, int session) {
        Equalizer eq = open.get(session);
        if (!on(c)) {
            if (eq != null) eq.release();
            open.put(session, null);
            return;
        }
        try {
            if (eq == null) eq = new Equalizer(0, session);
            open.put(session, eq);
            int[] gains = gains(c);
            short[] range = eq.getBandLevelRange(); // en centésimas de decibelio
            for (short b = 0; b < eq.getNumberOfBands(); b++) {
                int level = Math.round(100 * at(gains, eq.getCenterFreq(b) / 1000f));
                eq.setBandLevel(b, (short) Math.max(range[0], Math.min(range[1], level)));
            }
            eq.setEnabled(true);
            failed = false;
        } catch (RuntimeException e) {
            if (eq != null) eq.release();
            open.put(session, null);
            failed = true;
        }
    }

    static void detach(int session) {
        Equalizer eq = open.remove(session);
        if (eq != null) eq.release();
        Virtualizer v = spaces.remove(session);
        if (v != null) v.release();
    }

    /** Las bandas cambian de un equipo a otro: se toma el valor que tendría la curva en esa frecuencia. */
    static float at(int[] gains, float hz) {
        if (hz <= HZ[0]) return gains[0];
        for (int i = 1; i < HZ.length; i++) if (hz <= HZ[i]) {
            double part = Math.log(hz / HZ[i - 1]) / Math.log((double) HZ[i] / HZ[i - 1]);
            return (float) (gains[i - 1] + part * (gains[i] - gains[i - 1]));
        }
        return gains[HZ.length - 1];
    }
}
