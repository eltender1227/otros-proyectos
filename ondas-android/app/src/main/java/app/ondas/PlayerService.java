package app.ondas;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/** Reproduce la música aunque se cierre la pantalla y atiende los botones de controles y auriculares. */
public class PlayerService extends Service implements AudioManager.OnAudioFocusChangeListener {
    static PlayerService current;
    static List<Track> queue = new ArrayList<>();
    static int index = -1;
    static boolean repeat;   // repetir la canción actual

    private MediaPlayer player;
    private MediaSession session;
    private boolean prepared;
    private int failures;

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
            @Override public void onPlay() { if (!isPlaying()) toggle(); }
            @Override public void onPause() { pause(); }
            @Override public void onSkipToNext() { skip(1); }
            @Override public void onSkipToPrevious() { skip(-1); }
            @Override public void onSeekTo(long ms) { seek((int) ms); }
        });
        session.setActive(true);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        notifyState();
        load();
        return START_NOT_STICKY;
    }

    private void load() {
        Track t = track();
        if (t == null) { stopSelf(); return; }
        close();
        player = new MediaPlayer();
        Eq.attach(this, player.getAudioSessionId());
        player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
        player.setOnPreparedListener(p -> { prepared = true; failures = 0; start(); });
        player.setOnCompletionListener(p -> { if (repeat) start(); else skip(1); });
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
        if (++failures < queue.size()) skip(1); else stopSelf();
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
        if (isPlaying()) player.pause();
        notifyState();
    }

    void skip(int step) {
        if (queue.isEmpty()) return;
        index = (index + step + queue.size()) % queue.size();
        load();
        notifyState();
    }

    void seek(int ms) {
        if (prepared) player.seekTo(Math.max(0, Math.min(ms, player.getDuration())));
        notifyState();
    }

    @Override public void onAudioFocusChange(int change) {
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) pause();
    }

    private void notifyState() {
        Track t = track();
        if (t == null) return;
        session.setMetadata(new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, t.title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, t.artist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration()).build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_SEEK_TO)
                .setState(isPlaying() ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        position(), 1f).build());
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel("player", "Reproducción", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "player");
        } else {
            b = new Notification.Builder(this);
        }
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, NowPlayingActivity.class),
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        startForeground(1, b.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(t.title).setContentText(t.artist).setContentIntent(open)
                .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()))
                .build());
    }

    @Override public void onDestroy() {
        close();
        session.release();
        ((AudioManager) getSystemService(AUDIO_SERVICE)).abandonAudioFocus(this);
        current = null;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
