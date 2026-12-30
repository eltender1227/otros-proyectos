package app.ondas;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Sirve los archivos dados como si fuera el celular: java app.ondas.ShareDemo puerto archivo... (código 123456). */
public class ShareDemo {
    public static void main(String[] args) throws Exception {
        List<ShareServer.Song> songs = new ArrayList<>();
        for (int i = 1; i < args.length; i++) songs.add(new ShareServer.Song(new File(args[i]).getName(), "Prueba \"uno\"", new File(args[i]).getName()));
        new ShareServer(new ShareServer.Source() {
            public List<ShareServer.Song> songs() { return songs; }
            public ShareServer.Content audio(int i) throws IOException { return open(new File(args[i + 1])); }
            public ShareServer.Content lyrics(int i) throws IOException {
                File f = new File(args[i + 1].replaceAll("\\.[^.]+$", ".lrc"));
                return f.exists() ? open(f) : null;
            }
            // aquí la carátula es el .jpg con el mismo nombre
            public ShareServer.Content cover(int i) throws IOException {
                File f = new File(args[i + 1].replaceAll("\\.[^.]+$", ".jpg"));
                return f.exists() ? open(f) : null;
            }
            ShareServer.Content open(File f) throws IOException {
                return new ShareServer.Content(new FileInputStream(f), f.length());
            }
        }, "123456", Integer.parseInt(args[0]));
    }
}
