package app.ondas;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

public class LyricsTest {
    static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError(name);
        System.out.println("ok  " + name);
    }

    static byte[] mp3(int enc, byte[] body) throws Exception {
        ByteArrayOutputStream f = new ByteArrayOutputStream();
        f.write(enc);
        f.write("spa".getBytes());
        f.write(body);
        byte[] frame = f.toByteArray();
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write(new byte[] {'I', 'D', '3', 3, 0, 0, 0, 0, 0, (byte) (frame.length + 10)});
        o.write("USLT".getBytes());
        o.write(new byte[] {0, 0, 0, (byte) frame.length, 0, 0});
        o.write(frame);
        return o.toByteArray();
    }

    public static void main(String[] args) throws Exception {
        // archivos reales pasados como argumentos: deben traer la letra con tiempos
        for (String path : args) {
            try (java.io.InputStream in = new java.io.FileInputStream(path)) {
                Lyrics r = Lyrics.parse(Lyrics.fromAudio(in));
                check(r.synced && r.lines.size() == 2 && r.lines.get(1).text.equals("Adiós"), path);
            }
        }
        Lyrics l = Lyrics.parse("[ar:X]\r\n[00:10.50]dos\r\n[00:01]uno\r\n[00:20.5][00:30.500]coro");
        check(l.synced && l.lines.size() == 4 && l.lines.get(0).text.equals("uno"), "ordena por tiempo");
        check(l.lines.get(1).ms == 10500 && l.lines.get(3).ms == 30500, "lee fracciones");
        check(l.indexAt(0) == -1 && l.indexAt(10500) == 1 && l.indexAt(999999) == 3, "línea actual");
        Lyrics p = Lyrics.parse("hola\nmundo");
        check(!p.synced && p.lines.size() == 2 && p.indexAt(5000) == -1, "texto sin tiempos");
        byte[] utf8 = mp3(3, "\0canción".getBytes(StandardCharsets.UTF_8));
        check("canción".equals(Lyrics.fromId3(new ByteArrayInputStream(utf8))), "MP3 en UTF-8");
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        b.write("".getBytes(StandardCharsets.UTF_16));
        b.write(new byte[] {(byte) 0xFF, (byte) 0xFE, 0, 0});
        b.write("año".getBytes(StandardCharsets.UTF_16));
        check("año".equals(Lyrics.fromId3(new ByteArrayInputStream(mp3(1, b.toByteArray())))), "MP3 en UTF-16");
        check(Lyrics.fromId3(new ByteArrayInputStream("no es un mp3 con etiqueta".getBytes())) == null, "sin etiqueta");
    }
}
