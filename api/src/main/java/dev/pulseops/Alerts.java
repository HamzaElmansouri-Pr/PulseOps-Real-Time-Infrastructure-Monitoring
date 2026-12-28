package dev.pulseops;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.ObjectMapper;

@Component
class Alerts {
    private static final Logger log = LoggerFactory.getLogger(Alerts.class);
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final ObjectMapper json;
    private final JavaMailSender mail;
    private final String from;
    private final String recipient;
    private final String webhook;

    Alerts(ObjectMapper json, ObjectProvider<JavaMailSender> sender,
           @Value("${pulse.alerts.from:}") String from,
           @Value("${pulse.alerts.to:}") String recipient,
           @Value("${pulse.alerts.discord:}") String webhook) {
        this.json = json;
        this.mail = sender.getIfAvailable();
        this.from = from;
        this.recipient = recipient;
        this.webhook = webhook;
        if (!recipient.isBlank() && (mail == null || from.isBlank())) {
            log.warn("Email alerts disabled: configure the SMTP host and sender address");
        }
    }

    @Async
    @TransactionalEventListener
    public void notifyChannels(Incidents.Transition event) {
        var incident = event.incident();
        boolean recovered = incident.resolved() != null;
        String title = "PulseOps #" + incident.id() + (recovered ? " recovered: " : " down: ") + event.name();
        String detail = "Started " + Instant.ofEpochMilli(incident.started()) + " · "
                + (incident.status() == 0 ? "No response" : "HTTP " + incident.status());
        if (recovered) {
            detail += "\nRecovered " + Instant.ofEpochMilli(incident.resolved()) + " after "
                    + (incident.resolved() - incident.started()) / 1000 + "s · Failed checks: " + incident.failures();
        }
        if (mail != null && !recipient.isBlank() && !from.isBlank()) {
            try {
                var message = new SimpleMailMessage();
                message.setFrom(from);
                message.setTo(recipient);
                message.setSubject(title);
                message.setText(detail);
                mail.send(message);
            } catch (RuntimeException failure) {
                log.warn("Email delivery failed for incident #{} ({})", incident.id(), failure.getClass().getSimpleName());
            }
        }
        if (!webhook.isBlank()) {
            try {
                String payload = json.writeValueAsString(Map.of("content", title + "\n" + detail,
                        "allowed_mentions", Map.of("parse", List.of())));
                var request = HttpRequest.newBuilder(URI.create(webhook)).timeout(Duration.ofSeconds(5))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(payload)).build();
                int code = http.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
                if (code / 100 != 2) log.warn("Discord returned HTTP {} for incident #{}", code, incident.id());
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
            } catch (Exception failure) {
                log.warn("Discord delivery failed for incident #{} ({})", incident.id(), failure.getClass().getSimpleName());
            }
        }
    }
}
