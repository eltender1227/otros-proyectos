package app.ondas;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.media.browse.MediaBrowser;
import android.net.Uri;
import android.os.Bundle;
import android.service.media.MediaBrowserService;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Reproduce la música aunque se cierre la pantalla y atiende los botones de controles, auriculares y Android Auto. */
public class PlayerService extends MediaBrowserService implements AudioManager.OnAudioFocusChangeListener {
    private static final String EMPTY = "No encontré música. Abre Sonara en el celular y dale permiso para ver tus canciones.";
    static PlayerService current;
    static List<Track> queue = new ArrayList<>();
    static int index = -1;
    static boolean repeat;   // repetir la canción actual

    private MediaPlayer player;
    private MediaSession session;
    private boolean prepared;
    private int failures;
    private boolean resume;  // la pausó una llamada o el asistente: al terminar, sigue
    private Track drawn;     // de quién es «art»
    private Bitmap art;
    private boolean car;     // hay un auto conectado: ahí la letra va línea por línea, debajo del título
    private Track sung;      // de quién es «words»
    private Lyrics words;
    private String line;     // la que suena ahora, o null
    private final ExecutorService reader = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    // al desconectar el auto o los audífonos no sigue sonando por el parlante
    private final BroadcastReceiver unplugged = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { pause(); }
    };

    private final BroadcastReceiver carChanged = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { checkCar(); }
    };
    private final Runnable nextLine = this::showLine;

    static void play(Context c, List<Track> songs, Track chosen) {
        queue = songs;
        index = songs.indexOf(chosen);
        Intent service = new Intent(c, PlayerService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(service); else c.startService(service);
        } catch (IllegalStateException e) { // en segundo plano Android puede negarse; conectado al auto suena igual
            if (current != null) current.load();
        }
    }

    /** Lo que se pide por voz; si no dice qué, toda la música al azar. */
    static List<Track> search(Context c, String text) {
        List<Track> all = Library.read(c, false);
        if (text != null && !text.trim().isEmpty()) return Search.find(all, text);
        Collections.shuffle(all);
        return all;
    }

    static Track track() { return index >= 0 && index < queue.size() ? queue.get(index) : null; }
    boolean isPlaying() { return prepared && player.isPlaying(); }
    int position() { return prepared ? player.getCurrentPosition() : 0; }
    int duration() { return prepared ? player.getDuration() : 0; }

    @Override public void onCreate() {
        super.onCreate();
        current = this;
        session = new MediaSession(this, "Sonara");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() {
                if (track() != null && player != null) { if (!isPlaying()) toggle(); return; }
                reader.execute(() -> {
                    List<Track> all = Library.read(PlayerService.this, false);
                    String last = getSharedPreferences("player", MODE_PRIVATE).getString("last", "");
                    begin(all, Car.chosen(all, "|" + last), EMPTY);
                });
            }
            @Override public void onStop() { pause(); }
            @Override public void onPlayFromMediaId(String id, Bundle extras) {
                reader.execute(() -> {
                    List<Track> songs = Car.queue(PlayerService.this, id);
                    begin(songs, Car.chosen(songs, id), EMPTY);
                });
            }
            @Override public void onPlayFromSearch(String text, Bundle extras) {
                reader.execute(() -> {
                    List<Track> songs = search(PlayerService.this, text);
                    begin(songs, songs.isEmpty() ? null : songs.get(0),
                            text == null || text.trim().isEmpty() ? EMPTY : "No encontré «" + text + "» en tu música.");
                });
            }
            @Override public void onCustomAction(String action, Bundle extras) {
                if (action.equals("repetir")) { repeat = !repeat; notifyState(); }
                else if (action.equals("letra")) {
                    getSharedPreferences("player", MODE_PRIVATE).edit().putBoolean("carLyrics", !carLyrics()).apply();
                    notifyState();
                }
                else if (queue.size() > 1) skip(1 + (int) (Math.random() * (queue.size() - 1)));
            }
            @Override public void onPause() { pause(); }
            @Override public void onSkipToNext() { skip(1); }
            @Override public void onSkipToPrevious() { skip(-1); }
            @Override public void onSeekTo(long ms) { seek((int) ms); }
        });
        session.setSessionActivity(screen());
        session.setActive(true);
        setSessionToken(session.getSessionToken());
        session.setPlaybackState(state(PlaybackState.STATE_NONE).build());
        registerReceiver(unplugged, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        IntentFilter cars = new IntentFilter("androidx.car.app.connection.action.CAR_CONNECTION_UPDATED");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(carChanged, cars, RECEIVER_EXPORTED); else registerReceiver(carChanged, cars);
    }

    /** Pone a sonar lo pedido; si no hay nada, el auto muestra por qué. */
    private void begin(List<Track> songs, Track chosen, String nothing) {
        main.post(() -> {
            if (current != this) return;
            if (chosen != null) { play(this, songs, chosen); return; }
            session.setPlaybackState(state(PlaybackState.STATE_ERROR).setErrorMessage(nothing).build());
            // lo que ya sonaba sigue: el aviso se quita solo
            if (player != null) main.postDelayed(() -> { if (current == this && player != null) notifyState(); }, 4000);
        });
    }

    private boolean carLyrics() { return getSharedPreferences("player", MODE_PRIVATE).getBoolean("carLyrics", true); }

    /** Android Auto dice si hay un auto conectado (0 = no); si no responde, se supone que sí. */
    private void checkCar() {
        reader.execute(() -> {
            boolean now = true;
            try (Cursor c = getContentResolver().query(Uri.parse("content://androidx.car.app.connection"),
                    new String[] {"CarConnectionState"}, null, null, null)) {
                if (c != null && c.moveToFirst()) now = c.getInt(c.getColumnIndexOrThrow("CarConnectionState")) != 0;
            } catch (RuntimeException e) { /* versión vieja: no lo dice */ }
            boolean connected = now;
            main.post(() -> {
                if (current != this || car == connected) return;
                car = connected;
                if (player != null) notifyState();
            });
        });
    }

    /** Busca la línea que suena y deja lista la siguiente. */
    private void showLine() {
        main.removeCallbacks(nextLine);
        Track t = track();
        if (t == null || player == null) return;
        if (car && sung != t) {
            sung = t;
            words = null;
            reader.execute(() -> {
                String raw = NowPlayingActivity.read(this, t);
                Lyrics found = raw == null || raw.trim().isEmpty() ? null : Lyrics.parse(raw);
                main.post(() -> {
                    if (sung != t || current != this || found == null || !found.synced) return;
                    words = found;
                    if (player != null) notifyState(); // sale también el botón
                });
            });
        }
        String now = null;
        if (car && sung == t && words != null && carLyrics()) {
            long at = position() + SettingsActivity.offset(this);
            int i = words.indexAt(at);
            if (i >= 0 && !words.lines.get(i).text.isEmpty()) now = words.lines.get(i).text;
            if (isPlaying()) main.postDelayed(nextLine, i + 1 < words.lines.size()
                    ? Math.max(40, Math.min(1000, words.lines.get(i + 1).ms - at)) : 1000);
        }
        if (now == null ? line == null : now.equals(line)) return;
        line = now;
        describe(t);
    }

    /** Con letra, el artista pasa junto al título para que no se pierda. */
    private String heading(Track t) {
        return line == null || t.artist == null || t.artist.isEmpty() ? t.title : t.title + " · " + t.artist;
    }

    private void describe(Track t) {
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_MEDIA_ID, t.uri.toString())
                .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art)
                .putString(MediaMetadata.METADATA_KEY_TITLE, heading(t))
                .putString(MediaMetadata.METADATA_KEY_ARTIST, line != null ? line : t.artist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration()).build());
    }

    @Override public BrowserRoot onGetRoot(String client, int uid, Bundle hints) {
        if (!Car.allowed(this, client, uid)) return null;
        if (client.equals("com.google.android.projection.gearhead")) checkCar();
        Bundle style = new Bundle();
        style.putBoolean("android.media.browse.CONTENT_STYLE_SUPPORTED", true);
        style.putInt("android.media.browse.CONTENT_STYLE_PLAYABLE_HINT", 1); // en lista: los nombres se leen mejor
        style.putInt("android.media.browse.CONTENT_STYLE_BROWSABLE_HINT", 1);
        return new BrowserRoot(Car.ROOT, style);
    }

    @Override public void onLoadChildren(String parent, Result<List<MediaBrowser.MediaItem>> result) {
        result.detach();
        reader.execute(() -> result.sendResult(Car.children(this, parent)));
    }

    private PendingIntent screen() {
        return PendingIntent.getActivity(this, 0, new Intent(this, NowPlayingActivity.class),
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        failures = 0;
        notifyState();
        load();
        return START_NOT_STICKY;
    }

    private void load() {
        Track t = track();
        if (t == null) { stopSelf(); return; }
        close();
        resume = false;
        getSharedPreferences("player", MODE_PRIVATE).edit().putString("last", t.uri.toString()).apply();
        player = new MediaPlayer();
        Eq.attach(this, player.getAudioSessionId());
        player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        player.setOnPreparedListener(p -> { prepared = true; failures = 0; start(); });
        player.setOnCompletionListener(p -> { if (repeat) start(); else skip(1); });
        player.setOnSeekCompleteListener(p -> { if (p == player) notifyState(); });
        player.setOnErrorListener((p, what, extra) -> { failed(); return true; });
        try {
            player.setDataSource(this, t.uri);
            player.prepareAsync();
        } catch (IOException | RuntimeException e) {
            failed();
        }
    }

    private void close() {
        prepared = false;
        if (player == null) return;
        Eq.detach(player.getAudioSessionId());
        player.release();
        player = null;
    }

    private void failed() {
        prepared = false;
        // si ningún archivo se puede abrir, no dar vueltas para siempre
        if (++failures < queue.size()) { skip(1); return; }
        close();
        session.setPlaybackState(state(PlaybackState.STATE_ERROR).setErrorMessage("No se pudo abrir la música.").build());
        stopForeground(true);
        stopSelf();
    }

    private void start() {
        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        if (am.requestAudioFocus(this, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
                == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) player.start();
        notifyState();
    }

    void toggle() {
        if (!prepared) return;
        if (player.isPlaying()) pause(); else start();
    }

    void pause() {
        resume = false;
        if (isPlaying()) player.pause();
        notifyState();
    }

    void skip(int step) {
        if (queue.isEmpty()) return;
        index = (index + step + queue.size()) % queue.size();
        load();
        if (player != null) notifyState();
    }

    void seek(int ms) {
        if (prepared) player.seekTo(Math.max(0, Math.min(ms, player.getDuration())));
        notifyState();
    }

    @Override public void onAudioFocusChange(int change) {
        if (change == AudioManager.AUDIOFOCUS_LOSS) pause();
        else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { boolean was = isPlaying() || resume; pause(); resume = was; }
        else if (change == AudioManager.AUDIOFOCUS_GAIN && resume) { resume = false; if (prepared) start(); }
    }

    private void notifyState() {
        Track t = track();
        if (t == null) return;
        if (t != drawn) {
            drawn = t;
            art = null;
            Covers.get(this, t, b -> { if (drawn == t && current == this) { art = b; if (player != null) notifyState(); } });
        }
        showLine();
        describe(t);
        session.setPlaybackState(state(isPlaying() ? PlaybackState.STATE_PLAYING
                : player != null && !prepared ? PlaybackState.STATE_BUFFERING : PlaybackState.STATE_PAUSED).build());
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel("player", "Reproducción", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "player");
        } else {
            b = new Notification.Builder(this);
        }
        Notification n = b.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(t.title).setContentText(t.artist).setContentIntent(screen()).setLargeIcon(art)
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()))
                .build();
        try {
            startForeground(1, n);
        } catch (IllegalStateException e) { /* desde el auto, con la app cerrada, Android puede negarse: suena igual */ }
    }

    private PlaybackState.Builder state(int what) {
        PlaybackState.Builder b = new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO
                        | PlaybackState.ACTION_PLAY_FROM_MEDIA_ID | PlaybackState.ACTION_PLAY_FROM_SEARCH)
                .addCustomAction("azar", "Canción al azar", R.drawable.ic_shuffle)
                .addCustomAction("repetir", repeat ? "Dejar de repetir" : "Repetir esta canción", repeat ? R.drawable.ic_repeat_one : R.drawable.ic_repeat)
                .setState(what, position(), 1f);
        if (car && words != null && sung == track()) b.addCustomAction("letra", carLyrics() ? "Ocultar la letra" : "Ver la letra",
                carLyrics() ? R.drawable.ic_lyrics : R.drawable.ic_lyrics_off);
        return b;
    }

    @Override public void onDestroy() {
        unregisterReceiver(unplugged);
        unregisterReceiver(carChanged);
        main.removeCallbacks(nextLine);
        reader.shutdown();
        close();
        session.release();
        ((AudioManager) getSystemService(AUDIO_SERVICE)).abandonAudioFocus(this);
        current = null;
        super.onDestroy();
    }
}
