package dev.pulseops;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ProbeTest {
    @Test
    void checksHeadersWithoutFollowingRedirectsAndRecordsFailures() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            exchange.getResponseHeaders().add("Location", "/503");
            exchange.sendResponseHeaders(Integer.parseInt(exchange.getRequestURI().getPath().substring(1)), -1);
            exchange.close();
        });
        server.start();
        var base = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
        var probe = new Probe();
        try {
            assertTrue(probe.check(base.resolve("/200")).up());
            assertEquals(302, probe.check(base.resolve("/302")).status());
            assertFalse(probe.check(base.resolve("/503")).up());
        } finally {
            server.stop(0);
        }
        assertEquals(0, probe.check(base).status());
    }

    @Test
    void rejectsCredentialsAndNonHttpTargets() {
        for (String url : new String[]{"ftp://localhost", "http://user:pass@localhost"}) {
            assertThrows(IllegalArgumentException.class, () -> new PulseOps.Target("Local", URI.create(url), null));
        }
    }
}
