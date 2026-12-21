package fr.nopuna.lumen;

import android.app.Activity;
import android.os.Bundle;

import com.google.android.play.core.review.ReviewInfo;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * #1369: the web game asks Google Play for its own review card
 * (intent://review#Intent;scheme=lumen-app;package=…;end), once the player closes a
 * result screen and the local rule allows it (see src/ui/store-review.js). This
 * transparent activity requests the card and closes as soon as Play is done, whether
 * a card was shown or not: Play alone decides (quota, device, network) and never says
 * whether a review was written. Back to the game underneath, unchanged; no reload, no
 * Store opened, nothing carried from the page.
 */
public final class ReviewActivity extends Activity {
    private boolean closing;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) {
            close();
            return;
        }
        ReviewManager manager;
        try {
            manager = ReviewManagerFactory.create(this);
        } catch (RuntimeException error) {
            close();
            return;
        }
        manager.requestReviewFlow().addOnCompleteListener(request -> {
            if (isFinishing() || isDestroyed() || !request.isSuccessful()) {
                close();
                return;
            }
            ReviewInfo info = request.getResult();
            try {
                manager.launchReviewFlow(this, info).addOnCompleteListener(done -> close());
            } catch (RuntimeException error) {
                close();
            }
        });
    }

    private void close() {
        if (closing) return;
        closing = true;
        finish();
    }
}
