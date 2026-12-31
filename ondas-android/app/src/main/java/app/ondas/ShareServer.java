package app.ondas;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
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

    /** Un aparato que entró con el código. */
    static final class Guest {
        final String address;
        String name = "";
        boolean expelled;
        private long seen;
        private final Set<Socket> open = new HashSet<>();
        Guest(String address) { this.address = address; }
    }
    /** La tele y la computadora preguntan cada 5 segundos: si callan más que esto, se fueron. */
    static final long AWAY = 16000;
    private final Map<String, Guest> guests = new LinkedHashMap<>();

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

    /** Los conectados y los expulsados, en el orden en que llegaron. */
    List<Guest> guests() {
        List<Guest> now = new ArrayList<>();
        synchronized (guests) {
            for (Guest g : guests.values())
                if (g.expelled || !g.open.isEmpty() || System.nanoTime() / 1000000 - g.seen < AWAY) now.add(g);
        }
        return now;
    }

    /** Lo desconecta y no lo deja entrar otra vez, aunque sepa el código, hasta dejar de compartir o admit(). */
    void expel(String address) {
        List<Socket> cut;
        synchronized (guests) {
            Guest g = guests.get(address);
            if (g == null) return;
            g.expelled = true;
            cut = new ArrayList<>(g.open);
        }
        new Thread(() -> { for (Socket s : cut) try { s.close(); } catch (IOException ignored) { } }).start();
    }

    void admit(String address) {
        synchronized (guests) {
            Guest g = guests.get(address);
            if (g != null) { g.expelled = false; g.seen = 0; }
        }
    }

    /** Anota quién pide; null si fue expulsado. */
    private Guest enter(Socket s, String agent) {
        String address = s.getInetAddress().getHostAddress();
        synchronized (guests) {
            Guest g = guests.get(address);
            if (g == null) guests.put(address, g = new Guest(address));
            if (g.expelled) return null;
            String name = name(agent);
            if (!name.isEmpty()) g.name = name;
            g.seen = System.nanoTime() / 1000000;
            g.open.add(s);
            return g;
        }
    }
    private void leave(Guest g, Socket s) {
        synchronized (guests) {
            g.open.remove(s);
            g.seen = System.nanoTime() / 1000000;
        }
    }
    static String name(String agent) {
        return agent.contains("Tizen") ? "Tele Samsung"
                : agent.contains("Windows NT") ? "Computadora con Windows"
                : agent.contains("Electron") && agent.contains("Linux") ? "Sonara Box" : "";
    }

    private void serve(Socket client) {
        try (Socket s = client) {
            s.setSoTimeout(15000);
            BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), "ISO-8859-1"));
            String request = r.readLine(), header, range = null, agent = "";
            for (int n = 0; n < 50 && (header = r.readLine()) != null && !header.isEmpty(); n++)
                if (header.regionMatches(true, 0, "Range:", 0, 6)) range = header.substring(6).trim();
                else if (header.regionMatches(true, 0, "User-Agent:", 0, 11)) agent = header.substring(11);
            OutputStream out = s.getOutputStream();
            String[] parts = request == null ? new String[0] : request.split(" ");
            if (parts.length < 2 || !parts[0].equals("GET")) { status(out, "405 Method Not Allowed"); return; }
            String[] path = parts[1].split("/");
            if (path.length < 3 || !allowed(path[1])) { status(out, "403 Forbidden"); return; }
            Guest guest = enter(s, agent);
            if (guest == null) { status(out, "403 Forbidden"); return; }
            try { answer(out, path, range); } finally { leave(guest, s); }
        } catch (IOException | RuntimeException e) {
            // la tele cortó la conexión o pidió algo mal formado
        }
    }

    private void answer(OutputStream out, String[] path, String range) throws IOException {
        if (path[2].equals("list.json")) { list(out); return; }
        int index = path.length == 4 ? Integer.parseInt(path[3]) : -1;
        if (index < 0 || index >= source.songs().size()) { status(out, "404 Not Found"); return; }
        Content c = path[2].equals("audio") ? source.audio(index)
                : path[2].equals("lrc") ? source.lyrics(index)
                : path[2].equals("cover") ? source.cover(index) : null;
        if (c == null) status(out, "404 Not Found");
        else send(out, c, path[2].equals("audio") ? range : null);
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
