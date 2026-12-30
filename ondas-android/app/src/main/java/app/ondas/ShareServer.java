package app.ondas;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Servidor HTTP mínimo para que la tele lea la música del celular. Sin dependencias de Android. */
final class ShareServer {
    static final class Song {
        final String title, artist, file;
        Song(String title, String artist, String file) { this.title = title; this.artist = artist; this.file = file; }
    }

    static final class Content {
        final InputStream in;
        final long length;
        Content(InputStream in, long length) { this.in = in; this.length = length; }
    }

    /** Solo se sirven las canciones de esta lista: nunca rutas que pida el cliente. */
    interface Source {
        List<Song> songs();
        Content audio(int index) throws IOException;
        Content lyrics(int index) throws IOException;
        Content cover(int index) throws IOException;
    }

    private final Source source;
    private final String code;
    private final ServerSocket socket;
    // una canción en pausa deja su conexión ocupada: tienen que sobrar
    private final ExecutorService pool = Executors.newFixedThreadPool(16);
    private int failures;

    ShareServer(Source source, String code, int port) throws IOException {
        this.source = source;
        this.code = code;
        this.socket = new ServerSocket(port);
        new Thread(() -> {
            while (!socket.isClosed()) {
                try {
                    Socket client = socket.accept();
                    pool.execute(() -> serve(client));
                } catch (IOException e) {
                    // al cerrar el servidor, accept() falla y termina el bucle
                }
            }
        }).start();
    }

    int port() { return socket.getLocalPort(); }

    void close() {
        try { socket.close(); } catch (IOException ignored) { }
        pool.shutdownNow();
    }

    private void serve(Socket client) {
        try (Socket s = client) {
            s.setSoTimeout(15000);
            BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), "ISO-8859-1"));
            String request = r.readLine(), header, range = null;
            for (int n = 0; n < 50 && (header = r.readLine()) != null && !header.isEmpty(); n++)
                if (header.regionMatches(true, 0, "Range:", 0, 6)) range = header.substring(6).trim();
            OutputStream out = s.getOutputStream();
            String[] parts = request == null ? new String[0] : request.split(" ");
            if (parts.length < 2 || !parts[0].equals("GET")) { status(out, "405 Method Not Allowed"); return; }
            String[] path = parts[1].split("/");
            if (path.length < 3 || !allowed(path[1])) { status(out, "403 Forbidden"); return; }
            if (path[2].equals("list.json")) { list(out); return; }
            int index = path.length == 4 ? Integer.parseInt(path[3]) : -1;
            if (index < 0 || index >= source.songs().size()) { status(out, "404 Not Found"); return; }
            Content c = path[2].equals("audio") ? source.audio(index)
                    : path[2].equals("lrc") ? source.lyrics(index)
                    : path[2].equals("cover") ? source.cover(index) : null;
            if (c == null) status(out, "404 Not Found");
            else send(out, c, path[2].equals("audio") ? range : null);
        } catch (IOException | RuntimeException e) {
            // la tele cortó la conexión o pidió algo mal formado
        }
    }

    /** Con muchos códigos equivocados se deja de atender hasta volver a compartir. */
    private synchronized boolean allowed(String given) {
        if (failures >= 20) return false;
        if (code.equals(given)) return true;
        failures++;
        return false;
    }

    private static void head(OutputStream out, String status, String extra, long length) throws IOException {
        out.write(("HTTP/1.1 " + status + "\r\nContent-Length: " + length + "\r\n" + extra
                + "Access-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n").getBytes("ISO-8859-1"));
    }

    private static void status(OutputStream out, String status) throws IOException {
        head(out, status, "", 0);
    }

    private void list(OutputStream out) throws IOException {
        StringBuilder b = new StringBuilder("[");
        for (Song s : source.songs()) {
            if (b.length() > 1) b.append(',');
            b.append("{\"title\":").append(json(s.title)).append(",\"artist\":").append(json(s.artist))
                    .append(",\"file\":").append(json(s.file)).append('}');
        }
        byte[] body = b.append(']').toString().getBytes("UTF-8");
        head(out, "200 OK", "Content-Type: application/json; charset=utf-8\r\n", body.length);
        out.write(body);
    }

    private static String json(String s) {
        StringBuilder b = new StringBuilder("\"");
        for (char c : (s == null ? "" : s).toCharArray()) {
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 32) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }

    private static void send(OutputStream out, Content c, String range) throws IOException {
        try (InputStream in = c.in) {
            long from = 0, to = c.length - 1;
            boolean partial = false;
            if (range != null && c.length > 0 && range.matches("bytes=\\d*-\\d*") && !range.equals("bytes=-")) {
                String[] ends = range.substring(6).split("-", -1);
                if (ends[0].isEmpty()) from = Math.max(0, c.length - Long.parseLong(ends[1]));
                else {
                    from = Long.parseLong(ends[0]);
                    if (!ends[1].isEmpty()) to = Math.min(to, Long.parseLong(ends[1]));
                }
                if (from > to) { head(out, "416 Range Not Satisfiable", "Content-Range: bytes */" + c.length + "\r\n", 0); return; }
                partial = true;
            }
            long left = to - from + 1;
            head(out, partial ? "206 Partial Content" : "200 OK", "Accept-Ranges: bytes\r\n"
                    + (partial ? "Content-Range: bytes " + from + "-" + to + "/" + c.length + "\r\n" : ""), left);
            for (long skip = from; skip > 0; ) {
                long n = in.skip(skip);
                if (n <= 0) return;
                skip -= n;
            }
            byte[] buffer = new byte[64 * 1024];
            while (left > 0) {
                int n = in.read(buffer, 0, (int) Math.min(buffer.length, left));
                if (n < 0) break;
                out.write(buffer, 0, n);
                left -= n;
            }
        }
    }
}
