package com.lessonguruodisha.app;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Google Play Billing for the Play Store version.
 * Each Premium plan is a one-time product whose ID is the website plan id.
 * Results go to the page as a "lgbilling" event; the page asks our server to
 * confirm the purchase with Google, then calls consume() so it can be bought again.
 */
final class PlayBilling {
    static final boolean AVAILABLE = true;

    private final MainActivity a;
    private final BillingClient client;
    private final Map<String, ProductDetails> details = new HashMap<>();

    PlayBilling(MainActivity a) {
        this.a = a;
        client = BillingClient.newBuilder(a)
                .setListener((result, purchases) -> {
                    int code = result.getResponseCode();
                    if (code == BillingClient.BillingResponseCode.OK && purchases != null) {
                        for (Purchase p : purchases) send(purchaseEvent("purchase", p));
                    } else if (code == BillingClient.BillingResponseCode.USER_CANCELED) {
                        send(event("cancelled"));
                    } else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                        restore();
                    } else {
                        send(error(result));
                    }
                })
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
    }

    private void whenReady(Runnable r) {
        if (client.isReady()) {
            r.run();
            return;
        }
        client.startConnection(new BillingClientStateListener() {
            @Override
            public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) r.run();
                else send(error(result));
            }

            @Override
            public void onBillingServiceDisconnected() {
            }
        });
    }

    /** ids: JSON array of product ids. Sends {type:'products', products:[{id,title,price,micros,currency}]} */
    void products(String idsJson) {
        whenReady(() -> {
            List<QueryProductDetailsParams.Product> list = new ArrayList<>();
            try {
                JSONArray ids = new JSONArray(idsJson);
                for (int i = 0; i < ids.length(); i++) {
                    list.add(QueryProductDetailsParams.Product.newBuilder()
                            .setProductId(ids.getString(i))
                            .setProductType(BillingClient.ProductType.INAPP).build());
                }
            } catch (Exception e) {
                return;
            }
            if (list.isEmpty()) return;
            client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(),
                    (result, res) -> {
                        JSONArray out = new JSONArray();
                        for (ProductDetails d : res.getProductDetailsList()) {
                            ProductDetails.OneTimePurchaseOfferDetails o = d.getOneTimePurchaseOfferDetails();
                            if (o == null) continue;
                            synchronized (details) {
                                details.put(d.getProductId(), d);
                            }
                            try {
                                out.put(new JSONObject().put("id", d.getProductId()).put("title", d.getName())
                                        .put("price", o.getFormattedPrice()).put("micros", o.getPriceAmountMicros())
                                        .put("currency", o.getPriceCurrencyCode()));
                            } catch (Exception ignored) {
                            }
                        }
                        try {
                            send(new JSONObject().put("type", "products").put("products", out));
                        } catch (Exception ignored) {
                        }
                    });
        });
    }

    void buy(String productId, String accountTag) {
        ProductDetails d;
        synchronized (details) {
            d = details.get(productId);
        }
        if (d == null) {
            send(event("error").putOpt2("message", "This plan is not available right now."));
            return;
        }
        final ProductDetails pd = d;
        whenReady(() -> a.runOnUiThread(() -> {
            List<BillingFlowParams.ProductDetailsParams> items = new ArrayList<>();
            items.add(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd).build());
            BillingFlowParams.Builder b = BillingFlowParams.newBuilder().setProductDetailsParamsList(items);
            if (accountTag != null && !accountTag.isEmpty()) b.setObfuscatedAccountId(accountTag);
            BillingResult r = client.launchBillingFlow(a, b.build());
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) send(error(r));
        }));
    }

    /** Purchases paid but not yet confirmed by our server (app closed mid-way, pending UPI...). */
    void restore() {
        whenReady(() -> client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, purchases) -> {
                    for (Purchase p : purchases) send(purchaseEvent("restore", p));
                }));
    }

    void consume(String token) {
        whenReady(() -> client.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(token).build(),
                (result, t) -> {
                }));
    }

    // ---- page events ----
    private static final class Ev extends JSONObject {
        Ev putOpt2(String k, Object v) {
            try {
                put(k, v);
            } catch (Exception ignored) {
            }
            return this;
        }
    }

    private static Ev event(String type) {
        return new Ev().putOpt2("type", type);
    }

    private static Ev error(BillingResult r) {
        return event("error").putOpt2("code", r.getResponseCode()).putOpt2("message", r.getDebugMessage());
    }

    private static Ev purchaseEvent(String type, Purchase p) {
        String state = p.getPurchaseState() == Purchase.PurchaseState.PURCHASED ? "purchased"
                : p.getPurchaseState() == Purchase.PurchaseState.PENDING ? "pending" : "unknown";
        return event(type).putOpt2("state", state).putOpt2("productId", p.getProducts().isEmpty() ? "" : p.getProducts().get(0))
                .putOpt2("purchaseToken", p.getPurchaseToken()).putOpt2("orderId", p.getOrderId());
    }

    private void send(JSONObject ev) {
        final String js = "window.dispatchEvent(new CustomEvent('lgbilling',{detail:" + ev + "}))";
        a.runOnUiThread(() -> {
            if (a.web != null) a.web.evaluateJavascript(js, null);
        });
    }
}
