package app.ondas;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.KeyEvent;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public class NowPlayingActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView title, time, words;
    private ScrollView scroll;
    private Button play;
    private Track shown;
    private Lyrics lyrics;
    private int line = -2;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            refresh();
            handler.postDelayed(this, 300);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);
        title = Ui.text(this, 22, Ui.TEXT);
        time = Ui.text(this, 14, Ui.DIM);
        words = Ui.text(this, 20, Ui.DIM);
        words.setGravity(Gravity.CENTER_HORIZONTAL);
        scroll = new ScrollView(this);
        scroll.addView(words);
        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        controls.addView(Ui.button(this, "⏮", v -> { if (service() != null) service().skip(-1); }));
        play = Ui.button(this, "⏯", v -> { if (service() != null) service().toggle(); });
        controls.addView(play);
        controls.addView(Ui.button(this, "⏭", v -> { if (service() != null) service().skip(1); }));
        root.addView(title);
        root.addView(time);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(controls);
        setContentView(root);
        play.requestFocus();
    }

    private static PlayerService service() { return PlayerService.current; }

    @Override protected void onResume() { super.onResume(); tick.run(); }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(tick); }

    @Override public boolean onKeyDown(int key, KeyEvent event) {
        PlayerService s = service();
        if (s != null) switch (key) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_BUTTON_START: s.toggle(); return true;
            case KeyEvent.KEYCODE_MEDIA_NEXT: s.skip(1); return true;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: s.skip(-1); return true;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: s.seek(s.position() + 10000); return true;
            case KeyEvent.KEYCODE_MEDIA_REWIND: s.seek(s.position() - 10000); return true;
        }
        return super.onKeyDown(key, event);
    }

    private void refresh() {
        Track t = PlayerService.track();
        PlayerService s = service();
        if (t == null) return;
        if (t != shown) load(t);
        int pos = s == null ? 0 : s.position();
        time.setText(clock(pos) + " / " + clock(s == null ? 0 : s.duration()));
        play.setText(s != null && s.isPlaying() ? "⏸" : "▶");
        if (lyrics == null || !lyrics.synced) return;
        int i = lyrics.indexAt(pos);
        if (i != line) draw(i);
    }

    private static String clock(int ms) {
        return String.format("%d:%02d", ms / 60000, ms / 1000 % 60);
    }

    private void load(Track t) {
        shown = t;
        title.setText(t.artist == null ? t.title : t.title + " · " + t.artist);
        lyrics = null;
        words.setText("Buscando la letra…");
        scroll.scrollTo(0, 0);
        new Thread(() -> {
            String raw = read(t);
            runOnUiThread(() -> {
                if (shown != t) return;
                if (raw == null || raw.trim().isEmpty()) {
                    words.setText("Esta canción no trae letra.");
                    return;
                }
                lyrics = Lyrics.parse(raw);
                line = -2;
                draw(-1);
            });
        }).start();
    }

    /** Primero un archivo .lrc junto a la canción; si no, la letra incrustada en el MP3 o M4A. */
    private String read(Track t) {
        if (t.path != null) {
            int dot = t.path.lastIndexOf('.');
            File lrc = new File((dot > 0 ? t.path.substring(0, dot) : t.path) + ".lrc");
            if (lrc.length() > 0 && lrc.length() < 1_000_000) {
                try (FileInputStream in = new FileInputStream(lrc)) {
                    byte[] data = new byte[(int) lrc.length()];
                    int n = 0, r;
                    while (n < data.length && (r = in.read(data, n, data.length - n)) > 0) n += r;
                    return new String(data, 0, n, StandardCharsets.UTF_8);
                } catch (Exception e) {
                    // Android 11 o posterior puede negar el acceso: probar la letra incrustada
                }
            }
        }
        try (InputStream in = getContentResolver().openInputStream(t.uri)) {
            return Lyrics.fromAudio(in);
        } catch (Exception e) {
            return null;
        }
    }

    private void draw(int current) {
        line = current;
        SpannableStringBuilder text = new SpannableStringBuilder();
        int start = 0;
        for (int i = 0; i < lyrics.lines.size(); i++) {
            int from = text.length();
            text.append(lyrics.lines.get(i).text).append('\n');
            if (i == current) {
                start = from;
                text.setSpan(new ForegroundColorSpan(Ui.ACCENT), from, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
        }
        words.setText(text);
        final int at = start;
        if (current >= 0) words.post(() -> {
            if (words.getLayout() != null) scroll.smoothScrollTo(0,
                    words.getLayout().getLineTop(words.getLayout().getLineForOffset(at)) - scroll.getHeight() / 3);
        });
    }
}
