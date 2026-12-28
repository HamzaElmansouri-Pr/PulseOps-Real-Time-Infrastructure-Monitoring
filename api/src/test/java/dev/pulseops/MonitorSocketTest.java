package dev.pulseops;

import java.io.IOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import tools.jackson.databind.ObjectMapper;
import static org.mockito.Mockito.*;

class MonitorSocketTest {
    @Test
    void sendsCurrentHistoryOnConnectAndSkipsClosedClients() throws IOException {
        var source = mock(Monitoring.class);
        var client = mock(WebSocketSession.class);
        var socket = new MonitorSocket(source, new ObjectMapper());
        var history = List.of(new Monitoring.Monitor("API", "http://localhost", List.of(), List.of()));
        when(source.monitors()).thenReturn(List.of()).thenReturn(history);
        socket.broadcast();
        verifyNoInteractions(source);
        socket.afterConnectionEstablished(client);
        verify(client).sendMessage(new TextMessage("[]"));
        socket.broadcast();
        socket.afterConnectionClosed(client, CloseStatus.NORMAL);
        socket.broadcast();
        verify(source, times(2)).monitors();
        verify(client, times(2)).sendMessage(any());
        var reconnect = mock(WebSocketSession.class);
        socket.afterConnectionEstablished(reconnect);
        verify(reconnect).sendMessage(new TextMessage(new ObjectMapper().writeValueAsString(history)));
    }
}
