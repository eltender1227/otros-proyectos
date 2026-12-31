package app.ondas;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.content.res.ColorStateList;
import android.widget.CheckBox;
import android.widget.ScrollView;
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
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Muestra la dirección y el código que hay que escribir en la tele. */
public class ShareActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView info, hint;
    private LinearLayout folders, guests;
    private String drawn = "";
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
        guests = new LinearLayout(this);
        guests.setOrientation(LinearLayout.VERTICAL);
        folders = new LinearLayout(this);
        folders.setOrientation(LinearLayout.VERTICAL);
        ScrollView scroll = new ScrollView(this);
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(guests);
        page.addView(hint);
        page.addView(folders);
        scroll.addView(page);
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
        guests();
        String ip = address();
        info.setText(!on ? "Pasa tu música a la tele\npor el Wi-Fi de casa.\n"
                : ip == null ? "Conéctate a un Wi-Fi.\n"
                : "En la tele o la computadora,\nabre Sonara → Del celular\n\nDirección\n" + ip + "\n\nCódigo\n" + ShareService.code + "\n");
    }

    /** Quién está oyendo la música de este celular, con su botón para sacarlo. */
    private void guests() {
        ShareServer server = ShareService.live;
        List<ShareServer.Guest> now = server == null ? Collections.<ShareServer.Guest>emptyList() : server.guests();
        StringBuilder key = new StringBuilder(server == null ? "no" : "si");
        for (ShareServer.Guest g : now) key.append('|').append(g.address).append(g.name).append(g.expelled);
        if (key.toString().equals(drawn)) return; // sin cambios: no se toca lo que la persona esté por pulsar
        drawn = key.toString();
        guests.removeAllViews();
        if (server == null) return;
        TextView title = Ui.bold(Ui.text(this, 18, Ui.ACCENT));
        title.setText("Conectados a tu celular");
        title.setPadding(0, Ui.dp(this, 16), 0, Ui.dp(this, 6));
        guests.addView(title);
        if (now.isEmpty()) {
            TextView none = Ui.text(this, 15, Ui.DIM);
            none.setText("Todavía no hay nadie.");
            guests.addView(none);
        }
        for (ShareServer.Guest g : now) {
            LinearLayout row = new LinearLayout(this);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setBackground(Ui.box(this, Ui.PANEL, 0));
            row.setPadding(Ui.dp(this, 14), Ui.dp(this, 8), Ui.dp(this, 6), Ui.dp(this, 8));
            LinearLayout who = new LinearLayout(this);
            who.setOrientation(LinearLayout.VERTICAL);
            String called = g.name.isEmpty() ? "Dispositivo" : g.name;
            TextView name = Ui.oneLine(this, 17, g.expelled ? Ui.DIM : Ui.TEXT), about = Ui.oneLine(this, 14, Ui.DIM);
            name.setText(called);
            about.setText(g.expelled ? "Expulsado · " + g.address : g.address);
            who.addView(name);
            who.addView(about);
            row.addView(who, new LinearLayout.LayoutParams(0, -2, 1));
            Button act = Ui.button(this, g.expelled ? "Dejar entrar" : "Expulsar", v -> {
                if (g.expelled) server.admit(g.address); else server.expel(g.address);
                refresh();
            });
            act.setTextSize(16);
            act.setTextColor(g.expelled ? Ui.ACCENT : 0xFFFF7A6B);
            act.setContentDescription((g.expelled ? "Dejar entrar a " : "Expulsar a ") + called + " " + g.address);
            row.addView(act);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
            p.bottomMargin = Ui.dp(this, 8);
            guests.addView(row, p);
        }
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
