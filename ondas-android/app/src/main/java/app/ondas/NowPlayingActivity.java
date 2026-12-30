package app.ondas;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.widget.ProgressBar;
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
    private TextView title, artist, time, words;
    private Ui.Art art;
    private ProgressBar bar;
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
        boolean wide = getResources().getDisplayMetrics().widthPixels > getResources().getDisplayMetrics().heightPixels;
        LinearLayout body = new LinearLayout(this);
        body.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        body.setGravity(Gravity.CENTER);

        LinearLayout song = new LinearLayout(this);
        song.setOrientation(LinearLayout.VERTICAL);
        song.setGravity(Gravity.CENTER);
        art = new Ui.Art(this, 72);
        int side = Ui.dp(this, wide ? 200 : 230);
        song.addView(art, new LinearLayout.LayoutParams(side, side));
        title = Ui.bold(Ui.oneLine(this, 22, Ui.TEXT));
        artist = Ui.oneLine(this, 15, Ui.DIM);
        title.setGravity(Gravity.CENTER);
        artist.setGravity(Gravity.CENTER);
        title.setPadding(0, Ui.dp(this, 10), 0, 0);
        song.addView(title, new LinearLayout.LayoutParams(-1, -2));
        song.addView(artist, new LinearLayout.LayoutParams(-1, -2));
        body.addView(song, wide ? new LinearLayout.LayoutParams(0, -1, 2) : new LinearLayout.LayoutParams(-1, -2));

        words = Ui.text(this, 20, Ui.DIM);
        words.setGravity(Gravity.CENTER_HORIZONTAL);
        words.setLineSpacing(0, 1.3f);
        scroll = new ScrollView(this);
        scroll.addView(words);
        body.addView(scroll, wide ? new LinearLayout.LayoutParams(0, -1, 3) : new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(body, new LinearLayout.LayoutParams(-1, 0, 1));

        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setProgressTintList(ColorStateList.valueOf(Ui.ACCENT));
        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        time = Ui.text(this, 13, Ui.DIM);
        time.setGravity(Gravity.CENTER);
        root.addView(time, new LinearLayout.LayoutParams(-1, -2));

        LinearLayout controls = new LinearLayout(this);
        controls.setGravity(Gravity.CENTER);
        controls.addView(Ui.button(this, "⏮", v -> { if (service() != null) service().skip(-1); }));
        play = Ui.button(this, "▶", v -> { if (service() != null) service().toggle(); });
        controls.addView(play);
        controls.addView(Ui.button(this, "⏭", v -> { if (service() != null) service().skip(1); }));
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
        bar.setMax(s == null ? 0 : s.duration());
        bar.setProgress(pos);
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
        title.setText(t.title);
        artist.setText(t.artist);
        art.show(t);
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
