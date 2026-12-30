package app.ondas;

import android.Manifest;
import android.app.Activity;
import android.content.ContentUris;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.GridView;
import android.widget.HorizontalScrollView;
import android.widget.Toast;
import android.os.Bundle;
import android.provider.MediaStore;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private final List<Track> items = new ArrayList<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean videos, playlist;
    private GridView grid;
    private TextView empty, nowTitle, nowArtist;
    private Button musicTab, videoTab, listTab;
    private ImageButton play;
    private LinearLayout mini;
    private Ui.Art nowArt;
    private Track shown;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            refreshMini();
            handler.postDelayed(this, 500);
        }
    };

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = Ui.column(this);

        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        TextView logo = Ui.bold(Ui.text(this, 20, Ui.ACCENT));
        logo.setText(R.string.app_name);
        Ui.withIcon(logo, R.drawable.ic_logo);
        logo.setPadding(0, 0, Ui.dp(this, 16), 0);
        header.addView(logo);
        musicTab = Ui.button(this, "Música", v -> { playlist = false; show(false); });
        videoTab = Ui.button(this, "Videos", v -> { playlist = false; show(true); });
        listTab = Ui.withIcon(Ui.button(this, "Playlist", v -> { playlist = true; show(false); }), R.drawable.ic_list);
        Ui.withIcon(musicTab, R.drawable.ic_note);
        Ui.withIcon(videoTab, R.drawable.ic_video);
        header.addView(musicTab);
        header.addView(videoTab);
        header.addView(listTab);
        // compartir hacia la tele solo tiene sentido desde el celular
        if (!Ui.tv(this)) header.addView(Ui.withIcon(Ui.button(this, "A la tele", v -> startActivity(new Intent(this, ShareActivity.class))), R.drawable.ic_phone));
        HorizontalScrollView tabs = new HorizontalScrollView(this);
        tabs.addView(header);
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(tabs, new LinearLayout.LayoutParams(0, -2, 1));
        // fuera de lo que se desliza, para que siempre esté a la vista
        top.addView(Ui.iconButton(this, R.drawable.ic_settings, "Configuración",
                v -> startActivity(new Intent(this, SettingsActivity.class))));
        root.addView(top);

        empty = Ui.text(this, 16, Ui.DIM);
        empty.setPadding(0, Ui.dp(this, 24), 0, 0);
        root.addView(empty);

        grid = new GridView(this);
        grid.setNumColumns(GridView.AUTO_FIT);
        grid.setColumnWidth(Ui.dp(this, Ui.tv(this) ? 170 : 150));
        grid.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
        grid.setVerticalSpacing(Ui.dp(this, 8));
        grid.setSelector(Ui.focusable(this, Color.TRANSPARENT));
        grid.setDrawSelectorOnTop(true);
        grid.setPadding(0, Ui.dp(this, 12), 0, Ui.dp(this, 12));
        grid.setClipToPadding(false);
        grid.setOnItemClickListener((parent, view, position, id) -> open(position));
        grid.setOnItemLongClickListener((parent, view, position, id) -> {
            if (videos) return false;
            boolean added = Playlist.toggle(this, items.get(position));
            Toast.makeText(this, added ? "Añadida a la playlist" : "Quitada de la playlist", Toast.LENGTH_SHORT).show();
            if (playlist) show(false);
            return true;
        });
        root.addView(grid, new LinearLayout.LayoutParams(-1, 0, 1));

        mini = new LinearLayout(this);
        mini.setGravity(Gravity.CENTER_VERTICAL);
        mini.setBackground(Ui.box(this, Ui.PANEL, 0));
        int pad = Ui.dp(this, 8);
        mini.setPadding(pad, pad, pad, pad);
        LinearLayout song = new LinearLayout(this);
        song.setGravity(Gravity.CENTER_VERTICAL);
        song.setFocusable(true);
        song.setBackground(Ui.focusable(this, Color.TRANSPARENT));
        song.setOnClickListener(v -> startActivity(new Intent(this, NowPlayingActivity.class)));
        nowArt = new Ui.Art(this, 18);
        song.addView(nowArt, new LinearLayout.LayoutParams(Ui.dp(this, 48), Ui.dp(this, 48)));
        LinearLayout names = new LinearLayout(this);
        names.setOrientation(LinearLayout.VERTICAL);
        names.setPadding(Ui.dp(this, 10), 0, 0, 0);
        nowTitle = Ui.bold(Ui.oneLine(this, 15, Ui.TEXT));
        nowArtist = Ui.oneLine(this, 13, Ui.DIM);
        names.addView(nowTitle);
        names.addView(nowArtist);
        song.addView(names, new LinearLayout.LayoutParams(0, -2, 1));
        mini.addView(song, new LinearLayout.LayoutParams(0, -2, 1));
        mini.addView(Ui.iconButton(this, R.drawable.ic_prev, "Anterior", v -> { if (PlayerService.current != null) PlayerService.current.skip(-1); }));
        play = Ui.iconButton(this, R.drawable.ic_play, "Reproducir o pausar", v -> { if (PlayerService.current != null) PlayerService.current.toggle(); });
        mini.addView(play);
        mini.addView(Ui.iconButton(this, R.drawable.ic_next, "Siguiente", v -> { if (PlayerService.current != null) PlayerService.current.skip(1); }));
        root.addView(mini, new LinearLayout.LayoutParams(-1, -2));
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
        tick.run();
    }

    @Override protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    private void refreshMini() {
        Track t = PlayerService.track();
        PlayerService s = PlayerService.current;
        mini.setVisibility(s == null || t == null ? View.GONE : View.VISIBLE);
        if (s == null || t == null) return;
        play.setImageResource(s.isPlaying() ? R.drawable.ic_pause : R.drawable.ic_play);
        if (t == shown) return;
        shown = t;
        nowArt.show(t);
        nowTitle.setText(t.title);
        nowArtist.setText(t.artist);
    }

    private void show(boolean wantVideos) {
        videos = wantVideos;
        List<Track> found = new ArrayList<>();
        Uri base = videos ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] cols = videos ? new String[] {"_id", "title", "_data"} : new String[] {"_id", "title", "_data", "artist"};
        try (Cursor c = getContentResolver().query(base, cols, videos ? null : "is_music != 0", null,
                "title COLLATE NOCASE")) {
            while (c != null && c.moveToNext())
                found.add(new Track(ContentUris.withAppendedId(base, c.getLong(0)), c.getString(1) == null ? "" : c.getString(1),
                        videos ? null : c.getString(3), c.getString(2), videos));
        } catch (SecurityException e) {
            found.clear();
        }
        if (playlist) {
            List<Track> mine = new ArrayList<>();
            for (String uri : Playlist.songs(this))
                for (Track t : found) if (t.uri.toString().equals(uri)) mine.add(t);
            found = mine;
        }
        display(found);
    }

    void display(List<Track> found) {
        items.clear();
        items.addAll(found);
        musicTab.setBackground(Ui.focusable(this, videos || playlist ? Color.TRANSPARENT : Ui.PANEL));
        videoTab.setBackground(Ui.focusable(this, videos ? Ui.PANEL : Color.TRANSPARENT));
        listTab.setBackground(Ui.focusable(this, playlist ? Ui.PANEL : Color.TRANSPARENT));
        empty.setText(!items.isEmpty() ? "" : playlist
                ? "Tu playlist está vacía. Mantén presionada una canción para añadirla."
                : "No hay " + (videos ? "videos" : "música") + " o falta el permiso para leer archivos.");
        empty.setVisibility(items.isEmpty() ? View.VISIBLE : View.GONE);
        grid.setAdapter(new ArrayAdapter<Track>(this, 0, items) {
            @Override public View getView(int position, View old, ViewGroup parent) {
                LinearLayout card = (LinearLayout) old;
                if (card == null) {
                    card = new LinearLayout(MainActivity.this);
                    card.setOrientation(LinearLayout.VERTICAL);
                    int p = Ui.dp(MainActivity.this, 8);
                    card.setPadding(p, p, p, p);
                    card.addView(new Ui.Art(MainActivity.this, 40), new LinearLayout.LayoutParams(-1, -2));
                    card.addView(Ui.bold(Ui.oneLine(MainActivity.this, 15, Ui.TEXT)));
                    card.addView(Ui.oneLine(MainActivity.this, 13, Ui.DIM));
                }
                Track t = getItem(position);
                ((Ui.Art) card.getChildAt(0)).show(t);
                ((TextView) card.getChildAt(1)).setText(t.title);
                ((TextView) card.getChildAt(2)).setText(t.video ? "Video" : t.artist);
                return card;
            }
        });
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
