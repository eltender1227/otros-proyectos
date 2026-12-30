package app.ondas;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.content.res.ColorStateList;
import android.widget.CheckBox;
import android.widget.ScrollView;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Muestra la dirección y el código que hay que escribir en la tele. */
public class ShareActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView info, hint;
    private LinearLayout folders;
    private final Set<String> chosen = new HashSet<>();
    private Button toggle;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            refresh();
            handler.postDelayed(this, 500);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);
        root.setGravity(Gravity.CENTER);
        info = Ui.text(this, 22, Ui.TEXT);
        info.setGravity(Gravity.CENTER);
        root.addView(info);
        toggle = Ui.button(this, "", v -> {
            Intent service = new Intent(this, ShareService.class);
            if (ShareService.code != null) stopService(service);
            else if (Build.VERSION.SDK_INT >= 26) startForegroundService(service);
            else startService(service);
        });
        toggle.setBackground(Ui.focusable(this, Ui.PANEL));
        root.addView(toggle, new LinearLayout.LayoutParams(-2, -2));

        hint = Ui.text(this, 15, Ui.DIM);
        hint.setPadding(0, Ui.dp(this, 16), 0, Ui.dp(this, 8));
        root.addView(hint);
        folders = new LinearLayout(this);
        folders.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(folders);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
    }

    @Override protected void onResume() {
        super.onResume();
        list();
        tick.run();
    }

    private void list() {
        Map<String, Integer> found = Folders.withMusic(this);
        chosen.clear();
        chosen.addAll(Folders.chosen(this));
        chosen.retainAll(found.keySet());
        folders.removeAllViews();
        for (Map.Entry<String, Integer> e : found.entrySet()) {
            String path = e.getKey();
            CheckBox box = new CheckBox(this);
            box.setText(path.replaceFirst("^/storage/emulated/0/", "") + "  (" + e.getValue() + ")");
            box.setTextSize(17);
            box.setTextColor(Ui.TEXT);
            box.setButtonTintList(ColorStateList.valueOf(Ui.ACCENT));
            box.setBackground(Ui.focusable(this, Ui.BG));
            box.setMinHeight(Ui.dp(this, 48));
            box.setChecked(chosen.contains(path));
            box.setOnCheckedChangeListener((view, on) -> {
                if (on) chosen.add(path); else chosen.remove(path);
                Folders.save(this, chosen);
                refresh();
            });
            folders.addView(box, new LinearLayout.LayoutParams(-1, -2));
        }
    }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(tick); }

    private void refresh() {
        boolean on = ShareService.code != null;
        toggle.setText(on ? "Dejar de compartir" : "Compartir mi música");
        // sin carpetas marcadas no hay nada que compartir
        toggle.setEnabled(on || !chosen.isEmpty());
        toggle.setAlpha(toggle.isEnabled() ? 1f : 0.4f);
        hint.setText(on ? "La tele solo ve las carpetas marcadas. Para cambiarlas, deja de compartir."
                : folders.getChildCount() == 0 ? "No encontré carpetas con música."
                : "Marca las carpetas que la tele puede ver:");
        for (int i = 0; i < folders.getChildCount(); i++) folders.getChildAt(i).setEnabled(!on);
        String ip = address();
        info.setText(!on ? "Pasa tu música a la tele\npor el Wi-Fi de casa.\n"
                : ip == null ? "Conéctate a un Wi-Fi.\n"
                : "En la tele o la computadora,\nabre Sonara → Del celular\n\nDirección\n" + ip + "\n\nCódigo\n" + ShareService.code + "\n");
    }

    private static String address() {
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.getName().startsWith("wlan") && !n.getName().startsWith("eth")
                        && !n.getName().startsWith("ap")) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses()))
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
            }
        } catch (SocketException ignored) { }
        return null;
    }
}
