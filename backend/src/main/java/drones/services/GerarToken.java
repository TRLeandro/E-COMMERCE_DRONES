package drones.services;

import java.security.SecureRandom;

public final class GerarToken {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private GerarToken() {
    }

    public static String gerarToken() {
        int codigo = SECURE_RANDOM.nextInt(1_000_000);
        return String.format("%06d", codigo);
    }
}
