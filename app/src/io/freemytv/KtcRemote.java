package io.freemytv;

/** The gear of the JVC made by KTC (device elliniko, Google TV 14; remote RM-C3293). Other KTC TVs stay as they were. */
final class KtcRemote {
    private KtcRemote() {}

    static boolean supported(String manufacturer, String device, int sdk) {
        return sdk == 34 && "KTC".equalsIgnoreCase(manufacturer) && "elliniko".equals(device);
    }

    static boolean settings(int key) {
        // FOCUS is what the remote sends (HID usage 0x0c009f). MediaTek's tv.agent answers it by sending NOTIFICATION,
        // Google TV's dashboard, which only launcherx opens and Free My TV mode turns off.
        return key == 80 || key == 83;
    }
}
