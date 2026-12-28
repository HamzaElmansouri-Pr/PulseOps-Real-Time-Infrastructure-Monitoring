package dev.pulseops;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.ObjectMapper;

@Component
class MonitorSocket extends TextWebSocketHandler {
    private final Set<WebSocketSession> clients = ConcurrentHashMap.newKeySet();
    private final Monitoring monitoring;
    private final ObjectMapper json;

    MonitorSocket(Monitoring monitoring, ObjectMapper json) {
        this.monitoring = monitoring;
        this.json = json;
    }

    // Serialize initial reads and broadcasts so an older snapshot cannot overtake a newer one.
    @Override
    public synchronized void afterConnectionEstablished(WebSocketSession client) throws IOException {
        client.sendMessage(snapshot());
        clients.add(client);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession client, CloseStatus status) {
        clients.remove(client);
    }

    synchronized void broadcast() {
        if (clients.isEmpty()) return;
        var message = snapshot();
        for (var client : clients) {
            try {
                client.sendMessage(message);
            } catch (IOException | IllegalStateException disconnected) {
                clients.remove(client);
                try {
                    client.close(CloseStatus.SERVER_ERROR);
                } catch (IOException ignored) {
                    // The transport may already be gone.
                }
            }
        }
    }

    private TextMessage snapshot() {
        return new TextMessage(json.writeValueAsString(monitoring.monitors()));
    }
}
