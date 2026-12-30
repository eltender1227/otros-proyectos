package app.ondas;

import android.Manifest;
import android.app.Activity;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private final List<Track> items = new ArrayList<>();
    private boolean videos;
    private ListView list;
    private TextView empty;
    private Button now;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);
        LinearLayout tabs = new LinearLayout(this);
        tabs.addView(Ui.button(this, "Música", v -> show(false)));
        tabs.addView(Ui.button(this, "Videos", v -> show(true)));
        root.addView(tabs);
        empty = Ui.text(this, 16, Ui.DIM);
        root.addView(empty);
        list = new ListView(this);
        list.setOnItemClickListener((parent, view, position, id) -> open(position));
        root.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));
        now = Ui.button(this, "Ahora suena", v -> startActivity(new Intent(this, NowPlayingActivity.class)));
        root.addView(now, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);

        List<String> missing = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 23) for (String p : permissions())
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) missing.add(p);
        if (!missing.isEmpty()) requestPermissions(missing.toArray(new String[0]), 1);
    }

    private String[] permissions() {
        return Build.VERSION.SDK_INT >= 33
                ? new String[] {Manifest.permission.READ_MEDIA_AUDIO, Manifest.permission.READ_MEDIA_VIDEO,
                        Manifest.permission.POST_NOTIFICATIONS}
                : new String[] {Manifest.permission.READ_EXTERNAL_STORAGE};
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] results) { show(videos); }

    @Override protected void onResume() {
        super.onResume();
        show(videos);
        now.setVisibility(PlayerService.current == null ? Button.GONE : Button.VISIBLE);
    }

    private void show(boolean wantVideos) {
        videos = wantVideos;
        items.clear();
        Uri base = videos ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] cols = videos ? new String[] {"_id", "title", "_data"} : new String[] {"_id", "title", "_data", "artist"};
        try (Cursor c = getContentResolver().query(base, cols, videos ? null : "is_music != 0", null,
                "title COLLATE NOCASE")) {
            while (c != null && c.moveToNext())
                items.add(new Track(ContentUris.withAppendedId(base, c.getLong(0)), c.getString(1),
                        videos ? null : c.getString(3), c.getString(2)));
        } catch (SecurityException e) {
            items.clear();
        }
        empty.setText(items.isEmpty()
                ? "No hay " + (videos ? "videos" : "música") + " o falta el permiso para leer archivos." : "");
        list.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, items));
    }

    private void open(int position) {
        if (videos) {
            if (PlayerService.current != null) PlayerService.current.pause();
            startActivity(new Intent(this, VideoActivity.class).setData(items.get(position).uri));
            return;
        }
        PlayerService.queue = new ArrayList<>(items);
        PlayerService.index = position;
        Intent service = new Intent(this, PlayerService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(service); else startService(service);
        startActivity(new Intent(this, NowPlayingActivity.class));
    }
}
