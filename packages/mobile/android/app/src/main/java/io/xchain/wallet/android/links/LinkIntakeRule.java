package io.xchain.wallet.android.links;

public final class LinkIntakeRule {
    // PartyWallet fork seam: Accept verified links only from PartyWallet hosts.
    public static final String HOST_WEB = "partywallet.io";
    public static final String PATH_PREFIX_WEB = "/wallet/link/";
    public static final String HOST_WALLET = "wallet.partywallet.io";
    public static final String PATH_PREFIX_WALLET = "/link/";

    private LinkIntakeRule() {
    }

    public static boolean accepts(
            String scheme,
            String host,
            String encodedPath,
            int urlLength,
            int maxLength) {
        if (maxLength < 1) {
            throw new IllegalArgumentException("maxLength must be positive");
        }
        if (urlLength < 1 || urlLength > maxLength) {
            return false;
        }
        // PartyWallet fork seam: Accept only PartyWallet aliases and its two payment schemes.
        if (acceptsCustomScheme(scheme)) {
            return true;
        }
        if (!"https".equalsIgnoreCase(scheme) || encodedPath == null) {
            return false;
        }
        if (HOST_WEB.equalsIgnoreCase(host)) {
            return encodedPath.startsWith(PATH_PREFIX_WEB);
        }
        if (HOST_WALLET.equalsIgnoreCase(host)) {
            return encodedPath.startsWith(PATH_PREFIX_WALLET);
        }
        return false;
    }

    public static boolean acceptsCustomScheme(String scheme) {
        return "partywallet".equalsIgnoreCase(scheme)
                || "counterparty".equalsIgnoreCase(scheme)
                || "dogeparty".equalsIgnoreCase(scheme)
                || "freewallet".equalsIgnoreCase(scheme)
                || "dogewallet".equalsIgnoreCase(scheme)
                || "bitcoin".equalsIgnoreCase(scheme)
                || "dogecoin".equalsIgnoreCase(scheme);
    }
}
