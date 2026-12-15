package com.lessonguruodisha.app;

/** Version info (from the Gradle build). */
public final class BuildInfo {
    public static final String VERSION_NAME = BuildConfig.VERSION_NAME;
    public static final int VERSION_CODE = BuildConfig.VERSION_CODE;
    /** Direct version (outside Play): purchases with Razorpay/UPI inside the app. */
    public static final boolean DIRECT = false;

    private BuildInfo() {
    }
}
