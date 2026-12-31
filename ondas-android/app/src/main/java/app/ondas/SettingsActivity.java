package app.ondas;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Configuración: el ecualizador, y adelantar o atrasar la letra de todas las canciones. */
public class SettingsActivity extends Activity {
    private static final int STEP = 250;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView value, now;
    private Track shown;
    private Lyrics lyrics;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            refresh();
            handler.postDelayed(this, 200);
        }
    };

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("player", MODE_PRIVATE); }

    /** En milisegundos; positivo = la letra sale antes. */
    static int offset(Context c) { return prefs(c).getInt("offset", 0); }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);
        TextView name = Ui.bold(Ui.text(this, 20, Ui.ACCENT));
        name.setText("Configuración");
        root.addView(name);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        Button eq = Ui.withIcon(Ui.button(this, "Ecualizador", v -> startActivity(new Intent(this, EqualizerActivity.class))), R.drawable.ic_eq);
        eq.setBackground(Ui.focusable(this, Ui.PANEL));
        LinearLayout.LayoutParams above = new LinearLayout.LayoutParams(-2, -2);
        above.topMargin = Ui.dp(this, 20);
        box.addView(eq, above);
        TextView title = Ui.bold(Ui.text(this, 20, Ui.TEXT));
        title.setText("Sincronizar la letra");
        title.setPadding(0, Ui.dp(this, 24), 0, Ui.dp(this, 8));
        title.setGravity(Gravity.CENTER);
        box.addView(title);
        TextView help = Ui.text(this, 15, Ui.DIM);
        help.setGravity(Gravity.CENTER);
        help.setText("Si la letra sale tarde, adelántala. Si sale antes de que la canten, atrásala. Vale para todas las canciones.");
        box.addView(help);

        value = Ui.bold(Ui.text(this, 22, Ui.ACCENT));
        value.setPadding(0, Ui.dp(this, 20), 0, Ui.dp(this, 12));
        value.setGravity(Gravity.CENTER);
        box.addView(value);
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        Button sooner = button("Adelantar", STEP);
        row.addView(button("Atrasar", -STEP));
        row.addView(button("Cero", 0));
        row.addView(sooner);
        box.addView(row);

        now = Ui.text(this, 22, Ui.ACCENT);
        now.setGravity(Gravity.CENTER);
        now.setPadding(0, Ui.dp(this, 28), 0, 0);
        box.addView(now);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(box);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        showValue();
        eq.requestFocus();
    }

    /** Un cambio de 0 vuelve al punto de partida. */
    private Button button(String label, int change) {
        Button b = Ui.button(this, label, v -> {
            int ms = change == 0 ? 0 : Math.max(-30000, Math.min(30000, offset(this) + change));
            prefs(this).edit().putInt("offset", ms).apply();
            showValue();
            refresh();
        });
        b.setBackground(Ui.focusable(this, Ui.PANEL));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
        p.setMargins(Ui.dp(this, 4), 0, Ui.dp(this, 4), 0);
        b.setLayoutParams(p);
        return b;
    }

    private void showValue() {
        int ms = offset(this);
        String seconds = String.valueOf(Math.abs(ms) / 1000f).replace('.', ',') + " s";
        value.setText(ms == 0 ? "Sin ajuste" : (ms > 0 ? "Adelantada " : "Atrasada ") + seconds);
    }

    /** Muestra la línea que va sonando, para ajustar de oído. */
    private void refresh() {
        Track t = PlayerService.track();
        if (t != shown) {
            shown = t;
            lyrics = null;
            if (t != null) new Thread(() -> {
                String raw = NowPlayingActivity.read(this, t);
                Lyrics found = raw == null || raw.trim().isEmpty() ? null : Lyrics.parse(raw);
                runOnUiThread(() -> { if (shown == t) lyrics = found; });
            }).start();
        }
        if (lyrics == null || !lyrics.synced) {
            now.setText("Pon una canción con letra y vuelve aquí: verás la línea que va sonando.");
            return;
        }
        PlayerService s = PlayerService.current;
        int i = lyrics.indexAt((s == null ? 0 : s.position()) + offset(this));
        now.setText(i < 0 ? "" : lyrics.lines.get(i).text);
    }

    @Override protected void onResume() { super.onResume(); tick.run(); }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(tick); }
}
