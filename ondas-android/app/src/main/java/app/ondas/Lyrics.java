package app.ondas;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Letra de una canción: formato LRC (con tiempos) o texto simple. Sin dependencias de Android. */
final class Lyrics {
    static final class Line implements Comparable<Line> {
        final long ms;
        final String text;
        Line(long ms, String text) { this.ms = ms; this.text = text; }
        @Override public int compareTo(Line o) { return Long.compare(ms, o.ms); }
    }

    final List<Line> lines;
    final boolean synced;

    private Lyrics(List<Line> lines, boolean synced) { this.lines = lines; this.synced = synced; }

    private static final Pattern TIME = Pattern.compile("\\[(\\d{1,3}):(\\d{2})(?:[.:](\\d{1,3}))?\\]");
    private static final Pattern TAG = Pattern.compile("^\\[[a-zA-Z]+:.*\\]$");

    static Lyrics parse(String raw) {
        List<Line> timed = new ArrayList<>();
        List<Line> plain = new ArrayList<>();
        for (String row : raw.replace("\uFEFF", "").split("\r\n|\r|\n")) {
            Matcher m = TIME.matcher(row);
            List<Long> times = new ArrayList<>();
            int end = 0;
            while (m.find() && m.start() == end) {
                String frac = m.group(3) == null ? "0" : m.group(3);
                long ms = Long.parseLong(frac) * (frac.length() == 1 ? 100 : frac.length() == 2 ? 10 : 1);
                times.add(Long.parseLong(m.group(1)) * 60000 + Long.parseLong(m.group(2)) * 1000 + ms);
                end = m.end();
            }
            String text = row.substring(end).trim();
            for (long t : times) timed.add(new Line(t, text));
            if (times.isEmpty() && !TAG.matcher(text).matches()) plain.add(new Line(0, text));
        }
        if (timed.isEmpty()) return new Lyrics(plain, false);
        Collections.sort(timed);
        return new Lyrics(timed, true);
    }

    /** Índice de la línea que suena en ese momento, o -1. */
    int indexAt(long ms) {
        int found = -1;
        if (synced) for (int i = 0; i < lines.size() && lines.get(i).ms <= ms; i++) found = i;
        return found;
    }

    /** Letra incrustada en un MP3 (marco USLT de ID3v2.3 o 2.4), o null. */
    static String fromId3(InputStream in) throws IOException {
        DataInputStream d = new DataInputStream(in);
        byte[] h = new byte[10];
        d.readFully(h);
        int version = h[3];
        if (h[0] != 'I' || h[1] != 'D' || h[2] != '3' || version < 3 || version > 4) return null;
        int size = syncsafe(h, 6);
        if (size <= 0 || size > 16 * 1024 * 1024) return null;
        byte[] tag = new byte[size];
        d.readFully(tag);
        int pos = 0;
        if ((h[5] & 0x40) != 0 && size >= 4) pos = version == 4 ? syncsafe(tag, 0) : int32(tag, 0) + 4;
        while (pos >= 0 && pos + 10 <= size && tag[pos] != 0) {
            int len = version == 4 ? syncsafe(tag, pos + 4) : int32(tag, pos + 4);
            if (len <= 0 || len > size - pos - 10) return null;
            if (tag[pos] == 'U' && tag[pos + 1] == 'S' && tag[pos + 2] == 'L' && tag[pos + 3] == 'T' && len > 4)
                return uslt(tag, pos + 10, len);
            pos += 10 + len;
        }
        return null;
    }

    private static String uslt(byte[] b, int start, int len) {
        int enc = b[start];
        if (enc < 0 || enc > 3) return null;
        String[] names = {"ISO-8859-1", "UTF-16", "UTF-16BE", "UTF-8"};
        // byte de codificación + 3 de idioma, luego una descripción terminada en cero
        int i = start + 4, end = start + len, step = (enc == 1 || enc == 2) ? 2 : 1;
        while (i + step <= end && !(b[i] == 0 && (step == 1 || b[i + 1] == 0))) i += step;
        i += step;
        if (i >= end) return null;
        ByteArrayOutputStream text = new ByteArrayOutputStream();
        text.write(b, i, end - i);
        return new String(text.toByteArray(), Charset.forName(names[enc])).replace("\u0000", "");
    }

    private static int syncsafe(byte[] b, int o) {
        return (b[o] & 127) << 21 | (b[o + 1] & 127) << 14 | (b[o + 2] & 127) << 7 | (b[o + 3] & 127);
    }

    private static int int32(byte[] b, int o) {
        return (b[o] & 255) << 24 | (b[o + 1] & 255) << 16 | (b[o + 2] & 255) << 8 | (b[o + 3] & 255);
    }
}
