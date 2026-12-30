package app.ondas;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.animation.ArgbEvaluator;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.widget.SeekBar;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Spannable;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.transition.TransitionManager;
import android.view.View;
import android.view.Gravity;
import android.view.KeyEvent;
import android.widget.Button;
import android.widget.ImageButton;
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
    private Waves waves;
    private SeekBar bar;
    private ScrollView scroll;
    private ImageButton play;
    private Track shown;
    private Lyrics lyrics;
    private ImageButton add, textButton;
    private LinearLayout page, controls, syncRow;
    private ImageButton syncButton;
    private TextView offsetText;
    private int offset; // ms; positivo = la letra sale antes
    private boolean syncing;
    private boolean quiet;
    private int swallowed;
    private ImageView backdrop;
    private Object blurred;
    private ImageButton again;
    private boolean dragging;
    private int line = -2;
    // gris más claro que el de las listas: aquí el fondo toma el color de la carátula
    private static final int SOFT = Color.parseColor("#C9CCD6");
    private ValueAnimator fade;

    // tras 5 segundos sin tocar nada, los botones se van y el progreso queda abajo
    private final Runnable hide = () -> { if (!dragging) setQuiet(true); else wake(); };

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
        // en un teléfono acostado hay poca altura: la carátula se achica para no apretar los botones
        int free = getResources().getConfiguration().screenHeightDp;
        int side = Ui.dp(this, wide ? Math.max(110, Math.min(260, free - 230)) : 230);
        song.addView(art, new LinearLayout.LayoutParams(side, side));
        title = Ui.bold(Ui.oneLine(this, 22, Ui.TEXT));
        artist = Ui.oneLine(this, 15, SOFT);
        title.setGravity(Gravity.CENTER);
        artist.setGravity(Gravity.CENTER);
        title.setPadding(0, Ui.dp(this, 10), 0, 0);
        artist.setPadding(0, 0, 0, Ui.dp(this, wide ? 0 : 14));
        // del ancho de su texto: si ocuparan toda la columna, al deslizarse la carátula se quedarían atrás
        song.addView(title, new LinearLayout.LayoutParams(-2, -2));
        song.addView(artist, new LinearLayout.LayoutParams(-2, -2));
        waves = new Waves(this);
        body.addView(song, wide ? new LinearLayout.LayoutParams(0, -1, 2) : new LinearLayout.LayoutParams(-1, -2));

        words = Ui.text(this, 20, SOFT);
        words.setGravity(Gravity.CENTER_HORIZONTAL);
        words.setLineSpacing(0, 1.3f);
        scroll = new ScrollView(this);
        scroll.addView(words);
        scroll.setVisibility(View.GONE);
        body.addView(scroll, wide ? new LinearLayout.LayoutParams(0, -1, 3) : new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(body, new LinearLayout.LayoutParams(-1, 0, 1));

        syncRow = new LinearLayout(this);
        syncRow.setGravity(Gravity.CENTER);
        syncRow.setVisibility(View.GONE);
        offsetText = Ui.text(this, 13, Ui.ACCENT);
        offsetText.setGravity(Gravity.CENTER);
        syncRow.addView(Ui.button(this, "Atrasar", v -> setOffset(offset - 250)));
        syncRow.addView(offsetText, new LinearLayout.LayoutParams(Ui.dp(this, 90), -2));
        syncRow.addView(Ui.button(this, "Adelantar", v -> setOffset(offset + 250)));
        syncRow.addView(Ui.button(this, "Cero", v -> setOffset(0)));
        for (int i = 0; i < syncRow.getChildCount(); i++) if (syncRow.getChildAt(i) instanceof Button) {
            Button b = (Button) syncRow.getChildAt(i);
            b.setTextSize(14);
            b.setMinWidth(0);
            b.setMinimumWidth(0);
            b.setPadding(Ui.dp(this, 9), 0, Ui.dp(this, 9), 0);
        }
        root.addView(syncRow, new LinearLayout.LayoutParams(-1, -2));

        bar = new SeekBar(this);
        bar.setProgressTintList(ColorStateList.valueOf(Ui.ACCENT));
        bar.setThumbTintList(ColorStateList.valueOf(Ui.ACCENT));
        bar.setKeyProgressIncrement(15000);
        bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar b, int ms, boolean fromUser) {
                if (fromUser && service() != null) service().seek(ms);
            }
            @Override public void onStartTrackingTouch(SeekBar b) { dragging = true; }
            @Override public void onStopTrackingTouch(SeekBar b) { dragging = false; }
        });
        root.addView(bar, new LinearLayout.LayoutParams(-1, -2));
        time = Ui.text(this, 13, SOFT);
        time.setGravity(Gravity.CENTER);
        root.addView(time, new LinearLayout.LayoutParams(-1, -2));

        controls = new LinearLayout(this);
        page = root;
        controls.setGravity(Gravity.CENTER);
        controls.addView(Ui.iconButton(this, R.drawable.ic_prev, "Anterior", v -> { if (service() != null) service().skip(-1); }));
        controls.addView(Ui.iconButton(this, R.drawable.ic_back, "Atrasar 15 segundos", v -> jump(-15000)));
        play = Ui.iconButton(this, R.drawable.ic_play, "Reproducir o pausar", v -> { if (service() != null) service().toggle(); });
        controls.addView(play);
        controls.addView(Ui.iconButton(this, R.drawable.ic_forward, "Adelantar 15 segundos", v -> jump(15000)));
        controls.addView(Ui.iconButton(this, R.drawable.ic_next, "Siguiente", v -> { if (service() != null) service().skip(1); }));
        again = Ui.iconButton(this, R.drawable.ic_repeat, "Repetir", v -> { PlayerService.repeat = !PlayerService.repeat; showRepeat(); });
        showRepeat();
        controls.addView(again);
        add = Ui.iconButton(this, R.drawable.ic_add, "Añadir a la playlist", v -> {
            if (shown == null) return;
            Playlist.toggle(this, shown);
            showInList();
        });
        controls.addView(add);
        controls.addView(Ui.iconButton(this, R.drawable.ic_shuffle, "Canción al azar", v -> {
            int songs = PlayerService.queue.size();
            if (service() != null && songs > 1) service().skip(1 + (int) (Math.random() * (songs - 1)));
        }));
        textButton = Ui.iconButton(this, R.drawable.ic_lyrics, "Ocultar la letra", v -> {
            prefs().edit().putBoolean("lyrics", !wantsLyrics()).apply();
            showLyrics();
        });
        textButton.setVisibility(View.GONE);
        controls.addView(textButton);
        syncButton = Ui.iconButton(this, R.drawable.ic_sync, "Sincronizar la letra", v -> { syncing = !syncing; showSync(); });
        syncButton.setVisibility(View.GONE);
        controls.addView(syncButton);
        for (int i = 0; i < controls.getChildCount(); i++) {
            View b = controls.getChildAt(i);
            b.setMinimumWidth(0);
            b.setPadding(Ui.dp(this, 4), Ui.dp(this, 10), Ui.dp(this, 4), Ui.dp(this, 10));
            b.setLayoutParams(new LinearLayout.LayoutParams(0, Ui.dp(this, 48), 1));
        }
        root.addView(controls);
        root.setBackgroundColor(Color.TRANSPARENT);
        FrameLayout screen = new FrameLayout(this);
        screen.setBackgroundColor(Ui.BG);
        backdrop = new ImageView(this);
        backdrop.setScaleType(ImageView.ScaleType.CENTER_CROP);
        backdrop.setAlpha(0.4f);
        screen.addView(backdrop, new FrameLayout.LayoutParams(-1, -1));
        // en medio de la pantalla, detrás de la carátula y la letra
        waves.setAlpha(0.3f);
        screen.addView(waves, new FrameLayout.LayoutParams(-1, Ui.dp(this, wide ? Math.min(260, free / 2) : 260), Gravity.CENTER_VERTICAL));
        screen.addView(root, new FrameLayout.LayoutParams(-1, -1));
        setContentView(screen);
        Ui.edgeToEdge(this, root);
        play.requestFocus();
    }

    private void setQuiet(boolean hidden) {
        if (quiet == hidden) return;
        quiet = hidden;
        TransitionManager.beginDelayedTransition(page);
        time.setVisibility(hidden ? View.GONE : View.VISIBLE);
        controls.setVisibility(hidden ? View.GONE : View.VISIBLE);
        showSync();
    }

    private void wake() {
        setQuiet(false);
        handler.removeCallbacks(hide);
        handler.postDelayed(hide, 5000);
    }

    @Override public void onUserInteraction() { wake(); }

    /** Escondidos, la primera flecha u OK del control solo los trae de vuelta. */
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int key = event.getKeyCode();
        if (event.getAction() == KeyEvent.ACTION_UP && key == swallowed) {
            swallowed = 0;
            return true;
        }
        boolean moves = key == KeyEvent.KEYCODE_DPAD_UP || key == KeyEvent.KEYCODE_DPAD_DOWN
                || key == KeyEvent.KEYCODE_DPAD_LEFT || key == KeyEvent.KEYCODE_DPAD_RIGHT
                || key == KeyEvent.KEYCODE_DPAD_CENTER || key == KeyEvent.KEYCODE_ENTER
                || key == KeyEvent.KEYCODE_BUTTON_A;
        if (quiet && moves && event.getAction() == KeyEvent.ACTION_DOWN) {
            swallowed = key;
            wake();
            play.requestFocus();
            return true;
        }
        wake();
        return super.dispatchKeyEvent(event);
    }

    private static PlayerService service() { return PlayerService.current; }

    private void jump(int ms) {
        if (service() != null) service().seek(service().position() + ms);
    }

    private void showRepeat() {
        again.setColorFilter(PlayerService.repeat ? Ui.ACCENT : Ui.TEXT);
        again.setSelected(PlayerService.repeat);
        again.setContentDescription(PlayerService.repeat ? "Repetir activado" : "Repetir desactivado");
    }

    @Override protected void onResume() { super.onResume(); tick.run(); wake(); }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(tick); handler.removeCallbacks(hide); }

    @Override public boolean onKeyDown(int key, KeyEvent event) {
        PlayerService s = service();
        if (s != null) switch (key) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_BUTTON_START: s.toggle(); return true;
            case KeyEvent.KEYCODE_MEDIA_NEXT: s.skip(1); return true;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS: s.skip(-1); return true;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: s.seek(s.position() + 15000); return true;
            case KeyEvent.KEYCODE_MEDIA_REWIND: s.seek(s.position() - 15000); return true;
        }
        return super.onKeyDown(key, event);
    }

    private void refresh() {
        Track t = PlayerService.track();
        PlayerService s = service();
        if (t == null) return;
        if (t != shown) load(t);
        blurBackdrop();
        int pos = s == null ? 0 : s.position();
        time.setText(clock(pos) + " / " + clock(s == null ? 0 : s.duration()));
        bar.setMax(s == null ? 0 : s.duration());
        if (!dragging) bar.setProgress(pos);
        play.setImageResource(s != null && s.isPlaying() ? R.drawable.ic_pause : R.drawable.ic_play);
        waves.setPlaying(s != null && s.isPlaying());
        if (lyrics == null || !lyrics.synced) return;
        int i = lyrics.indexAt(pos + offset);
        if (i != line) draw(i);
    }

    private static String clock(int ms) {
        return String.format("%d:%02d", ms / 60000, ms / 1000 % 60);
    }

    /** Fondo difuminado con los colores de la carátula (o del degradado si no trae). */
    private void blurBackdrop() {
        Drawable cover = art.image.getDrawable();
        Object source = cover != null ? cover : art.getBackground();
        if (source == null || source == blurred) return;
        blurred = source;
        Bitmap small = Bitmap.createBitmap(48, 48, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(small);
        if (cover instanceof BitmapDrawable) {
            canvas.drawBitmap(((BitmapDrawable) cover).getBitmap(), null, new Rect(0, 0, 48, 48),
                    new Paint(Paint.FILTER_BITMAP_FLAG));
        } else {
            Drawable copy = art.getBackground().getConstantState().newDrawable().mutate();
            copy.setBounds(0, 0, 48, 48);
            copy.draw(canvas);
        }
        Bitmap soft = Blur.soften(small, 4, 3);
        backdrop.setImageBitmap(soft);
        // las ondas toman el color del fondo, un poco más vivo para que se noten
        float[] hsv = new float[3];
        Color.colorToHSV(Bitmap.createScaledBitmap(soft, 1, 1, true).getPixel(0, 0), hsv);
        hsv[2] = Math.max(hsv[2], 0.85f);
        waves.setColor(Color.HSVToColor(hsv));
    }

    private SharedPreferences prefs() { return getSharedPreferences("player", MODE_PRIVATE); }

    private boolean wantsLyrics() { return prefs().getBoolean("lyrics", true); }

    /** El botón solo sale si la canción tiene letra; la elección se recuerda. */
    private void showLyrics() {
        boolean on = wantsLyrics();
        textButton.setVisibility(lyrics == null ? View.GONE : View.VISIBLE);
        textButton.setColorFilter(on ? Ui.ACCENT : Ui.TEXT);
        textButton.setContentDescription(on ? "Ocultar la letra" : "Ver la letra");
        int wanted = lyrics != null && on ? View.VISIBLE : View.GONE;
        if (scroll.getVisibility() != wanted) {
            TransitionManager.beginDelayedTransition(page); // la carátula se desliza y la letra se desvanece
            scroll.setVisibility(wanted);
        }
        if (lyrics != null && on) {
            line = -2;
            draw(-1);
        }
        showSync();
    }

    /** Ajuste de la letra: solo si tiene tiempos y se está viendo. Cada canción guarda el suyo. */
    private void showSync() {
        boolean can = lyrics != null && lyrics.synced && wantsLyrics();
        syncButton.setVisibility(can ? View.VISIBLE : View.GONE);
        syncButton.setColorFilter(syncing ? Ui.ACCENT : Ui.TEXT);
        syncRow.setVisibility(can && syncing && !quiet ? View.VISIBLE : View.GONE);
        String seconds = String.valueOf(Math.abs(offset) / 1000f).replace('.', ',') + " s";
        offsetText.setText(offset == 0 ? "Letra\nsin ajuste" : (offset > 0 ? "Adelantada\n" : "Atrasada\n") + seconds);
    }

    private SharedPreferences offsets() { return getSharedPreferences("sync", MODE_PRIVATE); }

    private static String key(Track t) { return t.title + "|" + t.artist; }

    private void setOffset(int ms) {
        offset = Math.max(-30000, Math.min(30000, ms));
        if (shown != null) {
            if (offset == 0) offsets().edit().remove(key(shown)).apply();
            else offsets().edit().putInt(key(shown), offset).apply();
        }
        showSync();
        refresh();
    }

    private void showInList() {
        boolean in = Playlist.has(this, shown);
        add.setImageResource(in ? R.drawable.ic_done : R.drawable.ic_add);
        add.setColorFilter(in ? Ui.ACCENT : Ui.TEXT);
        add.setContentDescription(in ? "Quitar de la playlist" : "Añadir a la playlist");
    }

    /** Entrada suave al cambiar de canción. */
    private static void enter(View v, float scale) {
        v.setAlpha(0);
        v.setScaleX(scale);
        v.setScaleY(scale);
        v.animate().alpha(1).scaleX(1).scaleY(1).setDuration(450);
    }

    private void load(Track t) {
        shown = t;
        showInList();
        offset = offsets().getInt(key(t), 0);
        title.setText(t.title);
        artist.setText(t.artist);
        art.show(t);
        lyrics = null;
        words.setText("");
        enter(art, 0.85f);
        enter(title, 1);
        enter(artist, 1);
        scroll.scrollTo(0, 0);
        new Thread(() -> {
            String raw = read(t);
            runOnUiThread(() -> {
                if (shown != t) return;
                if (raw != null && !raw.trim().isEmpty()) lyrics = Lyrics.parse(raw);
                showLyrics();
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

    /** Marca la línea actual: el color pasa poco a poco de la anterior a la nueva. */
    private void draw(int current) {
        int before = line;
        line = current;
        if (before == -2) {
            StringBuilder all = new StringBuilder();
            for (Lyrics.Line l : lyrics.lines) all.append(l.text).append('\n');
            words.setText(all, TextView.BufferType.SPANNABLE);
        }
        if (fade != null) fade.end();
        Spannable text = (Spannable) words.getText();
        for (ForegroundColorSpan old : text.getSpans(0, text.length(), ForegroundColorSpan.class)) text.removeSpan(old);
        ArgbEvaluator mix = new ArgbEvaluator();
        ForegroundColorSpan[] spans = new ForegroundColorSpan[2];
        fade = ValueAnimator.ofFloat(0, 1);
        fade.setDuration(350);
        fade.addUpdateListener(a -> {
            if (words.getText() != text) return;
            float f = (float) a.getAnimatedValue();
            paint(text, spans, 0, before, (int) mix.evaluate(f, Ui.ACCENT, SOFT));
            paint(text, spans, 1, current, (int) mix.evaluate(f, SOFT, Ui.ACCENT));
        });
        fade.start();
        if (current >= 0) words.post(() -> {
            if (words.getLayout() != null && words.getText() == text) scroll.smoothScrollTo(0,
                    words.getLayout().getLineTop(words.getLayout().getLineForOffset(startOf(current))) - scroll.getHeight() / 3);
        });
    }

    private int startOf(int row) {
        int at = 0;
        for (int i = 0; i < row && lyrics != null; i++) at += lyrics.lines.get(i).text.length() + 1;
        return at;
    }

    private void paint(Spannable text, ForegroundColorSpan[] spans, int slot, int row, int color) {
        if (row < 0 || lyrics == null || row >= lyrics.lines.size()) return;
        if (spans[slot] != null) text.removeSpan(spans[slot]);
        spans[slot] = new ForegroundColorSpan(color);
        int from = startOf(row);
        text.setSpan(spans[slot], from, from + lyrics.lines.get(row).text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
    }
}
