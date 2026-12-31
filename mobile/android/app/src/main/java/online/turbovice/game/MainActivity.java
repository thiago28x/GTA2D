package online.turbovice.game;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final long BACK_EXIT_WINDOW_MS = 2000L;
    private static final String WAIFU_CHANNEL_ID = "turbovice_waifu";

    private boolean inGameMode = false;
    private long lastBackPressMs = 0L;
    private String pendingWaifuNpc = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        ensureWaifuNotificationChannel();
        captureWaifuNotificationIntent(getIntent());

        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.addJavascriptInterface(new TurboViceNativeBridge(), "TurboViceNative");
            webView.setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public void onPageStarted(WebView view, String url, Bitmap favicon) {
                    super.onPageStarted(view, url, favicon);
                    syncModeFromUrl(url);
                }

                @Override
                public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                    super.doUpdateVisitedHistory(view, url, isReload);
                    syncModeFromUrl(url);
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri uri = request != null ? request.getUrl() : null;
                    if (request != null && request.isForMainFrame() && uri != null) {
                        if (isBlockedStoreUri(uri)) {
                            return true;
                        }
                        if (isExternalHttpUri(uri)) {
                            openExternalUri(uri);
                            return true;
                        }
                    }
                    return super.shouldOverrideUrlLoading(view, request);
                }
            });
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleHardwareBack();
            }
        });

        applyGameMode(false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String npc = captureWaifuNotificationIntent(intent);
        if (npc != null && getBridge() != null && getBridge().getWebView() != null) {
            String js = "window.dispatchEvent(new CustomEvent('turbovice:waifu-open', { detail: { npc: "
                    + JSONObject.quote(npc) + " } }));";
            getBridge().getWebView().evaluateJavascript(js, null);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && inGameMode) {
            applyImmersiveBars(true);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        dispatchAppState(false);
    }

    @Override
    public void onResume() {
        super.onResume();
        if (inGameMode) {
            applyImmersiveBars(true);
        }
        dispatchAppState(true);
    }

    private void syncModeFromUrl(String url) {
        if (url == null) return;
        Uri uri = Uri.parse(url);
        String path = uri.getPath();
        boolean isGame = path != null && (path.endsWith("/game.html") || path.equals("game.html"));
        runOnUiThread(() -> applyGameMode(isGame));
    }

    private void applyGameMode(boolean gameMode) {
        inGameMode = gameMode;
        if (gameMode) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            applyImmersiveBars(true);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            applyImmersiveBars(false);
        }
    }

    private void applyImmersiveBars(boolean hide) {
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller == null) return;
        if (hide) {
            controller.setSystemBarsBehavior(
                    WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars());
        }
    }

    private void dispatchAppState(boolean active) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        String js = "window.dispatchEvent(new CustomEvent('turbovice:app-state', { detail: { isActive: "
                + (active ? "true" : "false") + " } }));";
        getBridge().getWebView().evaluateJavascript(js, null);
    }

    private void handleHardwareBack() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
            finish();
            return;
        }
        String checkJs = "(function(){var e=new CustomEvent('turbovice:back',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()";
        webView.evaluateJavascript(checkJs, value -> {
            if ("true".equals(value)) {
                return;
            }
            if (!inGameMode && webView.canGoBack()) {
                webView.goBack();
                return;
            }
            long now = System.currentTimeMillis();
            if (now - lastBackPressMs <= BACK_EXIT_WINDOW_MS) {
                finish();
            } else {
                lastBackPressMs = now;
                Toast.makeText(MainActivity.this, "Press back again to exit", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private boolean isBlockedStoreUri(Uri uri) {
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        String path = uri.getPath() != null ? uri.getPath().toLowerCase() : "";
        if (host.equals("checkout.stripe.com") || host.equals("billing.stripe.com")) return true;
        return path.endsWith("/showroom.html") || path.equals("showroom.html")
                || path.endsWith("/payments.html") || path.equals("payments.html");
    }

    private boolean isExternalHttpUri(Uri uri) {
        String scheme = uri.getScheme();
        if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) return false;
        String host = uri.getHost();
        if (host == null) return false;
        String lower = host.toLowerCase();
        return !(lower.equals("localhost")
                || lower.equals("127.0.0.1")
                || lower.equals("turbovice.online")
                || lower.endsWith(".turbovice.online"));
    }

    private void openExternalUri(Uri uri) {
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                startActivity(intent);
            } catch (Exception ignored) {
            }
        });
    }

    private void ensureWaifuNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                WAIFU_CHANNEL_ID,
                "Companion Messages",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Optional companion message notifications");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
    }

    private String captureWaifuNotificationIntent(Intent intent) {
        if (intent == null) return null;
        String npc = intent.getStringExtra("npc");
        String type = intent.getStringExtra("type");
        if (npc == null || npc.isEmpty() || npc.length() > 240) return null;
        if (!"turbovice-waifu-open".equals(type) && !intent.hasExtra("google.message_id")) return null;
        pendingWaifuNpc = npc;
        return npc;
    }

    private final class TurboViceNativeBridge {
        @JavascriptInterface
        public void setGameMode(boolean gameMode) {
            runOnUiThread(() -> applyGameMode(gameMode));
        }

        @JavascriptInterface
        public String consumePendingWaifuNpc() {
            String npc = pendingWaifuNpc;
            pendingWaifuNpc = null;
            return npc;
        }

        @JavascriptInterface
        public void openExternalUrl(String url) {
            if (url == null || url.trim().isEmpty()) return;
            Uri uri = Uri.parse(url.trim());
            String scheme = uri.getScheme();
            if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) return;
            openExternalUri(uri);
        }
    }
}
