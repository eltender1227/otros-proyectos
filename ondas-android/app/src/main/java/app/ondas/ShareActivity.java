package app.ondas;

import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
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

/** Muestra la dirección y el código que hay que escribir en la tele. */
public class ShareActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView info;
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
        setContentView(root);
    }

    @Override protected void onResume() { super.onResume(); tick.run(); }
    @Override protected void onPause() { super.onPause(); handler.removeCallbacks(tick); }

    private void refresh() {
        boolean on = ShareService.code != null;
        toggle.setText(on ? "Dejar de compartir" : "Compartir mi música");
        String ip = address();
        info.setText(!on ? "Pasa tu música a la tele\npor el Wi-Fi de casa.\n"
                : ip == null ? "Conéctate a un Wi-Fi.\n"
                : "En la tele, abre Sonara → Del celular\n\nDirección\n" + ip + "\n\nCódigo\n" + ShareService.code + "\n");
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
