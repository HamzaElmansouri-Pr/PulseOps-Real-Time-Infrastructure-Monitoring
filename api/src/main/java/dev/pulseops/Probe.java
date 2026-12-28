package dev.pulseops;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import org.springframework.stereotype.Component;

@Component
class Probe {
    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4)).build();

    record Result(int status, long latency) {
        boolean up() {
            return status >= 200 && status < 400;
        }
    }

    Result check(URI uri) throws InterruptedException {
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8)).GET().build();
        long start = System.nanoTime();
        int status;
        try {
            var response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
            try (var body = response.body()) {
                status = response.statusCode();
            }
        } catch (IOException failure) {
            status = 0;
        }
        return new Result(status, (System.nanoTime() - start) / 1_000_000);
    }
}
