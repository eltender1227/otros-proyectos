package app.ondas;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ContentUris;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.provider.MediaStore;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Mantiene el servidor encendido mientras se comparte, aunque se apague la pantalla. */
public class ShareService extends Service implements ShareServer.Source {
    static final int PORT = 8765;
    static String code; // null cuando no se está compartiendo
    static ShareServer live; // para ver y expulsar a los conectados

    private final List<ShareServer.Song> songs = new ArrayList<>();
    private final List<Uri> uris = new ArrayList<>();
    private final List<String> paths = new ArrayList<>();
    private ShareServer server;
    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(2, notification());
        if (server != null) return START_NOT_STICKY;
        read();
        String fresh = String.valueOf(100000 + new SecureRandom().nextInt(900000));
        try {
            server = new ShareServer(this, fresh, PORT);
        } catch (IOException e) {
            stopSelf();
            return START_NOT_STICKY;
        }
        code = fresh;
        live = server;
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ondas:share");
        wake.acquire(6 * 60 * 60 * 1000L);
        wifi = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE))
                .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ondas:share");
        wifi.acquire();
        return START_NOT_STICKY;
    }

    private void read() {
        Uri base = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        Set<String> chosen = Folders.chosen(this);
        try (Cursor c = getContentResolver().query(base, new String[] {"_id", "title", "artist", "_data"},
                "is_music != 0", null, "title COLLATE NOCASE")) {
            while (c != null && c.moveToNext()) {
                if (!chosen.contains(Folders.of(c.getString(3)))) continue;
                songs.add(new ShareServer.Song(c.getString(1), Track.artist(c.getString(2)), new File(String.valueOf(c.getString(3))).getName()));
                uris.add(ContentUris.withAppendedId(base, c.getLong(0)));
                paths.add(c.getString(3));
            }
        } catch (SecurityException e) {
            // sin permiso: la tele verá una lista vacía
        }
    }

    @Override public List<ShareServer.Song> songs() { return songs; }

    @Override public ShareServer.Content audio(int i) throws IOException {
        AssetFileDescriptor f = getContentResolver().openAssetFileDescriptor(uris.get(i), "r");
        return f == null ? null : new ShareServer.Content(f.createInputStream(), f.getLength());
    }

    /** El .lrc o la letra incrustada, si trae tiempos; si no, quien la pide la busca en la canción. */
    @Override public ShareServer.Content lyrics(int i) {
        String raw = NowPlayingActivity.read(this, new Track(uris.get(i), "", "", paths.get(i), false));
        if (raw == null || !Lyrics.parse(raw).synced) return null;
        byte[] text = raw.getBytes(StandardCharsets.UTF_8);
        return new ShareServer.Content(new ByteArrayInputStream(text), text.length);
    }

    @Override public ShareServer.Content cover(int i) throws IOException {
        MediaMetadataRetriever m = new MediaMetadataRetriever();
        try {
            m.setDataSource(this, uris.get(i));
            byte[] picture = m.getEmbeddedPicture();
            return picture == null ? null : new ShareServer.Content(new ByteArrayInputStream(picture), picture.length);
        } catch (RuntimeException e) {
            return null; // archivo dañado o que ya no está
        } finally {
            try { m.release(); } catch (Exception ignored) { }
        }
    }

    private Notification notification() {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel("share", "Compartir con la tele", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "share");
        } else {
            b = new Notification.Builder(this);
        }
        PendingIntent open = PendingIntent.getActivity(this, 1, new Intent(this, ShareActivity.class),
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return b.setSmallIcon(android.R.drawable.ic_menu_share).setContentTitle("Compartiendo con la tele")
                .setContentText("Toca para ver el código o dejar de compartir").setContentIntent(open).build();
    }

    @Override public void onDestroy() {
        code = null;
        live = null;
        if (server != null) server.close();
        if (wake != null && wake.isHeld()) wake.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
