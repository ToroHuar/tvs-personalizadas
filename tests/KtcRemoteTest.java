package io.freemytv;

public final class KtcRemoteTest {
    private static int assertions;
    private static void check(boolean value, String message) {
        assertions++;
        if (!value) throw new AssertionError(message);
    }

    public static void main(String[] args) {
        check(KtcRemote.supported("KTC", "elliniko", 34), "verified TV");
        check(!KtcRemote.supported("KTC", "another", 34), "other KTC TVs untouched");
        check(!KtcRemote.supported("TCL", "elliniko", 34), "other maker untouched");
        check(!KtcRemote.supported("KTC", "elliniko", 30), "other firmware untouched");
        check(KtcRemote.settings(80), "the gear, as the remote sends it");
        check(KtcRemote.settings(83), "the gear, as tv.agent sends it on");
        for (int key : new int[] {3, 4, 19, 20, 21, 22, 23, 24, 25, 26, 164, 176, 178, 190, 191, 195, 231}) {
            check(!KtcRemote.settings(key), "unrelated key stays native: " + key);
        }
        System.out.println("KtcRemote: " + assertions + " assertions passed");
    }
}
