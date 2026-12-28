package dev.pulseops;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
class LiveConfig implements WebSocketConfigurer {
    static final String CHANNEL = "pulseops:checks";
    private final MonitorSocket socket;

    LiveConfig(MonitorSocket socket) {
        this.socket = socket;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(socket, "/ws/monitors")
                .setAllowedOrigins("http://127.0.0.1:3000", "http://localhost:3000");
    }

    @Bean
    RedisMessageListenerContainer updates(RedisConnectionFactory connection) {
        var listener = new RedisMessageListenerContainer();
        listener.setConnectionFactory(connection);
        listener.addMessageListener((message, pattern) -> socket.broadcast(), new ChannelTopic(CHANNEL));
        return listener;
    }
}
